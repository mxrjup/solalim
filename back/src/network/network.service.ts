import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { Network, Prisma } from '../../generated/prisma/client';
import type { AuthUser } from '../auth/auth.types';
import { PermissionService } from '../auth/permission.service';
import { coded } from '../common/coded-error';
import { MinioService } from '../minio/minio.service';
import { PrismaService } from '../prisma/prisma.service';
import { decodePlusCode } from '../producer/plus-code';
import { NetworkRequestDto } from './dto/NetworkRequestDto';
import {
  NetworkMapPointDto,
  NetworkOptionDto,
  NetworkPageDto,
  NetworkResponseDto,
} from './dto/NetworkResponseDto';

export const PAGE_SIZE = 10;

/** Lower case, no accents: "Hérault" and "herault" are the same word (T5). */
export const fold = (text: string) =>
  text
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/œ/g, 'oe')
    .replace(/æ/g, 'ae');

const withCommune = {
  commune: {
    select: {
      code: true,
      name: true,
      department: true,
      region: { select: { code: true, name: true } },
    },
  },
} satisfies Prisma.NetworkInclude;

type NetworkRow = Prisma.NetworkGetPayload<{ include: typeof withCommune }>;
type CommuneRef = {
  id: number;
  latitude: number | null;
  longitude: number | null;
};

@Injectable()
export class NetworkService {
  private readonly logger = new Logger(NetworkService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly minio: MinioService,
    private readonly permissions: PermissionService,
  ) {}

  /** Only the networks the account may see (PermissionService.networkScope), of one region if given. */
  async list(
    page: number,
    user?: AuthUser,
    region?: string,
    q?: string,
    scope?: 'manage',
  ): Promise<NetworkPageDto> {
    if (scope && !user) throw new UnauthorizedException();
    const where: Prisma.NetworkWhereInput = {
      AND: [
        scope && user
          ? this.permissions.manageScope(user)
          : this.permissions.networkScope(user),
        region ? { commune: { region: { code: region } } } : {},
      ],
    };
    const words = fold(q ?? '')
      .split(/\s+/)
      .filter(Boolean);
    if (words.length) return this.search(page, where, words);
    const [networks, total] = await Promise.all([
      this.prisma.network.findMany({
        where,
        include: withCommune,
        skip: (page - 1) * PAGE_SIZE,
        take: PAGE_SIZE,
        orderBy: { id: 'asc' },
      }),
      this.prisma.network.count({ where }),
    ]);
    return {
      items: networks.map((network) => this.toResponse(network)),
      total,
      pageSize: PAGE_SIZE,
    };
  }

  /** Every word must appear in the name, short description, commune or department. shortcut: filters in memory, a few hundred networks at most; move to a stored search column beyond a few thousand. */
  private async search(
    page: number,
    where: Prisma.NetworkWhereInput,
    words: string[],
  ): Promise<NetworkPageDto> {
    const networks = await this.prisma.network.findMany({
      where,
      include: withCommune,
      orderBy: { id: 'asc' },
    });
    const found = networks.filter((n) => {
      const text = fold(
        [n.name, n.shortDescription, n.commune?.name, n.commune?.department]
          .filter(Boolean)
          .join(' '),
      );
      return words.every((word) => text.includes(word));
    });
    return {
      items: found
        .slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)
        .map((network) => this.toResponse(network)),
      total: found.length,
      pageSize: PAGE_SIZE,
    };
  }

  /** Every visible and active network that has a position, for everyone (the map is public). shortcut: no limit, a few hundred points at most; paginate or cluster beyond a few thousand. */
  async map(): Promise<NetworkMapPointDto[]> {
    const networks = await this.prisma.network.findMany({
      where: {
        visible: true,
        active: true,
        latitude: { not: null },
        longitude: { not: null },
      },
      select: {
        id: true,
        name: true,
        latitude: true,
        longitude: true,
        ...withCommune,
      },
      orderBy: { id: 'asc' },
    });
    // The where clause keeps only networks with a position; the types do not know it.
    return networks.map((n) => ({
      ...n,
      latitude: n.latitude!,
      longitude: n.longitude!,
    }));
  }

  /** The networks the caller manages whose name starts with `q`: 403 for an account that manages no account. */
  async options(
    user: AuthUser,
    q = '',
    limit = 20,
  ): Promise<NetworkOptionDto[]> {
    this.permissions.assertManagesUsers(user);
    return this.prisma.network.findMany({
      where: {
        ...this.permissions.managedNetworks(user),
        name: { startsWith: q, mode: 'insensitive' },
      },
      select: { id: true, name: true, ...withCommune },
      orderBy: [{ name: 'asc' }, { id: 'asc' }],
      take: limit,
    });
  }

  async get(id: number, user?: AuthUser): Promise<NetworkResponseDto> {
    const network = await this.prisma.network.findFirst({
      where: { AND: [{ id }, this.permissions.networkScope(user)] },
      include: withCommune,
    });
    if (!network) throw new NotFoundException('Network not found');
    return this.toResponse(network);
  }

  async create(
    user: AuthUser,
    dto: NetworkRequestDto,
    file: Express.Multer.File,
  ): Promise<NetworkResponseDto> {
    const commune = await this.findCommune(dto.communeCode);
    // Rights first: nothing is sent to the storage for a refused request.
    await this.permissions.assertNetwork(user, 'create', {
      communeId: commune?.id ?? null,
    });
    const position = await this.position(dto, commune, null);
    const imageKey = await this.minio.uploadImage(file);
    try {
      const network = await this.prisma.$transaction(async (tx) => {
        const created = await tx.network.create({
          data: { ...fields(dto, commune, position), imageKey },
          include: withCommune,
        });
        await this.log(tx, 'NETWORK_CREATED', user, created.id);
        return created;
      });
      return this.toResponse(network);
    } catch (error) {
      await this.removeImage(imageKey);
      throw toHttpError(error);
    }
  }

  /** Uploads the new image first and deletes the old one only once the row points to the new one. */
  async update(
    user: AuthUser,
    id: number,
    dto: NetworkRequestDto,
    file?: Express.Multer.File,
  ): Promise<NetworkResponseDto> {
    const current = await this.findOrFail(id, user);
    await this.permissions.assertNetwork(user, 'edit', current);
    // `active` belongs to the admins (inventory A3); a referent may send the current value back.
    if (
      dto.active !== undefined &&
      dto.active !== current.active &&
      !(await this.permissions.isNetworkAdmin(user, current.communeId))
    )
      throw coded(403, 'Field not allowed', 'Forbidden', 'FIELD_NOT_ALLOWED');
    const found = await this.findCommune(dto.communeCode);
    // A new commune is checked like a creation: an admin of its region or a national admin.
    // A referent cannot move their network, and nobody moves one out of their regions.
    const commune = found && found.id !== current.communeId ? found : null;
    if (commune)
      await this.permissions.assertNetwork(user, 'create', {
        communeId: commune.id,
      });
    const position = await this.position(dto, commune, current.communeId);
    // Written only with a new file, so a concurrent image change is never undone.
    const imageKey = file ? await this.minio.uploadImage(file) : undefined;

    const data = { ...fields(dto, commune, position), imageKey };
    // Only the names of the fields that really change (ADR 0005, section 8): no line if none does.
    const changed = Object.entries(data)
      .filter(
        ([key, value]) =>
          value !== undefined && value !== current[key as keyof Network],
      )
      .map(([key]) => (key === 'imageKey' ? 'image' : key));

    let network: NetworkRow;
    try {
      network = await this.prisma.$transaction(async (tx) => {
        const updated = await tx.network.update({
          where: { id },
          data,
          include: withCommune,
        });
        if (changed.length)
          await this.log(tx, 'NETWORK_UPDATED', user, id, { changed });
        return updated;
      });
    } catch (error) {
      if (imageKey) await this.removeImage(imageKey);
      throw toHttpError(error);
    }

    if (imageKey) await this.removeImage(current.imageKey);
    return this.toResponse(network);
  }

  async delete(user: AuthUser, id: number): Promise<void> {
    await this.permissions.assertNetwork(
      user,
      'delete',
      await this.findOrFail(id, user),
    );
    let network: Network;
    try {
      network = await this.prisma.$transaction(async (tx) => {
        const deleted = await tx.network.delete({ where: { id } });
        await this.log(tx, 'NETWORK_DELETED', user, id);
        return deleted;
      });
    } catch (error) {
      // A delivery refers to it (ADR 0008, section 2): the network is deactivated, not deleted.
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2003'
      )
        throw coded(
          409,
          'The network still has deliveries',
          'Conflict',
          'NETWORK_NOT_EMPTY',
        );
      throw toHttpError(error);
    }
    await this.removeImage(network.imageKey);
  }

  /**
   * The columns of the position (#384): a Plus Code, two numbers, or `resetPosition` (the centre
   * of the commune, even if it is the current one). Nothing given: a new commune gives its centre,
   * otherwise the position stays as it is. Only one way at a time: 400.
   */
  private async position(
    dto: NetworkRequestDto,
    commune: CommuneRef | null,
    currentCommuneId: number | null,
  ): Promise<{ latitude?: number | null; longitude?: number | null }> {
    const ways = [
      dto.plusCode != null,
      dto.latitude != null,
      dto.resetPosition === true,
    ].filter(Boolean);
    if (ways.length > 1)
      throw new BadRequestException([
        'give a plusCode, or a latitude with a longitude, or resetPosition: only one',
      ]);
    // `!= null`: a JSON body can carry null, which @IsOptional lets through.
    if (dto.plusCode != null) {
      const point = decodePlusCode(dto.plusCode);
      if (!point)
        throw new BadRequestException([
          'plusCode must be a full Plus Code of 8 or 10 digits, like 8FW4V75V+8Q',
        ]);
      return point;
    }
    if (dto.latitude != null)
      return { latitude: dto.latitude, longitude: dto.longitude };
    if (dto.resetPosition) {
      const centre =
        commune ??
        (currentCommuneId === null
          ? null
          : await this.prisma.commune.findUnique({
              where: { id: currentCommuneId },
              select: { latitude: true, longitude: true },
            }));
      return {
        latitude: centre?.latitude ?? null,
        longitude: centre?.longitude ?? null,
      };
    }
    return commune
      ? { latitude: commune.latitude, longitude: commune.longitude }
      : {};
  }

  /** One action log line, in the transaction of the change (ADR 0005, section 8). `details` holds field names only. */
  private log(
    tx: Prisma.TransactionClient,
    action: string,
    user: AuthUser,
    targetId: number,
    details?: Prisma.InputJsonValue,
  ) {
    return tx.journalEntry.create({
      data: {
        action,
        authorId: user.id,
        targetType: 'Network',
        targetId,
        details,
      },
    });
  }

  /** 400 for a code that is not in the table: the front picks it from GET /communes. */
  private async findCommune(code?: string): Promise<CommuneRef | null> {
    if (!code) return null;
    const commune = await this.prisma.commune.findUnique({
      where: { code },
      select: { id: true, latitude: true, longitude: true },
    });
    if (!commune) throw new BadRequestException('Unknown commune');
    return commune;
  }

  /** A hidden or inactive network outside the scope of the account is unknown to it: 404. */
  private async findOrFail(id: number, user: AuthUser): Promise<Network> {
    const network = await this.prisma.network.findFirst({
      where: { AND: [{ id }, this.permissions.networkScope(user)] },
    });
    if (!network) throw new NotFoundException('Network not found');
    return network;
  }

  // A failed removal leaves an orphan object in the bucket (logged); the daily purge removes it (ImagePurgeService).
  private async removeImage(key: string): Promise<void> {
    try {
      await this.minio.remove(key);
    } catch (error) {
      this.logger.error(`Could not remove image ${key}`, error);
    }
  }

  private toResponse(network: NetworkRow): NetworkResponseDto {
    const { imageKey, ...rest } = network;
    return { ...rest, imageUrl: this.minio.publicUrl(imageKey) };
  }
}

const text = (value?: string) =>
  value === undefined ? undefined : value || null;

/**
 * A field left out stays as it is on update (undefined), an empty text clears it. `commune` is
 * given only when it is new: then the position defaults to its centre.
 */
function fields(
  dto: NetworkRequestDto,
  commune: CommuneRef | null,
  position: { latitude?: number | null; longitude?: number | null },
) {
  return {
    name: dto.name,
    description: text(dto.description),
    location: text(dto.location),
    shortDescription: text(dto.shortDescription),
    communeId: commune?.id,
    ...position,
    visible: dto.visible,
    active: dto.active,
  };
}

function toHttpError(error: unknown): unknown {
  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    if (error.code === 'P2002')
      return new ConflictException('A network with this name already exists');
    if (error.code === 'P2025')
      return new NotFoundException('Network not found');
  }
  return error;
}
