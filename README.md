# ufitgo-web

This is a [Next.js](https://nextjs.org) project bootstrapped with [v0](https://v0.app).

## Built with v0

This repository is linked to a [v0](https://v0.app) project. You can continue developing by visiting the link below -- start new chats to make changes, and v0 will push commits directly to this repo. Every merge to `main` will automatically deploy...

[Continue working on v0 →](https://v0.app/chat/projects/prj_F7KBVL2GGPEovy6c1R3uhLMJuhRa)

## Getting Started

### Treasury pool observations

**Opening Review** adds a finance-only statement-import/history/detail workflow.
Viewing requires `finance.summary.read`; import/review also requires
`settlements.manage`. Review rechecks current active-admin permissions, confirms
the administrator password, and must be performed by a different administrator.
Acceptance also requires four explicit confirmations covering the original
statement, contracted pool/units, liabilities and pending/cross-provider moves.
Unresolved discrepancies prevent acceptance; rejection preserves evidence and
allows a corrected import with a new request key. Imports reuse their request
key after uncertain responses; check case history before changing the payload
or reloading the page. Passwords and unsubmitted form contents are not persisted.

Load the example format, normalize statement entries to exact integer kobo,
generate the pool account fingerprint and fingerprint the original bank document
locally. Files are not uploaded; retain originals in a restricted evidence vault
and provide its private reference. File/document fingerprints are not evidence
of authenticity. Submitted statements, findings and opening proposals are
immutable audit records. Review records *staff judgment*, not bank-certified
backing. Manual outflow classifications require supporting records.
Historical wallet matches are labelled separately from live callback matches.
Opening proposals are snapshots, not additive cash or withdrawal authorization.
No balances or eligibility are written from this screen.

Deploy User API migration `AddTreasuryReconciliation1796600000000` and User API,
then BaaS relay, Admin API and this frontend. This workflow does not enable
payouts or replace full source-allocated ownership/settlement reconciliation.
Run `node --test tests/treasury-opening-review.test.cjs tests/treasury-pool-backing.test.cjs`.

Float & Revenue Separation shows Providus merchant cash and Paystack transfer
cash separately, with observation timestamps and sandbox/unavailable states.
Unknown cash is not zero, and no combined balance or withdrawable backing is
inferred. The previous assumed T+1 settlement-to-Providus claim is removed.
Ledger revenue is not automatically safe to sweep.

Deploy the BaaS pool-balance endpoint and User API treasury update first.
Older/missing evidence is shown as unavailable. Operator withdrawals remain
disabled until bank contracts and historical provider statements/allocations,
outstanding liabilities and atomic liquidity reservations are reconciled.
This screen reads snapshots only and never reserves funds.
Run focused display tests with `node --test tests/treasury-pool-backing.test.cjs`.

### Admin-assisted partner onboarding

The partner create/draft form mirrors the operator portal's country/state
search, region-aware address suggestions, Nigerian business type and numeric
registration number, Hajj/Umrah multi-selection, separate director names,
contact person and country-aware phone limits. Nigerian tour operators can
record their own or a principal's NAHCON licence number and expiry date.
Licence/partnership uploads are optional; expired dates warn but can be saved.
Staff must independently verify authorisation and affiliation before approval.

Supporting documents use a custom accessible picker and labelled categories.
The Nigerian business-bank selector is searchable and requires checking the
resolved account name before saving. Evidence and bank records remain private
draft data; none of these actions submit, approve or enable payouts.

Incomplete drafts and legacy names/descriptions remain saveable. Hidden
direct/affiliate values are retained. Unlike self-service onboarding, staff
still need an editable account email. Existing partner-profile editing keeps
its established payload contract, and FX-specific fields remain available.

Deploy the Operator API draft-validation update and Admin API address proxy
before this frontend. The proxy uses `USER_API_URL` (default
`https://api.ufitgo.ng`) and requires `operators.manage`. These JSONB draft
field additions require no database migration. Address outages allow manual
entry. Run focused UI regressions with
`node --test tests/operator-onboarding.test.cjs`.

### Customer onboarding

Operations > Customer onboarding requires `users.onboard` (or Super Admin
access). Staff enter the customer's name, email and phone, confirm permission,
and send an invitation. The customer follows the email link to set their own
password and log in; staff never choose a password. The email link expires after
48 hours. The same agent can resend unchanged details after one minute.
Email confirmation is not phone or identity verification. See the User API
README for deployment requirements and recovery guidance.

The legacy QR pairing UI and its feature switch have been retired. Turn the
old server-side feature flag off before deploying this admin interface if older
mobile versions are still in use. The old backend endpoints and data are not
removed by this UI cleanup.

### Selected test-account cleanup

The **Launch reset inventory** button is a read-only count of tables in the
current User API database schema, accessible to active Super Admins. It does
not classify test data, examine external providers or other databases, or
delete anything. There is no bulk reset or force-delete action yet; a reviewed
deletion/preservation plan and reconciliation are required first.

Administration > Test account cleanup supports selecting existing customer
accounts without prior test tags. Super Admin is allowed automatically; other
staff need `users.cleanup` (or the existing wildcard access). Preview is read-only
and expires after five minutes. Execution requires an exact email confirmation,
a reason, a verified-backup acknowledgment, and the acting admin's password.

The user API discovers local user-ID/email dependencies, PostgreSQL foreign
keys, and selected known booking/traveler links without foreign keys, then
deletes only reviewed eligible tables in one transaction with its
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

An active Super Admin may explicitly include an unlinked traveler record with
no NIN-slip file, booking association, document, or known shared traveler
reference. This is not a general force-delete option. Booking-linked travelers,
bookings and financial/provider records remain blocked; this does not release
package slots or remove external records.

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
## Treasury diagnostics

The Float & Revenue page keeps provider snapshots and three ledger totals visible.
Balance verification details, ledger breakdowns, settlement settings and savings
records are collapsed by default; expand their labelled sections for drilldown.
Sandbox/live badges and the withdrawal restriction remain visible at all times.

The Treasury Float page writes a redacted diagnostic summary to the browser
developer console when reconciliation loads. Look for `[TreasuryFloat]`; it
includes the admin API HTTP status and per-provider availability/diagnostic
codes, but not balances, customer records, provider response bodies or secrets.
