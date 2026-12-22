import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '../../generated/prisma/client';
import type { AuthUser } from '../auth/auth.types';
import { PermissionService } from '../auth/permission.service';
import { PrismaService } from '../prisma/prisma.service';
import type {
  MessageDto,
  MessageRequestDto,
  MessageUpdateDto,
} from './dto/message.dto';

/** The most recent messages one answer holds. shortcut: no paging, a network posts a few messages a month; page it if a list grows past this. */
export const MESSAGE_LIMIT = 100;

const select = {
  id: true,
  networkId: true,
  title: true,
  text: true,
  authorId: true,
  createdAt: true,
  updatedAt: true,
} as const;

type Row = Prisma.MessageGetPayload<{ select: typeof select }>;

const toDto = (row: Row): MessageDto => ({
  ...row,
  createdAt: row.createdAt.toISOString(),
  updatedAt: row.updatedAt.toISOString(),
});

/** Who reads the messages of a network: a candidate alone (no role yet) is not a member (ADR 0008, section 8). */
const READER = {
  OR: [
    { isBuyer: true },
    { isRegulator: true },
    { isProducer: true },
    { isReferent: true },
  ],
};

/** Messages of a network, or to everybody (ADR 0008, section 5). */
@Injectable()
export class MessageService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly permissions: PermissionService,
  ) {}

  /**
   * Messages to everybody, plus those of the networks the caller belongs to, or of the one network
   * asked for (members and managers of it only: 404 if they cannot see it, 403 if not a member).
   */
  async list(user: AuthUser, networkId?: number): Promise<MessageDto[]> {
    let where: Prisma.MessageWhereInput;
    if (networkId === undefined) {
      where = {
        OR: [
          { networkId: null },
          {
            // A hidden or inactive network outside the perimeter answers nothing, as with `networkId`.
            network: {
              AND: [
                this.permissions.networkScope(user),
                {
                  memberships: {
                    some: { userId: user.id, validUntil: null, ...READER },
                  },
                },
              ],
            },
          },
        ],
      };
    } else {
      const network = await this.network(user, networkId);
      if (!(await this.isMember(user, networkId)))
        await this.permissions.assertNetwork(user, 'edit', network);
      where = { OR: [{ networkId: null }, { networkId }] };
    }
    const rows = await this.prisma.message.findMany({
      where,
      select,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: MESSAGE_LIMIT,
    });
    return rows.map(toDto);
  }

  async create(user: AuthUser, dto: MessageRequestDto): Promise<MessageDto> {
    if (dto.networkId === null) this.permissions.assertNational(user);
    else await this.assertWriter(user, await this.network(user, dto.networkId));
    return this.write(() =>
      this.prisma.$transaction(async (tx) => {
        const created = await tx.message.create({
          data: {
            networkId: dto.networkId,
            authorId: user.id,
            title: dto.title,
            text: dto.text,
          },
          select,
        });
        await this.log(tx, 'MESSAGE_CREATED', user, created.id);
        return toDto(created);
      }),
    );
  }

  async update(
    user: AuthUser,
    id: number,
    dto: MessageUpdateDto,
  ): Promise<MessageDto> {
    const message = await this.editable(user, id);
    return this.write(() =>
      this.prisma.$transaction(async (tx) => {
        const updated = await tx.message.update({
          where: { id: message.id },
          data: { title: dto.title, text: dto.text },
          select,
        });
        await this.log(tx, 'MESSAGE_UPDATED', user, id);
        return toDto(updated);
      }),
    );
  }

  async delete(user: AuthUser, id: number): Promise<void> {
    await this.editable(user, id);
    await this.write(() =>
      this.prisma.$transaction(async (tx) => {
        await tx.message.delete({ where: { id } });
        await this.log(tx, 'MESSAGE_DELETED', user, id);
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

  private async isMember(user: AuthUser, networkId: number, producer = false) {
    return (
      (await this.prisma.networkMembership.count({
        where: {
          userId: user.id,
          networkId,
          validUntil: null,
          ...(producer ? { isProducer: true } : READER),
        },
      })) > 0
    );
  }

  /** Who writes in a network: its managers (referent, regional admin, national admin) and its producers. */
  private async assertWriter(
    user: AuthUser,
    network: { id: number; communeId: number | null },
  ) {
    try {
      await this.permissions.assertNetwork(user, 'edit', network);
    } catch (manager) {
      if (
        !(manager instanceof ForbiddenException) ||
        !(await this.isMember(user, network.id, true))
      )
        throw manager;
    }
  }

  /**
   * The message the caller may change: a manager of its network (national admin for a message to
   * everybody), or its author while the author may still write there. 404 if unknown or not
   * visible, 403 otherwise.
   */
  private async editable(user: AuthUser, id: number) {
    const message = await this.prisma.message.findUnique({
      where: { id },
      select: { id: true, networkId: true, authorId: true },
    });
    if (!message) throw new NotFoundException('Message not found');
    if (message.networkId === null) {
      this.permissions.assertNational(user);
      return message;
    }
    // The same 404 text as an unknown message: no hint that a hidden network exists.
    const network = await this.network(user, message.networkId).catch(
      (error: unknown) => {
        throw error instanceof NotFoundException
          ? new NotFoundException('Message not found')
          : error;
      },
    );
    try {
      await this.permissions.assertNetwork(user, 'edit', network);
    } catch (manager) {
      if (
        !(manager instanceof ForbiddenException) ||
        message.authorId !== user.id ||
        !(await this.isMember(user, network.id, true))
      )
        throw manager;
    }
    return message;
  }

  /** Maps the database errors of a write: message or network gone 404. */
  private async write<T>(work: () => Promise<T>): Promise<T> {
    try {
      return await work();
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError) {
        if (error.code === 'P2025')
          throw new NotFoundException('Message not found');
        // The network was deleted between the check and the write.
        if (error.code === 'P2003')
          throw new NotFoundException('Network not found');
        // A text that fits the DTO but not the column: PostgreSQL counts the invisible U+FE0F of an emoji.
        if (error.code === 'P2000')
          throw new BadRequestException([
            'title or text is too long once stored',
          ]);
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
      data: { action, authorId: user.id, targetType: 'Message', targetId },
    });
  }
}
