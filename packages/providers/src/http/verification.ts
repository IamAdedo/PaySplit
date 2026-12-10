import type { LivenessCapableVerificationProvider } from '../ports';
import type {
  KycStartInput,
  KycStartResult,
  KycStatusResult,
  RawProviderEvent,
  VerificationStatus,
} from '../ports';
import { normalizeVerificationStatus, ProviderError } from '../ports';

type FetchLike = typeof fetch;
type JsonRecord = Record<string, unknown>;

export type HttpVerificationProviderOptions = {
  baseUrl: string;
  fetchImpl?: FetchLike;
};

function asRecord(value: unknown): JsonRecord {
  return typeof value === 'object' && value !== null ? (value as JsonRecord) : {};
}

/**
 * Nigeria verification adapter over the HTTP contract (fake provider in tests,
 * a Dojah/Smile ID sandbox in real mode). Maps provider responses into the one
 * normalized verification status set.
 */
export class HttpVerificationProvider implements LivenessCapableVerificationProvider {
  private readonly baseUrl: string;
  private readonly fetchImpl: FetchLike;

  constructor(options: HttpVerificationProviderOptions) {
    this.baseUrl = options.baseUrl.replace(/\/+$/, '');
    this.fetchImpl = options.fetchImpl ?? fetch;
  }

  async startKyc(input: KycStartInput): Promise<KycStartResult> {
    const body =
      input.identifierType === 'bvn'
        ? await this.post('/kyc/bvn', { bvn: input.identifier })
        : await this.post('/kyc/nin', { nin: input.identifier });
    return {
      reference: String(body.reference ?? ''),
      status: body.verified === true ? 'approved' : 'rejected',
      ...(typeof body.legal_name === 'string' ? { legalName: body.legal_name } : {}),
    };
  }

  async startLiveness(input: { reference: string }): Promise<{ status: VerificationStatus }> {
    const body = await this.post('/kyc/liveness', { reference: input.reference });
    const data = asRecord(body.data ?? body);
    return { status: normalizeVerificationStatus(String(data.status ?? 'pending')) };
  }

  async getStatus(reference: string): Promise<KycStatusResult> {
    const body = await this.get(`/kyc/status/${encodeURIComponent(reference)}`);
    const data = asRecord(body.data ?? body);
    const result: KycStatusResult = {
      reference,
      status: normalizeVerificationStatus(String(data.status ?? 'pending')),
    };
    if (typeof data.legal_name === 'string') {
      result.legalName = data.legal_name;
    }
    return result;
  }

  /**
   * Parses a verification webhook. Signature verification is the adapter's
   * job for the concrete vendor; the HTTP contract here carries no signature.
   */
  async handleWebhook(event: RawProviderEvent): Promise<KycStatusResult> {
    let payload: { reference?: string; status?: string };
    try {
      payload = JSON.parse(event.rawBody.toString()) as { reference?: string; status?: string };
    } catch {
      throw new ProviderError('invalid webhook payload');
    }
    if (!payload.reference) {
      throw new ProviderError('webhook has no reference');
    }
    return {
      reference: payload.reference,
      status: normalizeVerificationStatus(payload.status ?? 'pending'),
    };
  }

  private async get(path: string): Promise<JsonRecord> {
    const response = await this.fetchImpl(`${this.baseUrl}${path}`);
    if (!response.ok) {
      throw new ProviderError(`verification provider request failed with ${response.status}`);
    }
    return (await response.json()) as JsonRecord;
  }

  private async post(path: string, payload: JsonRecord): Promise<JsonRecord> {
    const response = await this.fetchImpl(`${this.baseUrl}${path}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!response.ok) {
      throw new ProviderError(`verification provider request failed with ${response.status}`);
    }
    return (await response.json()) as JsonRecord;
  }
}
