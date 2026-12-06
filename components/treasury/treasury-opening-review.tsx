"use client"

import { useEffect, useRef, useState } from "react"
import { TreasurySubnav } from "./treasury-subnav"
import { useCan } from "@/components/auth/permission-gate"

type Summary = {
  id: string; provider: string; environment: string; status: string
  submitted_by: number; issue_count: number; period_start: string; period_end: string
}
type Tracking = {
  asOf: string
  sources: { product: string; provider: string; environment: string; amountKobo: string }[]
  mismatchedContainers: string
  orphanedContainers: string
  negativeContainers: string
  unlinkedBankCredits: string
  unlinkedBookingDebits: string
  unlinkedWithdrawalDebits: string
  unlinkedWithdrawalReturns: string
  notice: string
}
type CashObservation = {
  observation: {
    environment: "live" | "sandbox"; availableKobo: string; bookedKobo?: string
    observedAt: string; source: string
  }
  latestReviewedStatement: { caseId: string; asOf: string; closingKobo: string } | null
  notice: string
}

function koboMoney(value: string) {
  if (!/^\d+$/.test(value)) return "Invalid amount"
  const amount = BigInt(value)
  return `₦${(amount / BigInt(100)).toLocaleString("en-NG")}.${(amount % BigInt(100)).toString().padStart(2, "0")}`
}
type CaseDetail = {
  id: string; status: string; submitted_by: number; reviewed_by: number | null
  payload: { evidenceReference: string; openingKobo: string; closingKobo: string; proposedAllocations: Record<string, string> }
  payload_hash: string; statement_sha256: string; review_reason: string | null
  review_attestations?: Record<string, boolean> | null
  findings: {
    issues: string[]; cashDifferenceKobo: string; allocationDifferenceKobo: string
    manuallyClassifiedMovements: number
    matches: { walletTransactionId: string; reference: string; amountKobo: string; evidenceType: string }[]
  }
}

const template = {
  provider: "providus", environment: "live", accountFingerprint: "",
  statementSha256: "", evidenceReference: "Private document vault reference",
  periodStart: "2026-12-01T00:00:00Z", periodEnd: "2026-12-02T00:00:00Z",
  openingKobo: "0", closingKobo: "10000",
  entries: [{
    reference: "REPLACE_WITH_BANK_REFERENCE", occurredAt: "2026-12-01T12:00:00Z",
    direction: "credit", amountKobo: "10000", category: "customer_deposit",
    walletTransactionId: "REPLACE_WITH_EXISTING_WALLET_TRANSACTION_UUID",
  }],
  proposedAllocations: {
    customersKobo: "10000", operatorsKobo: "0", feesAndRevenueKobo: "0",
    pendingAndRefundsKobo: "0", unallocatedKobo: "0",
  },
}
const confirmations = {
  originalStatement: "I inspected the original bank statement, not only its fingerprint.",
  poolAndUnits: "I confirmed this is the contracted provider pool and confirmed the amount units.",
  outstandingLiabilities: "I checked outstanding customer/operator liabilities and the proposed allocations at the cutoff.",
  pendingAndCrossProviderMovements: "I checked pending movements, fees, refunds and cross-provider settlements for double-counting.",
}
const hash = async (value: BufferSource) => Array.from(
  new Uint8Array(await crypto.subtle.digest("SHA-256", value)),
).map((part) => part.toString(16).padStart(2, "0")).join("")

async function request(path: string, data?: unknown) {
  const response = await fetch(`/api/admin/treasury-reconciliation${path}`, {
    method: data ? "POST" : "GET", cache: "no-store",
    ...(data ? { headers: { "Content-Type": "application/json" }, body: JSON.stringify(data) } : {}),
  })
  const result = await response.json()
  if (!response.ok) throw new Error(Array.isArray(result?.message) ? result.message.join(". ") : result?.message || "Treasury request failed. Check case history before retrying.")
  return result
}

export function TreasuryOpeningReview() {
  const can = useCan()
  const canManage = can(["settlements.manage"])
  const [items, setItems] = useState<Summary[]>([])
  const [tracking, setTracking] = useState<Tracking | null>(null)
  const [cash, setCash] = useState<CashObservation | null>(null)
  const [cashError, setCashError] = useState("")
  const [detail, setDetail] = useState<CaseDetail | null>(null)
  const [statement, setStatement] = useState("")
  const [accountReference, setAccountReference] = useState("")
  const [reason, setReason] = useState("")
  const [password, setPassword] = useState("")
  const [attestations, setAttestations] = useState<Record<string, boolean>>({})
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  const [notice, setNotice] = useState("")
  const submission = useRef<{ text: string; key: string } | null>(null)

  useEffect(() => {
    let active = true
    request("").then((result) => { if (active) setItems(result.items) })
      .catch((err) => { if (active) setError(err instanceof Error ? err.message : "Unable to load case history") })
    request("/tracking").then((result) => { if (active) setTracking(result) })
      .catch((err) => { if (active) setError(err instanceof Error ? err.message : "Unable to load funding tracking") })
    request("/cash-observation").then((result) => { if (active) { setCash(result); setCashError("") } })
      .catch((err) => { if (active) setCashError(err instanceof Error ? err.message : "Unable to load Providus cash observation") })
    return () => { active = false }
  }, [])

  const run = async (operation: () => Promise<void>) => {
    setBusy(true); setError(""); setNotice("")
    try { await operation() }
    catch (err) { setError(err instanceof Error ? err.message : "Treasury operation failed") }
    finally { setBusy(false); setPassword("") }
  }
  const load = () => run(async () => {
    const [cases, report] = await Promise.all([request(""), request("/tracking")])
    setItems(cases.items); setTracking(report)
    try { setCash(await request("/cash-observation")); setCashError("") }
    catch (err) { setCash(null); setCashError(err instanceof Error ? err.message : "Unable to load Providus cash observation") }
  })
  const selectCase = (id: string) => run(async () => {
    setDetail(null); setReason(""); setAttestations({})
    setDetail((await request(`/${id}`)).case)
  })
  const submit = () => run(async () => {
    const parsed: unknown = JSON.parse(statement)
    if (!submission.current || submission.current.text !== statement) {
      submission.current = { text: statement, key: crypto.randomUUID() }
    }
    const result = await request("", { requestKey: submission.current.key, statement: parsed })
    setDetail(result.case); setReason(""); setAttestations({})
    setNotice("Statement stored with immutable evidence and matching findings. No balances were changed.")
    setItems((await request("")).items)
  })
  const review = (decision: "reviewed" | "rejected") => run(async () => {
    if (!detail) throw new Error("Select a case first")
    const result = await request(`/${detail.id}/review`, { decision, reason, password,
      ...(decision === "reviewed" ? { attestations } : {}) })
    setDetail(result.case)
    setNotice(decision === "reviewed" ? "Independent review recorded. Opening allocations remain proposals; withdrawals are still disabled." : "Rejection recorded. Submit corrected evidence as a new case.")
    setItems((await request("")).items)
  })
  const fingerprint = () => run(async () => {
    const parsed = JSON.parse(statement || JSON.stringify(template))
    if (!["providus", "paystack"].includes(parsed.provider) || !accountReference.trim()) throw new Error("Choose the provider in the JSON and enter the actual merchant/pool account reference")
    parsed.accountFingerprint = await hash(new TextEncoder().encode(`${parsed.provider}:${accountReference.trim()}`))
    setStatement(JSON.stringify(parsed, null, 2)); setAccountReference("")
  })
  const selectDocument = (file: File | undefined) => {
    if (!file) return
    void run(async () => {
      if (file.size > 20 * 1024 * 1024) throw new Error("Use a statement document smaller than 20 MB")
      const digest = await hash(await file.arrayBuffer())
      const parsed = JSON.parse(statement || JSON.stringify(template))
      parsed.statementSha256 = digest
      setStatement(JSON.stringify(parsed, null, 2))
      setNotice("Document fingerprint recorded locally. The original file was not uploaded; retain it in your restricted evidence vault.")
    })
  }

  return (
    <main className="space-y-5 p-5 sm:p-8">
      <TreasurySubnav title="Opening reconciliation review" subtitle="Import evidence, investigate differences and record a separate administrator's review." loading={busy} onRefresh={() => void load()} />
      <div className="rounded-lg border border-amber-300 bg-amber-50 p-4 text-sm">
        <strong>No payout authorization.</strong> Imported statements and opening allocations are staff-supplied evidence, not bank-certified backing.
        Confirm the contracted pool and units independently. Reviewed period-end snapshots must not be added together.
        Do not enter credentials, full bank statements or customer identity documents in the JSON.
      </div>
      {error && <p role="alert" className="rounded border border-red-300 bg-red-50 p-3">{error}</p>}
      {notice && <p role="status" className="rounded border border-green-300 bg-green-50 p-3">{notice}</p>}
      <section className="space-y-2 rounded-xl border bg-white p-5">
        <h2 className="text-lg font-bold">Providus cash evidence</h2>
        {cashError && <p role="alert" className="text-sm text-red-700">{cashError}</p>}
        {cash ? <>
          <p className="text-sm">{cash.notice}</p>
          <p className="text-sm">Merchant wallet ({cash.observation.environment}) at {new Date(cash.observation.observedAt).toLocaleString()}: available {koboMoney(cash.observation.availableKobo)}
            {cash.observation.bookedKobo !== undefined && <> · booked {koboMoney(cash.observation.bookedKobo)}</>}.</p>
          {cash.latestReviewedStatement ? <p className="text-sm">Latest reviewed statement at {new Date(cash.latestReviewedStatement.asOf).toLocaleString()}: closing {koboMoney(cash.latestReviewedStatement.closingKobo)}. <button type="button" className="underline" disabled={busy} onClick={() => void selectCase(cash.latestReviewedStatement!.caseId)}>View review</button></p>
            : <p className="text-sm">No reviewed statement for this environment.</p>}
        </> : !cashError && <p className="text-sm">Loading Providus cash observation.</p>}
      </section>
      <section className="space-y-2 rounded-xl border bg-white p-5">
        <h2 className="text-lg font-bold">Internal funding tracking</h2>
        {tracking ? <>
          <p className="text-sm">{tracking.notice}</p>
          <p className="text-sm">As of {new Date(tracking.asOf).toLocaleString()} · Balance mismatches: {tracking.mismatchedContainers} · Orphaned allocations: {tracking.orphanedContainers} · Negative balances: {tracking.negativeContainers}</p>
          <p className="text-sm">Unlinked bank credits: {tracking.unlinkedBankCredits} · Unlinked booking debits: {tracking.unlinkedBookingDebits}. These counts include records created before tracking began.</p>
          <p className="text-sm">Unlinked withdrawal debits: {tracking.unlinkedWithdrawalDebits} · Failed withdrawals without a linked return: {tracking.unlinkedWithdrawalReturns}. Historical records are included; returned funds remain unknown.</p>
          {tracking.sources.length ? <ul className="text-sm">
            {tracking.sources.map(source => <li key={`${source.product}:${source.provider}:${source.environment}`}>
              {source.product} · {source.provider} · {source.environment}: {koboMoney(source.amountKobo)}
            </li>)}
          </ul> : <p className="text-sm">No tracked positive balances.</p>}
        </> : <p className="text-sm">Funding tracking report unavailable or loading.</p>}
      </section>
      {canManage && (
        <section className="space-y-3 rounded-xl border bg-white p-5">
          <h2 className="text-lg font-bold">Import a normalized statement</h2>
          <p className="text-sm">All amounts are integer kobo strings. Period start is included; period end is excluded. Maximum 500 entries.
            Customer deposits match existing successful wallet credits by provider/reference or an explicit transaction UUID.
            Other movements require a category and supportingReference. Unexplained amounts prevent acceptance.</p>
          <button type="button" disabled={busy} className="rounded border px-3 py-2" onClick={() => setStatement(JSON.stringify(template, null, 2))}>Load example format</button>
          <label className="block text-sm">Statement JSON
            <textarea aria-label="Statement JSON" value={statement} disabled={busy} onChange={(event) => setStatement(event.target.value)} rows={16} className="mt-1 w-full rounded border p-3 font-mono text-xs" />
          </label>
          <div className="flex flex-wrap items-end gap-3">
            <label className="text-sm">Pool account reference (hashed locally)
              <input value={accountReference} disabled={busy} onChange={(event) => setAccountReference(event.target.value)} autoComplete="off" className="mt-1 block rounded border p-2" />
            </label>
            <button type="button" disabled={busy || !accountReference.trim()} onClick={() => void fingerprint()} className="rounded border px-3 py-2">Set account fingerprint</button>
            <label className="text-sm">Original statement file (fingerprint only)
              <input type="file" disabled={busy} className="mt-1 block text-sm" onChange={(event) => { const file = event.target.files?.[0]; event.target.value = ""; selectDocument(file) }} />
            </label>
          </div>
          <button type="button" disabled={busy || !statement.trim()} onClick={() => void submit()} className="rounded bg-emerald-700 px-4 py-2 text-white disabled:opacity-50">Import for reconciliation</button>
        </section>
      )}
      <section className="space-y-3 rounded-xl border bg-white p-5">
        <h2 className="text-lg font-bold">Latest 50 cases</h2>
        <ul className="space-y-2">
          {items.map((item) => <li key={item.id}>
            <button type="button" disabled={busy} onClick={() => void selectCase(item.id)} className="w-full rounded border p-3 text-left text-sm">
              <strong>{item.provider} / {item.environment} / {item.status}</strong> — {item.issue_count} discrepancies
              <span className="block break-all text-xs">{item.id} · submitted by #{item.submitted_by} · {item.period_start} to {item.period_end}</span>
            </button>
          </li>)}
          {!items.length && <li className="text-sm">No cases loaded. Refresh to retry if loading failed.</li>}
        </ul>
      </section>
      {detail && (
        <section className="space-y-3 rounded-xl border bg-white p-5">
          <h2 className="text-lg font-bold">Case {detail.id}</h2>
          <p className="text-sm">Status: {detail.status}. Submitter #{detail.submitted_by}. Reviewer: {detail.reviewed_by ?? "not reviewed"}.</p>
          <p className="break-all text-xs">Evidence document SHA256: {detail.statement_sha256}<br />Normalized payload SHA256: {detail.payload_hash}</p>
          <p className="text-sm">Private evidence reference: {detail.payload.evidenceReference}</p>
          <p className="text-sm">Statement cash difference: {detail.findings.cashDifferenceKobo} kobo.
            Allocation difference: {detail.findings.allocationDifferenceKobo} kobo.
            Manually classified movements: {detail.findings.manuallyClassifiedMovements}.</p>
          <ul className="list-disc pl-5 text-sm">{detail.findings.issues.map((issue, index) => <li key={index}>{issue}</li>)}</ul>
          <details><summary className="cursor-pointer font-semibold">Deposit matches and proposed opening allocations</summary>
            <pre className="mt-2 overflow-auto rounded bg-gray-50 p-3 text-xs">{JSON.stringify({ matches: detail.findings.matches, proposedAllocations: detail.payload.proposedAllocations }, null, 2)}</pre>
          </details>
          {detail.review_reason && <p className="text-sm">Review reason: {detail.review_reason}</p>}
          {detail.review_attestations && <p className="text-xs">Reviewer confirmations: {Object.keys(detail.review_attestations).join(", ")}.</p>}
          {canManage && detail.status === "submitted" && (
            <div className="space-y-3 border-t pt-3">
              <p className="text-sm">A different active administrator must inspect the original statement, historical source matches, pool contract and proposed allocations.
                Review does not create customer money, operator credit eligibility or transfer liquidity.</p>
              <label className="block text-sm">Review reason
                <textarea value={reason} onChange={(event) => setReason(event.target.value)} disabled={busy} minLength={10} maxLength={500} className="mt-1 block w-full rounded border p-2" />
              </label>
              <label className="block text-sm">Your administrator password
                <input type="password" autoComplete="current-password" value={password} disabled={busy} onChange={(event) => setPassword(event.target.value)} className="mt-1 block rounded border p-2" />
              </label>
              <fieldset disabled={busy} className="space-y-2 text-sm">
                <legend className="mb-2 font-semibold">Required independent review confirmations</legend>
                {Object.entries(confirmations).map(([key, label]) => (
                  <label key={key} className="flex items-start gap-2">
                    <input type="checkbox" checked={attestations[key] === true}
                      onChange={(event) => setAttestations((previous) => ({ ...previous, [key]: event.target.checked }))} />
                    {label}
                  </label>
                ))}
              </fieldset>
              <div className="flex flex-wrap gap-3">
                <button type="button" disabled={busy || detail.findings.issues.length > 0 || reason.trim().length < 10 || !password ||
                  !Object.keys(confirmations).every((key) => attestations[key] === true)} onClick={() => void review("reviewed")} className="rounded bg-emerald-700 px-4 py-2 text-white disabled:opacity-50">Record independent review</button>
                <button type="button" disabled={busy || reason.trim().length < 10 || !password} onClick={() => void review("rejected")} className="rounded border border-red-300 px-4 py-2 disabled:opacity-50">Reject evidence</button>
              </div>
            </div>
          )}
        </section>
      )}
    </main>
  )
}
