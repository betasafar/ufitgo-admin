"use client"

import Link from "next/link"
import { useCallback, useEffect, useState } from "react"
import { CheckCircle2, Eye, Loader2, PencilLine, ShieldCheck, X } from "lucide-react"
import { bandLabels, type Band } from "@/components/admin/cancellation-policy-editor"

type OperatorPolicy = {
  id: string
  title: string
  content: string
  contentFormat?: "plain_text" | "rich_text"
  status: string
  version?: number
  policyType?: string
  ownerType?: string
  publishedAt?: string | null
}

type TableKey = "hajj" | "umrah" | "standard"
type PlatformPolicy = {
  version: number | null
  fullText: string
  customerSummary: string
  publishedAt: string | null
  bands: Record<TableKey, Band[]>
}

const TABLES: Array<{ key: TableKey; label: string }> = [
  { key: "hajj", label: "Hajj" },
  { key: "umrah", label: "Umrah" },
  { key: "standard", label: "Standard (tours and others)" },
]

// UfitGo's policy holds one refund table per package type; Hajj and Umrah have their own and
// everything else uses the Standard table.
function tableForPackage(type?: string): TableKey {
  const value = (type || "").toLowerCase()
  return value === "hajj" || value === "umrah" ? value : "standard"
}

type PreviewTarget =
  | { kind: "default" }
  | { kind: "policy"; policy: OperatorPolicy }

type Notify = (type: "success" | "error", text: string) => void

const DEFAULT_KEY = "default"

async function readJson(response: Response) {
  return response.json().catch(() => null)
}

function formatDate(value?: string | null) {
  if (!value) return ""
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? "" : date.toLocaleDateString("en-NG", { day: "numeric", month: "short", year: "numeric" })
}

export function PackagePolicyPicker({
  packageId,
  operatorId,
  assignedPolicyId,
  packageType,
  locked,
  onAssigned,
  onDirtyChange,
  notify,
}: {
  packageId: string
  operatorId: number | string
  assignedPolicyId?: string | null
  packageType?: string
  locked: boolean
  onAssigned: () => void | Promise<void>
  /** True while a policy is selected that has not been assigned yet. */
  onDirtyChange?: (dirty: boolean) => void
  notify: Notify
}) {
  const [policies, setPolicies] = useState<OperatorPolicy[] | null>(null)
  const [platform, setPlatform] = useState<PlatformPolicy | null>(null)
  const [platformUnavailable, setPlatformUnavailable] = useState(false)
  const [loadError, setLoadError] = useState("")
  const [selected, setSelected] = useState<string>(assignedPolicyId || DEFAULT_KEY)
  const [preview, setPreview] = useState<PreviewTarget | null>(null)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    setSelected(assignedPolicyId || DEFAULT_KEY)
  }, [assignedPolicyId])

  const loadPolicies = useCallback(async () => {
    setLoadError("")
    try {
      const response = await fetch(`/api/admin/operator-policies?operatorId=${encodeURIComponent(String(operatorId))}`, { cache: "no-store" })
      const payload = await readJson(response)
      if (!response.ok || !Array.isArray(payload?.data)) throw new Error("Unable to load this operator's policies.")
      const published = (payload.data as OperatorPolicy[]).filter(
        (item) =>
          item.status === "published" &&
          (!item.ownerType || item.ownerType === "operator") &&
          (!item.policyType || item.policyType === "operator_cancellation_refund"),
      )
      setPolicies(published)
    } catch (error) {
      setPolicies([])
      setLoadError(error instanceof Error ? error.message : "Unable to load this operator's policies.")
    }
  }, [operatorId])

  useEffect(() => {
    void loadPolicies()
  }, [loadPolicies])

  useEffect(() => {
    let active = true
    fetch("/api/admin/cancellation-policy/versions", { cache: "no-store" })
      .then(async (response) => {
        const payload = await readJson(response)
        if (!response.ok || !Array.isArray(payload)) throw new Error("unavailable")
        const current = payload.find((row: { status: string }) => row.status === "published")
        if (!current) throw new Error("none published")
        if (active) setPlatform({ version: current.version, fullText: current.fullText, customerSummary: current.customerSummary, publishedAt: current.publishedAt, bands: current.bands })
      })
      .catch(() => { if (active) setPlatformUnavailable(true) })
    return () => { active = false }
  }, [])

  const appliesTable = tableForPackage(packageType)
  const appliesLabel = TABLES.find((table) => table.key === appliesTable)?.label ?? "Standard"
  const currentKey = assignedPolicyId || DEFAULT_KEY
  const changed = selected !== currentKey

  useEffect(() => {
    onDirtyChange?.(changed && !locked)
    return () => onDirtyChange?.(false)
  }, [changed, locked, onDirtyChange])

  async function save() {
    setSaving(true)
    try {
      const response = await fetch(`/api/admin/operator-auth/packages/${packageId}/policy`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ operatorPolicyVersionId: selected === DEFAULT_KEY ? null : selected }),
      })
      const payload = await readJson(response)
      if (!response.ok) throw new Error(payload?.details?.message || payload?.message || "Unable to assign this policy.")
      const label = selected === DEFAULT_KEY ? "the UfitGo standard cancellation policy" : policies?.find((item) => item.id === selected)?.title || "the selected policy"
      notify("success", `This package now uses ${label}.`)
      await onAssigned()
    } catch (error) {
      notify("error", error instanceof Error ? error.message : "Unable to assign this policy.")
    } finally {
      setSaving(false)
    }
  }

  const rows: Array<{ key: string; title: string; meta: string; target: PreviewTarget; recommended?: boolean }> = [
    {
      key: DEFAULT_KEY,
      title: "UfitGo standard cancellation policy",
      meta: `Default · three refund tables (Hajj, Umrah, Standard); this package uses the ${appliesLabel} table${platform ? ` · version ${platform.version ?? "–"}` : ""}${platform?.publishedAt ? ` · published ${formatDate(platform.publishedAt)}` : ""}`,
      target: { kind: "default" },
      recommended: true,
    },
    ...(policies ?? []).map((policy) => ({
      key: policy.id,
      title: policy.title,
      meta: `Operator policy${policy.version ? ` · version ${policy.version}` : ""}${policy.publishedAt ? ` · published ${formatDate(policy.publishedAt)}` : ""}`,
      target: { kind: "policy", policy } as PreviewTarget,
    })),
  ]

  return (
    <div>
      <h3 className="font-bold">Cancellation policy</h3>
      <p className="mt-1 text-sm text-[#68716d]">
        Choose which policy customers accept for this package. Without an operator policy, UfitGo&apos;s standard policy applies.
      </p>

      {policies === null ? (
        <p className="mt-3 inline-flex items-center gap-2 text-sm text-[#68716d]"><Loader2 className="size-4 animate-spin" /> Loading policies…</p>
      ) : (
        <ul className="mt-3 space-y-2" role="radiogroup" aria-label="Cancellation policy">
          {rows.map((row) => {
            const isSelected = selected === row.key
            const isCurrent = currentKey === row.key
            return (
              <li key={row.key} className={`flex items-center gap-3 rounded-lg border p-3 ${isSelected ? "border-[#0d7d5f] bg-[#f3faf7]" : "border-[#d9dfdc] bg-white"}`}>
                <input
                  type="radio"
                  name="package-policy"
                  checked={isSelected}
                  disabled={locked || saving}
                  onChange={() => setSelected(row.key)}
                  aria-label={row.title}
                  className="size-4 accent-[#0d7d5f]"
                />
                <div className="min-w-0 flex-1">
                  <p className="flex flex-wrap items-center gap-2 text-sm font-bold text-[#17201c]">
                    {row.recommended && <ShieldCheck className="size-4 text-[#0d7d5f]" />}
                    <span className="truncate">{row.title}</span>
                    {isCurrent && <span className="inline-flex items-center gap-1 rounded-full bg-[#eaf9f3] px-2 py-0.5 text-[11px] font-bold text-[#0c6b50]"><CheckCircle2 className="size-3" /> Assigned</span>}
                  </p>
                  <p className="mt-0.5 text-xs text-[#68716d]">{row.meta}</p>
                </div>
                <button type="button" onClick={() => setPreview(row.target)} className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg border border-[#cbd5d0] bg-white px-3 text-xs font-bold text-[#32443d]">
                  <Eye className="size-3.5" /> Preview
                </button>
              </li>
            )
          })}
        </ul>
      )}

      {loadError && <p className="mt-2 text-sm text-[#b2382f]">{loadError}</p>}
      {policies !== null && !loadError && policies.length === 0 && (
        <p className="mt-3 text-sm text-[#68716d]">
          This operator has no published policy yet.{" "}
          <Link href={`/dashboard/operator-policies?operatorId=${operatorId}`} target="_blank" rel="noopener noreferrer" className="font-bold text-[#0d7d5f] hover:underline">Set up a custom cancellation policy →</Link>
        </p>
      )}
      {locked && <p className="mt-3 text-sm font-semibold text-[#8a6116]">This package is live. Deactivate it before changing its cancellation policy.</p>}

      {!locked && (
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <button type="button" disabled={!changed || saving} onClick={() => void save()} className="inline-flex items-center gap-2 rounded-lg bg-[#0d7d5f] px-4 py-2 text-sm font-bold text-white disabled:opacity-50">
            {saving && <Loader2 className="size-4 animate-spin" />}
            {changed ? "Assign selected policy" : "Policy assigned"}
          </button>
          <Link href={`/dashboard/operator-policies?operatorId=${operatorId}`} target="_blank" rel="noopener noreferrer" className="text-sm font-bold text-[#0d7d5f] hover:underline">Manage this operator&apos;s policies →</Link>
        </div>
      )}

      {preview && (
        <div role="dialog" aria-modal="true" aria-label="Policy preview" className="fixed inset-0 z-50 flex items-center justify-center bg-[#17201c]/45 p-3">
          <section className="flex max-h-[90vh] w-full max-w-2xl flex-col bg-white shadow-2xl">
            <header className="flex items-start justify-between gap-4 border-b border-[#dbe2de] px-5 py-4">
              <div>
                <p className="text-xs font-bold uppercase tracking-[0.12em] text-[#07845f]">{preview.kind === "default" ? "UfitGo standard policy" : "Operator policy"}</p>
                <h2 className="mt-1 font-brand text-xl font-bold text-[#17201c]">{preview.kind === "default" ? "UfitGo standard cancellation policy" : preview.policy.title}</h2>
              </div>
              <button type="button" onClick={() => setPreview(null)} aria-label="Close preview" className="grid size-11 place-items-center text-[#52605a]"><X className="size-5" /></button>
            </header>
            <div className="overflow-y-auto px-5 py-5 text-sm leading-7 text-[#33413a]">
              {preview.kind === "default" ? (
                platform ? (
                  <div className="space-y-5">
                    <p>
                      Refunds depend on how many days before departure the customer cancels. UfitGo keeps one table per package type;
                      this package uses the <strong>{appliesLabel}</strong> table.
                    </p>
                    <div className="grid gap-3 sm:grid-cols-3">
                      {TABLES.map((table) => {
                        const applies = table.key === appliesTable
                        return (
                          <div key={table.key} className={`rounded-xl border p-3 ${applies ? "border-[#0d7d5f] bg-[#f3faf7]" : "border-[#e5ebe8]"}`}>
                            <p className="text-sm font-bold text-[#17201c]">{table.label}</p>
                            {applies && <p className="mt-0.5 text-[11px] font-bold uppercase tracking-[0.06em] text-[#0d7d5f]">Applies to this package</p>}
                            <dl className="mt-2 divide-y divide-[#edf1ef] text-xs leading-5">
                              {bandLabels(platform.bands[table.key] ?? []).map((row) => (
                                <div key={row.days} className="flex justify-between gap-2 py-1">
                                  <dt className="text-[#49615b]">{row.days} before</dt>
                                  <dd className="font-bold text-[#17201c]">{row.refund}</dd>
                                </div>
                              ))}
                            </dl>
                          </div>
                        )
                      })}
                    </div>
                    {platform.customerSummary && <p className="font-semibold">{platform.customerSummary}</p>}
                    {platform.fullText && <div className="whitespace-pre-wrap border-t border-[#edf1ef] pt-4">{platform.fullText}</div>}
                  </div>
                ) : <p>{platformUnavailable ? "The standard policy could not be loaded here. You can read it on the Cancellation policy page." : "Loading…"}</p>
              ) : preview.policy.contentFormat === "rich_text" ? (
                <div dangerouslySetInnerHTML={{ __html: preview.policy.content }} />
              ) : (
                <div className="whitespace-pre-wrap">{preview.policy.content}</div>
              )}
            </div>
            <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-[#dbe2de] px-5 py-4">
              {preview.kind === "default" ? (
                <Link href="/dashboard/cancellation-policy?edit=1" target="_blank" rel="noopener noreferrer" className="inline-flex h-10 items-center gap-2 border border-[#2c6e9e] px-3 text-sm font-bold text-[#215b87]"><PencilLine className="size-4" /> Edit standard policy</Link>
              ) : (
                <Link href={`/dashboard/operator-policies?operatorId=${operatorId}&tab=published&correct=${encodeURIComponent(preview.policy.id)}`} target="_blank" rel="noopener noreferrer" className="inline-flex h-10 items-center gap-2 border border-[#2c6e9e] px-3 text-sm font-bold text-[#215b87]"><PencilLine className="size-4" /> Edit this policy</Link>
              )}
              <div className="flex gap-3">
                <button type="button" onClick={() => setPreview(null)} className="h-10 px-4 text-sm font-bold text-[#52605a]">Close</button>
                {!locked && (
                  <button
                    type="button"
                    onClick={() => { setSelected(preview.kind === "default" ? DEFAULT_KEY : preview.policy.id); setPreview(null) }}
                    className="h-10 bg-[#0d7d5f] px-4 text-sm font-bold text-white"
                  >
                    Select this policy
                  </button>
                )}
              </div>
            </footer>
          </section>
        </div>
      )}
    </div>
  )
}
