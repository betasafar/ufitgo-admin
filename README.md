# ufitgo-web

This is a [Next.js](https://nextjs.org) project bootstrapped with [v0](https://v0.app).

## Built with v0

This repository is linked to a [v0](https://v0.app) project. You can continue developing by visiting the link below -- start new chats to make changes, and v0 will push commits directly to this repo. Every merge to `main` will automatically deploy...

[Continue working on v0 →](https://v0.app/chat/projects/prj_F7KBVL2GGPEovy6c1R3uhLMJuhRa)

## Getting Started

### Assisted customer onboarding: Phase 5

Super Admin Settings > Platform features > **Register with an Agent** controls
mobile signup entry remotely (`enableAssistedOnboarding` / release mode).
Live adds the self/agent choice after Get Started; Off opens self-signup directly.
Welcome remains unchanged. Changes reach the updated app on configuration refresh
(startup, foreground return or active polling every 30 seconds), not a new release.
Dev Only is unavailable for agent signup because new customers are unauthenticated;
use Live in an isolated pilot environment. Cached mobile visibility may remain until
refresh, but the server checks the current setting before creating a new session.
Backend pairing/identity/activation provisioning flags remain separate safeguards.

Operations > Customer onboarding requires `users.onboard`; Super Admin has
existing wildcard access. The page scans the customer's app QR or accepts
its 32-character code, then waits for customer approval. The customer can then
start/resume a seven-day draft and verify/confirm identity privately in their
app. Only the customer's separate private activation flow can create their
account, credentials and eligible bank setup; staff cannot perform these actions.
Super Admin selects Dojah or FCMB under Settings > Fees > KYC tier limits.
This identity setting is independent of Treasury > Providers account-issuer
routing (Providus, Paystack, FCMB). Assisted tiers/limits follow admin policy
and adapter capabilities. Real sandbox accounts are marked as test setup,
not live financial accounts. FCMB pending callbacks or missing portraits
remain unverified; the flow never silently changes identity providers.

The saved-draft list survives browser reload through the scoped server API
and shows no customer details without active approved pairing. Name, optional
email, unverified phone and location autosave after one second online.
Saving indicators distinguish unsaved, saving and confirmed saved values.
Conflicting versions stop autosave until explicit reload; edits made during
saving are retained and saved against the next version. Save/close the current
draft before pairing another customer. Unsaved edits warn on leaving.

Duplicate-account/draft warnings do not merge accounts or verify phone
ownership. Draft identity statuses are not registered-account KYC or tier
activation. Actual activation progress distinguishes account created, private
security configured and bank customer-action/pending/active/not-needed states.
Access is checked every five seconds while visible; if it cannot be confirmed,
details are hidden. Backend reads/writes always enforce current approval.
After thirty-minute pairing expiry, the customer must pair again and resume
the draft from their app. Previous staff lose access on reassignment.

Apply all four pairing/draft/identity/activation migrations and deploy the User API and Admin API before
enabling the server's `ENABLE_ASSISTED_ONBOARDING_PAIRING=true` flag in an
isolated pilot. Rebuild mobile with `EXPO_PUBLIC_ENABLE_ASSISTED_ONBOARDING=true`.
The admin route remains permission-visible when the server flag is off and
surfaces the server's disabled error; it does not bypass the flag.

Customer identity processing has a separate default-off
`ENABLE_ASSISTED_ONBOARDING_IDENTITY` flag and requires configured live-check
providers. The editor displays NIN/BVN status, safe verified names/DOB,
mismatch warnings and customer-confirmed services. Verified names are
read-only. Staff never enter identity numbers, capture biometrics, accept
identity consent or confirm services for the customer. Mismatches block
confirmation with no agent override or draft-resolution queue in this phase;
the customer must resolve source records through support and withdraw/restart
or cancel. Revoke/expiry/access failures also hide the identity readout.

The agent workspace uses a three-step overview, a state-aware **Next step**
card and compact identity statuses. QR scanning is the primary connection
action; manual codes remain available. Saved drafts and privacy/pilot guidance
use expandable sections. Errors, duplicate warnings and identity mismatches
remain visible without expanding guidance. A confirmed draft is never labelled
as an activated account.

The confirmed draft's **Next step** asks the customer to activate privately.
After atomic activation every basic-detail field is read-only and autosave is
blocked server-side. Only safe account/security/bank progress is polled; no
password, PIN, recovery answer or raw identity number reaches staff. Pending
bank opening explicitly says to contact support and not create another account.
The User API activation flag defaults off; real bank provisioning additionally
depends on BaaS strict-provider readiness and current approved terms. There is
no agent activation, credential reset or pending-bank override.

Camera scanning requires HTTPS (or localhost) and camera permission. Frames
are processed locally, not uploaded. Manual entry works without camera access.
Scanning stops on Stop camera, tab hiding, claiming or leaving the page. Codes
and customer tokens are not saved in browser storage. Reloading loses the
staff page's session: the customer must reject/regenerate, or revoke/start
again if already paired. Leaving the page does not revoke customer consent.

Run `node --test tests/assisted-onboarding.test.cjs tests/assisted-draft.test.cjs` from this repository
alongside the mobile checkout for UI, camera lifecycle, permission and
mobile-generator-to-browser-decoder and draft-autosave regressions. See the User API README's
pilot checklist before testing on real devices.

### Selected test-account cleanup

Administration > Test account cleanup supports selecting existing customer
accounts without prior test tags. Super Admin is allowed automatically; other
staff need `users.cleanup` (or the existing wildcard access). Preview is read-only
and expires after five minutes. Execution requires an exact email confirmation,
a reason, a verified-backup acknowledgment, and the acting admin's password.

The user API discovers local user-ID/email dependencies and PostgreSQL foreign
keys, then deletes only reviewed eligible tables in one transaction with its
audit entry. Empty wallets without a provider account can be removed. Financial
history, verified identity, provider accounts, bookings, files, shared rows,
unknown tables, row-level security, custom triggers, inheritance, composite foreign keys and
cross-schema dependencies block deletion; they are not silently skipped or
overridden by Super Admin. This is
not a full database wipe or an external-provider/account closure tool. No files
or other service databases are deleted. Resolve blocked cases with a reviewed
maintenance process. Stop customer writes and background writers for the
maintenance window before executing: related tables are briefly write-locked,
but these locks do not prevent queued writes to tables without foreign keys
after commit. Failures roll back. References stored only in unlinked JSON or
other services require a separate inventory and reviewed cleanup. Successful
audit history retains actor ID, customer UUID, an email hash, reason and deleted
counts, not customer secrets.

Deploy the user API migration `AddAccountCleanupAudit1795100000000` and user API,
then admin API, then this frontend. If an execution response is interrupted,
check cleanup history before retrying. No cleanup is run during deployment.

#### Accounts with financial test activity

The same search > preview > confirm flow recommends **Exclude test activity from
reports** when an account has financial history. Preview shows its treasury
earned-revenue contribution and booking collections separately; do not add the
two figures together. Admin confirms that all activity belongs to testing,
enters `EXCLUDE TEST <email>`, a reason and their password. The exclusion and
audit (including previewed financial impact) commit atomically. Accounts with
mixed real-customer and test activity must use a transaction-level finance
review instead of this account-level tool.

This marks the account's past and future activity as test for user API booking
dashboard/analytics revenue, analytics totals, treasury earned revenue and the
live Finance overview. Treasury totals are not limited to the latest 500
transactions. Refresh open report tabs after applying an exclusion.

No ledger rows, accounts, provider mappings, bookings or files are deleted by
financial exclusion. Customer wallet/savings balances, operator payables and
provider cash remain unchanged and protected, including real payments made by
a test customer. Exclusion does not create spendable cash, issue refunds, close
accounts, cancel bookings or release inventory. Settlement/provider ledgers and
other-service databases remain intact. Confirmed sandbox balances still need
source-verified reconciliation before their liabilities can be removed.

For a mistaken exclusion, preview the same customer again and choose **Restore
production reporting**, confirming `RESTORE <email>` with a reason and password.
The restore is audited too. Successful history labels deletion, exclusion and
restoration distinctly. A financially excluded account remains blocked from
hard deletion.

Before deploying this update, run both user API migrations in order:
`AddAccountCleanupAudit1795100000000`, then
`AddFinancialTestAccounts1795200000000`. Deploy the user API, admin API and
frontend in that order. Reports require the new classification table; a missing
migration is an error, not a successful zero-revenue response.

### Admin session activity

Admin sessions expire after 15 minutes of inactivity, with a warning two minutes
before expiry. Pointer movement, clicks, typing, scrolling and touch count as
activity. Connecting, ringing and active concierge calls count as activity,
including while the call tab is in the background. Activity is shared between
admin tabs when browser storage is available. If session updates fail, staff see
a connection warning and the app retries; a prolonged outage can still cause the
server session to expire. Absolute limits remain 12 hours, or 30 days when
Remember Me is selected. A lost refresh response can be retried for 60 seconds
without issuing a second session; reuse after that window revokes the token
family. All admin API instances must use the same `ADMIN_JWT_SECRET`. Deploy the
admin API before this admin web app.

### Identity mismatch reviews

Verification requests flag NIN/BVN mismatches and show the two provider-returned
names and DOB in the protected detail view. Approval requires a resolution
reason describing supporting evidence; missing provider records cannot be
approved. Resolving identity alone does not waive the remaining Tier 3 checks.
The admin API enforces `kyc.manage` and records the authenticated reviewer.
Configure compliance email recipients in Alerts; the same Ops Alerts system
provides in-app alerts linking to the review. Deploy the corresponding user API
identity-evidence migration and admin API before enabling this UI.
The admin header also polls the pending KYC review count every minute for
`kyc.manage` reviewers, linking to the review queue without requiring payment
permissions. Notification lookup failures are shown explicitly.

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

## Lima report emails

Analytics > Lima demand insights shows the persistent report-email switch.
Admins with `settings.manage` can change it. Emails default to off before
launch, and disabling blocks scheduled and manual report sending. When enabled,
reports go only to `hello@ufitgo.ng`. Deploy the admin API changes before this UI.

## App launch waitlist

Admins with `marketing.manage` permission can view website app-launch signups at
**Growth & marketing > App waitlist** (`/dashboard/app-waitlist`). The read-only
page supports email search, active/inactive filters, pagination, and refresh.
It does not send launch notifications.

Deploy the user API and admin API changes before the admin web app:

1. User API: `GET /api/intelligence/internal/app-launch-waitlist`, protected by the internal API key.
2. Admin API: `GET /api/admin/app-launch-waitlist`, protected by admin authentication and `marketing.manage`.
3. Admin web app: uses the existing authenticated `/api/admin/*` proxy.

The admin API uses the existing `USER_API_URL` and `INTERNAL_API_KEY` settings.
The existing user API `CreateAppLaunchWaitlist` migration must have run; no new
table or migration is needed for the admin view.

## Home merchandising

**Growth & marketing > Home content** (`/dashboard/home-content`) is restricted
to `marketing.manage` and uses the existing session-authenticated admin proxy.
The Operator API remains the source of truth; this page does not independently
select public packages.

- Set Hajj and Ramadan selling years independently (automatic or manual).
- Show, hide, reorder, and rename Home sections. Choose automatic, manual-only,
  or manual-with-fill selection and order packages with the searchable picker.
  Manual-only selections never silently fill; fallback is an explicit choice.
  Recommendations can constrain manual and automatic candidates to all packages,
  Hajj, Umrah, or Ramadan Umrah, with an optional Hajj/Ramadan season year.
  Seasonal sections use the central season rules; Featured uses campaign filters.
- Add, edit, pause, or remove campaigns with custom local date/times, stored as
  UTC. End-date presets add 1, 3, or 4 calendar months; enabled schedules cannot
  overlap. No artificial discounts or countdowns are generated.
- Preview the unsaved draft to see effective packages and eligibility warnings.
  Per-package badges distinguish pinned/manual, promoted campaign, and automatic
  selections.
  Preview does not save. Saving submits the complete configuration with its
  expected revision; a conflict preserves your draft for review before reloading.
- Review the classification queue and edit package `season` / `seasonYear` on
  the existing create/edit form (package-management permission required).

The admin API requires `OPERATOR_API_URL` and `INTERNAL_API_KEY` and proxies
`/api/admin/home-content` to the Operator API's internal Home-content endpoints.
Deploy the Operator API persistence/resolver and admin proxy before using this
page. Existing automatic defaults remain unchanged until explicitly saved.

Focused helper tests (Node.js 22.18+): `TZ=UTC node --test lib/home-content.test.mjs`.

## Learn More

To learn more, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.
- [v0 Documentation](https://v0.app/docs) - learn about v0 and how to use it.
