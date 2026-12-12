"use client"

import { useEffect, useState } from "react"
import { AlertTriangle, CheckCircle2, Loader2, ShieldAlert, ShieldCheck, ShieldQuestion } from "lucide-react"

export type PilgrimRiskScreeningData = {
  eligible: boolean
  screening: {
    status: "cleared" | "review_required" | "flagged"
    riskLevel: string | null
    matchStatus: string | null
    matches: unknown
    screenCount: number
    screenedBy: string | null
    firstScreenedAt: string
    lastScreenedAt: string
    isStale: boolean
    purgedAt: string | null
  } | null
}

const statusStyle: Record<string, { label: string; className: string; icon: typeof ShieldCheck }> = {
  cleared: { label: "Cleared", className: "bg-[#eaf9f3] text-[#0c6b50] border-[#cfeee0]", icon: ShieldCheck },
  review_required: { label: "Review required", className: "bg-[#fff7e6] text-[#92650a] border-[#f3d79a]", icon: ShieldQuestion },
  flagged: { label: "Flagged", className: "bg-[#fdecec] text-[#9b2c2c] border-[#f3c6c6]", icon: ShieldAlert },
}

const formatDateTime = (value?: string | null) =>
  value ? new Date(value).toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "—"

/**
 * Admin-only, manually-triggered AML/PEP/adverse-media risk screening for one pilgrim (never
 * automatic). Only visible when a Super Admin has turned on `enablePilgrimRiskScreening` in
 * Settings; the backend refuses to generate or return this data at all while it is off, so
 * hiding the card here is a UX nicety, not the actual security boundary.
 */
export function RiskScreeningCard({
  customerId,
  featureEnabled,
  isSuperAdmin,
}: {
  readonly customerId: string | number
  readonly featureEnabled: boolean
  readonly isSuperAdmin: boolean
}) {
  const [data, setData] = useState<PilgrimRiskScreeningData | null>(null)
  const [loading, setLoading] = useState(false)
  const [generating, setGenerating] = useState(false)
  const [error, setError] = useState("")

  const load = async () => {
    setLoading(true)
    setError("")
    try {
      const response = await fetch(`/api/admin/kyc/risk-screening/${customerId}`, { cache: "no-store" })
      if (!response.ok) throw new Error()
      const payload = await response.json().catch(() => null)
      setData(payload?.data || payload)
    } catch {
      setError("Unable to load risk-screening status.")
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    if (featureEnabled) void load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [customerId, featureEnabled])

  const generate = async () => {
    setGenerating(true)
    setError("")
    try {
      const response = await fetch(`/api/admin/kyc/risk-screening/${customerId}`, { method: "POST" })
      if (!response.ok) {
        const body = await response.json().catch(() => null)
        throw new Error(body?.message || "Unable to generate risk screening.")
      }
      await load()
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Unable to generate risk screening.")
    } finally {
      setGenerating(false)
    }
  }

  if (!featureEnabled) return null

  const screening = data?.screening
  const tone = screening ? statusStyle[screening.isStale ? "review_required" : screening.status] : null
  const Icon = tone?.icon

  return (
    <div className="rounded-xl border border-[#edf1ef] bg-[#f9fbfa] p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="text-[11px] font-bold uppercase tracking-[0.08em] text-[#78817d]">
          AML / Pilgrim Risk Screening
        </div>
        {screening && tone && Icon && (
          <span className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-bold ${tone.className}`}>
            <Icon className="size-3" /> {screening.isStale ? "Stale — re-screen" : tone.label}
          </span>
        )}
      </div>

      {error && (
        <p className="flex items-center gap-1.5 text-xs font-semibold text-[#9b2c2c]">
          <AlertTriangle className="size-3.5" /> {error}
        </p>
      )}

      {loading && <p className="text-xs text-[#68716d]">Loading…</p>}

      {!loading && data && !data.eligible && (
        <p className="text-xs text-[#68716d]">
          This customer has no verified NIN and BVN on file (no wallet KYC completed), so a risk screening cannot be generated.
        </p>
      )}

      {!loading && data?.eligible && !screening && (
        <p className="text-xs text-[#68716d]">No screening generated yet.</p>
      )}

      {!loading && screening && (
        <div className="grid grid-cols-2 gap-2 text-xs text-[#68716d]">
          <div>
            <span className="font-semibold text-[#17201c]">Match status:</span> {screening.matchStatus || "—"}
          </div>
          <div>
            <span className="font-semibold text-[#17201c]">Risk level:</span> {screening.riskLevel || "—"}
          </div>
          <div>
            <span className="font-semibold text-[#17201c]">Last screened:</span> {formatDateTime(screening.lastScreenedAt)}
          </div>
          <div>
            <span className="font-semibold text-[#17201c]">Screened by:</span> {screening.screenedBy || "—"}
          </div>
        </div>
      )}

      {isSuperAdmin && data?.eligible && (
        <button
          type="button"
          disabled={generating}
          onClick={() => void generate()}
          className="inline-flex items-center gap-1.5 rounded-md bg-[#07845f] px-3 py-1.5 text-[11px] font-bold text-white hover:bg-[#056b4d] disabled:opacity-60"
        >
          {generating ? <Loader2 className="size-3.5 animate-spin" /> : <CheckCircle2 className="size-3.5" />}
          {screening ? "Re-screen" : "Generate screening"}
        </button>
      )}
      {!isSuperAdmin && (
        <p className="text-[11px] text-[#9ba39e]">Only a Super Admin can generate or re-generate a risk screening.</p>
      )}
    </div>
  )
}
