import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '../../generated/prisma/client';
import { toMembershipDto, toRegionDto } from '../auth/auth.mapping';
import type { AuthUser } from '../auth/auth.types';
import { PermissionService } from '../auth/permission.service';
import { hashPassword } from '../auth/password';
import {
  temporaryPassword,
  temporaryPasswordExpiry,
} from '../auth/temporary-password';
import { coded } from '../common/coded-error';
import { PAGE_SIZE } from '../network/network.service';
import { PrismaService } from '../prisma/prisma.service';
import type { CreateUserDto } from './dto/create-user.dto';
import type { CreatedUserDto, UserDto, UserPageDto } from './dto/user.dto';

/** What a UserDto needs. A regional admin sees only the memberships in the networks they manage. */
const include = (managed: Prisma.NetworkWhereInput) =>
  ({
    regions: { include: { region: true }, orderBy: { regionId: 'asc' } },
    memberships: {
      where: { validUntil: null, network: managed },
      include: { network: { select: { name: true } } },
      orderBy: { networkId: 'asc' },
    },
  }) satisfies Prisma.UserInclude;

type UserRow = Prisma.UserGetPayload<{ include: ReturnType<typeof include> }>;

const toUserDto = (u: UserRow): UserDto => ({
  id: u.id,
  email: u.email,
  firstName: u.firstName,
  lastName: u.lastName,
  globalRole: u.globalRole,
  mustChangePassword: u.mustChangePassword,
  regions: u.regions.map(({ region }) => toRegionDto(region)),
  memberships: u.memberships.map(toMembershipDto),
  active: u.active,
  createdAt: u.createdAt.toISOString(),
  lastLoginAt: u.lastLoginAt?.toISOString() ?? null,
  temporaryPasswordExpiresAt:
    u.temporaryPasswordExpiresAt?.toISOString() ?? null,
});

@Injectable()
export class UserService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly permissions: PermissionService,
  ) {}

  async list(caller: AuthUser, page: number): Promise<UserPageDto> {
    const where = this.permissions.userScope(caller);
    const [users, total] = await Promise.all([
      this.prisma.user.findMany({
        where,
        include: include(this.permissions.managedNetworks(caller)),
        skip: (page - 1) * PAGE_SIZE,
        take: PAGE_SIZE,
        orderBy: { id: 'asc' },
      }),
      this.prisma.user.count({ where }),
    ]);
    return { items: users.map(toUserDto), total, pageSize: PAGE_SIZE };
  }

  /** 404 for an unknown account and for one outside the perimeter: the answer does not tell which. */
  async get(caller: AuthUser, id: number): Promise<UserDto> {
    const user = await this.prisma.user.findFirst({
      where: { AND: [{ id }, this.permissions.userScope(caller)] },
      include: include(this.permissions.managedNetworks(caller)),
    });
    if (!user) throw new NotFoundException('User not found');
    return toUserDto(user);
  }

  async create(caller: AuthUser, dto: CreateUserDto): Promise<CreatedUserDto> {
    this.permissions.assertManagesUsers(caller);
    const globalRole = dto.globalRole ?? 'NONE';
    const regionIds = [...new Set(dto.regionIds ?? [])];
    const networkIds = [...new Set(dto.referentNetworkIds ?? [])];
    // A regional admin creates referents of their networks, nothing more.
    if (globalRole !== 'NONE' || regionIds.length)
      this.permissions.assertNational(caller);
    if (caller.globalRole !== 'NATIONAL_ADMIN' && !networkIds.length)
      throw new BadRequestException(['referentNetworkIds should not be empty']);
    if (globalRole === 'REGIONAL_ADMIN' && !regionIds.length)
      throw new BadRequestException([
        'regionIds should not be empty for a regional admin',
      ]);
    if (globalRole !== 'REGIONAL_ADMIN' && regionIds.length)
      throw new BadRequestException([
        'regionIds must be empty unless the role is regional admin',
      ]);
    if (
      regionIds.length &&
      (await this.prisma.region.count({ where: { id: { in: regionIds } } })) !==
        regionIds.length
    )
      throw new BadRequestException([
        'regionIds must only contain existing regions',
      ]);
    // A regional admin gets 403 for an unknown network as for one outside their regions.
    if (
      caller.globalRole === 'NATIONAL_ADMIN' &&
      networkIds.length &&
      (await this.prisma.network.count({
        where: { id: { in: networkIds } },
      })) !== networkIds.length
    )
      throw new BadRequestException([
        'referentNetworkIds must only contain existing networks',
      ]);
    await this.permissions.assertManagedNetworks(caller, networkIds);

    const password = temporaryPassword();
    const passwordHash = await hashPassword(password);
    let user: UserRow;
    try {
      // The journal line is written with the account: no account without it, no lost password.
      user = await this.prisma.$transaction(async (tx) => {
        const created = await tx.user.create({
          data: {
            email: dto.email,
            firstName: dto.firstName,
            lastName: dto.lastName,
            passwordHash,
            globalRole,
            mustChangePassword: true,
            temporaryPasswordExpiresAt: temporaryPasswordExpiry(),
            regions: { create: regionIds.map((regionId) => ({ regionId })) },
            memberships: {
              create: networkIds.map((networkId) => ({
                networkId,
                isReferent: true,
              })),
            },
          },
          include: include(this.permissions.managedNetworks(caller)),
        });
        await tx.journalEntry.create({
          data: {
            action: 'USER_CREATED',
            authorId: caller.id,
            targetType: 'User',
            targetId: created.id,
            details: { globalRole },
          },
        });
        return created;
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      )
        throw coded(
          409,
          'A user with this email already exists',
          'Conflict',
          'EMAIL_TAKEN',
        );
      throw error;
    }
    return { user: toUserDto(user), temporaryPassword: password };
  }
}
