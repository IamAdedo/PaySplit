const API_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000/v1';

export type AuthTokens = {
  accessToken: string;
  refreshToken: string;
  tokenType: 'Bearer';
  expiresInSeconds: number;
};

export type AuthUser = {
  id: string;
  email: string;
  phone: string;
  status: string;
  kycStatus: string;
  legalName: string | null;
};

export type AuthResult = { user: AuthUser; tokens: AuthTokens };

export class ApiError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

function extractMessage(payload: unknown): string | undefined {
  if (typeof payload !== 'object' || payload === null) {
    return undefined;
  }
  const record = payload as Record<string, unknown>;
  if (typeof record.message === 'string') {
    return record.message;
  }
  if (Array.isArray(record.message)) {
    return record.message.join(', ');
  }
  const error = record.error;
  if (typeof error === 'object' && error !== null) {
    const nested = error as Record<string, unknown>;
    if (typeof nested.message === 'string') {
      return nested.message;
    }
    if (Array.isArray(nested.details)) {
      return nested.details
        .map((detail) =>
          typeof detail === 'object' && detail !== null && 'message' in detail
            ? String((detail as { message: unknown }).message)
            : String(detail),
        )
        .join(', ');
    }
  }
  return undefined;
}

async function request<T>(
  path: string,
  options: {
    method?: 'GET' | 'POST' | 'PUT' | 'DELETE';
    body?: unknown;
    accessToken?: string;
  } = {},
): Promise<T> {
  const response = await fetch(`${API_URL}${path}`, {
    method: options.method ?? 'GET',
    headers: {
      ...(options.body === undefined ? {} : { 'content-type': 'application/json' }),
      ...(options.accessToken ? { authorization: `Bearer ${options.accessToken}` } : {}),
    },
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
  });

  const text = await response.text();
  const payload: unknown = text ? JSON.parse(text) : undefined;

  if (!response.ok) {
    throw new ApiError(
      response.status,
      extractMessage(payload) ?? `Request failed with status ${response.status}`,
    );
  }
  return payload as T;
}

export const tokenStorage = {
  get(): AuthTokens | null {
    if (typeof window === 'undefined') {
      return null;
    }
    const raw = window.localStorage.getItem('paysplit.tokens');
    return raw ? (JSON.parse(raw) as AuthTokens) : null;
  },
  set(tokens: AuthTokens): void {
    window.localStorage.setItem('paysplit.tokens', JSON.stringify(tokens));
  },
  clear(): void {
    window.localStorage.removeItem('paysplit.tokens');
  },
};

export const api = {
  signup: (body: { email: string; phone: string; password: string }) =>
    request<{ data: { userId: string; otpExpiresAt: string } }>('/auth/signup', {
      method: 'POST',
      body,
    }),
  verifyOtp: (body: { email: string; code: string }) =>
    request<{ data: AuthResult }>('/auth/verify-otp', { method: 'POST', body }),
  login: (body: { email: string; password: string }) =>
    request<{ data: AuthResult }>('/auth/login', { method: 'POST', body }),
  me: (accessToken: string) => request<{ data: AuthUser }>('/me', { accessToken }),
  banks: () => request<{ data: Array<{ code: string; name: string }> }>('/banks'),
  createBankLink: (accessToken: string, body: { bankCode: string; accountNumber: string }) =>
    request<{ data: { id: string; accountName: string; requiresConfirmation: boolean } }>(
      '/bank-links',
      { method: 'POST', body, accessToken },
    ),
  confirmBankLink: (accessToken: string, id: string) =>
    request<{ data: { id: string; status: string; accountName: string } }>(
      `/bank-links/${id}/confirm`,
      { method: 'POST', accessToken },
    ),
  verifyKyc: (accessToken: string, body: { bvn: string; nin: string }) =>
    request<{ data: { kycStatus: string; legalName: string | null } }>('/kyc/verify', {
      method: 'POST',
      body,
      accessToken,
    }),
  createMandate: (
    accessToken: string,
    body: { address: { line1: string; city: string; state: string; country: string } },
  ) =>
    request<{ data: { mandateId: string; reference: string; authorizationUrl: string } }>(
      '/mandates',
      { method: 'POST', body, accessToken },
    ),
  currentMandate: (accessToken: string) =>
    request<{ data: { id: string; status: string; canDebit: boolean } }>('/mandates/current', {
      accessToken,
    }),
  plan: (accessToken: string) =>
    request<{ data: { id: string; version: number; status: string } }>('/plan', { accessToken }),
  destinations: (accessToken: string) =>
    request<{ data: Destination[] }>('/destinations', { accessToken }),
  createDestination: (
    accessToken: string,
    body: { kind: 'person' | 'savings'; label: string; bankCode: string; accountNumber: string },
  ) =>
    request<{ data: { id: string; accountName: string; requiresConfirmation: boolean } }>(
      '/destinations',
      { method: 'POST', body, accessToken },
    ),
  confirmDestination: (accessToken: string, id: string) =>
    request<{ data: Destination }>(`/destinations/${id}/confirm`, { method: 'POST', accessToken }),
  deleteDestination: (accessToken: string, id: string) =>
    request<void>(`/destinations/${id}`, { method: 'DELETE', accessToken }),
  preview: (
    accessToken: string,
    body: { incomeKobo: number; keepMinimumKobo?: number; rules?: PlanRulePayload[] },
  ) =>
    request<{ data: AllocationPreview }>('/plan/preview', {
      method: 'POST',
      body,
      accessToken,
    }),
  savePlan: (accessToken: string, body: PlanPayload) =>
    request<{ data: { id: string; version: number; status: string } }>('/plan', {
      method: 'PUT',
      body,
      accessToken,
    }),
  activatePlan: (accessToken: string) =>
    request<{ data: { id: string; status: string } }>('/plan/activate', {
      method: 'POST',
      accessToken,
    }),
};

export type Destination = {
  id: string;
  kind: string;
  label: string;
  bankCode: string;
  accountName: string;
  confirmedAt: string | null;
};

export type PlanRulePayload = {
  destinationId: string;
  kind: 'percent' | 'fixed';
  value: number;
  priority: number;
  onShortfall: 'reduce' | 'skip';
};

export type PlanPayload = {
  paydayDay: number;
  windowDays: number;
  expectedKobo: number;
  keepMinimumKobo: number;
  cancelWindowMinutes: number;
  rules: PlanRulePayload[];
};

export type AllocationPreview = {
  lines: Array<{
    ruleId: string;
    destinationId: string;
    desiredKobo: number;
    payoutKobo: number;
    feeKobo: number;
    status: string;
  }>;
  totalPayoutKobo: number;
  totalFeesKobo: number;
  totalDebitKobo: number;
  remainderKobo: number;
};
