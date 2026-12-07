import { paystackLegacySignature, paystackTimestampedSignature } from '@paysplit/providers';

import { state } from './state';
import type { WebhookEntry } from './state';

export class WebhookTargetMissingError extends Error {
  constructor() {
    super('webhook target is not configured');
    this.name = 'WebhookTargetMissingError';
  }
}

async function deliver(
  event: string,
  payload: unknown,
  signature: string | null,
  extraHeaders: Record<string, string>,
): Promise<WebhookEntry> {
  const target = state.webhookTarget;
  if (!target) {
    throw new WebhookTargetMissingError();
  }

  const body = JSON.stringify(payload);
  let responseStatus: number | null = null;
  try {
    const response = await fetch(target.url, {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...extraHeaders },
      body,
    });
    responseStatus = response.status;
  } catch {
    responseStatus = null;
  }

  const entry: WebhookEntry = {
    event,
    payload,
    signature,
    target: target.url,
    deliveredAt: new Date().toISOString(),
    responseStatus,
  };
  state.webhooks.push(entry);
  return entry;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Sends a Paystack-shaped webhook signed with both the timestamped
 * `Paystack-Signature` and the legacy `X-Paystack-Signature` headers.
 */
export async function dispatchPaystackWebhook(
  event: string,
  data: Record<string, unknown>,
  options: { delayMs?: number } = {},
): Promise<WebhookEntry> {
  const target = state.webhookTarget;
  if (!target) {
    throw new WebhookTargetMissingError();
  }
  if (options.delayMs && options.delayMs > 0) {
    await sleep(options.delayMs);
  }

  const payload = { event, data };
  const body = JSON.stringify(payload);
  const timestamp = Math.floor(Date.now() / 1000);
  const signature = paystackTimestampedSignature(body, target.paystackSecret, timestamp);

  return deliver(event, payload, signature, {
    'paystack-signature': signature,
    'x-paystack-signature': paystackLegacySignature(body, target.paystackSecret),
  });
}

/**
 * Sends a Mono-shaped webhook: a shared-secret header and no body signature
 * (the receiver must only treat it as a fetch trigger).
 */
export async function dispatchMonoWebhook(
  event: string,
  data: Record<string, unknown>,
): Promise<WebhookEntry> {
  const target = state.webhookTarget;
  if (!target) {
    throw new WebhookTargetMissingError();
  }
  const payload = { event, data };
  return deliver(event, payload, null, { 'mono-webhook-secret': target.monoSecret });
}
