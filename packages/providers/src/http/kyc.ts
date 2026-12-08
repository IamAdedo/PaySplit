import type { KycProvider } from '../interfaces';
import type { KycResult, NameMatchResult } from '../types';

type FetchLike = typeof fetch;

export type HttpKycProviderOptions = {
  baseUrl: string;
  fetchImpl?: FetchLike;
};

type JsonRecord = Record<string, unknown>;

/**
 * `KycProvider` over HTTP. Pointed at `apps/fake-provider` in fake mode; a
 * Dojah/Smile ID adapter implements the same interface with real credentials.
 */
export class HttpKycProvider implements KycProvider {
  private readonly baseUrl: string;
  private readonly fetchImpl: FetchLike;

  constructor(options: HttpKycProviderOptions) {
    this.baseUrl = options.baseUrl.replace(/\/+$/, '');
    this.fetchImpl = options.fetchImpl ?? fetch;
  }

  async verifyBvn(input: { bvn: string }): Promise<KycResult> {
    const data = await this.post('/kyc/bvn', { bvn: input.bvn });
    return {
      verified: data.verified === true,
      legalName: typeof data.legal_name === 'string' ? data.legal_name : null,
      reference: String(data.reference ?? ''),
    };
  }

  async verifyNin(input: { nin: string }): Promise<KycResult> {
    const data = await this.post('/kyc/nin', { nin: input.nin });
    return {
      verified: data.verified === true,
      legalName: typeof data.legal_name === 'string' ? data.legal_name : null,
      reference: String(data.reference ?? ''),
    };
  }

  async matchName(input: {
    firstName: string;
    lastName: string;
    bvn: string;
  }): Promise<NameMatchResult> {
    const data = await this.post('/kyc/match-name', {
      first_name: input.firstName,
      last_name: input.lastName,
      bvn: input.bvn,
    });
    return {
      matched: data.matched === true,
      score: typeof data.score === 'number' ? data.score : 0,
    };
  }

  private async post(path: string, payload: JsonRecord): Promise<JsonRecord> {
    const response = await this.fetchImpl(`${this.baseUrl}${path}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!response.ok) {
      throw new Error(`KYC provider request failed with status ${response.status}`);
    }
    return (await response.json()) as JsonRecord;
  }
}
