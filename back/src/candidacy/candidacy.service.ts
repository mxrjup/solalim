import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import type { Prisma } from '../../generated/prisma/client';
import type { AuthUser } from '../auth/auth.types';
import { PermissionService } from '../auth/permission.service';
import { coded } from '../common/coded-error';
import { MailService } from '../mail/mail.service';
import { MemberService, membershipWriteError } from '../member/member.service';
import { PrismaService } from '../prisma/prisma.service';
import type {
  CandidacyStatusDto,
  PendingCandidacyDto,
} from './dto/candidacy.dto';

const PENDING_LIMIT = 200;

/** A name typed by a user goes on one line of an e-mail: no line break to fake a paragraph or a link. */
const oneLine = (text: string) => text.replace(/\s+/g, ' ').trim();

/** Candidacies of an account to a network, and their answer by the managers (P04, inventory C2 to C4, G2, G3). */
@Injectable()
export class CandidacyService {
  private readonly logger = new Logger(CandidacyService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly permissions: PermissionService,
    private readonly members: MemberService,
    private readonly mail: MailService,
  ) {}

  /**
   * C2. Becomes a candidate. If the network validates by itself and the account was accepted in
   * another network before, it becomes a buyer at once, and the e-mail of the answer leaves at once (C2, C15).
   */
  async apply(
    caller: AuthUser,
    networkId: number,
  ): Promise<CandidacyStatusDto> {
    await this.visible(caller, networkId);
    const result = await this.write(() =>
      this.prisma.$transaction(async (tx) => {
        const current = await this.current(tx, networkId, caller.id);
        if (current?.isBuyer)
          throw coded(
            409,
            'Already a member of this network',
            'Conflict',
            'ALREADY_MEMBER',
          );
        if (current?.isCandidate) return { status: 'CANDIDATE' as const };
        // Read in the transaction: an immediate membership must not slip in just after the option was switched off.
        const fresh = await tx.network.findUnique({
          where: { id: networkId },
          select: { autoValidate: true },
        });
        const acceptedElsewhere =
          !!fresh?.autoValidate &&
          (await tx.networkMembership.count({
            where: {
              userId: caller.id,
              isBuyer: true,
              // Current memberships only: someone who left or was removed goes through a manager again.
              validUntil: null,
              networkId: { not: networkId },
            },
          })) > 0;
        await this.members.setRoles(
          tx,
          caller.id,
          networkId,
          caller.id,
          acceptedElsewhere ? { isBuyer: true } : { isCandidate: true },
          current,
        );
        return {
          status: acceptedElsewhere
            ? ('MEMBER' as const)
            : ('CANDIDATE' as const),
        };
      }),
    );
    if (result.status === 'MEMBER') this.notify(networkId, caller.id, true);
    return result;
  }

  /** C3. Withdraws a pending candidacy: 404 if there is none. Allowed on a network that became hidden: one can always take back one's own data. */
  async cancel(caller: AuthUser, networkId: number): Promise<void> {
    await this.change(
      caller.id,
      networkId,
      caller.id,
      { isCandidate: false },
      (c) => !!c?.isCandidate,
      'No pending candidacy',
    );
  }

  /** C4. Stops being a buyer, a candidate or a regulator of the network. A referent or producer role stays. */
  async leave(caller: AuthUser, networkId: number): Promise<void> {
    await this.change(
      caller.id,
      networkId,
      caller.id,
      {
        isBuyer: false,
        isCandidate: false,
        isRegulator: false,
        // No ghost sub-group on a row that stays for a referent or producer role.
        subgroupId: null,
      },
      (c) => !!c && (c.isBuyer || c.isCandidate || c.isRegulator),
      'You are not a member of this network',
    );
  }

  /** G2. The pending candidacies of the networks the caller manages (a referent: their own). */
  async pending(caller: AuthUser): Promise<PendingCandidacyDto[]> {
    const managed: Prisma.NetworkWhereInput[] = [
      {
        memberships: {
          some: { userId: caller.id, isReferent: true, validUntil: null },
        },
      },
    ];
    if (caller.globalRole !== 'NONE')
      managed.push(this.permissions.managedNetworks(caller));
    const rows = await this.prisma.networkMembership.findMany({
      where: {
        isCandidate: true,
        validUntil: null,
        user: { active: true },
        network: { OR: managed },
      },
      include: {
        network: { select: { name: true } },
        user: {
          select: { firstName: true, lastName: true, email: true, phone: true },
        },
      },
      orderBy: [{ validFrom: 'asc' }, { id: 'asc' }],
      take: PENDING_LIMIT,
    });
    return rows.map((r) => ({
      networkId: r.networkId,
      networkName: r.network.name,
      userId: r.userId,
      firstName: r.user.firstName,
      lastName: r.user.lastName,
      email: r.user.email,
      phone: r.user.phone,
      since: r.validFrom.toISOString(),
    }));
  }

  /** G2. A manager accepts (buyer) or refuses a pending candidacy. */
  async answer(
    caller: AuthUser,
    networkId: number,
    userId: number,
    accept: boolean,
  ): Promise<void> {
    await this.members.managed(caller, networkId);
    // Nobody validates their own candidacy: it would let a manager open the automatic validation to accomplices.
    if (userId === caller.id)
      throw coded(
        403,
        'You cannot answer your own candidacy',
        'Forbidden',
        'SELF_ACTION',
      );
    // A stopped account is not in the list (pending) and cannot be accepted either.
    if (
      !(await this.prisma.user.count({ where: { id: userId, active: true } }))
    )
      throw new NotFoundException('No pending candidacy');
    await this.change(
      caller.id,
      networkId,
      userId,
      accept ? { isCandidate: false, isBuyer: true } : { isCandidate: false },
      (c) => !!c?.isCandidate,
      'No pending candidacy',
    );
    this.notify(networkId, userId, accept);
  }

  /** Not awaited: a slow mail server must not hold the answer, and a failure must not turn it into a 500. */
  private notify(networkId: number, userId: number, accept: boolean): void {
    void this.tellAnswer(networkId, userId, accept).catch((error: unknown) =>
      this.logger.error(
        `C15 e-mail failed: ${error instanceof Error ? error.message : 'unknown error'}`,
      ),
    );
  }

  /** C15. The candidate learns the answer by e-mail. */
  private async tellAnswer(
    networkId: number,
    userId: number,
    accept: boolean,
  ): Promise<void> {
    const [user, network] = await Promise.all([
      this.prisma.user.findUnique({
        where: { id: userId },
        select: { email: true },
      }),
      this.prisma.network.findUnique({
        where: { id: networkId },
        select: { name: true },
      }),
    ]);
    if (!user || !network) return;
    await this.mail.send({
      to: user.email,
      subject: accept ? 'Candidature acceptée' : 'Candidature refusée',
      text: [
        // No first name: the account may be one made with another person's address (not verified).
        'Bonjour,',
        '',
        accept
          ? `Votre candidature au réseau « ${oneLine(network.name)} » est acceptée. Vous pouvez maintenant commander.`
          : `Votre candidature au réseau « ${oneLine(network.name)} » n'a pas été retenue.`,
        '',
        this.mail.link(`/network/${networkId}`),
      ].join('\n'),
    });
  }

  /** G3. Turns the automatic validation of the candidacies on or off. */
  async setValidation(
    caller: AuthUser,
    networkId: number,
    autoValidate: boolean,
  ): Promise<void> {
    await this.members.managed(caller, networkId);
    await this.write(() =>
      this.prisma.$transaction(async (tx) => {
        const { count } = await tx.network.updateMany({
          where: { id: networkId, NOT: { autoValidate } },
          data: { autoValidate },
        });
        // Nothing changed: no journal line.
        if (count)
          await tx.journalEntry.create({
            data: {
              action: 'NETWORK_UPDATED',
              authorId: caller.id,
              targetType: 'Network',
              targetId: networkId,
              details: { changed: ['autoValidate'] },
            },
          });
      }),
    );
  }

  /** Reads the membership, checks `allowed` on it (404 with `missing` otherwise) and writes the new roles. */
  private change(
    authorId: number,
    networkId: number,
    userId: number,
    dto: Parameters<MemberService['setRoles']>[4],
    allowed: (
      current: Awaited<ReturnType<CandidacyService['current']>>,
    ) => boolean,
    missing: string,
  ) {
    return this.write(() =>
      this.prisma.$transaction(async (tx) => {
        const current = await this.current(tx, networkId, userId);
        if (!allowed(current)) throw new NotFoundException(missing);
        await this.members.setRoles(
          tx,
          authorId,
          networkId,
          userId,
          dto,
          current,
        );
      }),
    );
  }

  private current(
    tx: Prisma.TransactionClient,
    networkId: number,
    userId: number,
  ) {
    return tx.networkMembership.findFirst({
      where: { networkId, userId, validUntil: null },
    });
  }

  /** The network if the caller may see it (a hidden one outside their perimeter is a 404). */
  private async visible(caller: AuthUser, id: number) {
    const network = await this.prisma.network.findFirst({
      where: { AND: [{ id }, this.permissions.networkScope(caller)] },
      select: { id: true, autoValidate: true },
    });
    if (!network) throw new NotFoundException('Network not found');
    return network;
  }

  private async write<T>(work: () => Promise<T>): Promise<T> {
    try {
      return await work();
    } catch (error) {
      throw membershipWriteError(error);
    }
  }
}
