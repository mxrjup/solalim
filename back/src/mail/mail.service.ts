import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createTransport, type Transporter } from 'nodemailer';
import type { Env } from '../config/env';

export interface Mail {
  to: string;
  subject: string;
  text: string;
}

/**
 * Sends e-mails by SMTP (ADR 0009). It never throws: an e-mail that fails must not undo the action that asked for it.
 * Without SMTP_HOST nothing is sent (development, tests, a recette without a mail server).
 */
@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);
  private readonly transport: Transporter | null;
  private readonly from?: string;
  private readonly prefix: string;
  private readonly origin: string;

  constructor(config: ConfigService<Env, true>) {
    const host = config.get('SMTP_HOST', { infer: true });
    this.from = config.get('SMTP_FROM', { infer: true });
    this.prefix = config.get('MAIL_SUBJECT_PREFIX', { infer: true });
    this.origin = config.get('APP_ORIGIN', { infer: true });
    const user = config.get('SMTP_USER', { infer: true });
    const secure = config.get('SMTP_SECURE', { infer: true });
    this.transport = host
      ? createTransport({
          host,
          port: config.get('SMTP_PORT', { infer: true }),
          secure,
          // In production a server that hides STARTTLS (or an attacker who strips it) is refused, not served in clear text.
          requireTLS:
            !secure &&
            String(config.get('NODE_ENV', { infer: true })) === 'production',
          auth: user
            ? { user, pass: config.get('SMTP_PASSWORD', { infer: true }) }
            : undefined,
          // A slow server must not hold a request for minutes.
          connectionTimeout: 10_000,
          greetingTimeout: 10_000,
          socketTimeout: 20_000,
        })
      : null;
  }

  /** False without SMTP_HOST: nothing leaves (ADR 0009, point 3). */
  get enabled(): boolean {
    return this.transport !== null;
  }

  /** Absolute address of a page of the app, for a link in an e-mail. */
  link(path: string): string {
    return `${this.origin}${path}`;
  }

  /** True when the server accepted the e-mail. Logs the failure (without the text) and returns false otherwise. */
  async send({ to, subject, text }: Mail): Promise<boolean> {
    if (!this.transport) {
      // Never the subject: it may carry names or amounts (ADR 0009).
      this.logger.warn('E-mail not sent (no SMTP server set)');
      return false;
    }
    try {
      await this.transport.sendMail({
        from: this.from,
        to,
        subject: `${this.prefix} ${subject}`,
        text,
      });
      return true;
    } catch (error) {
      this.logger.error(
        `E-mail failed: ${error instanceof Error ? error.message : 'unknown error'}`,
      );
      return false;
    }
  }
}
