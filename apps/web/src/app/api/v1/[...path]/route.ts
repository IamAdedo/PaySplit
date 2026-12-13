import type { NextRequest } from 'next/server';
import { NextResponse } from 'next/server';

type DemoUser = {
  id: string;
  email: string;
  password: string;
  firstName: string | null;
  lastName: string | null;
  phone: string | null;
  status: string;
  kycStatus: string;
  legalName: string | null;
  expectedSalaryDay: number | null;
  notifications: Record<string, boolean>;
};

type WalletRow = {
  id: string;
  userId: string;
  name: string;
  category: string;
  targetKobo: number | null;
  description: string | null;
  balanceKobo: number;
  createdAt: string;
};

type BeneficiaryRow = {
  id: string;
  userId: string;
  name: string;
  category: string;
  bankCode: string;
  accountName: string;
  maskedAccountNumber: string;
  narration: string | null;
  createdAt: string;
};

type SplitRuleRow = {
  id: string;
  userId: string;
  name: string;
  destinationType: 'wallet' | 'beneficiary';
  destinationId: string;
  destinationName: string;
  kind: 'fixed' | 'percent';
  value: number;
  priority: number;
  status: 'active' | 'paused';
  createdAt: string;
};

type TransactionRow = {
  id: string;
  userId: string;
  type: string;
  reference: string | null;
  amountKobo: number;
  status: string;
  description: string;
  destinationName: string | null;
  createdAt: string;
};

type CycleRow = {
  id: string;
  userId: string;
  period: string;
  status: string;
  incomeKobo: number;
  totalDebitKobo: number;
  executeAt: string | null;
  completedAt: string | null;
  createdAt: string;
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

const BANKS = [
  { code: '058', name: 'Guaranty Trust Bank' },
  { code: '044', name: 'Access Bank' },
  { code: '011', name: 'First Bank of Nigeria' },
  { code: '033', name: 'United Bank for Africa' },
  { code: '057', name: 'Zenith Bank' },
];

const createInitialState = () => {
  const now = new Date();
  const daysAgo = (d: number) => new Date(now.getTime() - d * 86_400_000).toISOString();
  const demoUserId = '00000000-0000-7000-8000-000000000001';

  const users = new Map<string, DemoUser>([
    [
      demoUserId,
      {
        id: demoUserId,
        email: 'demo@paysplit.test',
        password: 'Demo-password-123',
        firstName: 'Sola',
        lastName: 'Adeyemi',
        phone: '+2348012340000',
        status: 'active',
        kycStatus: 'verified',
        legalName: 'SALARIED SOLA',
        expectedSalaryDay: 25,
        notifications: { email: true, inApp: true },
      },
    ],
  ]);

  const tokens = new Map<string, string>([['demo-access-token', demoUserId]]);
  const setupTokens = new Map<string, string>();
  const pendingSignups = new Map<string, { firstName: string; lastName: string; email: string }>();

  const wallets: WalletRow[] = [
    {
      id: 'w-emergency',
      userId: demoUserId,
      name: 'Emergency Fund',
      category: 'Emergency',
      targetKobo: 150_000_000,
      description: '6-month safety buffer',
      balanceKobo: 60_000_000,
      createdAt: daysAgo(60),
    },
    {
      id: 'w-rent',
      userId: demoUserId,
      name: 'Rent Vault',
      category: 'Housing',
      targetKobo: 120_000_000,
      description: 'Annual apartment rent',
      balanceKobo: 45_000_000,
      createdAt: daysAgo(45),
    },
  ];

  const beneficiaries: BeneficiaryRow[] = [
    {
      id: 'b-mother',
      userId: demoUserId,
      name: 'Mother',
      category: 'Family',
      bankCode: '058',
      accountName: 'DEMO MOTHER',
      maskedAccountNumber: '****1111',
      narration: 'Monthly family support',
      createdAt: daysAgo(60),
    },
    {
      id: 'b-brother',
      userId: demoUserId,
      name: 'Brother',
      category: 'Family',
      bankCode: '058',
      accountName: 'DEMO BROTHER',
      maskedAccountNumber: '****2222',
      narration: 'Tuition contribution',
      createdAt: daysAgo(50),
    },
  ];

  const splitRules: SplitRuleRow[] = [
    {
      id: 'r-1',
      userId: demoUserId,
      name: 'Emergency Reserve',
      destinationType: 'wallet',
      destinationId: 'w-emergency',
      destinationName: 'Emergency Fund',
      kind: 'fixed',
      value: 15_000_000,
      priority: 1,
      status: 'active',
      createdAt: daysAgo(55),
    },
    {
      id: 'r-2',
      userId: demoUserId,
      name: 'Rent Savings',
      destinationType: 'wallet',
      destinationId: 'w-rent',
      destinationName: 'Rent Vault',
      kind: 'percent',
      value: 2000,
      priority: 2,
      status: 'active',
      createdAt: daysAgo(55),
    },
    {
      id: 'r-3',
      userId: demoUserId,
      name: 'Mother Allowance',
      destinationType: 'beneficiary',
      destinationId: 'b-mother',
      destinationName: 'Mother',
      kind: 'fixed',
      value: 10_000_000,
      priority: 3,
      status: 'active',
      createdAt: daysAgo(55),
    },
  ];

  const transactions: TransactionRow[] = [
    {
      id: 'tx-1',
      userId: demoUserId,
      type: 'salary_received',
      reference: 'SAL-2026-11',
      amountKobo: 60_000_000,
      status: 'success',
      description: 'Monthly salary deposit',
      destinationName: 'Salary Account',
      createdAt: daysAgo(12),
    },
    {
      id: 'tx-2',
      userId: demoUserId,
      type: 'wallet_allocation',
      reference: 'WAL-2026-11-1',
      amountKobo: 15_000_000,
      status: 'success',
      description: 'Auto-split to Emergency Fund',
      destinationName: 'Emergency Fund',
      createdAt: daysAgo(12),
    },
    {
      id: 'tx-3',
      userId: demoUserId,
      type: 'wallet_allocation',
      reference: 'WAL-2026-11-2',
      amountKobo: 12_000_000,
      status: 'success',
      description: 'Auto-split to Rent Vault',
      destinationName: 'Rent Vault',
      createdAt: daysAgo(12),
    },
    {
      id: 'tx-4',
      userId: demoUserId,
      type: 'beneficiary_transfer',
      reference: 'BEN-2026-11-1',
      amountKobo: 10_000_000,
      status: 'success',
      description: 'Transfer to Mother',
      destinationName: 'Mother',
      createdAt: daysAgo(12),
    },
  ];

  const cycles: CycleRow[] = [
    {
      id: 'cyc-1',
      userId: demoUserId,
      period: daysAgo(12).slice(0, 10),
      status: 'completed',
      incomeKobo: 60_000_000,
      totalDebitKobo: 37_000_000,
      executeAt: daysAgo(12),
      completedAt: daysAgo(12),
      createdAt: daysAgo(12),
      lines: [
        {
          id: 'cl-1',
          ruleId: 'r-1',
          destinationId: 'w-emergency',
          desiredKobo: 15_000_000,
          payoutKobo: 15_000_000,
          feeKobo: 0,
          status: 'paid',
        },
        {
          id: 'cl-2',
          ruleId: 'r-2',
          destinationId: 'w-rent',
          desiredKobo: 12_000_000,
          payoutKobo: 12_000_000,
          feeKobo: 0,
          status: 'paid',
        },
        {
          id: 'cl-3',
          ruleId: 'r-3',
          destinationId: 'b-mother',
          desiredKobo: 10_000_000,
          payoutKobo: 10_000_000,
          feeKobo: 5_000,
          status: 'paid',
        },
      ],
      debits: [
        { id: 'deb-1', reference: 'DEB-2026-11', amountKobo: 37_000_000, status: 'success' },
      ],
      payouts: [
        { id: 'pay-1', reference: 'PAY-2026-11-1', amountKobo: 10_000_000, status: 'success' },
      ],
    },
  ];

  const salaryAccounts = new Map<
    string,
    { id: string; accountName: string; accountNumber: string; bankName: string; status: string }
  >([
    [
      demoUserId,
      {
        id: 'sa-demo',
        accountName: 'SALARIED SOLA',
        accountNumber: '0123456789',
        bankName: 'Wema Bank',
        status: 'active',
      },
    ],
  ]);

  const destinations = new Map<
    string,
    Array<{
      id: string;
      kind: string;
      label: string;
      bankCode: string;
      accountName: string;
      confirmedAt: string | null;
    }>
  >();

  const adminPayins: Array<{
    id: string;
    userId: string;
    reference: string;
    amountKobo: number;
    status: string;
    executionId: string | null;
    createdAt: string;
  }> = [];

  const stateObj = {
    users,
    tokens,
    setupTokens,
    pendingSignups,
    wallets,
    beneficiaries,
    splitRules,
    transactions,
    cycles,
    salaryAccounts,
    destinations,
    killSwitch: false,
    adminPayins,
  };
  return stateObj;
};

type MockState = ReturnType<typeof createInitialState>;
const globalForMock = globalThis as unknown as { __paysplitMockState?: MockState };
const state: MockState = (globalForMock.__paysplitMockState ??= createInitialState());

function uid(prefix: string): string {
  return `${prefix}-${Math.random().toString(36).slice(2, 10)}`;
}

function authUser(req: NextRequest): DemoUser | null {
  const header = req.headers.get('authorization') ?? '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : '';
  const userId = state.tokens.get(token);
  if (!userId) return null;
  return state.users.get(userId) ?? null;
}

function makeTokens(userId: string) {
  const accessToken = uid('tok');
  const refreshToken = uid('ref');
  state.tokens.set(accessToken, userId);
  return {
    accessToken,
    refreshToken,
    tokenType: 'Bearer' as const,
    expiresInSeconds: 3600,
  };
}

function toPublicUser(user: DemoUser) {
  return {
    id: user.id,
    email: user.email,
    firstName: user.firstName,
    lastName: user.lastName,
    phone: user.phone,
    status: user.status,
    kycStatus: user.kycStatus,
    legalName: user.legalName,
  };
}

async function readBody(req: NextRequest): Promise<Record<string, unknown>> {
  try {
    return (await req.json()) as Record<string, unknown>;
  } catch {
    return {};
  }
}

async function handle(req: NextRequest, { params }: { params: Promise<{ path: string[] }> }) {
  const { path } = await params;
  const route = `/${path.join('/')}`;
  const method = req.method.toUpperCase();

  // Public auth endpoints
  if (method === 'POST' && route === '/auth/signup') {
    const body = await readBody(req);
    const email = String(body.email ?? '').trim().toLowerCase();
    const firstName = String(body.firstName ?? '');
    const lastName = String(body.lastName ?? '');
    state.pendingSignups.set(email, { firstName, lastName, email });
    return NextResponse.json({
      data: { userId: uid('usr'), otpExpiresAt: new Date(Date.now() + 600_000).toISOString() },
    });
  }

  if (method === 'POST' && route === '/auth/resend-otp') {
    return NextResponse.json({
      data: { expiresAt: new Date(Date.now() + 600_000).toISOString() },
    });
  }

  if (method === 'POST' && route === '/auth/verify-otp') {
    const body = await readBody(req);
    const email = String(body.email ?? '').trim().toLowerCase();
    const setupToken = uid('setup');
    state.setupTokens.set(setupToken, email);
    return NextResponse.json({ data: { setupToken, expiresInSeconds: 900 } });
  }

  if (method === 'POST' && route === '/auth/set-password') {
    const header = req.headers.get('authorization') ?? '';
    const setupToken = header.startsWith('Bearer ') ? header.slice(7) : '';
    const email = state.setupTokens.get(setupToken);
    if (!email) {
      return NextResponse.json({ message: 'Setup session expired' }, { status: 401 });
    }
    const body = await readBody(req);
    const pending = state.pendingSignups.get(email);
    const userId = uid('usr');
    const user: DemoUser = {
      id: userId,
      email,
      password: String(body.password ?? ''),
      firstName: pending?.firstName || null,
      lastName: pending?.lastName || null,
      phone: null,
      status: 'active',
      kycStatus: 'not_started',
      legalName: pending ? `${pending.firstName} ${pending.lastName}`.trim() : null,
      expectedSalaryDay: null,
      notifications: { email: true, inApp: true },
    };
    state.users.set(userId, user);
    state.setupTokens.delete(setupToken);
    return NextResponse.json({ data: { user: toPublicUser(user), tokens: makeTokens(userId) } });
  }

  if (method === 'POST' && route === '/auth/login') {
    const body = await readBody(req);
    const email = String(body.email ?? '').trim().toLowerCase();
    const password = String(body.password ?? '');
    const user = [...state.users.values()].find((u) => u.email.toLowerCase() === email);
    if (!user || user.password !== password) {
      return NextResponse.json({ message: 'Invalid email or password.' }, { status: 401 });
    }
    return NextResponse.json({ data: { user: toPublicUser(user), tokens: makeTokens(user.id) } });
  }

  if (method === 'POST' && route === '/auth/forgot-password') {
    return NextResponse.json({ data: { requested: true } });
  }

  if (method === 'POST' && route === '/auth/reset-password') {
    const body = await readBody(req);
    const email = String(body.email ?? '').trim().toLowerCase();
    const password = String(body.password ?? '');
    const user = [...state.users.values()].find((u) => u.email.toLowerCase() === email);
    if (user && password) {
      user.password = password;
    }
    return new NextResponse(null, { status: 204 });
  }

  if (method === 'POST' && route === '/auth/logout') {
    return new NextResponse(null, { status: 204 });
  }

  if (method === 'GET' && route === '/banks') {
    return NextResponse.json({ data: BANKS });
  }

  // Admin auth
  if (method === 'POST' && route === '/admin/auth/login') {
    const body = await readBody(req);
    if (String(body.email ?? '').trim().toLowerCase() !== 'admin@paysplit.test') {
      return NextResponse.json({ message: 'Invalid administrator credentials.' }, { status: 401 });
    }
    return NextResponse.json({
      data: { accessToken: 'demo-admin-token', role: 'admin', expiresInSeconds: 3600 },
    });
  }

  if (route.startsWith('/admin/')) {
    if (method === 'GET' && route === '/admin/users') {
      return NextResponse.json({
        data: [...state.users.values()].map((u) => ({
          id: u.id,
          email: u.email,
          phone: u.phone ?? '',
          status: u.status,
          kycStatus: u.kycStatus,
          createdAt: new Date().toISOString(),
        })),
      });
    }
    if (method === 'GET' && route === '/admin/cycles') {
      const status = req.nextUrl.searchParams.get('status');
      const items = state.cycles
        .filter((c) => !status || c.status === status)
        .map((c) => ({
          ...c,
          userEmail: state.users.get(c.userId)?.email ?? 'demo@paysplit.test',
          payouts: c.payouts.map((p) => p.id),
        }));
      return NextResponse.json({ data: items });
    }
    if (method === 'POST' && route.startsWith('/admin/cycles/') && route.endsWith('/resume')) {
      const cyc = state.cycles.find((c) => c.id === path[2]);
      if (cyc) cyc.status = 'completed';
      return NextResponse.json({ data: { id: path[2], status: cyc?.status ?? 'completed' } });
    }
    if (method === 'GET' && route === '/admin/payouts') {
      const status = req.nextUrl.searchParams.get('status');
      const payouts = state.cycles
        .flatMap((c) =>
          c.payouts.map((p) => ({
            id: p.id,
            cycleId: c.id,
            destinationId: c.lines[0]?.destinationId ?? 'b-mother',
            reference: p.reference,
            amountKobo: p.amountKobo,
            feeKobo: 5000,
            status: p.status,
            providerRef: p.reference,
            firstAttemptAt: c.createdAt,
            attempts: 1,
            createdAt: c.createdAt,
          })),
        )
        .filter((p) => !status || p.status === status);
      return NextResponse.json({ data: payouts });
    }
    if (method === 'POST' && route.startsWith('/admin/payouts/') && route.endsWith('/retry')) {
      return NextResponse.json({
        data: { id: path[2], status: 'success', reference: uid('PAY') },
      });
    }
    if (method === 'GET' && route === '/admin/reconciliation') {
      return NextResponse.json({ data: [] });
    }
    if (method === 'POST' && route.startsWith('/admin/reconciliation/') && route.endsWith('/resolve')) {
      return NextResponse.json({ data: { id: path[2], resolvedAuditId: uid('aud') } });
    }
    if (method === 'GET' && route === '/admin/kill-switch') {
      return NextResponse.json({ data: { enabled: state.killSwitch } });
    }
    if (method === 'POST' && route === '/admin/kill-switch') {
      const body = await readBody(req);
      state.killSwitch = Boolean(body.enabled);
      return NextResponse.json({ data: { enabled: state.killSwitch, pausedCycles: 0 } });
    }
    if (method === 'GET' && route === '/admin/salary-payins') {
      return NextResponse.json({ data: state.adminPayins });
    }
    if (method === 'POST' && route === '/admin/salary-payins') {
      const body = await readBody(req);
      const item = {
        id: uid('payin'),
        userId: String(body.userId ?? ''),
        reference: uid('REF'),
        amountKobo: Number(body.amountKobo ?? 0),
        status: 'settled',
        executionId: null,
        createdAt: new Date().toISOString(),
      };
      state.adminPayins.unshift(item);
      return NextResponse.json({ data: { id: item.id, reference: item.reference, status: item.status } });
    }
    return NextResponse.json({ data: {} });
  }

  // Authenticated user endpoints
  const user = authUser(req);
  if (!user) {
    return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });
  }

  if (method === 'GET' && route === '/me') {
    return NextResponse.json({ data: toPublicUser(user) });
  }

  if (method === 'POST' && route === '/auth/step-up/request') {
    return NextResponse.json({ data: { expiresAt: new Date(Date.now() + 300_000).toISOString() } });
  }

  if (method === 'POST' && route === '/auth/step-up/verify') {
    return NextResponse.json({ data: { stepUpToken: uid('stepup'), expiresInSeconds: 900 } });
  }

  if (method === 'GET' && route === '/settings') {
    const sa = state.salaryAccounts.get(user.id);
    return NextResponse.json({
      data: {
        profile: {
          id: user.id,
          email: user.email,
          phone: user.phone,
          legalName: user.legalName,
          kycStatus: user.kycStatus,
        },
        expectedSalaryDay: user.expectedSalaryDay,
        notifications: user.notifications,
        salaryAccount: sa
          ? { status: sa.status, accountName: sa.accountName, bankName: sa.bankName }
          : null,
      },
    });
  }

  if (method === 'PATCH' && route === '/settings') {
    const body = await readBody(req);
    if (typeof body.phone === 'string') user.phone = body.phone;
    if (typeof body.expectedSalaryDay === 'number') user.expectedSalaryDay = body.expectedSalaryDay;
    if (typeof body.notifications === 'object' && body.notifications !== null) {
      user.notifications = { ...user.notifications, ...(body.notifications as Record<string, boolean>) };
    }
    return NextResponse.json({
      data: { phone: user.phone ?? '', expectedSalaryDay: user.expectedSalaryDay },
    });
  }

  if (method === 'POST' && route === '/kyc/verify') {
    return NextResponse.json({
      data: { reference: uid('kyc'), status: 'pending', nextStep: 'liveness' },
    });
  }

  if (method === 'POST' && route === '/kyc/liveness') {
    user.kycStatus = 'verified';
    return NextResponse.json({ data: { kycStatus: 'verified', status: 'passed' } });
  }

  if (method === 'GET' && route === '/salary-account') {
    const sa = state.salaryAccounts.get(user.id);
    if (!sa) return NextResponse.json({ message: 'Salary account not provisioned' }, { status: 404 });
    return NextResponse.json({ data: sa });
  }

  if (method === 'POST' && route === '/salary-account/provision') {
    const existing = state.salaryAccounts.get(user.id);
    if (existing) return NextResponse.json({ data: existing });
    const sa = {
      id: uid('sa'),
      accountName: (user.legalName ?? `${user.firstName ?? ''} ${user.lastName ?? ''}`.trim()) || user.email,
      accountNumber: String(Math.floor(1000000000 + Math.random() * 9000000000)),
      bankName: 'Wema Bank',
      status: 'active',
    };
    state.salaryAccounts.set(user.id, sa);
    return NextResponse.json({ data: sa });
  }

  if (method === 'POST' && route === '/bank-links') {
    return NextResponse.json({
      data: {
        id: uid('bl'),
        accountName: user.legalName ?? 'SALARIED USER',
        requiresConfirmation: true,
      },
    });
  }

  if (method === 'POST' && route.startsWith('/bank-links/') && route.endsWith('/confirm')) {
    return NextResponse.json({
      data: { id: path[1], status: 'active', accountName: user.legalName ?? 'SALARIED USER' },
    });
  }

  if (method === 'POST' && route === '/mandates') {
    return NextResponse.json({
      data: { mandateId: uid('mdt'), reference: uid('REF'), authorizationUrl: '#authorized' },
    });
  }

  if (method === 'GET' && route === '/mandates/current') {
    return NextResponse.json({ data: { id: 'mdt-1', status: 'active', canDebit: true } });
  }

  // Wallets
  if (method === 'GET' && route === '/wallets') {
    const list = state.wallets
      .filter((w) => w.userId === user.id)
      .map((w) => ({
        ...w,
        targetProgressBps:
          w.targetKobo && w.targetKobo > 0
            ? Math.min(10_000, Math.round((w.balanceKobo / w.targetKobo) * 10_000))
            : null,
      }));
    return NextResponse.json({ data: list });
  }

  if (method === 'POST' && route === '/wallets') {
    const body = await readBody(req);
    const created: WalletRow = {
      id: uid('w'),
      userId: user.id,
      name: String(body.name ?? 'Savings'),
      category: String(body.category ?? 'General'),
      targetKobo: typeof body.targetKobo === 'number' ? body.targetKobo : null,
      description: typeof body.description === 'string' ? body.description : null,
      balanceKobo: 0,
      createdAt: new Date().toISOString(),
    };
    state.wallets.push(created);
    return NextResponse.json({ data: { ...created, targetProgressBps: created.targetKobo ? 0 : null } });
  }

  if (route.startsWith('/wallets/') && path.length === 2) {
    const wallet = state.wallets.find((w) => w.id === path[1] && w.userId === user.id);
    if (!wallet) return NextResponse.json({ message: 'Wallet not found' }, { status: 404 });
    if (method === 'GET') {
      return NextResponse.json({
        data: {
          ...wallet,
          targetProgressBps:
            wallet.targetKobo && wallet.targetKobo > 0
              ? Math.min(10_000, Math.round((wallet.balanceKobo / wallet.targetKobo) * 10_000))
              : null,
        },
      });
    }
    if (method === 'PATCH') {
      const body = await readBody(req);
      if (typeof body.name === 'string') wallet.name = body.name;
      if (typeof body.category === 'string') wallet.category = body.category;
      if (typeof body.targetKobo === 'number') wallet.targetKobo = body.targetKobo;
      if (typeof body.description === 'string') wallet.description = body.description;
      return NextResponse.json({
        data: {
          ...wallet,
          targetProgressBps:
            wallet.targetKobo && wallet.targetKobo > 0
              ? Math.min(10_000, Math.round((wallet.balanceKobo / wallet.targetKobo) * 10_000))
              : null,
        },
      });
    }
    if (method === 'DELETE') {
      const idx = state.wallets.indexOf(wallet);
      if (idx >= 0) state.wallets.splice(idx, 1);
      return new NextResponse(null, { status: 204 });
    }
  }

  if (method === 'POST' && route.startsWith('/wallets/') && route.endsWith('/move-to-salary')) {
    const wallet = state.wallets.find((w) => w.id === path[1] && w.userId === user.id);
    if (!wallet) return NextResponse.json({ message: 'Wallet not found' }, { status: 404 });
    const body = await readBody(req);
    const amountKobo = Number(body.amountKobo ?? 0);
    if (amountKobo <= 0 || amountKobo > wallet.balanceKobo) {
      return NextResponse.json({ message: 'Insufficient wallet balance' }, { status: 400 });
    }
    wallet.balanceKobo -= amountKobo;
    const reference = uid('MOV');
    state.transactions.unshift({
      id: uid('tx'),
      userId: user.id,
      type: 'wallet_to_salary',
      reference,
      amountKobo,
      status: 'success',
      description: `Moved from ${wallet.name} to salary account`,
      destinationName: wallet.name,
      createdAt: new Date().toISOString(),
    });
    return NextResponse.json({ data: { id: uid('mov'), reference, amountKobo, status: 'success' } });
  }

  // Beneficiaries
  if (method === 'GET' && route === '/beneficiaries') {
    return NextResponse.json({ data: state.beneficiaries.filter((b) => b.userId === user.id) });
  }

  if (method === 'POST' && route === '/beneficiaries') {
    const body = await readBody(req);
    const acc = String(body.accountNumber ?? '0000000000');
    const created: BeneficiaryRow = {
      id: uid('b'),
      userId: user.id,
      name: String(body.name ?? 'Recipient'),
      category: String(body.category ?? 'Family'),
      bankCode: String(body.bankCode ?? '058'),
      accountName: String(body.name ?? 'RECIPIENT').toUpperCase(),
      maskedAccountNumber: `****${acc.slice(-4)}`,
      narration: typeof body.narration === 'string' ? body.narration : null,
      createdAt: new Date().toISOString(),
    };
    state.beneficiaries.push(created);
    return NextResponse.json({ data: created });
  }

  if (route.startsWith('/beneficiaries/') && path.length === 2) {
    const ben = state.beneficiaries.find((b) => b.id === path[1] && b.userId === user.id);
    if (!ben) return NextResponse.json({ message: 'Beneficiary not found' }, { status: 404 });
    if (method === 'GET') return NextResponse.json({ data: ben });
    if (method === 'PATCH') {
      const body = await readBody(req);
      if (typeof body.name === 'string') ben.name = body.name;
      if (typeof body.category === 'string') ben.category = body.category;
      if (body.narration !== undefined) ben.narration = body.narration as string | null;
      return NextResponse.json({ data: ben });
    }
    if (method === 'DELETE') {
      const idx = state.beneficiaries.indexOf(ben);
      if (idx >= 0) state.beneficiaries.splice(idx, 1);
      return new NextResponse(null, { status: 204 });
    }
  }

  // Split rules
  if (method === 'GET' && route === '/split-rules') {
    return NextResponse.json({ data: state.splitRules.filter((r) => r.userId === user.id) });
  }

  if (method === 'POST' && route === '/split-rules') {
    const body = await readBody(req);
    const destinationType = body.destinationType === 'beneficiary' ? 'beneficiary' : 'wallet';
    const destinationId = String(body.destinationId ?? '');
    const destName =
      destinationType === 'wallet'
        ? (state.wallets.find((w) => w.id === destinationId)?.name ?? 'Wallet')
        : (state.beneficiaries.find((b) => b.id === destinationId)?.name ?? 'Beneficiary');
    const created: SplitRuleRow = {
      id: uid('r'),
      userId: user.id,
      name: String(body.name ?? 'Split Rule'),
      destinationType,
      destinationId,
      destinationName: destName,
      kind: body.kind === 'percent' ? 'percent' : 'fixed',
      value: Number(body.value ?? 0),
      priority: Number(body.priority ?? state.splitRules.length + 1),
      status: 'active',
      createdAt: new Date().toISOString(),
    };
    state.splitRules.push(created);
    return NextResponse.json({ data: created });
  }

  if (route.startsWith('/split-rules/') && path.length === 2) {
    const rule = state.splitRules.find((r) => r.id === path[1] && r.userId === user.id);
    if (!rule) return NextResponse.json({ message: 'Split rule not found' }, { status: 404 });
    if (method === 'PATCH') {
      const body = await readBody(req);
      if (typeof body.name === 'string') rule.name = body.name;
      if (body.kind === 'fixed' || body.kind === 'percent') rule.kind = body.kind;
      if (typeof body.value === 'number') rule.value = body.value;
      if (typeof body.priority === 'number') rule.priority = body.priority;
      return NextResponse.json({ data: rule });
    }
    if (method === 'DELETE') {
      const idx = state.splitRules.indexOf(rule);
      if (idx >= 0) state.splitRules.splice(idx, 1);
      return new NextResponse(null, { status: 204 });
    }
  }

  if (method === 'POST' && route.startsWith('/split-rules/') && route.endsWith('/activate')) {
    const rule = state.splitRules.find((r) => r.id === path[1] && r.userId === user.id);
    if (!rule) return NextResponse.json({ message: 'Split rule not found' }, { status: 404 });
    rule.status = 'active';
    return NextResponse.json({ data: rule });
  }

  if (method === 'POST' && route.startsWith('/split-rules/') && route.endsWith('/pause')) {
    const rule = state.splitRules.find((r) => r.id === path[1] && r.userId === user.id);
    if (!rule) return NextResponse.json({ message: 'Split rule not found' }, { status: 404 });
    rule.status = 'paused';
    return NextResponse.json({ data: rule });
  }

  // Destinations & legacy Plan
  if (method === 'GET' && route === '/destinations') {
    return NextResponse.json({ data: state.destinations.get(user.id) ?? [] });
  }

  if (method === 'POST' && route === '/destinations') {
    const body = await readBody(req);
    const list = state.destinations.get(user.id) ?? [];
    const created = {
      id: uid('dest'),
      kind: String(body.kind ?? 'person'),
      label: String(body.label ?? 'Recipient'),
      bankCode: String(body.bankCode ?? '058'),
      accountName: String(body.label ?? 'RECIPIENT').toUpperCase(),
      confirmedAt: new Date().toISOString(),
    };
    list.push(created);
    state.destinations.set(user.id, list);
    return NextResponse.json({ data: { ...created, requiresConfirmation: false } });
  }

  if (method === 'POST' && route.startsWith('/destinations/') && route.endsWith('/confirm')) {
    const list = state.destinations.get(user.id) ?? [];
    const dest = list.find((d) => d.id === path[1]);
    if (!dest) return NextResponse.json({ message: 'Destination not found' }, { status: 404 });
    dest.confirmedAt = new Date().toISOString();
    return NextResponse.json({ data: dest });
  }

  if (method === 'DELETE' && route.startsWith('/destinations/') && path.length === 2) {
    const list = state.destinations.get(user.id) ?? [];
    const idx = list.findIndex((d) => d.id === path[1]);
    if (idx >= 0) list.splice(idx, 1);
    return new NextResponse(null, { status: 204 });
  }

  if (method === 'GET' && route === '/plan') {
    return NextResponse.json({
      data: {
        id: 'plan-1',
        version: 1,
        status: 'active',
        paydayDay: user.expectedSalaryDay ?? 25,
        windowDays: 7,
        expectedKobo: 60_000_000,
        keepMinimumKobo: 0,
        cancelWindowMinutes: 0,
        rules: [],
      },
    });
  }

  if (method === 'PUT' && route === '/plan') {
    return NextResponse.json({ data: { id: 'plan-1', version: 1, status: 'draft' } });
  }

  if (method === 'POST' && route === '/plan/activate') {
    return NextResponse.json({ data: { id: 'plan-1', status: 'active' } });
  }

  if (method === 'POST' && route === '/plan/preview') {
    const body = await readBody(req);
    const incomeKobo = Number(body.incomeKobo ?? 0);
    const keepMinimumKobo = Number(body.keepMinimumKobo ?? 0);
    const rules = Array.isArray(body.rules)
      ? (body.rules as Array<{
          destinationId: string;
          kind: 'percent' | 'fixed';
          value: number;
          onShortfall: 'reduce' | 'skip';
        }>)
      : [];
    let available = Math.max(0, incomeKobo - keepMinimumKobo);
    let totalPayoutKobo = 0;
    const lines = rules.map((r, idx) => {
      const desiredKobo =
        r.kind === 'percent' ? Math.round((incomeKobo * r.value) / 10_000) : r.value;
      const payoutKobo =
        available >= desiredKobo ? desiredKobo : r.onShortfall === 'skip' ? 0 : available;
      available -= payoutKobo;
      totalPayoutKobo += payoutKobo;
      return {
        ruleId: `preview-${idx}`,
        destinationId: r.destinationId,
        desiredKobo,
        payoutKobo,
        feeKobo: 0,
        status: payoutKobo === 0 ? 'skipped' : payoutKobo < desiredKobo ? 'reduced' : 'full',
      };
    });
    return NextResponse.json({
      data: {
        lines,
        totalPayoutKobo,
        totalFeesKobo: 0,
        totalDebitKobo: totalPayoutKobo,
        remainderKobo: Math.max(0, incomeKobo - totalPayoutKobo),
      },
    });
  }

  // Transactions
  if (method === 'GET' && route === '/transactions') {
    const typeFilter = req.nextUrl.searchParams.get('type');
    const items = state.transactions
      .filter((t) => t.userId === user.id && (!typeFilter || t.type === typeFilter))
      .slice(0, 100);
    return NextResponse.json({ data: { items, nextCursor: null } });
  }

  if (method === 'GET' && (route === '/transactions/export.csv' || route === '/ledger/export.csv')) {
    const rows = state.transactions
      .filter((t) => t.userId === user.id)
      .map((t) => `${t.createdAt},${t.type},${t.reference ?? ''},${t.amountKobo},${t.status}`);
    const csv = ['date,type,reference,amount_kobo,status', ...rows].join('\n');
    return new NextResponse(csv, { headers: { 'content-type': 'text/csv' } });
  }

  if (method === 'GET' && route.startsWith('/transactions/') && route.endsWith('/receipt')) {
    const tx = state.transactions.find((t) => t.id === path[1] && t.userId === user.id);
    if (!tx) return NextResponse.json({ message: 'Transaction not found' }, { status: 404 });
    return new NextResponse(
      `PaySplit Receipt\nReference: ${tx.reference ?? tx.id}\nAmount (kobo): ${tx.amountKobo}\nStatus: ${tx.status}\nDate: ${tx.createdAt}\n`,
      { headers: { 'content-type': 'text/plain' } },
    );
  }

  if (method === 'GET' && route.startsWith('/transactions/') && path.length === 2) {
    const tx = state.transactions.find((t) => t.id === path[1] && t.userId === user.id);
    if (!tx) return NextResponse.json({ message: 'Transaction not found' }, { status: 404 });
    return NextResponse.json({ data: tx });
  }

  // Cycles
  if (method === 'GET' && route === '/cycles') {
    return NextResponse.json({ data: state.cycles.filter((c) => c.userId === user.id) });
  }

  if (method === 'GET' && route.startsWith('/cycles/') && path.length === 2) {
    const cyc = state.cycles.find((c) => c.id === path[1] && c.userId === user.id);
    if (!cyc) return NextResponse.json({ message: 'Cycle not found' }, { status: 404 });
    return NextResponse.json({ data: cyc });
  }

  if (method === 'POST' && route === '/cycles/skip') {
    const nowIso = new Date().toISOString();
    const skipped: CycleRow = {
      id: uid('cyc'),
      userId: user.id,
      period: nowIso.slice(0, 10),
      status: 'skipped',
      incomeKobo: 0,
      totalDebitKobo: 0,
      executeAt: null,
      completedAt: nowIso,
      createdAt: nowIso,
      lines: [],
      debits: [],
      payouts: [],
    };
    state.cycles.unshift(skipped);
    return NextResponse.json({ data: { id: skipped.id, status: skipped.status } });
  }

  if (method === 'POST' && route.startsWith('/cycles/') && route.endsWith('/cancel')) {
    const cyc = state.cycles.find((c) => c.id === path[1] && c.userId === user.id);
    if (!cyc) return NextResponse.json({ message: 'Cycle not found' }, { status: 404 });
    cyc.status = 'cancelled';
    return NextResponse.json({ data: { id: cyc.id, status: cyc.status } });
  }

  if (method === 'POST' && route === '/cycles/run-now') {
    const body = await readBody(req);
    const incomeKobo = Number(body.incomeKobo ?? 60_000_000);
    const activeRules = state.splitRules
      .filter((r) => r.userId === user.id && r.status === 'active')
      .sort((a, b) => a.priority - b.priority);

    let remaining = incomeKobo;
    const lines: CycleRow['lines'] = [];
    for (const rule of activeRules) {
      const desired =
        rule.kind === 'fixed' ? rule.value : Math.round((incomeKobo * rule.value) / 10_000);
      const payout = Math.min(remaining, desired);
      remaining -= payout;
      lines.push({
        id: uid('cl'),
        ruleId: rule.id,
        destinationId: rule.destinationId,
        desiredKobo: desired,
        payoutKobo: payout,
        feeKobo: 0,
        status: 'paid',
      });
      if (payout > 0 && rule.destinationType === 'wallet') {
        const w = state.wallets.find((item) => item.id === rule.destinationId);
        if (w) w.balanceKobo += payout;
        state.transactions.unshift({
          id: uid('tx'),
          userId: user.id,
          type: 'wallet_allocation',
          reference: uid('WAL'),
          amountKobo: payout,
          status: 'success',
          description: `Auto-split to ${rule.destinationName}`,
          destinationName: rule.destinationName,
          createdAt: new Date().toISOString(),
        });
      } else if (payout > 0) {
        state.transactions.unshift({
          id: uid('tx'),
          userId: user.id,
          type: 'beneficiary_transfer',
          reference: uid('BEN'),
          amountKobo: payout,
          status: 'success',
          description: `Transfer to ${rule.destinationName}`,
          destinationName: rule.destinationName,
          createdAt: new Date().toISOString(),
        });
      }
    }

    state.transactions.unshift({
      id: uid('tx'),
      userId: user.id,
      type: 'salary_received',
      reference: uid('SAL'),
      amountKobo: incomeKobo,
      status: 'success',
      description: 'Simulated salary deposit',
      destinationName: 'Salary Account',
      createdAt: new Date().toISOString(),
    });

    const cycleId = uid('cyc');
    const nowIso = new Date().toISOString();
    state.cycles.unshift({
      id: cycleId,
      userId: user.id,
      period: nowIso.slice(0, 10),
      status: 'completed',
      incomeKobo,
      totalDebitKobo: incomeKobo - remaining,
      executeAt: nowIso,
      completedAt: nowIso,
      createdAt: nowIso,
      lines,
      debits: [{ id: uid('deb'), reference: uid('DEB'), amountKobo: incomeKobo - remaining, status: 'success' }],
      payouts: [],
    });

    return NextResponse.json({ data: { cycleId, created: true } });
  }

  return NextResponse.json({ message: `Unhandled endpoint: ${method} ${route}` }, { status: 404 });
}

export const GET = handle;
export const POST = handle;
export const PUT = handle;
export const PATCH = handle;
export const DELETE = handle;
