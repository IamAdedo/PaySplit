import type { Transporter } from 'nodemailer';
import { describe, expect, it } from 'vitest';

import { SmtpEmailProvider } from './email';

describe('SmtpEmailProvider', () => {
  it('sends mail through the injected transport', async () => {
    const sent: unknown[] = [];
    const transport = {
      sendMail: async (options: unknown) => {
        sent.push(options);
        return { messageId: 'msg-1' };
      },
    } as unknown as Transporter;

    const provider = new SmtpEmailProvider({ from: 'no-reply@paysplit.test', transport });
    const result = await provider.send({
      to: 'user@example.test',
      subject: 'Hello',
      html: '<p>Hello</p>',
      text: 'Hello',
    });

    expect(result).toEqual({ providerRef: 'msg-1', status: 'sent' });
    expect(sent[0]).toEqual({
      from: 'no-reply@paysplit.test',
      to: 'user@example.test',
      subject: 'Hello',
      html: '<p>Hello</p>',
      text: 'Hello',
      headers: { 'Auto-Submitted': 'auto-generated', 'X-Auto-Response-Suppress': 'All' },
    });
  });

  it('adds Reply-To when configured', async () => {
    const sent: Array<Record<string, unknown>> = [];
    const transport = {
      sendMail: async (options: Record<string, unknown>) => {
        sent.push(options);
        return { messageId: 'm' };
      },
    } as unknown as Transporter;
    const provider = new SmtpEmailProvider({ from: 'a@b.test', replyTo: 'help@b.test', transport });
    await provider.send({ to: 'c@d.test', subject: 's', html: 'h' });
    expect(sent[0]!.replyTo).toBe('help@b.test');
  });

  it('tolerates a missing message id', async () => {
    const transport = {
      sendMail: async () => ({}),
    } as unknown as Transporter;
    const provider = new SmtpEmailProvider({ from: 'a@b.test', transport });
    expect((await provider.send({ to: 'c@d.test', subject: 's', html: 'h' })).providerRef).toBe('');
  });

  it('constructs a default SMTP transport when none is injected', () => {
    expect(
      () =>
        new SmtpEmailProvider({
          from: 'a@b.test',
          user: 'user@gmail.com',
          pass: 'app-password',
        }),
    ).not.toThrow();
    expect(() => new SmtpEmailProvider({ from: 'a@b.test' })).not.toThrow();
  });
});
