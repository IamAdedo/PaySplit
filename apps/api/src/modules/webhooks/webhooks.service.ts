import { createHash } from 'node:crypto';

import {
  BadRequestException,
  Inject,
  Injectable,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { verifyDojahWebhook, verifyMonoWebhook, verifyPaystackWebhook } from '@paysplit/providers';

import { PrismaService } from '../../prisma.service';

/** Same decision rules as `DojahVerificationProvider.handleWebhook`. */
function dojahOutcome(
  payload: Record<string, unknown>,
): 'approved' | 'rejected' | 'in_review' | 'pending' {
  const run = String(payload.verification_status ?? '')
    .trim()
    .toLowerCase();
  if (['failed', 'declined', 'rejected'].includes(run)) return 'rejected';
  if (run !== 'completed') return 'pending';
  const data = typeof payload.data === 'object' && payload.data !== null ? payload.data : {};
  const steps = Object.values(data as Record<string, unknown>)
    .map((step) => (step as { status?: unknown } | null)?.status)
    .filter((status): status is boolean => typeof status === 'boolean');
  if (steps.length === 0) return 'in_review';
  return steps.every(Boolean) ? 'approved' : 'rejected';
}

function isProduction(): boolean {
  return process.env.VERCEL_ENV === 'production' || process.env.NODE_ENV === 'production';
}

export type WebhookReceipt = { received: true; duplicate: boolean };

@Injectable()
export class WebhooksService {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  /**
   * Verifies and stores a Paystack webhook. Processing is asynchronous
   * (worker, T2.7); duplicates are acknowledged without reprocessing.
   */
  async handlePaystack(input: {
    rawBody?: Buffer;
    signature?: string;
    legacySignature?: string;
  }): Promise<WebhookReceipt> {
    if (!input.rawBody) {
      throw new BadRequestException('raw body is required');
    }
    const secret = this.secret('PAYSTACK_WEBHOOK_SIGNING_SECRET', 'dev-paystack-webhook-secret');
    // The deprecated X-Paystack-Signature is keyed with the account secret key.
    // Outside production it falls back to the signing secret (fake provider).
    const legacySecret = process.env.PAYSTACK_SECRET_KEY ?? (isProduction() ? undefined : secret);
    const valid = verifyPaystackWebhook({
      rawBody: input.rawBody,
      secret,
      ...(legacySecret ? { legacySecret } : {}),
      signature: input.signature,
      legacySignature: input.legacySignature,
    });
    if (!valid) {
      throw new UnauthorizedException('invalid webhook signature');
    }

    const payload = this.parse(input.rawBody);
    return this.store('paystack', this.eventType(payload), payload, input.rawBody);
  }

  /**
   * Verifies and stores a Dojah webhook (ID / liveness widget result), then
   * finalizes the matching verification. The stored event is marked processed
   * only after the result is applied: if applying fails, the provider's retry
   * is not treated as a finished duplicate and the KYC result is not lost.
   */
  async handleDojah(input: {
    rawBody?: Buffer;
    signature?: string;
    signatureV2?: string;
  }): Promise<WebhookReceipt> {
    if (!input.rawBody) {
      throw new BadRequestException('raw body is required');
    }
    const webhookSecret = this.secret('DOJAH_WEBHOOK_SECRET', 'dev-dojah-webhook-secret');
    const valid = verifyDojahWebhook({
      rawBody: input.rawBody,
      signature: input.signature,
      signatureV2: input.signatureV2,
      webhookSecret,
      secretKey: process.env.DOJAH_SECRET_KEY,
    });
    if (!valid) {
      throw new UnauthorizedException('invalid webhook signature');
    }

    const payload = this.parse(input.rawBody);
    const reference = this.dojahReference(payload);
    // Deduplicate on the provider's reference, not on the raw bytes: a retry
    // may serialize the same result differently but is the same event.
    const eventId = reference
      ? `${this.eventType(payload)}:${reference}`
      : createHash('sha256').update(input.rawBody).digest('hex');
    const receipt = await this.store(
      'dojah',
      this.eventType(payload),
      payload,
      input.rawBody,
      eventId,
    );

    // Apply even on a duplicate: an earlier delivery may have stored the event
    // and crashed before applying it.
    await this.applyDojahResult(payload);
    await this.prisma.providerEvent.updateMany({
      where: { provider: 'dojah', eventId, processedAt: null },
      data: { processedAt: new Date() },
    });
    return receipt;
  }

  private dojahReference(payload: Record<string, unknown>): string | undefined {
    const metadata = payload.metadata as { reference?: unknown } | undefined;
    if (typeof metadata?.reference === 'string' && metadata.reference) {
      return metadata.reference;
    }
    return typeof payload.reference_id === 'string' ? payload.reference_id : undefined;
  }

  private async applyDojahResult(payload: Record<string, unknown>): Promise<void> {
    const reference = this.dojahReference(payload);
    if (!reference) {
      return;
    }
    const verification = await this.prisma.verification.findFirst({ where: { reference } });
    if (!verification) {
      return;
    }
    const outcome = dojahOutcome(payload);
    if (outcome === 'pending') {
      return;
    }
    const approved = outcome === 'approved';
    await this.prisma.$transaction(async (tx) => {
      // Conditional update: a concurrent delivery can apply the result once.
      const updated = await tx.verification.updateMany({
        where: { id: verification.id, status: 'in_review' },
        data: {
          status: outcome === 'in_review' ? 'in_review' : approved ? 'approved' : 'rejected',
          livenessStatus: outcome,
        },
      });
      if (updated.count !== 1) {
        return;
      }
      await tx.user.update({
        where: { id: verification.userId },
        data: {
          kycStatus: approved ? 'verified' : outcome === 'in_review' ? 'in_review' : 'failed',
        },
      });
    });
  }

  /**
   * Verifies and stores a Mono webhook. The secret header authenticates the
   * call but the body is only a "data refreshed" trigger (amounts untrusted).
   */
  async handleMono(input: {
    rawBody?: Buffer;
    secret?: string;
    payload?: unknown;
  }): Promise<WebhookReceipt> {
    const secret = this.secret('MONO_WEBHOOK_SECRET', 'dev-mono-webhook-secret');
    if (!verifyMonoWebhook({ header: input.secret, secret })) {
      throw new UnauthorizedException('invalid webhook secret');
    }

    const payload = this.parse(input.rawBody, input.payload);
    const rawBody = input.rawBody ?? Buffer.from(JSON.stringify(payload));
    return this.store('mono', this.eventType(payload), payload, rawBody);
  }

  /**
   * Reads a webhook secret. A missing secret is only tolerated outside
   * production (dev default); in production it fails closed so a public
   * default can never authenticate a forged webhook.
   */
  private secret(name: string, devDefault: string): string {
    const value = process.env[name];
    if (value) {
      return value;
    }
    if (isProduction()) {
      throw new ServiceUnavailableException(`${name} is not configured`);
    }
    return devDefault;
  }

  private eventType(payload: Record<string, unknown>): string {
    return typeof payload.event === 'string' ? payload.event : 'unknown';
  }

  private parse(rawBody?: Buffer, parsedBody?: unknown): Record<string, unknown> {
    if (parsedBody !== undefined && typeof parsedBody === 'object' && parsedBody !== null) {
      return parsedBody as Record<string, unknown>;
    }
    if (!rawBody) {
      throw new BadRequestException('request body is required');
    }
    try {
      const parsed: unknown = JSON.parse(rawBody.toString('utf8'));
      return typeof parsed === 'object' && parsed !== null
        ? (parsed as Record<string, unknown>)
        : {};
    } catch {
      throw new BadRequestException('invalid JSON payload');
    }
  }

  private async store(
    provider: string,
    eventType: string,
    payload: Record<string, unknown>,
    rawBody: Buffer,
    eventId = createHash('sha256').update(rawBody).digest('hex'),
  ): Promise<WebhookReceipt> {
    // Providers do not always guarantee a per-delivery event id; when they do
    // (Dojah's reference) the caller passes it in. Otherwise the exact raw
    // bytes are the deduplication identity: a retried webhook is byte-equal.
    try {
      await this.prisma.providerEvent.create({
        data: {
          provider,
          eventId,
          eventType,
          payload: payload as Prisma.InputJsonValue,
          signatureValid: true,
        },
      });
      return { received: true, duplicate: false };
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        return { received: true, duplicate: true };
      }
      throw error;
    }
  }
}
