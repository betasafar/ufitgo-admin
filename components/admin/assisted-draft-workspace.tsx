"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import { Button } from "@/components/ui/button"
import { AssistedDraft, AssistedDraftFields, draftRequest, DraftRequestError, fetchAssistedDraft, isAssistedDraft, object } from "@/lib/assisted-draft"

interface DraftItem { id: string; updatedAt: string; expiresAt: string; needsPairing: boolean }
const identityLabels: Record<string, string> = { firstName: "first name", lastName: "last name", dateOfBirth: "date of birth" }
const serviceLabels: Record<string, string> = {
  marketplace: "Travel marketplace", ufitflex: "UfitFlex", target_savings: "Target savings",
  wefit_save: "WeFitSave", pilgrim_fx: "Pilgrim FX",
}
function isDraftItem(value: unknown): value is DraftItem {
  return object(value) && typeof value.id === "string" && /^[a-f0-9-]{36}$/.test(value.id) &&
    typeof value.updatedAt === "string" && Number.isFinite(Date.parse(value.updatedAt)) &&
    typeof value.expiresAt === "string" && Number.isFinite(Date.parse(value.expiresAt)) && typeof value.needsPairing === "boolean"
}

export function AssistedDraftWorkspace({ sessionId, onUnsavedChange }: { sessionId?: string; onUnsavedChange?: (value: boolean) => void }) {
  const [items, setItems] = useState<DraftItem[]>([])
  const [page, setPage] = useState(1)
  const [hasMore, setHasMore] = useState(false)
  const [draft, setDraft] = useState<AssistedDraft | null>(null)
  const [error, setError] = useState("")
  const [busy, setBusy] = useState(false)
  const [waiting, setWaiting] = useState(false)
  const alive = useRef(true)
  const generation = useRef(0)
  const load = useCallback(async (draftId?: string) => {
    const current = ++generation.current
    setBusy(true); setError("")
    try {
      if (draftId) {
        const value = await fetchAssistedDraft(draftId)
        if (alive.current && current === generation.current) { setDraft(value); setWaiting(false) }
      } else {
        const value = await draftRequest(`drafts?page=${page}`)
        if (!object(value) || !Array.isArray(value.items) || !value.items.every(isDraftItem) ||
            value.page !== page || typeof value.hasMore !== "boolean") throw new Error("Invalid draft list response.")
        if (alive.current && current === generation.current) { setItems(value.items); setHasMore(value.hasMore) }
      }
    } catch (failure) { if (alive.current && current === generation.current) setError(failure instanceof Error ? failure.message : "Drafts unavailable. Refresh before continuing.") }
    finally { if (alive.current && current === generation.current) setBusy(false) }
  }, [page])
  useEffect(() => { alive.current = true; void load(); return () => { alive.current = false; generation.current++ } }, [load])
  useEffect(() => {
    if (!sessionId) return
    let cancelled = false, running = false, found = false
    const find = async () => {
      if (running || found || document.visibilityState !== "visible") return
      running = true
      try {
        const value = await draftRequest(`sessions/${sessionId}/draft`)
        if (!object(value) || (value.draft !== null && !isAssistedDraft(value.draft))) throw new Error("Invalid session draft response.")
        if (!cancelled) {
          if (value.draft === null) setWaiting(true)
          else {
            const current = value.draft
            found = true
            setWaiting(false)
            setDraft((previous) => previous?.id === current.id ? previous : current)
          }
        }
      } catch (failure) { if (!cancelled) setError(failure instanceof Error ? failure.message : "Cannot load the approved session's draft.") }
      finally { running = false }
    }
    void find()
    const timer = setInterval(() => void find(), 5000)
    return () => { cancelled = true; clearInterval(timer) }
  }, [sessionId])
  return <section className="space-y-4">
    {error && <p role="alert" className="text-red-700">{error}</p>}
    {waiting && !draft && <p role="status" className="rounded-xl border border-dashed p-5 text-sm text-gray-600">Waiting for the customer to start or resume their draft in the app.</p>}
    {draft && <AssistedDraftEditor key={draft.id} initial={draft} onClose={() => setDraft(null)} onUnsavedChange={onUnsavedChange} />}
    <details open={!sessionId && !draft} className="rounded-xl border bg-white p-4">
    <summary className="cursor-pointer text-sm font-semibold">Saved drafts</summary>
    <div className="mt-4 space-y-3">
    <p className="text-xs text-gray-500">Saved for 7 days. Customer approval is required to reopen.</p>
    <Button disabled={busy} onClick={() => void load()}>Refresh draft list</Button>
    {!items.length && !busy && <p>No saved drafts on this page.</p>}
    <ul className="space-y-2">{items.map((item) => <li key={item.id} className="flex flex-wrap items-center justify-between gap-2 rounded border p-3">
      <span>Draft {item.id.slice(0, 8)} · Updated {new Date(item.updatedAt).toLocaleString()}</span>
      {item.needsPairing ? <span>Customer must pair again to resume</span> :
        <Button disabled={busy || draft !== null} onClick={() => void load(item.id)}>Open draft</Button>}
    </li>)}</ul>
    <div className="flex gap-2">
      <Button disabled={busy || draft !== null || page === 1} onClick={() => setPage(page - 1)}>Previous drafts</Button>
      <Button disabled={busy || draft !== null || !hasMore} onClick={() => setPage(page + 1)}>Next drafts</Button>
    </div>
    </div>
    </details>
  </section>
}

export function AssistedDraftEditor({ initial, onClose, onUnsavedChange }: { initial: AssistedDraft; onClose: () => void; onUnsavedChange?: (value: boolean) => void }) {
  const [draft, setDraft] = useState(initial)
  const [fields, setFields] = useState<AssistedDraftFields>(initial.fields)
  const [dirty, setDirty] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  const [conflict, setConflict] = useState(false)
  const [accessLost, setAccessLost] = useState(false)
  const alive = useRef(true)
  const revision = useRef(0)
  const running = useRef(false)
  useEffect(() => { alive.current = true; return () => { alive.current = false } }, [])
  useEffect(() => {
    onUnsavedChange?.(dirty || busy)
    return () => onUnsavedChange?.(false)
  }, [dirty, busy, onUnsavedChange])
  useEffect(() => {
    if (!dirty && !busy) return
    const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = "" }
    const navigate = (event: MouseEvent) => {
      if (!(event.target instanceof Element) || !event.target.closest("a[href]")) return
      if (!window.confirm("Leave this page and discard unsaved draft edits?")) { event.preventDefault(); event.stopPropagation() }
    }
    window.addEventListener("beforeunload", warn)
    document.addEventListener("click", navigate, true)
    return () => { window.removeEventListener("beforeunload", warn); document.removeEventListener("click", navigate, true) }
  }, [dirty, busy])
  useEffect(() => {
    let cancelled = false, checking = false
    const check = async () => {
      if (checking || busy || document.visibilityState !== "visible") return
      checking = true
      try {
        const current = await fetchAssistedDraft(draft.id)
        if (!cancelled) {
          setAccessLost(false)
          if (current.version !== draft.version && dirty) {
            setConflict(true); setError("Draft changed in another window. Reload before saving; your edits were not applied.")
          } else if (!dirty) { setDraft(current); setFields(current.fields) }
        }
      } catch (failure) {
        if (!cancelled) {
          setAccessLost(true)
          setError(failure instanceof Error ? failure.message : "Draft access cannot be confirmed. Pair again before continuing.")
        }
      } finally { checking = false }
    }
    const timer = setInterval(() => void check(), 5000)
    return () => { cancelled = true; clearInterval(timer) }
  }, [draft.id, draft.version, dirty, busy])
  const save = useCallback(async () => {
    if (running.current || conflict || accessLost || draft.status !== "draft" || draft.customerAccountCreated) return
    running.current = true
    const snapshot = revision.current
    setBusy(true); setError("")
    try {
      const current = await draftRequest(`drafts/${draft.id}`, { version: draft.version, ...fields })
      if (!isAssistedDraft(current) || current.id !== draft.id || current.version !== draft.version + 1 ||
          current.sessionId !== draft.sessionId || current.status !== "draft" || current.needsPairing)
        throw new Error("Invalid save response. Reload to confirm whether changes were saved.")
      if (alive.current) {
        setDraft(current)
        if (snapshot === revision.current) { setFields(current.fields); setDirty(false) }
      }
    } catch (failure) {
      if (alive.current) {
        setError(failure instanceof Error ? failure.message : "Save interrupted. Reload the latest draft before retrying.")
        setConflict(failure instanceof DraftRequestError && failure.status === 409)
        if (failure instanceof DraftRequestError && [401, 403, 404].includes(failure.status)) setAccessLost(true)
      }
    } finally { running.current = false; if (alive.current) setBusy(false) }
  }, [conflict, accessLost, draft.id, draft.status, draft.version, fields])
  useEffect(() => {
    if (!dirty || busy || error || conflict || accessLost) return
    const timer = setTimeout(() => void save(), 1000)
    return () => clearTimeout(timer)
  }, [dirty, busy, error, conflict, accessLost, save])
  const reload = async () => {
    if (running.current || (dirty && !window.confirm("Reload the saved draft and discard your unsaved edits?"))) return
    running.current = true; setBusy(true)
    try {
      const current = await fetchAssistedDraft(draft.id)
      if (alive.current) { revision.current++; setDraft(current); setFields(current.fields); setDirty(false); setError(""); setConflict(false); setAccessLost(false) }
    } catch (failure) { if (alive.current) { setAccessLost(true); setError(failure instanceof Error ? failure.message : "Reload failed. Do not proceed.") } }
    finally { running.current = false; if (alive.current) setBusy(false) }
  }
  const duplicate = Object.values(draft.duplicateReview).some(Boolean)
  const review = draft.identityReview
  const blocked = accessLost || conflict || Boolean(error) || duplicate || Boolean(review?.mismatches.length)
  const next = accessLost ? "Ask the customer to pair again." :
    conflict ? "Reload the saved draft before continuing." :
    error ? "Resolve the error and reload to check saved details." :
    busy || dirty ? "Finish saving the customer details." :
    draft.activation?.environment === "sandbox" && draft.activation.completed ? "Sandbox setup complete. This is not a live financial account." :
    draft.activation?.completed ? "Setup complete. Ask the customer to finish in their app." :
    ["processing","pending"].includes(draft.activation?.bankStatus || "") ? "Bank confirmation pending. Contact support; do not open another account." :
    draft.customerAccountCreated ? "Account saved. Ask the customer to finish bank setup in their app." :
    duplicate ? "Resolve the possible duplicate with support." :
    review?.mismatches.length ? "Contact support to correct identity records. Confirmation is blocked." :
    !fields.firstName.trim() || !fields.lastName.trim() ? "Enter the customer's basic details below." :
    review?.confirmed ? draft.activation?.available === true
      ? "Ask the customer to tap Activate my account in their app. Give them privacy."
      : "Draft confirmed. Account activation is not enabled in this environment." :
    !review?.ninVerified ? "Ask the customer to open Verify and confirm in their app." :
    "Ask the customer to select services and confirm in their app. Bank services need matching BVN."
  return <div className="space-y-5 rounded-2xl border bg-white p-5 sm:p-6">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h3 className="text-lg font-semibold">{draft.customerAccountCreated ? "Customer setup progress" : "Customer basic details"}</h3>
      <p role="status" className="text-xs text-gray-600">{busy ? "Saving / loading…" : error ? "Not confirmed saved" : dirty ? "Unsaved changes" : `Saved · Version ${draft.version}`}</p>
    </div>
    <div className={`rounded-xl p-4 ${blocked ? "bg-amber-50 text-amber-950" : "bg-emerald-50 text-emerald-950"}`} aria-live="polite">
      <p className="text-xs font-semibold uppercase tracking-wide">Next step</p>
      <p className="mt-1 text-sm font-medium">{next}</p>
    </div>
    {error && <p role="alert" className="text-red-700">{error}</p>}
    {!accessLost && duplicate && <p role="alert" className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900">Possible existing account or another draft. Contact support; do not create another account.</p>}
    {accessLost && <p className="text-sm text-gray-600">Details hidden until customer approval can be confirmed.</p>}
    {!accessLost && <form className="grid gap-3 sm:grid-cols-2" onSubmit={(event) => { event.preventDefault(); void save() }}>
      {([
        ["firstName", "First name", 100], ["lastName", "Last name", 100], ["email", "Email (optional for draft)", 254],
        ["phone", "Phone (unverified)", 40], ["location", "Location", 200],
      ] as const).map(([key, label, maxLength]) => <label key={key} className="space-y-1 text-sm">
        <span>{label}</span>
        <input className="w-full rounded-xl border bg-white p-3 disabled:bg-gray-50 disabled:text-gray-500" autoComplete="off" type={key === "email" ? "email" : key === "phone" ? "tel" : "text"}
          value={fields[key]} maxLength={maxLength} disabled={conflict || draft.customerAccountCreated || draft.status !== "draft" ||
            (Boolean(draft.identityReview?.ninVerified) && (key === "firstName" || key === "lastName"))} onChange={(event) => {
            revision.current++; setFields((current) => ({ ...current, [key]: event.target.value })); setDirty(true)
          }} />
      </label>)}
      {!draft.customerAccountCreated && <Button type="submit" disabled={busy || !dirty || conflict}>Save details now</Button>}
    </form>}
    {!accessLost && review && <section className="space-y-3 border-t pt-5">
      <h4 className="font-bold">Customer identity review</h4>
      <dl className="grid grid-cols-3 gap-2 text-sm">
        {[["NIN", review.ninVerified ? "Verified" : "Waiting"], ["BVN", review.bvnVerified ? "Verified" : "Not verified"], ["Confirmation", review.confirmed ? "Confirmed" : review.mismatches.length ? "Blocked" : "Waiting"]].map(([label, status]) =>
          <div key={label} className="rounded-xl border p-3"><dt className="text-xs text-gray-500">{label}</dt><dd className="mt-1 font-medium">{status}</dd></div>)}
      </dl>
      {review.details && <p className="text-sm text-gray-600">{review.details.firstName} {review.details.lastName} · DOB {review.details.dateOfBirth}</p>}
      {review.mismatches.length > 0 && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-800">Identity mismatch: {review.mismatches.map((field) => identityLabels[field] || field).join(", ")}. You cannot override this review.</p>}
      <div className="flex flex-wrap gap-2 text-xs">{review.selectedServices.map((service) => <span key={service} className="rounded-full bg-gray-100 px-3 py-1">
        {serviceLabels[service] || service}
      </span>)}</div>
      <p className="text-xs text-gray-500">Live checks and confirmation happen on the customer&apos;s app.</p>
    </section>}
    {!accessLost && draft.customerAccountCreated && <dl className="grid grid-cols-3 gap-2 text-sm">
      {[["Account", "Created"], ["Private security", "Configured"], ["Bank", draft.activation?.bankStatus === "active" ? "Active" : draft.activation?.bankStatus === "not_required" ? "Not needed" : ["processing","pending"].includes(draft.activation?.bankStatus || "") ? "Pending" : "Customer action"]].map(([label,status]) =>
        <div key={label} className="rounded-xl border p-3"><dt className="text-xs text-gray-500">{label}</dt><dd className="mt-1 font-medium">{status}</dd></div>)}
    </dl>}
    <p className="text-xs text-gray-500">{draft.customerAccountCreated ? "Credentials stay private. Bank/device transaction gates still apply. Phone remains unverified." : "Draft only until the customer activates. Phone remains unverified."}</p>
    <div className="flex flex-wrap gap-2">
      <Button disabled={busy} onClick={() => void reload()}>Reload saved draft</Button>
      <Button variant="outline" disabled={busy} onClick={() => {
        if (!dirty || window.confirm("Close this draft and discard your unsaved edits?")) onClose()
      }}>Close draft</Button>
    </div>
  </div>
}
