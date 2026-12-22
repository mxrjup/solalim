import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import type { AuthUser } from '../auth/auth.types';
import { coded } from '../common/coded-error';
import { oneLine } from '../common/one-line';
import { MailService } from '../mail/mail.service';
import { PrismaService } from '../prisma/prisma.service';
import { DeliveryService } from './delivery.service';
import type {
  InvoiceMailPreviewDto,
  InvoiceMailRequestDto,
} from './dto/invoice-mail.dto';
import type { PurchaseSummaryDto } from './dto/summary.dto';
import { PurchaseService } from './purchase.service';
import { decimal, money } from './money';

const SUBJECT = 'Récapitulatif de votre commande « {{commande}} »';
const BODY = `Bonjour {{prenom}},

Voici le récapitulatif de votre commande « {{commande}} » :

{{achats}}

Total : {{total}}

Merci !`;

/** One e-mail a delivery per hour at most, 1000 buyers at most, 20 000 characters at most for one e-mail. */
const MIN_GAP_MS = 60 * 60 * 1000;
const MAX_RECIPIENTS = 1000;
const MAX_TEXT = 20_000;

type Buyer = PurchaseSummaryDto['buyers'][number];

/** E-mail of the purchases to the buyers of a frozen delivery (P26, inventory G16; ADR 0009). */
@Injectable()
export class InvoiceMailService {
  private readonly logger = new Logger(InvoiceMailService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly deliveries: DeliveryService,
    private readonly purchases: PurchaseService,
    private readonly mail: MailService,
  ) {}

  /** The default text and the buyers with a purchase. A manager only, in any state. */
  async preview(
    user: AuthUser,
    deliveryId: number,
  ): Promise<InvoiceMailPreviewDto> {
    await this.assertManager(user, deliveryId);
    const { summary } = await this.purchases.summaryExport(
      user,
      deliveryId,
      {},
    );
    return {
      subject: SUBJECT,
      body: BODY,
      recipients: this.buyers(summary).map((b) => ({
        userId: b.userId,
        firstName: b.firstName,
        lastName: b.lastName,
        amountCents: b.amountCents,
      })),
    };
  }

  /**
   * Writes to the chosen buyers (all by default), one e-mail each. The answer comes at once with the number of
   * e-mails: they leave one after the other afterwards. 409 unless the delivery is frozen (state D), 429 within an
   * hour of the last send for this delivery. A line at the end says who wrote the text: it never passes for the
   * platform itself.
   */
  async send(
    user: AuthUser,
    deliveryId: number,
    dto: InvoiceMailRequestDto,
  ): Promise<{ recipients: number }> {
    const state = await this.assertManager(user, deliveryId);
    if (state !== 'FROZEN')
      throw coded(
        409,
        'The delivery must be frozen',
        'Conflict',
        'WRONG_STATE',
      );
    const gap = new Date(Date.now() - MIN_GAP_MS);
    if (
      await this.prisma.journalEntry.count({
        where: {
          action: 'INVOICE_MAIL_QUEUED',
          targetType: 'Delivery',
          targetId: deliveryId,
          createdAt: { gte: gap },
        },
      })
    )
      throw coded(429, 'Too Many Requests', 'Too Many Requests', 'TOO_SOON');
    const { name, summary } = await this.purchases.summaryExport(
      user,
      deliveryId,
      {},
    );
    const buyers = this.buyers(summary);
    const wanted = dto.userIds && new Set(dto.userIds);
    const chosen = wanted ? buyers.filter((b) => wanted.has(b.userId)) : buyers;
    if (
      !chosen.length ||
      chosen.length > MAX_RECIPIENTS ||
      (wanted && chosen.length < wanted.size)
    )
      throw new BadRequestException([
        `userIds must be 1 to ${MAX_RECIPIENTS} buyers with a purchase in this delivery`,
      ]);
    const users = await this.prisma.user.findMany({
      where: { id: { in: chosen.map((b) => b.userId) }, active: true },
      select: { id: true, email: true },
    });
    const emails = new Map(users.map((u) => [u.id, u.email]));
    const reachable = chosen.filter((b) => emails.has(b.userId));
    if (!reachable.length)
      throw new BadRequestException(['No chosen buyer has an active account']);
    const products = new Map(summary.products.map((p) => [p.productId, p]));
    const signature = `\n\n--\nTexte écrit par ${oneLine(`${user.firstName} ${user.lastName}`)}, gestionnaire du réseau, et envoyé par Solalim.`;
    // Built one by one when it leaves: a long list of long e-mails is never held in memory at once.
    const build = (b: Buyer) => {
      const values: Record<string, string> = {
        prenom: oneLine(b.firstName),
        nom: oneLine(b.lastName),
        commande: oneLine(name),
        total: money(b.amountCents),
        achats: b.lines
          .map((l) => {
            const p = products.get(l.productId);
            return `- ${oneLine(p?.name ?? '?')} : ${decimal(l.quantity)} ${oneLine(p?.unit ?? '')} (${money(l.amountCents)})`;
          })
          .join('\n'),
      };
      // Only the fields of the list: `{{constructor}}` stays as typed.
      const fill = (text: string) =>
        text.replace(/\{\{(\w+)\}\}/g, (all, key: string) =>
          Object.hasOwn(values, key) ? values[key] : all,
        );
      return {
        to: emails.get(b.userId)!,
        subject: oneLine(fill(dto.subject)),
        text: fill(dto.body) + signature,
      };
    };
    // Written before the sending: it says "queued", not "sent". The count only, never a name or an address.
    await this.prisma.journalEntry.create({
      data: {
        action: 'INVOICE_MAIL_QUEUED',
        authorId: user.id,
        targetType: 'Delivery',
        targetId: deliveryId,
        details: { recipients: reachable.length },
      },
    });
    void this.sendAll(reachable, build).catch((error: unknown) =>
      this.logger.error(
        `G16 failed: ${error instanceof Error ? error.message : 'unknown error'}`,
      ),
    );
    return { recipients: reachable.length };
  }

  private async sendAll(
    buyers: Buyer[],
    build: (buyer: Buyer) => { to: string; subject: string; text: string },
  ): Promise<void> {
    let failed = 0;
    for (const buyer of buyers) {
      const mail = build(buyer);
      if (mail.text.length > MAX_TEXT || !(await this.mail.send(mail)))
        failed++;
    }
    this.logger.log(`G16: ${buyers.length - failed} sent, ${failed} not sent`);
  }

  private buyers(summary: PurchaseSummaryDto) {
    return summary.buyers.filter((b) => b.lines.length > 0);
  }

  /** A manager only (a producer or a regulator: 403). Gives the state of the delivery. */
  private async assertManager(user: AuthUser, deliveryId: number) {
    const { row, ctx } = await this.deliveries.visible(user, deliveryId);
    if (!ctx.manager) throw coded(403, 'Forbidden', 'Forbidden', 'FORBIDDEN');
    return row.state;
  }
}
