"use client"

import { useEffect, useMemo, useState } from "react"
import { Loader2 } from "lucide-react"
import { AppSelect } from "@/components/ui/app-select"
import { fetchReadiness, type Readiness } from "@/components/operators/operator-payment-readiness"
import { resolveEffectiveCommission, type CommissionRule } from "@/lib/commissions"

export type PublishCandidate = { id: string; title: string; variantLabel?: string; price?: number | string; reviewStatus?: string }
export type PolicyChoice = "keep" | "standard" | string

type OperatorPolicy = { id: string; title?: string; version?: number; status?: string; ownerType?: string; policyType?: string }

const stateLabel: Record<string, string> = { draft: "Draft", rejected: "Returned", pending: "Awaiting review" }
const money = (value?: number | string) => `₦${Number(value ?? 0).toLocaleString("en-NG")}`

// One confirmation for publishing several of one operator's unpublished packages.
export function BulkPublishDialog({ operatorId, operatorName, packages, skippedCount, onCancel, onApply }: {
  operatorId: string | number
  operatorName: string
  packages: PublishCandidate[]
  skippedCount: number
  onCancel: () => void
  onApply: (mode: "submit" | "publish", policy: PolicyChoice) => Promise<void>
}) {
  const [policies, setPolicies] = useState<OperatorPolicy[]>([])
  const [commissions, setCommissions] = useState<CommissionRule[] | null>(null)
  const [readiness, setReadiness] = useState<Readiness | null>(null)
  const [policy, setPolicy] = useState<PolicyChoice>("keep")
  const [busy, setBusy] = useState<"submit" | "publish" | null>(null)

  useEffect(() => {
    let active = true
    fetch(`/api/admin/operator-policies?operatorId=${encodeURIComponent(String(operatorId))}`, { cache: "no-store" })
      .then((response) => response.json().catch(() => null))
      .then((payload) => {
        if (!active || !Array.isArray(payload?.data)) return
        setPolicies((payload.data as OperatorPolicy[]).filter((item) =>
          item.status === "published" && (!item.ownerType || item.ownerType === "operator") && (!item.policyType || item.policyType === "operator_cancellation_refund")))
      })
      .catch(() => undefined)
    fetch("/api/admin/commissions", { cache: "no-store" })
      .then((response) => (response.ok ? response.json() : null))
      .then((payload) => { if (active) setCommissions(Array.isArray(payload) ? payload : Array.isArray(payload?.data) ? payload.data : null) })
      .catch(() => undefined)
    void fetchReadiness(operatorId).then((result) => { if (active) setReadiness(result) })
    return () => { active = false }
  }, [operatorId])

  const commissionNotes = useMemo(() => {
    if (!commissions) return null
    const resolved = packages.map((pkg) => resolveEffectiveCommission(commissions, pkg.id, operatorId))
    return {
      labels: Array.from(new Set(resolved.map((result) => result.label))),
      warnings: Array.from(new Set(resolved.flatMap((result) => (result.warning ? [result.warning] : [])))),
    }
  }, [commissions, packages, operatorId])

  async function run(mode: "submit" | "publish") {
    setBusy(mode)
    try { await onApply(mode, policy) } finally { setBusy(null) }
  }

  const policyOptions = [
    { value: "keep", label: "Keep each package's current policy (UfitGo standard if none)" },
    { value: "standard", label: "UfitGo standard policy for all" },
    ...policies.map((item) => ({ value: item.id, label: `${item.title || "Operator policy"}${item.version ? ` (v${item.version})` : ""}` })),
  ]

  return (
    <div role="dialog" aria-modal="true" aria-label="Publish packages" className="fixed inset-0 z-50 flex items-center justify-center bg-[#17201c]/45 p-3">
      <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-xl bg-white p-6 shadow-2xl">
        <h2 className="font-brand text-lg font-bold text-[#17201c]">Publish {packages.length} package{packages.length === 1 ? "" : "s"} for {operatorName}</h2>
        <p className="mt-2 text-sm leading-6 text-[#52605a]">
          Each package is checked against the normal publishing rules. One that is missing details is skipped with the reason, and the others carry on.
          {skippedCount > 0 && ` ${skippedCount} selected package${skippedCount === 1 ? " is" : "s are"} already live or approved and left out.`}
        </p>

        <ul className="mt-4 max-h-44 divide-y divide-[#edf1ef] overflow-y-auto rounded-lg border border-[#dbe2de]">
          {packages.map((pkg) => (
            <li key={pkg.id} className="flex items-center justify-between gap-3 px-3 py-2 text-sm">
              <span className="min-w-0 truncate font-semibold text-[#17201c]">
                {pkg.title}
                {pkg.variantLabel && <span className="ml-2 rounded bg-[#fff4d6] px-1.5 py-0.5 text-[10px] font-bold text-[#8a5b00]">{pkg.variantLabel}</span>}
              </span>
              <span className="shrink-0 text-xs text-[#68716d]">{stateLabel[pkg.reviewStatus || "draft"] ?? "Draft"} · {money(pkg.price)}</span>
            </li>
          ))}
        </ul>

        <label className="mt-4 block text-xs font-bold uppercase tracking-[0.06em] text-[#78817d]">Cancellation policy
          <div className="mt-1 normal-case"><AppSelect value={policy} onValueChange={setPolicy} options={policyOptions} showOptionLabel /></div>
        </label>

        {commissionNotes && (
          <p className={`mt-4 rounded-lg p-3 text-sm font-semibold ${commissionNotes.warnings.length ? "bg-[#fff8e6] text-[#8a6116]" : "bg-[#f1f5f3] text-[#32443d]"}`}>
            UfitGo&apos;s commission: {commissionNotes.labels.join("; ")}.
            {commissionNotes.warnings.map((warning) => <span key={warning} className="mt-1 block font-normal">{warning}</span>)}
          </p>
        )}
        {readiness && (
          <p className={`mt-3 rounded-lg p-3 text-sm font-semibold ${readiness.ready ? "bg-[#eaf9f3] text-[#0c6b50]" : "bg-[#fff8e6] text-[#8a6116]"}`}>
            {readiness.ready
              ? "This partner can be paid under the current payout routing, so approved packages go live."
              : `${readiness.reason ?? "This partner cannot be paid yet."} Approved packages will stay offline until that is fixed.`}
          </p>
        )}

        <div className="mt-6 flex flex-wrap justify-end gap-3">
          <button type="button" disabled={Boolean(busy)} onClick={onCancel} className="h-11 px-4 text-sm font-bold text-[#52605a] disabled:opacity-50">Cancel</button>
          <button type="button" disabled={Boolean(busy)} onClick={() => void run("submit")} className="inline-flex h-11 items-center gap-2 rounded-lg border border-[#0d7d5f] bg-white px-4 text-sm font-bold text-[#0d7d5f] hover:bg-[#f2fbf7] disabled:opacity-50">
            {busy === "submit" && <Loader2 className="size-4 animate-spin" />} Submit for review only
          </button>
          <button type="button" disabled={Boolean(busy)} onClick={() => void run("publish")} className="inline-flex h-11 items-center gap-2 rounded-lg bg-[#0d7d5f] px-5 text-sm font-bold text-white hover:bg-[#0b6b51] disabled:opacity-50">
            {busy === "publish" && <Loader2 className="size-4 animate-spin" />} Approve and publish {packages.length}
          </button>
        </div>
      </div>
    </div>
  )
}
