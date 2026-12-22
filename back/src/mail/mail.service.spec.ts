import { ConfigService } from '@nestjs/config';
import { MailService } from './mail.service';

const settings: Record<string, unknown> = {
  SMTP_HOST: 'smtp.example.org',
  SMTP_PORT: 587,
  SMTP_SECURE: false,
  SMTP_FROM: 'Solalim <noreply@example.org>',
  MAIL_SUBJECT_PREFIX: '[Test]',
  APP_ORIGIN: 'https://solalim.example',
};
const make = (over: Record<string, unknown> = {}) =>
  new MailService({
    get: (k: string) => ({ ...settings, ...over })[k],
  } as unknown as ConfigService<never, true>);
const withTransport = (service: MailService, sendMail: jest.Mock) =>
  ((service as unknown as { transport: unknown }).transport = { sendMail });

describe('MailService', () => {
  const mail = { to: 'a@example.org', subject: 'Bonjour', text: 'Texte' };

  it('sends with the sender and the prefix, and says it worked', async () => {
    const service = make();
    const sendMail = jest.fn().mockResolvedValue({});
    withTransport(service, sendMail);
    expect(await service.send(mail)).toBe(true);
    expect(sendMail).toHaveBeenCalledWith({
      from: 'Solalim <noreply@example.org>',
      to: 'a@example.org',
      subject: '[Test] Bonjour',
      text: 'Texte',
    });
  });

  it('does not throw when the server refuses: it returns false', async () => {
    const service = make();
    withTransport(service, jest.fn().mockRejectedValue(new Error('down')));
    expect(await service.send(mail)).toBe(false);
  });

  it('sends nothing without SMTP_HOST', async () => {
    expect(await make({ SMTP_HOST: undefined }).send(mail)).toBe(false);
  });

  it('says whether it can send', () => {
    expect(make().enabled).toBe(true);
    expect(make({ SMTP_HOST: undefined }).enabled).toBe(false);
  });

  it('builds an absolute link', () => {
    expect(make().link('/network/2')).toBe('https://solalim.example/network/2');
  });
});
