import { createHash } from 'node:crypto';

import { BadRequestException, Inject, Injectable, UnauthorizedException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { verifyMonoWebhook, verifyPaystackWebhook } from '@paysplit/providers';

import { PrismaService } from '../../prisma.service';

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
    const secret = process.env.PAYSTACK_WEBHOOK_SIGNING_SECRET ?? 'dev-paystack-webhook-secret';
    const valid = verifyPaystackWebhook({
      rawBody: input.rawBody,
      secret,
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
   * Verifies and stores a Mono webhook. The secret header authenticates the
   * call but the body is only a "data refreshed" trigger (amounts untrusted).
   */
  async handleMono(input: {
    rawBody?: Buffer;
    secret?: string;
    payload?: unknown;
  }): Promise<WebhookReceipt> {
    const secret = process.env.MONO_WEBHOOK_SECRET ?? 'dev-mono-webhook-secret';
    if (!verifyMonoWebhook({ header: input.secret, secret })) {
      throw new UnauthorizedException('invalid webhook secret');
    }

    const payload = this.parse(input.rawBody, input.payload);
    const rawBody = input.rawBody ?? Buffer.from(JSON.stringify(payload));
    return this.store('mono', this.eventType(payload), payload, rawBody);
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
  ): Promise<WebhookReceipt> {
    // Providers do not guarantee a per-delivery event id, so the exact raw
    // bytes are the deduplication identity: a retried webhook is byte-equal.
    const eventId = createHash('sha256').update(rawBody).digest('hex');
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
