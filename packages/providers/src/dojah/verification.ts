import { randomUUID } from 'node:crypto';

import type {
  KycStartInput,
  KycStartResult,
  KycStatusResult,
  LivenessCapableVerificationProvider,
  RawProviderEvent,
  VerificationStatus,
} from '../ports';
import { ProviderError } from '../ports';
import { verifyDojahWebhook } from '../webhooks';

type FetchLike = typeof fetch;
type JsonRecord = Record<string, unknown>;

export const DOJAH_SANDBOX_URL = 'https://sandbox.dojah.io';
export const DOJAH_PRODUCTION_URL = 'https://api.dojah.io';

export type DojahVerificationProviderOptions = {
  baseUrl: string;
  appId: string;
  secretKey?: string;
  webhookSecret?: string;
  fetchImpl?: FetchLike;
  generateReference?: () => string;
};

function asRecord(value: unknown): JsonRecord {
  return typeof value === 'object' && value !== null ? (value as JsonRecord) : {};
}

function titleCase(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(
      /(^|[\s'-])([a-z])/g,
      (_m, lead: string, letter: string) => lead + letter.toUpperCase(),
    );
}

function legalNameOf(entity: JsonRecord): string | undefined {
  const parts = [entity.first_name, entity.middle_name, entity.last_name]
    .filter((part): part is string => typeof part === 'string' && part.trim().length > 0)
    .map(titleCase);
  return parts.length > 0 ? parts.join(' ') : undefined;
}

function headerValue(headers: RawProviderEvent['headers'], name: string): string | undefined {
  return headers[name] ?? headers[name.toLowerCase()];
}

function stepPassed(value: unknown): boolean | undefined {
  const status = asRecord(value).status;
  if (status === true) return true;
  if (status === false) return false;
  if (typeof status === 'string') {
    const normalized = status.trim().toLowerCase();
    if (['success', 'successful', 'passed', 'approved', 'verified', 'true'].includes(normalized)) {
      return true;
    }
    if (['failed', 'fail', 'rejected', 'declined', 'false'].includes(normalized)) {
      return false;
    }
  }
  return undefined;
}

/**
 * Dojah adapter (Nigeria): BVN/NIN lookup over the Dojah REST API, and
 * liveness/ID-widget results delivered by signed webhook. Raw identifiers go
 * only to Dojah and are never placed in errors or logs.
 */
export class DojahVerificationProvider implements LivenessCapableVerificationProvider {
  private readonly baseUrl: string;
  private readonly fetchImpl: FetchLike;
  private readonly generateReference: () => string;

  constructor(private readonly options: DojahVerificationProviderOptions) {
    this.baseUrl = options.baseUrl.replace(/\/+$/, '');
    this.fetchImpl = options.fetchImpl ?? fetch;
    this.generateReference = options.generateReference ?? (() => `dojah_${randomUUID()}`);
  }

  async startKyc(input: KycStartInput): Promise<KycStartResult> {
    const path =
      input.identifierType === 'bvn'
        ? `/api/v1/kyc/bvn/full?bvn=${encodeURIComponent(input.identifier)}`
        : `/api/v1/kyc/nin?nin=${encodeURIComponent(input.identifier)}`;
    const reference = this.generateReference();

    let response: Response;
    try {
      response = await this.fetchImpl(`${this.baseUrl}${path}`, {
        method: 'GET',
        headers: { Authorization: this.options.secretKey ?? '', AppId: this.options.appId },
      });
    } catch {
      throw new ProviderError('identity provider unreachable');
    }

    if ([400, 404, 422].includes(response.status)) {
      return { reference, status: 'rejected' };
    }
    if (!response.ok) {
      throw new ProviderError(`identity provider request failed with ${response.status}`);
    }

    let body: JsonRecord;
    try {
      body = asRecord(await response.json());
    } catch {
      throw new ProviderError('identity provider returned an unreadable response');
    }
    const entity = asRecord(body.entity);
    if (Object.keys(entity).length === 0) {
      return { reference, status: 'rejected' };
    }
    const legalName = legalNameOf(entity);
    return { reference, status: 'approved', ...(legalName ? { legalName } : {}) };
  }

  /** Liveness is completed in the Dojah widget; the result arrives by webhook. */
  async startLiveness(_input: { reference: string }): Promise<{ status: VerificationStatus }> {
    return { status: 'pending' };
  }

  async getStatus(reference: string): Promise<KycStatusResult> {
    return { reference, status: 'pending' };
  }

  async handleWebhook(event: RawProviderEvent): Promise<KycStatusResult> {
    const valid = verifyDojahWebhook({
      rawBody: event.rawBody,
      signature: headerValue(event.headers, 'x-dojah-signature'),
      signatureV2: headerValue(event.headers, 'x-dojah-signature-v2'),
      webhookSecret: this.options.webhookSecret,
      secretKey: this.options.secretKey,
    });
    if (!valid) {
      throw new ProviderError('invalid webhook signature');
    }

    let payload: JsonRecord;
    try {
      payload = asRecord(JSON.parse(event.rawBody.toString()));
    } catch {
      throw new ProviderError('invalid webhook payload');
    }
    const metadataReference = asRecord(payload.metadata).reference;
    const reference =
      typeof metadataReference === 'string' && metadataReference
        ? metadataReference
        : typeof payload.reference_id === 'string'
          ? payload.reference_id
          : '';
    if (!reference) {
      throw new ProviderError('webhook has no reference');
    }
    return { reference, status: this.statusOf(payload) };
  }

  private statusOf(payload: JsonRecord): VerificationStatus {
    const run = String(payload.verification_status ?? '')
      .trim()
      .toLowerCase();
    if (['failed', 'declined', 'rejected'].includes(run)) {
      return 'rejected';
    }
    if (run !== 'completed') {
      return 'pending';
    }
    // Completed means the run finished, not that it passed: check each step.
    const steps = Object.values(asRecord(payload.data))
      .map(stepPassed)
      .filter((passed): passed is boolean => passed !== undefined);
    if (steps.length === 0) {
      return 'in_review';
    }
    return steps.every(Boolean) ? 'approved' : 'rejected';
  }
}
