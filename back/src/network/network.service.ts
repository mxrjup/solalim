import {
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { Network, Prisma } from '../../generated/prisma/client';
import type { AuthUser } from '../auth/auth.types';
import { PermissionService } from '../auth/permission.service';
import { MinioService } from '../minio/minio.service';
import { PrismaService } from '../prisma/prisma.service';
import { NetworkRequestDto } from './dto/NetworkRequestDto';
import { NetworkPageDto, NetworkResponseDto } from './dto/NetworkResponseDto';

export const PAGE_SIZE = 10;

@Injectable()
export class NetworkService {
  private readonly logger = new Logger(NetworkService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly minio: MinioService,
    private readonly permissions: PermissionService,
  ) {}

  async list(page: number): Promise<NetworkPageDto> {
    const [networks, total] = await Promise.all([
      this.prisma.network.findMany({
        skip: (page - 1) * PAGE_SIZE,
        take: PAGE_SIZE,
        orderBy: { id: 'asc' },
      }),
      this.prisma.network.count(),
    ]);
    return {
      items: networks.map((network) => this.toResponse(network)),
      total,
      pageSize: PAGE_SIZE,
    };
  }

  async get(id: number): Promise<NetworkResponseDto> {
    return this.toResponse(await this.findOrFail(id));
  }

  async create(
    user: AuthUser,
    dto: NetworkRequestDto,
    file: Express.Multer.File,
  ): Promise<NetworkResponseDto> {
    // Rights first: nothing is sent to the storage for a refused request.
    await this.permissions.assertNetwork(user, 'create');
    const imageKey = await this.minio.uploadImage(file);
    try {
      const network = await this.prisma.network.create({
        data: { ...fields(dto), imageKey },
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
    const current = await this.findOrFail(id);
    await this.permissions.assertNetwork(user, 'edit', current);
    // Written only with a new file, so a concurrent image change is never undone.
    const imageKey = file ? await this.minio.uploadImage(file) : undefined;

    let network: Network;
    try {
      network = await this.prisma.network.update({
        where: { id },
        data: { ...fields(dto), imageKey },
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
      await this.findOrFail(id),
    );
    let network: Network;
    try {
      network = await this.prisma.network.delete({ where: { id } });
    } catch (error) {
      throw toHttpError(error);
    }
    await this.removeImage(network.imageKey);
  }

  private async findOrFail(id: number): Promise<Network> {
    const network = await this.prisma.network.findUnique({ where: { id } });
    if (!network) throw new NotFoundException('Network not found');
    return network;
  }

  // shortcut: a failed removal leaves an orphan object in the bucket (logged); add a cleanup job if it happens.
  private async removeImage(key: string): Promise<void> {
    try {
      await this.minio.remove(key);
    } catch (error) {
      this.logger.error(`Could not remove image ${key}`, error);
    }
  }

  private toResponse(network: Network): NetworkResponseDto {
    const { imageKey, ...rest } = network;
    return { ...rest, imageUrl: this.minio.publicUrl(imageKey) };
  }
}

function fields(dto: NetworkRequestDto) {
  return {
    name: dto.name,
    description: dto.description || null,
    location: dto.location || null,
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
