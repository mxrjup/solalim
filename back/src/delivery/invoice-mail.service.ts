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
import { money } from './summary-pdf';

const SUBJECT = 'Récapitulatif de votre commande « {{commande}} »';
const BODY = `Bonjour {{prenom}},

Voici le récapitulatif de votre commande « {{commande}} » :

{{achats}}

Total : {{total}}

Merci !`;

const decimal = (text: string) => String(Number(text)).replace('.', ',');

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

  /** The default text and the buyers with a purchase. A manager only. */
  async preview(
    user: AuthUser,
    deliveryId: number,
  ): Promise<InvoiceMailPreviewDto> {
    const { summary } = await this.read(user, deliveryId);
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
   * e-mails: they leave one after the other afterwards. 409 unless the delivery is frozen (state D).
   */
  async send(
    user: AuthUser,
    deliveryId: number,
    dto: InvoiceMailRequestDto,
  ): Promise<{ recipients: number }> {
    const { name, summary, state } = await this.read(user, deliveryId);
    if (state !== 'FROZEN')
      throw coded(
        409,
        'The delivery must be frozen',
        'Conflict',
        'WRONG_STATE',
      );
    const buyers = this.buyers(summary);
    const chosen = dto.userIds
      ? buyers.filter((b) => dto.userIds!.includes(b.userId))
      : buyers;
    if (
      !chosen.length ||
      (dto.userIds && chosen.length < new Set(dto.userIds).size)
    )
      throw new BadRequestException([
        'userIds must be buyers with a purchase in this delivery',
      ]);
    const users = await this.prisma.user.findMany({
      where: { id: { in: chosen.map((b) => b.userId) }, active: true },
      select: { id: true, email: true },
    });
    const emails = new Map(users.map((u) => [u.id, u.email]));
    const names = new Map(summary.products.map((p) => [p.productId, p]));
    const mails = chosen.flatMap((b) => {
      const to = emails.get(b.userId);
      if (!to) return [];
      const values: Record<string, string> = {
        prenom: oneLine(b.firstName),
        nom: oneLine(b.lastName),
        commande: oneLine(name),
        total: money(b.amountCents),
        achats: b.lines
          .map((l) => {
            const p = names.get(l.productId);
            return `- ${oneLine(p?.name ?? '?')} : ${decimal(l.quantity)} ${oneLine(p?.unit ?? '')} (${money(l.amountCents)})`;
          })
          .join('\n'),
      };
      const fill = (text: string) =>
        text.replace(
          /\{\{(\w+)\}\}/g,
          (all, key: string) => values[key] ?? all,
        );
      return [{ to, subject: fill(dto.subject), text: fill(dto.body) }];
    });
    await this.prisma.journalEntry.create({
      data: {
        action: 'INVOICE_MAIL_SENT',
        authorId: user.id,
        targetType: 'Delivery',
        targetId: deliveryId,
        details: { recipients: mails.length },
      },
    });
    void this.sendAll(mails);
    return { recipients: mails.length };
  }

  private async sendAll(
    mails: { to: string; subject: string; text: string }[],
  ): Promise<void> {
    let failed = 0;
    for (const mail of mails) if (!(await this.mail.send(mail))) failed++;
    this.logger.log(`G16: ${mails.length - failed} sent, ${failed} not sent`);
  }

  private buyers(summary: PurchaseSummaryDto) {
    return summary.buyers.filter((b) => b.lines.length > 0);
  }

  /** A manager reads everything (a producer or a regulator: 403). */
  private async read(user: AuthUser, deliveryId: number) {
    const { row, ctx } = await this.deliveries.visible(user, deliveryId);
    if (!ctx.manager) throw coded(403, 'Forbidden', 'Forbidden', 'FORBIDDEN');
    const { name, summary } = await this.purchases.summaryExport(
      user,
      deliveryId,
      {},
    );
    return { name, summary, state: row.state };
  }
}
