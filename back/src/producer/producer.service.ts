import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { Prisma } from '../../generated/prisma/client';
import type { AuthUser } from '../auth/auth.types';
import { PermissionService } from '../auth/permission.service';
import { MinioService } from '../minio/minio.service';
import { PrismaService } from '../prisma/prisma.service';
import type {
  ProducerDto,
  ProducerMapPointDto,
  ProducerProfileRequestDto,
} from './dto/producer.dto';
import { decodePlusCode } from './plus-code';

/** The memberships that make an account a producer, with the networks the caller may see. */
const producerOf = (scope: Prisma.NetworkWhereInput) =>
  ({
    isProducer: true,
    validUntil: null,
    network: scope,
  }) as const;

/** Profiles of producers (P28: P6, G17, V2, T6; ADR 0008, section 11). */
@Injectable()
export class ProducerService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly permissions: PermissionService,
    private readonly minio: MinioService,
  ) {}

  /** Producers with a position in a visible and active network, for everyone (the map is public). shortcut: no limit, a few hundred points at most. */
  async map(): Promise<ProducerMapPointDto[]> {
    const users = await this.prisma.user.findMany({
      where: {
        active: true,
        producerProfile: {
          is: { latitude: { not: null }, longitude: { not: null } },
        },
        memberships: {
          some: producerOf({ visible: true, active: true }),
        },
      },
      select: this.select({ visible: true, active: true }),
      orderBy: { id: 'asc' },
    });
    return users.flatMap((u) => {
      const dto = this.toDto(u);
      return dto.latitude === null || dto.longitude === null
        ? []
        : [
            {
              id: dto.id,
              firstName: dto.firstName,
              lastName: dto.lastName,
              imageUrl: dto.imageUrl,
              latitude: dto.latitude,
              longitude: dto.longitude,
              networks: dto.networks,
            },
          ];
    });
  }

  /** The profile of a producer: 404 unless the account is a producer in a network the caller may see. */
  async get(id: number, user?: AuthUser): Promise<ProducerDto> {
    const row = await this.prisma.user.findFirst({
      where: {
        id,
        active: true,
        memberships: {
          some: producerOf(this.permissions.networkScope(user)),
        },
      },
      select: this.select(this.permissions.networkScope(user)),
    });
    if (!row) throw new NotFoundException('Producer not found');
    return this.toDto(row);
  }

  /** Writes the text and the position (G17: a producer, or the admins of one of their networks). */
  async update(
    user: AuthUser,
    id: number,
    dto: ProducerProfileRequestDto,
  ): Promise<ProducerDto> {
    await this.assertCanEdit(user, id);
    const position = this.position(dto);
    const data = { description: dto.description, ...position };
    const before = await this.prisma.producerProfile.findUnique({
      where: { userId: id },
      select: { description: true, latitude: true, longitude: true },
    });
    // What really changes, not what the form sends: the page always sends the text.
    const changed = [
      ...(dto.description !== undefined &&
      dto.description !== (before?.description ?? '')
        ? ['description']
        : []),
      // `position` holds undefined values when the request says nothing about it.
      ...(position.latitude !== undefined &&
      (position.latitude !== (before?.latitude ?? null) ||
        position.longitude !== (before?.longitude ?? null))
        ? ['position']
        : []),
    ];
    await this.prisma.$transaction(async (tx) => {
      await tx.producerProfile.upsert({
        where: { userId: id },
        create: { userId: id, ...data },
        update: data,
      });
      await this.log(tx, user, id, changed);
    });
    return this.get(id, user);
  }

  /** Replaces the image (the front already cropped and shrank it). */
  async setImage(
    user: AuthUser,
    id: number,
    file: Express.Multer.File,
  ): Promise<ProducerDto> {
    await this.assertCanEdit(user, id);
    const old = (
      await this.prisma.producerProfile.findUnique({
        where: { userId: id },
        select: { imageKey: true },
      })
    )?.imageKey;
    const imageKey = await this.minio.uploadImage(file);
    try {
      await this.prisma.$transaction(async (tx) => {
        await tx.producerProfile.upsert({
          where: { userId: id },
          create: { userId: id, imageKey },
          update: { imageKey },
        });
        await this.log(tx, user, id, ['image']);
      });
    } catch (error) {
      await this.removeImage(imageKey);
      throw error;
    }
    // Two uploads at once read the same old key; one new object can stay orphan (the daily purge removes it after 24 h, ImagePurgeService).
    if (old) await this.removeImage(old);
    return this.get(id, user);
  }

  /**
   * One line in the action log for each write of a profile (ADR 0008, section 11): who, which producer, and the
   * names of the fields only. A position is often a home address: the log tells who wrote it.
   */
  private async log(
    tx: Prisma.TransactionClient,
    user: AuthUser,
    producerId: number,
    changed: string[],
  ): Promise<void> {
    if (!changed.length) return;
    await tx.journalEntry.create({
      data: {
        action: 'PRODUCER_PROFILE_UPDATED',
        authorId: user.id,
        targetType: 'User',
        targetId: producerId,
        details: { changed },
      },
    });
  }

  /** 404 for an account that is no producer, an inactive one, or one the caller may not edit; the caller itself, or whoever may edit one of its networks, passes. */
  private async assertCanEdit(user: AuthUser, id: number): Promise<void> {
    const memberships = await this.prisma.networkMembership.findMany({
      where: {
        userId: id,
        isProducer: true,
        validUntil: null,
        user: { active: true },
      },
      select: { network: { select: { id: true, communeId: true } } },
    });
    if (!memberships.length) throw new NotFoundException('Producer not found');
    if (user.id === id) return;
    for (const { network } of memberships) {
      try {
        await this.permissions.assertNetwork(user, 'edit', network);
        return;
      } catch (error) {
        if (!(error instanceof ForbiddenException)) throw error;
      }
    }
    // 404 like an account that is no producer: a 403 would tell who is one.
    throw new NotFoundException('Producer not found');
  }

  /** The columns of a position, from a Plus Code or from coordinates; none when the request says nothing. */
  private position(dto: ProducerProfileRequestDto) {
    const { plusCode, latitude, longitude } = dto;
    if (
      plusCode !== undefined &&
      (latitude !== undefined || longitude !== undefined)
    )
      throw new BadRequestException([
        'give a plusCode or a latitude with a longitude, not both',
      ]);
    if (plusCode !== undefined) {
      if (plusCode === null) return { latitude: null, longitude: null };
      const point = decodePlusCode(plusCode);
      if (!point)
        throw new BadRequestException([
          'plusCode must be a full Plus Code of 8 or 10 digits, like 8FW4V75V+8Q',
        ]);
      return point;
    }
    // Both set, both null (clears), or none.
    if (
      (latitude === undefined) !== (longitude === undefined) ||
      (latitude === null) !== (longitude === null)
    )
      throw new BadRequestException([
        'latitude and longitude go together: both numbers, or both null',
      ]);
    return { latitude, longitude };
  }

  private select(scope: Prisma.NetworkWhereInput) {
    return {
      id: true,
      firstName: true,
      lastName: true,
      producerProfile: {
        select: {
          description: true,
          imageKey: true,
          latitude: true,
          longitude: true,
        },
      },
      memberships: {
        where: producerOf(scope),
        select: { network: { select: { id: true, name: true } } },
        orderBy: { networkId: 'asc' },
      },
    } as const;
  }

  private toDto(row: {
    id: number;
    firstName: string;
    lastName: string;
    producerProfile: {
      description: string;
      imageKey: string | null;
      latitude: number | null;
      longitude: number | null;
    } | null;
    memberships: { network: { id: number; name: string } }[];
  }): ProducerDto {
    const profile = row.producerProfile;
    return {
      id: row.id,
      firstName: row.firstName,
      lastName: row.lastName,
      description: profile?.description ?? '',
      imageUrl: profile?.imageKey
        ? this.minio.publicUrl(profile.imageKey)
        : null,
      latitude: profile?.latitude ?? null,
      longitude: profile?.longitude ?? null,
      networks: row.memberships.map((m) => m.network),
    };
  }

  /** Removes the object unless a product, a network or another profile still points at it. */
  private async removeImage(key: string) {
    // A cleanup that fails leaves an orphan object, not an error for the caller (the write is done); the daily purge removes it (ImagePurgeService).
    try {
      const [products, networks, profiles] = await Promise.all([
        this.prisma.product.count({ where: { imageKey: key } }),
        this.prisma.network.count({ where: { imageKey: key } }),
        this.prisma.producerProfile.count({ where: { imageKey: key } }),
      ]);
      if (!products && !networks && !profiles) await this.minio.remove(key);
    } catch {
      // see the shortcut above
    }
  }
}
