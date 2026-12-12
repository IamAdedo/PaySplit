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

## PRD 1.2 coverage (reference frontend → apps/web)

Mapping the reference frontend against PRD 1.2's web flows (migration plan item 5:
Authentication, KYC, Dashboard, Setup Checklist, Split Rules, Transactions, My Wallet,
Profile & Settings, Analytics).

| PRD 1.2 flow       | Reference source                               | Status                                                                                                                                                                                                                                                                                                                                                    |
| :----------------- | :--------------------------------------------- | :-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Authentication     | `features/auth`                                | **Done**: landing, login, forgot/reset password, welcome, signup → verify email → set password, sign-out, not-found, password rules. Admin login lives in the Admin row.                                                                                                                                                                                  |
| KYC                | `features/kyc`                                 | **Done** at `/kyc`: stepper, profile basics (phone), BVN/NIN identity, liveness, approved modal. Nigeria-only by product rule.                                                                                                                                                                                                                            |
| Setup Checklist    | `features/setup`, `features/salary-account`    | **Done** at `/setup`: wizard steps (income, recipient, rule, wallet), salary account dialog, simulate credit. Adapted to our API (payday via settings, checklist derived from resources, bps for percentage rules, simulate credit via run-now).                                                                                                          |
| Dashboard          | `features/dashboard`                           | **Done** at `/dashboard`: hero, summary cards, cash flow chart, salary partition, wallets card, recent activity, notification stack, onboarding. Composed from existing endpoints; notifications derived from transactions; salary balance "—" (not returned by the API); chart is SVG/CSS without a chart library.                                       |
| Split Rules        | `features/split-rules`                         | **Done**: rules table, rule form modal and allocation summary at `/split-rules`.                                                                                                                                                                                                                                                                          |
| Transactions       | `features/transactions`                        | **Done**: table, details drawer, export statement and receipt at `/transactions`. PDF comes from the browser print dialog (`receipt.ts`); CSV uses our export endpoint.                                                                                                                                                                                   |
| My Wallet          | `features/wallets`                             | **Done**: wallets tab, wallet card, wallet form, move funds, wallet detail at `/wallet` and `/wallet/[id]`. Wallet → salary moves call the provider-backed endpoint.                                                                                                                                                                                      |
| Beneficiaries      | `features/beneficiaries`                       | **Done**: tab, form modal, detail page at `/beneficiaries` and `/beneficiaries/[id]`.                                                                                                                                                                                                                                                                     |
| Destinations       | `features/destinations`                        | **Done**: destinations page at `/destinations` (legacy v1 surface kept until it is retired).                                                                                                                                                                                                                                                              |
| Profile & Settings | `features/profile`                             | **Done** at `/profile` (`/settings` redirects): personal details, income, notification settings, sidebar. Names read-only, no security/appearance/photo sections (no endpoints).                                                                                                                                                                          |
| Notifications      | `features/notifications`                       | **Done**: header menu; the feed is derived from recent transactions (no user-facing notifications endpoint).                                                                                                                                                                                                                                              |
| Admin              | `features/auth/AdminLoginPage` + admin console | **Done**: admin login at `/admin/login` (with our required MFA code field) and the console (shell, overview, users, cycles, payouts, salary pay-ins, reconciliation, settings + kill switch) borrowed from `github.com/olareign/paysplit` and adapted to our admin API. User detail, KYC decisions and admin password change are left out (no endpoints). |
| Analytics          | no reference feature                           | **Left**: our `/analytics` page is hand-built; the reference has no equivalent to port, so document the gap before improvising.                                                                                                                                                                                                                           |
| Mobile layouts     | mobile frames (Figma node 1:9)                 | **Left**: mobile layouts per the mobile frames (the shell already has a mobile bottom nav).                                                                                                                                                                                                                                                               |
| Cleanup            | –                                              | **Left**: retire the remaining superseded hand-built components and update the Playwright journeys to the new UI.                                                                                                                                                                                                                                         |

## Mobile layouts (Figma node 1:9)

The reference frontend itself has no separate mobile screens - it is responsive
Tailwind only (five files use mobile-only classes, no mobile nav or mobile
pages). So this phase is an enhancement beyond what the reference implements:
the mobile file is a full parallel design system with 9 sections and 80+ frames:
Onboarding Pages, Homepage, History, Wallet, Split Rules, Profile, Analytics,
Profile KYC and Setup Checklist. Most ported screens already carry the
reference's responsive Tailwind classes, so this phase is about comparing each
mobile frame against the ported screen and fixing layout differences - screen by
screen, with the Figma MCP as the source of truth. It is tracked as its own phase
rather than a single change.

Decision: the reference is the baseline. Since it implements only responsive
behaviour, a metadata-derived mobile pass is not kept - it is reverted so no
layout is guessed. The mobile frames are revisited only when the Figma MCP quota
allows `get_design_context`, so each screen can be matched exactly.

## API flow mismatches to resolve

Ported screens must keep the reference (Figma) UX, so where our API differs we adapt the API, not the design.

- **Signup** (done): the reference collects first name, last name and email, then verifies email and sets a password. The API now matches: first/last name columns, signup without password/phone, email OTP, a setup token from `verify-otp`, `POST /auth/set-password` to activate the account, and phone collected during profile setup.
- **Admin login** (done): the reference uses a separate admin sign-in page; our admin API requires an authenticator code, which was added to the reference form.
- **KYC** (done, at `/kyc`): the reference's stepper layout is ported, but the product is Nigeria-only, so the international ID path and the selfie upload are intentionally omitted; the phone is saved through settings and liveness calls our provider check.
- **Sessions**: the reference stores tokens client-side with an auth context; ours uses the same storage approach, so the context can be ported directly.
