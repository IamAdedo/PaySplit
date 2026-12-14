const API_URL = process.env.NEXT_PUBLIC_API_URL ?? '/api/v1';

export type AuthTokens = {
  accessToken: string;
  /** Legacy fields, never persisted by the web client. */
  refreshToken?: string;
  refreshTokenExpiresAt?: string;
  tokenType: 'Bearer';
  expiresInSeconds: number;
};

export type AuthUser = {
  id: string;
  email: string;
  firstName: string | null;
  lastName: string | null;
  phone: string | null;
  status: string;
  kycStatus: string;
  legalName: string | null;
};

export type PendingSignup = { email: string; firstName?: string };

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

function parseJsonSafe(text: string): unknown {
  if (!text) return undefined;
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return { message: text };
  }
}

export const STEP_UP_REQUIRED_EVENT = 'paysplit:step-up-required';

type StepUpWaiter = { resolve: () => void; reject: (error: Error) => void };
let stepUpWaiters: StepUpWaiter[] = [];

/** Called by the global step-up prompt once the user verifies or cancels. */
export function settleStepUp(verified: boolean): void {
  const waiters = stepUpWaiters;
  stepUpWaiters = [];
  for (const waiter of waiters) {
    if (verified) {
      waiter.resolve();
    } else {
      waiter.reject(new ApiError(403, 'step-up verification cancelled'));
    }
  }
}

/** Suspends a request until the app-level step-up prompt finishes. */
function waitForStepUp(): Promise<void> {
  if (typeof window === 'undefined') {
    return Promise.reject(new ApiError(403, 'step-up verification required'));
  }
  return new Promise<void>((resolve, reject) => {
    stepUpWaiters.push({ resolve, reject });
    if (stepUpWaiters.length === 1) {
      window.dispatchEvent(new Event(STEP_UP_REQUIRED_EVENT));
    }
  });
}

const TOKENS_KEY = 'paysplit.tokens';
/** Short-lived step-up proof, deliberately never persisted. */
let stepUpToken: string | null = null;

function isAuthPath(path: string): boolean {
  return path.startsWith('/auth/');
}

function legacyRefreshToken(): string | undefined {
  if (typeof window === 'undefined') {
    return undefined;
  }
  try {
    const raw = window.localStorage.getItem(TOKENS_KEY);
    if (!raw) {
      return undefined;
    }
    return (JSON.parse(raw) as { refreshToken?: string }).refreshToken;
  } catch {
    return undefined;
  }
}

let refreshPromise: Promise<boolean> | null = null;

/**
 * Silently renews the session from the HttpOnly refresh cookie. Single-flight:
 * the refresh token rotates, and two parallel refreshes would look like token
 * reuse and revoke the whole family.
 */
export function ensureSession(): Promise<boolean> {
  if (refreshPromise) {
    return refreshPromise;
  }
  refreshPromise = (async () => {
    try {
      // One-time migration for sessions created before the cookie existed.
      const legacy = legacyRefreshToken();
      const response = await fetch(`${API_URL}/auth/refresh`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(legacy ? { refreshToken: legacy } : {}),
      });
      if (typeof window !== 'undefined') {
        window.localStorage.removeItem(TOKENS_KEY);
      }
      if (!response.ok) {
        tokenStorage.clear();
        return false;
      }
      const payload = (await response.json()) as { data?: AuthTokens };
      if (!payload.data?.accessToken) {
        tokenStorage.clear();
        return false;
      }
      tokenStorage.set(payload.data);
      return true;
    } catch {
      return false;
    } finally {
      refreshPromise = null;
    }
  })();
  return refreshPromise;
}

async function request<T>(
  path: string,
  options: {
    method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
    body?: unknown;
    accessToken?: string;
    headers?: Record<string, string>;
  } = {},
): Promise<T> {
  for (let attempt = 0; ; attempt += 1) {
    const response = await fetch(`${API_URL}${path}`, {
      method: options.method ?? 'GET',
      credentials: 'include',
      headers: {
        ...(options.body === undefined ? {} : { 'content-type': 'application/json' }),
        ...(options.accessToken ? { authorization: `Bearer ${options.accessToken}` } : {}),
        ...(stepUpToken ? { 'x-step-up-token': stepUpToken } : {}),
        ...options.headers,
      },
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
    });

    const text = await response.text();
    const payload = parseJsonSafe(text);

    if (!response.ok) {
      const message = extractMessage(payload) ?? `Request failed with status ${response.status}`;
      // A sensitive action needs a fresh OTP: ask the global prompt, then retry
      // once with the step-up token it stores.
      if (response.status === 403 && attempt === 0 && /step-up/i.test(message)) {
        await waitForStepUp();
        continue;
      }
      // Expired access token: renew from the cookie and replay once.
      if (response.status === 401 && attempt === 0 && !isAuthPath(path)) {
        if (await ensureSession()) {
          continue;
        }
      }
      throw new ApiError(response.status, message);
    }
    return payload as T;
  }
}

async function requestText(path: string, options: { accessToken?: string } = {}): Promise<string> {
  for (let attempt = 0; ; attempt += 1) {
    const response = await fetch(`${API_URL}${path}`, {
      credentials: 'include',
      headers: options.accessToken ? { authorization: `Bearer ${options.accessToken}` } : {},
    });
    const text = await response.text();
    if (!response.ok) {
      if (response.status === 401 && attempt === 0 && (await ensureSession())) {
        continue;
      }
      throw new ApiError(
        response.status,
        extractMessage(parseJsonSafe(text)) ?? `Request failed with status ${response.status}`,
      );
    }
    return text;
  }
}

export const tokenStorage = {
  get(): AuthTokens | null {
    if (typeof window === 'undefined') {
      return null;
    }
    const raw = window.sessionStorage.getItem(TOKENS_KEY);
    if (!raw) {
      return null;
    }
    try {
      return JSON.parse(raw) as AuthTokens;
    } catch {
      return null;
    }
  },
  /** Persists only the short-lived access token; the refresh token is a cookie. */
  set(tokens: AuthTokens): void {
    if (typeof window === 'undefined') {
      return;
    }
    window.sessionStorage.setItem(
      TOKENS_KEY,
      JSON.stringify({
        accessToken: tokens.accessToken,
        tokenType: tokens.tokenType,
        expiresInSeconds: tokens.expiresInSeconds,
      }),
    );
  },
  clear(): void {
    if (typeof window === 'undefined') {
      return;
    }
    window.sessionStorage.removeItem(TOKENS_KEY);
    window.localStorage.removeItem(TOKENS_KEY);
    window.localStorage.removeItem('paysplit.stepUp');
    stepUpToken = null;
  },
  setStepUp(token: string): void {
    stepUpToken = token;
  },
  getStepUp(): string | null {
    return stepUpToken;
  },
  getSetupToken(): string | null {
    if (typeof window === 'undefined') {
      return null;
    }
    return window.sessionStorage.getItem('paysplit.setupToken');
  },
  setSetupToken(token: string): void {
    window.sessionStorage.setItem('paysplit.setupToken', token);
  },
  clearSetupToken(): void {
    window.sessionStorage.removeItem('paysplit.setupToken');
  },
  getPendingSignup(): PendingSignup | null {
    if (typeof window === 'undefined') {
      return null;
    }
    const raw = window.sessionStorage.getItem('paysplit.pendingSignup');
    if (!raw) return null;
    try {
      return JSON.parse(raw) as PendingSignup;
    } catch {
      return null;
    }
  },
  setPendingSignup(data: PendingSignup): void {
    window.sessionStorage.setItem('paysplit.pendingSignup', JSON.stringify(data));
  },
  clearPendingSignup(): void {
    window.sessionStorage.removeItem('paysplit.pendingSignup');
  },
};

export const api = {
  signup: (body: { firstName: string; lastName: string; email: string }) =>
    request<{ data: { userId: string; otpExpiresAt: string } }>('/auth/signup', {
      method: 'POST',
      body,
    }),
  resendOtp: (body: { email: string }) =>
    request<{ data: { expiresAt: string } }>('/auth/resend-otp', { method: 'POST', body }),
  verifyOtp: (body: { email: string; code: string }) =>
    request<{ data: { setupToken: string; expiresInSeconds: number } }>('/auth/verify-otp', {
      method: 'POST',
      body,
    }),
  setPassword: (setupToken: string, body: { password: string }) =>
    request<{ data: AuthResult }>('/auth/set-password', {
      method: 'POST',
      body,
      accessToken: setupToken,
    }),
  verifyEmailLink: (body: { token: string }) =>
    request<{ data: { setupToken: string; expiresInSeconds: number } }>('/auth/verify-email-link', {
      method: 'POST',
      body,
    }),
  login: (body: { email: string; password: string; remember?: boolean }) =>
    request<{ data: AuthResult }>('/auth/login', { method: 'POST', body }),
  forgotPassword: (body: { email: string }) =>
    request<{ data: { requested: boolean } }>('/auth/forgot-password', {
      method: 'POST',
      body,
    }),
  resetPassword: (body: { email: string; code: string; password: string }) =>
    request<void>('/auth/reset-password', { method: 'POST', body }),
  logout: () => request<void>('/auth/logout', { method: 'POST', body: {} }),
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
  verifyKyc: (accessToken: string, body: { identifierType: 'bvn' | 'nin'; identifier: string }) =>
    request<{ data: { reference: string; status: string; nextStep?: string } }>('/kyc/verify', {
      method: 'POST',
      body,
      accessToken,
    }),
  completeLiveness: (accessToken: string, body: { reference: string }) =>
    request<{ data: { kycStatus: string; status: string } }>('/kyc/liveness', {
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
  plan: (accessToken: string) => request<{ data: PlanDetail }>('/plan', { accessToken }),
  destinations: (accessToken: string) =>
    request<{ data: Destination[] }>('/destinations', { accessToken }),
  wallets: (accessToken: string) => request<{ data: WalletSummary[] }>('/wallets', { accessToken }),
  createWallet: (
    accessToken: string,
    body: { name: string; category: string; targetKobo?: number; description?: string },
  ) => request<{ data: WalletSummary }>('/wallets', { method: 'POST', body, accessToken }),
  wallet: (accessToken: string, id: string) =>
    request<{ data: WalletSummary }>(`/wallets/${id}`, { accessToken }),
  updateWallet: (
    accessToken: string,
    id: string,
    body: { name?: string; category?: string; targetKobo?: number; description?: string },
  ) =>
    request<{ data: WalletSummary }>(`/wallets/${id}`, {
      method: 'PATCH',
      body,
      accessToken,
    }),
  moveWalletFunds: (
    accessToken: string,
    id: string,
    body: { amountKobo: number },
    idempotencyKey: string = globalThis.crypto.randomUUID(),
  ) =>
    request<{ data: { id: string; reference: string; amountKobo: number; status: string } }>(
      `/wallets/${id}/move-to-salary`,
      {
        method: 'POST',
        body,
        accessToken,
        headers: { 'idempotency-key': idempotencyKey },
      },
    ),
  deleteWallet: (accessToken: string, id: string) =>
    request<void>(`/wallets/${id}`, { method: 'DELETE', accessToken }),
  beneficiaries: (accessToken: string) =>
    request<{ data: BeneficiarySummary[] }>('/beneficiaries', { accessToken }),
  createBeneficiary: (
    accessToken: string,
    body: {
      name: string;
      category: string;
      bankCode: string;
      accountNumber: string;
      narration?: string;
    },
  ) =>
    request<{ data: BeneficiarySummary }>('/beneficiaries', {
      method: 'POST',
      body,
      accessToken,
    }),
  beneficiary: (accessToken: string, id: string) =>
    request<{ data: BeneficiarySummary }>(`/beneficiaries/${id}`, { accessToken }),
  updateBeneficiary: (
    accessToken: string,
    id: string,
    body: {
      name?: string;
      category?: string;
      narration?: string | null;
      bankCode?: string;
      accountNumber?: string;
    },
  ) =>
    request<{ data: BeneficiarySummary }>(`/beneficiaries/${id}`, {
      method: 'PATCH',
      body,
      accessToken,
    }),
  deleteBeneficiary: (accessToken: string, id: string) =>
    request<void>(`/beneficiaries/${id}`, { method: 'DELETE', accessToken }),
  splitRules: (accessToken: string) =>
    request<{ data: SplitRuleSummary[] }>('/split-rules', { accessToken }),
  createSplitRule: (accessToken: string, body: SplitRuleCreate) =>
    request<{ data: SplitRuleSummary }>('/split-rules', { method: 'POST', body, accessToken }),
  updateSplitRule: (
    accessToken: string,
    id: string,
    body: { name?: string; kind?: 'fixed' | 'percent'; value?: number; priority?: number },
  ) =>
    request<{ data: SplitRuleSummary }>(`/split-rules/${id}`, {
      method: 'PATCH',
      body,
      accessToken,
    }),
  activateSplitRule: (accessToken: string, id: string) =>
    request<{ data: SplitRuleSummary }>(`/split-rules/${id}/activate`, {
      method: 'POST',
      accessToken,
    }),
  pauseSplitRule: (accessToken: string, id: string) =>
    request<{ data: SplitRuleSummary }>(`/split-rules/${id}/pause`, {
      method: 'POST',
      accessToken,
    }),
  deleteSplitRule: (accessToken: string, id: string) =>
    request<void>(`/split-rules/${id}`, { method: 'DELETE', accessToken }),
  salaryAccount: (accessToken: string) =>
    request<{ data: SalaryAccountSummary }>('/salary-account', { accessToken }),
  provisionSalaryAccount: (accessToken: string) =>
    request<{ data: SalaryAccountSummary }>('/salary-account/provision', {
      method: 'POST',
      accessToken,
    }),
  transactions: (
    accessToken: string,
    query: { limit?: number; type?: string; from?: string; to?: string; cursor?: string } = {},
  ) => {
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries(query)) {
      if (value !== undefined) params.set(key, String(value));
    }
    const suffix = params.toString() ? `?${params.toString()}` : '';
    return request<{ data: { items: TransactionSummary[]; nextCursor: string | null } }>(
      `/transactions${suffix}`,
      { accessToken },
    );
  },
  transaction: (accessToken: string, id: string) =>
    request<{ data: TransactionSummary }>(`/transactions/${id}`, { accessToken }),
  transactionReceipt: (accessToken: string, id: string) =>
    requestText(`/transactions/${id}/receipt`, { accessToken }),
  settings: (accessToken: string) =>
    request<{ data: SettingsSummary }>('/settings', { accessToken }),
  updateSettings: (accessToken: string, body: SettingsUpdate) =>
    request<{ data: { phone: string; expectedSalaryDay: number | null } }>('/settings', {
      method: 'PATCH',
      body,
      accessToken,
    }),
  exportTransactionsCsv: (
    accessToken: string,
    range: { type?: string; from?: string; to?: string } = {},
  ) => {
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries(range)) {
      if (value !== undefined) params.set(key, value);
    }
    const suffix = params.toString() ? `?${params.toString()}` : '';
    return requestText(`/transactions/export.csv${suffix}`, { accessToken });
  },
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
  cycles: (accessToken: string) => request<{ data: CycleSummary[] }>('/cycles', { accessToken }),
  cycle: (accessToken: string, id: string) =>
    request<{ data: CycleDetail }>(`/cycles/${id}`, { accessToken }),
  runNow: (accessToken: string, incomeKobo?: number) =>
    request<{ data: { cycleId: string; created: boolean } }>('/cycles/run-now', {
      method: 'POST',
      body: { incomeKobo },
      accessToken,
    }),
  skipCycle: (accessToken: string) =>
    request<{ data: { id: string; status: string } }>('/cycles/skip', {
      method: 'POST',
      accessToken,
    }),
  cancelCycle: (accessToken: string, id: string) =>
    request<{ data: { id: string; status: string } }>(`/cycles/${id}/cancel`, {
      method: 'POST',
      accessToken,
    }),
  exportCsv: (accessToken: string, range: { from?: string; to?: string } = {}) => {
    const query = new URLSearchParams();
    if (range.from) query.set('from', range.from);
    if (range.to) query.set('to', range.to);
    const suffix = query.toString() ? `?${query.toString()}` : '';
    return requestText(`/ledger/export.csv${suffix}`, { accessToken });
  },
  requestStepUp: (accessToken: string) =>
    request<{ data: { expiresAt: string } }>('/auth/step-up/request', {
      method: 'POST',
      accessToken,
    }),
  verifyStepUp: (accessToken: string, body: { code: string }) =>
    request<{ data: { stepUpToken: string; expiresInSeconds: number } }>('/auth/step-up/verify', {
      method: 'POST',
      body,
      accessToken,
    }),
  adminLogin: (body: { email: string; password: string; totp: string }) =>
    request<{ data: { accessToken: string; role: string; expiresInSeconds: number } }>(
      '/admin/auth/login',
      { method: 'POST', body },
    ),
  adminUsers: (adminToken: string) =>
    request<{ data: AdminUserRow[] }>('/admin/users', { accessToken: adminToken }),
  adminCycles: (adminToken: string, status?: string) =>
    request<{ data: AdminCycle[] }>(
      `/admin/cycles${status ? `?status=${encodeURIComponent(status)}` : ''}`,
      { accessToken: adminToken },
    ),
  adminPayouts: (adminToken: string, status?: string) =>
    request<{ data: AdminPayout[] }>(
      `/admin/payouts${status ? `?status=${encodeURIComponent(status)}` : ''}`,
      { accessToken: adminToken },
    ),
  adminRetryPayout: (adminToken: string, id: string) =>
    request<{ data: { id: string; status: string; reference: string } }>(
      `/admin/payouts/${id}/retry`,
      { method: 'POST', accessToken: adminToken },
    ),
  adminReconciliation: (adminToken: string) =>
    request<{ data: ReconciliationEntry[] }>('/admin/reconciliation', {
      accessToken: adminToken,
    }),
  adminResolveReconciliation: (adminToken: string, id: string) =>
    request<{ data: { id: string; resolvedAuditId: string } }>(
      `/admin/reconciliation/${id}/resolve`,
      { method: 'POST', accessToken: adminToken },
    ),
  adminResumeCycle: (adminToken: string, id: string) =>
    request<{ data: { id: string; status: string } }>(`/admin/cycles/${id}/resume`, {
      method: 'POST',
      accessToken: adminToken,
    }),
  adminKillSwitch: (adminToken: string) =>
    request<{ data: { enabled: boolean } }>('/admin/kill-switch', { accessToken: adminToken }),
  adminSetKillSwitch: (adminToken: string, enabled: boolean) =>
    request<{ data: { enabled: boolean; pausedCycles: number } }>('/admin/kill-switch', {
      method: 'POST',
      body: { enabled },
      accessToken: adminToken,
    }),
  adminSalaryPayins: (adminToken: string) =>
    request<{ data: AdminSalaryPayin[] }>('/admin/salary-payins', { accessToken: adminToken }),
  adminInitiateSalaryPayin: (adminToken: string, body: { userId: string; amountKobo: number }) =>
    request<{ data: { id: string; reference: string; status: string } }>('/admin/salary-payins', {
      method: 'POST',
      body,
      accessToken: adminToken,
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

export type WalletSummary = {
  id: string;
  name: string;
  category: string;
  targetKobo: number | null;
  description: string | null;
  balanceKobo: number;
  targetProgressBps: number | null;
  createdAt: string;
};

export type TransactionSummary = {
  id: string;
  type: string;
  reference: string | null;
  amountKobo: number;
  status: string;
  description: string;
  destinationName: string | null;
  createdAt: string;
};

export type BeneficiarySummary = {
  id: string;
  name: string;
  category: string;
  bankCode: string;
  accountName: string;
  maskedAccountNumber: string;
  narration: string | null;
  createdAt: string;
};

export type SplitRuleSummary = {
  id: string;
  name: string;
  destinationType: 'wallet' | 'beneficiary';
  destinationId: string;
  destinationName: string;
  kind: string;
  value: number;
  priority: number;
  status: string;
  createdAt: string;
};

/** POST /split-rules. `value` is kobo for fixed rules and basis points for percent rules. */
export type SplitRuleCreate = {
  name: string;
  destinationType: 'wallet' | 'beneficiary';
  destinationId: string;
  kind: 'fixed' | 'percent';
  value: number;
  priority: number;
};

export type SalaryAccountSummary = {
  id: string;
  accountName: string;
  accountNumber: string;
  bankName: string;
  status: string;
};

export type PlanRulePayload = {
  destinationId: string;
  kind: 'percent' | 'fixed';
  value: number;
  priority: number;
  onShortfall: 'reduce' | 'skip';
};

export type PlanDetail = {
  id: string;
  version: number;
  status: string;
  paydayDay: number;
  windowDays: number;
  expectedKobo: number;
  keepMinimumKobo: number;
  cancelWindowMinutes: number;
  rules: Array<{
    id: string;
    destinationId: string;
    kind: string;
    value: number;
    priority: number;
    onShortfall: string;
  }>;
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

export type CycleSummary = {
  id: string;
  period: string;
  status: string;
  incomeKobo: number;
  totalDebitKobo: number;
  executeAt: string | null;
  completedAt: string | null;
  createdAt: string;
};

export type CycleDetail = {
  id: string;
  period: string;
  status: string;
  incomeKobo: number;
  totalDebitKobo: number;
  executeAt: string | null;
  completedAt: string | null;
  lines: Array<{
    id: string;
    ruleId: string;
    destinationId: string;
    desiredKobo: number;
    payoutKobo: number;
    feeKobo: number;
    status: string;
  }>;
  debits: Array<{ id: string; reference: string; amountKobo: number; status: string }>;
  payouts: Array<{ id: string; reference: string; amountKobo: number; status: string }>;
};
export type SettingsSummary = {
  profile: {
    id: string;
    email: string;
    phone: string | null;
    legalName: string | null;
    kycStatus: string;
  };
  expectedSalaryDay: number | null;
  notifications: Record<string, boolean>;
  salaryAccount: { status: string; accountName: string | null; bankName: string | null } | null;
};

export type SettingsUpdate = {
  phone?: string;
  expectedSalaryDay?: number;
  notifications?: { email?: boolean; inApp?: boolean };
};
export type AdminSalaryPayin = {
  id: string;
  userId: string;
  reference: string;
  amountKobo: number;
  status: string;
  executionId: string | null;
  createdAt: string;
};

export type AdminUserRow = {
  id: string;
  email: string;
  phone: string;
  status: string;
  kycStatus: string;
  createdAt: string;
};

export type AdminCycle = {
  id: string;
  userId: string;
  userEmail: string;
  period: string;
  status: string;
  incomeKobo: number;
  totalDebitKobo: number;
  executeAt: string | null;
  completedAt: string | null;
  createdAt: string;
  payouts: string[];
};

export type AdminPayout = {
  id: string;
  cycleId: string;
  destinationId: string;
  reference: string;
  amountKobo: number;
  feeKobo: number;
  status: string;
  providerRef: string | null;
  firstAttemptAt: string | null;
  attempts: number;
  createdAt: string;
};

export type ReconciliationEntry = {
  id: string;
  action: string;
  entity: string;
  entityId: string | null;
  after: unknown;
  createdAt: string;
};

export const adminTokenStorage = {
  get(): string | null {
    if (typeof window === 'undefined') {
      return null;
    }
    return window.localStorage.getItem('paysplit.admin');
  },
  set(token: string): void {
    window.localStorage.setItem('paysplit.admin', token);
  },
  clear(): void {
    window.localStorage.removeItem('paysplit.admin');
  },
};
