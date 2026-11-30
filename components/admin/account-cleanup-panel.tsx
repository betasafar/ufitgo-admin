"use client"

import { useState } from "react"
import { Button } from "@/components/ui/button"

interface Customer { id: string; email: string; firstName?: string | null; lastName?: string | null }
interface LaunchInventory {
  database: string
  schema: string
  scope: string
  warning: string
  tables: { table: string; count: string | null; note: string }[]
}
interface Preview {
  user: { id: string; email: string; name: string }
  counts: { table: string; count: number }[]
  blockers: string[]
  reviewedBlockers: string[]
  previewToken: string
  financialReview: {
    alreadyExcluded: boolean
    hasFinancialHistory: boolean
    revenueToExclude: number
    bookingCollectionsToExclude: number
  }
}
type CleanupAction = "delete" | "exclude_test_financials" | "restore_financials"
interface Audit {
  id: string; actorId: number; targetUserId: string; reason: string; createdAt: string; action: CleanupAction
  financialImpact?: { revenueToExclude: number } | null
}

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}
function customer(value: unknown): value is Customer {
  return record(value) && typeof value.id === "string" && typeof value.email === "string" &&
    (value.firstName == null || typeof value.firstName === "string") &&
    (value.lastName == null || typeof value.lastName === "string")
}
function launchInventory(value: unknown): value is LaunchInventory {
  return record(value) && typeof value.database === "string" && typeof value.schema === "string" && typeof value.scope === "string" &&
    typeof value.warning === "string" && Array.isArray(value.tables) &&
    value.tables.every((item: unknown) => record(item) && typeof item.table === "string" &&
      (item.count === null || (typeof item.count === "string" && /^\d+$/.test(item.count))) &&
      typeof item.note === "string")
}
function customerList(value: unknown): value is { data: Customer[]; totalPages: number } {
  return record(value) && Array.isArray(value.data) && value.data.every(customer) &&
    typeof value.totalPages === "number" && Number.isInteger(value.totalPages) && value.totalPages >= 0
}
function cleanupPreview(value: unknown): value is Preview {
  return record(value) && record(value.user) && typeof value.user.id === "string" &&
    typeof value.user.email === "string" && typeof value.user.name === "string" &&
    typeof value.previewToken === "string" && value.previewToken.length > 0 &&
    record(value.financialReview) && typeof value.financialReview.alreadyExcluded === "boolean" &&
    typeof value.financialReview.hasFinancialHistory === "boolean" &&
    typeof value.financialReview.revenueToExclude === "number" && Number.isFinite(value.financialReview.revenueToExclude) &&
    typeof value.financialReview.bookingCollectionsToExclude === "number" && Number.isFinite(value.financialReview.bookingCollectionsToExclude) &&
    Array.isArray(value.blockers) && value.blockers.every((item) => typeof item === "string") &&
    Array.isArray(value.reviewedBlockers) && value.reviewedBlockers.every((item) => typeof item === "string") &&
    Array.isArray(value.counts) && value.counts.every((item: unknown) => record(item) &&
      typeof item.table === "string" && typeof item.count === "number" && Number.isInteger(item.count) && item.count > 0)
}
function cleanupHistory(value: unknown): value is Audit[] {
  return Array.isArray(value) && value.every((item: unknown) => record(item) &&
    typeof item.id === "string" && typeof item.actorId === "number" &&
    typeof item.targetUserId === "string" && typeof item.reason === "string" && typeof item.createdAt === "string" &&
    (item.financialImpact == null || (record(item.financialImpact) && typeof item.financialImpact.revenueToExclude === "number" &&
      Number.isFinite(item.financialImpact.revenueToExclude))) &&
    (item.action === "delete" || item.action === "exclude_test_financials" || item.action === "restore_financials"))
}
function cleanupResult(value: unknown): value is { success: true; auditId: string; action: CleanupAction } {
  return record(value) && value.success === true && typeof value.auditId === "string" && value.auditId.length > 0 &&
    (value.action === "delete" || value.action === "exclude_test_financials" || value.action === "restore_financials")
}

async function request<T>(path: string, validate: (value: unknown) => value is T, body?: unknown): Promise<T> {
  const response = await fetch(`/api/admin/${path}`, {
    method: body === undefined ? "GET" : "POST",
    headers: body === undefined ? undefined : { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
    cache: "no-store",
  })
  const payload: unknown = await response.json()
  if (!response.ok) throw new Error(record(payload) && typeof payload.message === "string" ? payload.message : "Request failed. Check cleanup history before retrying.")
  if (!validate(payload)) throw new Error("Invalid service response. Check cleanup history before retrying.")
  return payload
}

export function AccountCleanupPanel() {
  const [search, setSearch] = useState("")
  const [customers, setCustomers] = useState<Customer[]>([])
  const [page, setPage] = useState(1)
  const [totalPages, setTotalPages] = useState(0)
  const [preview, setPreview] = useState<Preview | null>(null)
  const [reason, setReason] = useState("")
  const [confirmation, setConfirmation] = useState("")
  const [password, setPassword] = useState("")
  const [backupConfirmed, setBackupConfirmed] = useState(false)
  const [includeReviewedTravelers, setIncludeReviewedTravelers] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  const [notice, setNotice] = useState("")
  const [history, setHistory] = useState<Audit[]>([])
  const [inventory, setInventory] = useState<LaunchInventory | null>(null)

  async function run(action: () => Promise<void>) {
    setBusy(true); setError(""); setNotice("")
    try { await action() }
    catch (error) { setError(error instanceof Error ? error.message : "Cleanup request failed.") }
    finally { setBusy(false); setPassword("") }
  }
  const find = (nextPage = 1) => run(async () => {
    const result = await request(
      `customers?search=${encodeURIComponent(search)}&page=${nextPage}&limit=10`, customerList,
    )
    setCustomers(result.data); setPage(nextPage); setTotalPages(result.totalPages)
  })
  const select = (customer: Customer) => run(async () => {
    setPreview(null); setConfirmation(""); setReason(""); setBackupConfirmed(false); setIncludeReviewedTravelers(false)
    const result = await request(`account-cleanup/${customer.id}/preview`, cleanupPreview, {})
    if (result.user.id !== customer.id) throw new Error("Preview does not match the selected customer. Nothing was deleted.")
    setPreview(result)
  })
  const loadHistory = () => run(async () => setHistory(await request("account-cleanup/history", cleanupHistory)))
  const loadInventory = () => run(async () => {
    setInventory(null)
    setInventory(await request("account-cleanup/launch-inventory", launchInventory, {}))
  })
  const action: CleanupAction = preview?.financialReview.alreadyExcluded ? "restore_financials" :
    preview?.financialReview.hasFinancialHistory ? "exclude_test_financials" : "delete"
  const confirmationText = `${action === "delete" ? "DELETE" : action === "restore_financials" ? "RESTORE" : "EXCLUDE TEST"} ${preview?.user.email}`
  const canExecute = !busy && preview !== null && (action !== "delete" || preview.blockers.length === 0) && backupConfirmed &&
    (action !== "delete" || preview.reviewedBlockers.length === 0 || includeReviewedTravelers) &&
    confirmation === confirmationText && reason.trim().length >= 10 && reason.trim().length <= 500 && password.length > 0
  const execute = () => run(async () => {
    if (!canExecute || !preview) throw new Error("Complete the required confirmation, reason, backup acknowledgment and administrator password first.")
    const result = await request(`account-cleanup/${preview.user.id}/execute`, cleanupResult, {
      previewToken: preview.previewToken, reason, confirmation, password, action,
      ...(action === "delete" && includeReviewedTravelers ? { includeReviewedTravelers: true } : {}),
    })
    if (result.action !== action) throw new Error("Unexpected cleanup result. Check audit history before retrying.")
    if (action === "delete") setCustomers((current) => current.filter((customer) => customer.id !== preview.user.id))
    setPreview(null)
    setNotice(`Cleanup completed. Audit reference: ${result.auditId}. ${action === "delete" ? "Related local records were deleted transactionally." :
      action === "restore_financials" ? "Production reporting restored. Ledger and balances were not changed." :
      "Test activity excluded from revenue reports. Ledger, customer balances, provider cash and operator payables were retained."}`)
  })

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">Test account cleanup</h1>
      <section className="rounded-lg border border-amber-300 bg-amber-50 p-4">
        <h2 className="font-bold">Launch reset inventory</h2>
        <p className="mt-2 text-sm">Super Admin can inspect table counts before a reset is designed. This is read-only: it does not identify test records, classify data for deletion, or reset the database.</p>
        <Button type="button" className="mt-3" disabled={busy} onClick={() => void loadInventory()}>Review database inventory</Button>
        {inventory && <div className="mt-4">
          <p className="text-sm font-semibold">{inventory.scope} Database: {inventory.database}; schema: {inventory.schema}</p>
          <p className="mt-2 text-sm">{inventory.warning}</p>
          <p className="mt-2 text-sm">A reset button and force-delete option are not available until deletion and preservation rules are reviewed.</p>
          <div className="mt-3 max-h-96 overflow-auto">
            <table className="w-full text-left text-sm">
              <thead><tr><th>Table</th><th>Rows</th><th>Review status</th></tr></thead>
              <tbody>{inventory.tables.map((item) => <tr key={item.table}>
                <td>{item.table}</td><td>{item.count ?? "Unavailable"}</td><td>{item.note}</td>
              </tr>)}</tbody>
            </table>
          </div>
        </div>}
      </section>
      <p className="text-sm text-gray-600">Select an existing customer you have identified as a test account. No prior test tag is required. Super Admin has automatic access; other staff need the cleanup permission. Only eligible local customer records can be deleted.</p>
      <div className="rounded-lg border border-amber-300 bg-amber-50 p-4 text-sm">Eligible accounts can be permanently deleted. Financial accounts use reporting exclusion instead: the ledger and money owed stay protected. Provider accounts, bookings, uploads and unsupported dependencies block deletion. A Super Admin can opt in to delete reviewed unlinked traveler records. Use a maintenance window and a verified backup for deletion. No external provider or other service database is wiped by this tool.</div>
      {error && <p role="alert" className="rounded-lg bg-red-50 p-4 text-red-800">{error}</p>}
      {notice && <p role="status" className="rounded-lg bg-green-50 p-4 text-green-800">{notice}</p>}
      <form onSubmit={(event) => { event.preventDefault(); void find() }} className="flex gap-3">
        <input aria-label="Search customers" className="min-w-0 flex-1 rounded-lg border p-3" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Name, email or phone" />
        <Button type="submit" disabled={busy}>Search</Button>
      </form>
      <div className="space-y-2">
        {customers.map((customer) => (
          <div key={customer.id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-white p-4">
            <div><p className="font-semibold">{customer.firstName} {customer.lastName}</p><p>{customer.email}</p><p className="text-xs text-gray-500">{customer.id}</p></div>
            <Button disabled={busy} variant="outline" onClick={() => void select(customer)}>Preview cleanup</Button>
          </div>
        ))}
        {totalPages > 1 && <div className="flex items-center gap-3"><Button disabled={busy || page <= 1} onClick={() => void find(page - 1)}>Previous</Button><span>Page {page} of {totalPages}</span><Button disabled={busy || page >= totalPages} onClick={() => void find(page + 1)}>Next</Button></div>}
      </div>
      {preview && (
        <section className="space-y-4 rounded-xl border bg-white p-5">
          <h2 className="text-xl font-bold">Cleanup preview: {preview.user.name || preview.user.email}</h2>
          <p>{preview.user.email} · {preview.user.id}</p>
          <table className="w-full text-left text-sm"><thead><tr><th>Table</th><th>Related records</th></tr></thead><tbody>{preview.counts.map((item) => <tr key={item.table}><td className="py-1">{item.table}</td><td>{item.count}</td></tr>)}</tbody></table>
          {preview.blockers.length > 0 && (
            <div role="alert" className="rounded-lg bg-red-50 p-4"><h3 className="font-bold">Account deletion blocked. Nothing will be deleted.</h3><ul className="list-disc pl-5">{preview.blockers.map((blocker) => <li key={blocker}>{blocker}</li>)}</ul></div>
          )}
          {preview.reviewedBlockers.length > 0 && <div className="rounded-lg bg-amber-50 p-4">
            <h3 className="font-bold">Reviewed optional records</h3>
            <ul className="list-disc pl-5">{preview.reviewedBlockers.map((blocker) => <li key={blocker}>{blocker}</li>)}</ul>
            {action === "delete" && preview.blockers.length === 0 && <label className="mt-2 flex gap-2"><input type="checkbox" checked={includeReviewedTravelers} onChange={(event) => setIncludeReviewedTravelers(event.target.checked)} />Include these reviewed unlinked traveler records (Super Admin only)</label>}
          </div>}
          {action !== "delete" && <div className="rounded-lg border border-blue-200 bg-blue-50 p-4 text-sm">
            <h3 className="font-bold">{action === "restore_financials" ? "Already excluded as test data" : "Recommended: exclude test activity, keep the ledger"}</h3>
            <p>Earned revenue removed from production reporting: NGN {preview.financialReview.revenueToExclude.toLocaleString("en-NG")}. Booking collections excluded: NGN {preview.financialReview.bookingCollectionsToExclude.toLocaleString("en-NG")} (separate metric, not added to earned revenue).</p>
            <p>This affects this account&apos;s past and future activity in revenue, booking analytics and treasury revenue reports. Customer balances and operator payables stay protected. No refund, provider transfer, ledger deletion or account closure occurs. Do not use this for a customer with mixed real and test activity.</p>
            <p>Made a mistake? Preview this account again and restore production reporting.</p>
          </div>}
          {(action !== "delete" || preview.blockers.length === 0) && (
            <form onSubmit={(event) => { event.preventDefault(); void execute() }} className="space-y-4">
              <p className="text-sm">Preview expires in five minutes. Any account changes require a new preview. Verify that this is your intended test account.</p>
              <label className="block">Cleanup reason<textarea required minLength={10} maxLength={500} className="mt-1 block w-full rounded-lg border p-3" value={reason} onChange={(event) => setReason(event.target.value)} /></label>
              <label className="block">Type {confirmationText}<input required autoComplete="off" className="mt-1 block w-full rounded-lg border p-3" value={confirmation} onChange={(event) => setConfirmation(event.target.value)} /></label>
              <label className="block">Your administrator password<input required type="password" autoComplete="current-password" className="mt-1 block w-full rounded-lg border p-3" value={password} onChange={(event) => setPassword(event.target.value)} /></label>
              <label className="flex gap-2"><input type="checkbox" checked={backupConfirmed} onChange={(event) => setBackupConfirmed(event.target.checked)} />{action === "delete" ? "I have verified the backup, paused customer writes for this maintenance window, and identified this account as test data." :
                action === "restore_financials" ? "I have reviewed this account and want its activity included in production reports again." :
                "I have reviewed all this account's activity and confirm it belongs to testing, not a real customer. I understand balances and real-money obligations will remain protected."}</label>
              <Button type="submit" className="bg-red-700 text-white hover:bg-red-800" disabled={!canExecute}>{action === "delete" ? "Permanently delete selected account" : action === "restore_financials" ? "Restore production reporting" : "Exclude test activity from reports"}</Button>
            </form>
          )}
          <Button variant="outline" disabled={busy} onClick={() => setPreview(null)}>Close preview</Button>
        </section>
      )}
      <section className="space-y-3">
        <Button variant="outline" disabled={busy} onClick={() => void loadHistory()}>Load cleanup history</Button>
        <p className="text-sm text-gray-600">If a request times out, check this history before retrying. Only successful committed cleanups appear here.</p>
        {history.map((item) => <article key={item.id} className="rounded-lg border p-3 text-sm"><p>{item.createdAt} · Admin {item.actorId} · User {item.targetUserId}</p><p>{item.action === "delete" ? "Account deleted" : item.action === "restore_financials" ? "Production reporting restored" : "Test financial activity excluded (ledger retained)"}</p>{item.action === "exclude_test_financials" && item.financialImpact && <p>Earned revenue excluded at review: NGN {item.financialImpact.revenueToExclude.toLocaleString("en-NG")}</p>}<p>{item.reason}</p><p className="text-xs">{item.id}</p></article>)}
      </section>
    </div>
  )
}
