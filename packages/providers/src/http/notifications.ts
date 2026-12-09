import type { EmailProvider, SmsProvider } from '../interfaces';
import type { DeliveryResult } from '../types';

type FetchLike = typeof fetch;
type JsonRecord = Record<string, unknown>;

export type HttpNotificationProviderOptions = {
  baseUrl: string;
  fetchImpl?: FetchLike;
};

function asRecord(value: unknown): JsonRecord {
  return typeof value === 'object' && value !== null ? (value as JsonRecord) : {};
}

async function postJson(
  fetchImpl: FetchLike,
  url: string,
  payload: JsonRecord,
): Promise<JsonRecord> {
  const response = await fetchImpl(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!response.ok) {
    throw new Error(`Notification provider request failed with status ${response.status}`);
  }
  return (await response.json()) as JsonRecord;
}

/** `SmsProvider` over HTTP (Termii-shaped; fake provider in fake mode). */
export class HttpSmsProvider implements SmsProvider {
  private readonly baseUrl: string;
  private readonly fetchImpl: FetchLike;

  constructor(options: HttpNotificationProviderOptions) {
    this.baseUrl = options.baseUrl.replace(/\/+$/, '');
    this.fetchImpl = options.fetchImpl ?? fetch;
  }

  async send(input: { to: string; message: string }): Promise<DeliveryResult> {
    const body = await postJson(this.fetchImpl, `${this.baseUrl}/sms/send`, {
      to: input.to,
      message: input.message,
    });
    return { providerRef: String(asRecord(body.data).message_id ?? ''), status: 'sent' };
  }
}

/** `EmailProvider` over HTTP (fake-provider-shaped; Gmail SMTP is used in real mode). */
export class HttpEmailProvider implements EmailProvider {
  private readonly baseUrl: string;
  private readonly fetchImpl: FetchLike;

  constructor(options: HttpNotificationProviderOptions) {
    this.baseUrl = options.baseUrl.replace(/\/+$/, '');
    this.fetchImpl = options.fetchImpl ?? fetch;
  }

  async send(input: {
    to: string;
    subject: string;
    html: string;
    text?: string;
  }): Promise<DeliveryResult> {
    const body = await postJson(this.fetchImpl, `${this.baseUrl}/email/send`, {
      to: input.to,
      subject: input.subject,
      html: input.html,
      text: input.text,
    });
    return { providerRef: String(asRecord(body.data).message_id ?? ''), status: 'sent' };
  }
}
