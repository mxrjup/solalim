import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '../../generated/prisma/client';
import type { AuthUser } from '../auth/auth.types';
import { PermissionService } from '../auth/permission.service';
import { coded } from '../common/coded-error';
import { PrismaService } from '../prisma/prisma.service';
import type { SubgroupDto, SubgroupRequestDto } from './dto/subgroup.dto';

const select = { id: true, networkId: true, name: true } as const;

/** Subgroups of a network (P02, ADR 0008 section 1). Managers: referent of the network, regional admin of its region, national admin. */
@Injectable()
export class SubgroupService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly permissions: PermissionService,
  ) {}

  /** Members and managers of the network. 404 for a network the caller cannot see, 403 for anyone else. */
  async list(user: AuthUser, networkId: number): Promise<SubgroupDto[]> {
    const network = await this.network(user, networkId);
    try {
      await this.permissions.assertNetwork(user, 'edit', network);
    } catch (manager) {
      if (!(manager instanceof ForbiddenException)) throw manager;
      const member = await this.prisma.networkMembership.count({
        where: { userId: user.id, networkId, validUntil: null },
      });
      if (!member) throw manager;
    }
    return this.prisma.networkSubgroup.findMany({
      where: { networkId },
      select,
      orderBy: [{ name: 'asc' }, { id: 'asc' }],
    });
  }

  async create(
    user: AuthUser,
    networkId: number,
    dto: SubgroupRequestDto,
  ): Promise<SubgroupDto> {
    await this.permissions.assertNetwork(
      user,
      'edit',
      await this.network(user, networkId),
    );
    return this.write(() =>
      this.prisma.$transaction(async (tx) => {
        const created = await tx.networkSubgroup.create({
          data: { networkId, name: dto.name },
          select,
        });
        await this.log(tx, 'SUBGROUP_CREATED', user, created.id);
        return created;
      }),
    );
  }

  async update(
    user: AuthUser,
    id: number,
    dto: SubgroupRequestDto,
  ): Promise<SubgroupDto> {
    const subgroup = await this.managed(user, id);
    return this.write(() =>
      this.prisma.$transaction(async (tx) => {
        const updated = await tx.networkSubgroup.update({
          where: { id: subgroup.id },
          data: { name: dto.name },
          select,
        });
        await this.log(tx, 'SUBGROUP_UPDATED', user, id);
        return updated;
      }),
    );
  }

  /** 409 SUBGROUP_NOT_EMPTY while a current membership uses it. */
  async delete(user: AuthUser, id: number): Promise<void> {
    await this.managed(user, id);
    await this.write(() =>
      this.prisma.$transaction(async (tx) => {
        // Lock the row first: a membership added meanwhile waits, then fails on the foreign key,
        // so the delete never sets subgroupId to NULL on a current membership.
        await tx.$queryRaw`SELECT id FROM "NetworkSubgroup" WHERE id = ${id} FOR UPDATE`;
        if (
          await tx.networkMembership.count({
            where: { subgroupId: id, validUntil: null },
          })
        )
          throw coded(
            409,
            'The subgroup still has members',
            'Conflict',
            'SUBGROUP_NOT_EMPTY',
          );
        await tx.networkSubgroup.delete({ where: { id } });
        await this.log(tx, 'SUBGROUP_DELETED', user, id);
      }),
    );
  }

  /** The network if the caller may see it (a hidden one outside their perimeter is a 404). */
  private async network(user: AuthUser, id: number) {
    const network = await this.prisma.network.findFirst({
      where: { AND: [{ id }, this.permissions.networkScope(user)] },
      select: { id: true, communeId: true },
    });
    if (!network) throw new NotFoundException('Network not found');
    return network;
  }

  /** The subgroup of a network the caller manages: 404 if unknown or not visible, 403 if not a manager. */
  private async managed(user: AuthUser, id: number) {
    const subgroup = await this.prisma.networkSubgroup.findUnique({
      where: { id },
      select: { id: true, networkId: true },
    });
    if (!subgroup) throw new NotFoundException('Subgroup not found');
    // The same 404 text as an unknown subgroup: no hint that a hidden network exists.
    const network = await this.network(user, subgroup.networkId).catch(
      (error: unknown) => {
        throw error instanceof NotFoundException
          ? new NotFoundException('Subgroup not found')
          : error;
      },
    );
    await this.permissions.assertNetwork(user, 'edit', network);
    return subgroup;
  }

  /** Maps the database errors of a write: duplicate name 409, subgroup or network gone 404. */
  private async write<T>(work: () => Promise<T>): Promise<T> {
    try {
      return await work();
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError) {
        if (error.code === 'P2002')
          throw coded(
            409,
            'A subgroup with this name already exists in the network',
            'Conflict',
            'SUBGROUP_NAME_TAKEN',
          );
        if (error.code === 'P2025')
          throw new NotFoundException('Subgroup not found');
        // The network was deleted between the check and the write.
        if (error.code === 'P2003')
          throw new NotFoundException('Network not found');
      }
      throw error;
    }
  }

  private log(
    tx: Prisma.TransactionClient,
    action: string,
    user: AuthUser,
    targetId: number,
  ) {
    return tx.journalEntry.create({
      data: {
        action,
        authorId: user.id,
        targetType: 'NetworkSubgroup',
        targetId,
      },
    });
  }
}
