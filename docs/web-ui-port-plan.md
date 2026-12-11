# Web UI Port Plan (`PaySplit_Talent_Nation` → `apps/web`)

The owner provided a second PaySplit frontend (`~/Desktop/adedo/myProject/PaySplit_Talent_Nation`,
Vite + React Router + Tailwind v4, 171 source files) that is closer to the intended Figma
experience. Our `apps/web` is Next.js (App Router). This plan adapts that frontend into ours,
slice by slice, keeping our stack, API and tests.

## Direction

- Keep `apps/web` (Next.js App Router) as the deliverable web app.
- Adopt the Talent Nation **design system and screen implementations** (tokens, UI primitives,
  feature components/pages), converting:
  - `react-router-dom` (`Link`, `useNavigate`, `useParams`, `Outlet`) → `next/link` and
    `next/navigation`.
  - `axios` API modules → our `src/lib/api.ts` request helpers (or port their `api-client`
    onto our base URL).
  - Vite env (`import.meta.env.VITE_*`) → `process.env.NEXT_PUBLIC_*`.
  - Client-only pages → `'use client'` components rendered by App Router pages.
- Retire our hand-built approximations screen by screen as their ports land, keeping the
  Playwright journeys green.

## Phases (each phase = one or more commits, TDD)

1. **Design system foundation** (this slice): `cn` util, Tailwind `@theme` tokens, `Button`,
   `FormInput`, component-test infrastructure (`vitest` + `jsdom` + Testing Library).
2. **Layout & routing shell:** `AppShell`, `AuthLayout`, `RouteGuards`, theme context.
3. **Auth feature:** landing, login, signup, verify email, set password, forgot password,
   welcome, admin login.
4. **KYC:** stepper sidebar, profile basics, identity verification, liveness, approved modal.
5. **Setup wizard + salary account:** income, recipient, rule, wallet steps, simulate credit.
6. **Dashboard:** hero, summary cards, cash flow chart, salary partition, wallets card,
   recent activity, notifications stack.
7. **Money features:** wallets, beneficiaries, split rules, transactions (receipts/CSV),
   destinations.
8. **Profile, notifications, settings.**
9. **Cleanup:** remove superseded components, update E2E journeys to the new UI.

## Testing

- Component tests live beside the ported components (`*.test.tsx`) under `apps/web`,
  run by `apps/web/vitest.config.ts` (jsdom + Testing Library).
- Every ported component gets a test written first (RULE-001), then the implementation.
- The Playwright journeys remain the integration gate for each feature phase.

## Tracked inventory (from the source tree)

`src/app` (router, providers, layout, theme) · `src/components/ui` (13 primitives) ·
`src/components/layout/AppShell` · `src/features/{auth,kyc,setup,dashboard,wallets,
beneficiaries,split-rules,transactions,profile,notifications,salary-account,destinations,
reference}` · `src/lib` (api-client, money, pagination, storage) · `src/styles/globals.css`.

## API flow mismatches to resolve

Ported screens must keep the reference (Figma) UX, so where our API differs we adapt the API, not the design.

- **Signup** (done): the reference collects first name, last name and email, then verifies email and sets a password. The API now matches: first/last name columns, signup without password/phone, email OTP, a setup token from `verify-otp`, `POST /auth/set-password` to activate the account, and phone collected during profile setup.
- **Admin login**: the reference uses a separate admin sign-in page; our admin API already supports it.
- **KYC** (done, at `/kyc`): the reference's stepper layout is ported, but the product is Nigeria-only, so the international ID path and the selfie upload are intentionally omitted; the phone is saved through settings and liveness calls our provider check.
- **Sessions**: the reference stores tokens client-side with an auth context; ours uses the same storage approach, so the context can be ported directly.
