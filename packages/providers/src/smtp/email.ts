import { createTransport } from 'nodemailer';
import type { Transporter } from 'nodemailer';

import type { EmailProvider } from '../interfaces';
import type { DeliveryResult } from '../types';

export type SmtpEmailProviderOptions = {
  from: string;
  replyTo?: string;
  transport?: Transporter;
  host?: string;
  port?: number;
  secure?: boolean;
  user?: string;
  pass?: string;
};

/**
 * `EmailProvider` over SMTP (Gmail SMTP in production). The transport can be
 * injected for tests; otherwise a standard SMTP transport is created.
 */
export class SmtpEmailProvider implements EmailProvider {
  private readonly transport: Transporter;
  private readonly from: string;
  private readonly replyTo: string | undefined;

  constructor(options: SmtpEmailProviderOptions) {
    this.from = options.from;
    this.replyTo = options.replyTo;
    this.transport =
      options.transport ??
      createTransport({
        host: options.host ?? 'smtp.gmail.com',
        port: options.port ?? 465,
        secure: options.secure ?? true,
        ...(options.user && options.pass
          ? { auth: { user: options.user, pass: options.pass } }
          : {}),
      });
  }

  async send(input: {
    to: string;
    subject: string;
    html: string;
    text?: string;
  }): Promise<DeliveryResult> {
    const info = await this.transport.sendMail({
      from: this.from,
      to: input.to,
      subject: input.subject,
      html: input.html,
      text: input.text,
      ...(this.replyTo ? { replyTo: this.replyTo } : {}),
      // Marks the message as machine-generated so auto-responders stay quiet.
      headers: { 'Auto-Submitted': 'auto-generated', 'X-Auto-Response-Suppress': 'All' },
    });
    return { providerRef: String(info.messageId ?? ''), status: 'sent' };
  }
}
