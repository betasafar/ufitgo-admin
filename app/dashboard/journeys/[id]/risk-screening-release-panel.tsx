"use client"

import { useEffect, useState } from "react"
import { Loader2, ShieldAlert, ShieldCheck, ShieldQuestion, Undo2 } from "lucide-react"

type RiskReleaseView = {
  operatorId: number
  operatorName: string | null
  state: "not_released" | "active" | "revoked" | "expired"
  accessUntil: string | null
  screening: {
    status: "cleared" | "review_required" | "flagged"
    riskLevel: string | null
    matchStatus: string | null
    lastScreenedAt: string
    isStale: boolean
  } | null
  release: {
    releasedBy: string | null
    firstReleasedAt: string
    lastSentAt: string
    sendCount: number
    revokedAt: string | null
    revokedBy: string | null
  } | null
}

const statusStyle: Record<string, { label: string; className: string; icon: typeof ShieldCheck }> = {
  cleared: { label: "Cleared", className: "bg-[#eaf9f3] text-[#0c6b50] border-[#cfeee0]", icon: ShieldCheck },
  review_required: { label: "Review required", className: "bg-[#fff7e6] text-[#92650a] border-[#f3d79a]", icon: ShieldQuestion },
  flagged: { label: "Flagged", className: "bg-[#fdecec] text-[#9b2c2c] border-[#f3c6c6]", icon: ShieldAlert },
}

const formatDate = (value?: string | null) =>
  value ? new Date(value).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : "—"

/**
 * Lets admin share (or withdraw) ONLY the status of a pilgrim's risk screening with this
 * booking's operator — never the risk level, match status or underlying matches, which stay
 * admin-only. Mirrors OperatorReleasePanel's time-bound, revocable, audited design. Hidden
 * entirely unless `enablePilgrimRiskScreening` is on and a screening already exists.
 */
export function RiskScreeningReleasePanel({
  bookingId,
  featureEnabled,
  onToast,
}: {
  readonly bookingId: string
  readonly featureEnabled: boolean
  readonly onToast: (type: "success" | "error", text: string) => void
}) {
  const [data, setData] = useState<RiskReleaseView | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [busy, setBusy] = useState<"release" | "revoke" | null>(null)

  const errorFrom = async (response: Response, fallback: string) => {
    const body = await response.json().catch(() => null)
    const message = body?.message
    return new Error(Array.isArray(message) ? message.join(" ") : message || fallback)
  }

  const load = async () => {
    setLoadError(null)
    try {
      const response = await fetch(`/api/admin/bookings/${bookingId}/risk-release`, { cache: "no-store" })
      if (!response.ok) throw await errorFrom(response, "Unable to load risk-screening sharing status")
      const payload = await response.json().catch(() => null)
      setData(payload?.data || payload)
    } catch (requestError) {
      setLoadError(requestError instanceof Error ? requestError.message : "Unable to load risk-screening sharing status")
    }
  }

  useEffect(() => {
    if (featureEnabled) void load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bookingId, featureEnabled])

  const release = async () => {
    setBusy("release")
    try {
      const response = await fetch(`/api/admin/bookings/${bookingId}/risk-release`, { method: "POST" })
      if (!response.ok) throw await errorFrom(response, "Unable to share risk screening")
      onToast("success", data?.state === "active" ? "Update sent to the operator." : "Risk-screening status shared with the operator.")
      await load()
    } catch (requestError) {
      onToast("error", requestError instanceof Error ? requestError.message : "Unable to share risk screening")
    } finally {
      setBusy(null)
    }
  }

  const revoke = async () => {
    if (!window.confirm("Withdraw the operator's access to this risk-screening status?")) return
    setBusy("revoke")
    try {
      const response = await fetch(`/api/admin/bookings/${bookingId}/risk-release`, { method: "DELETE" })
      if (!response.ok) throw await errorFrom(response, "Unable to withdraw access")
      onToast("success", "Operator access withdrawn.")
      await load()
    } catch (requestError) {
      onToast("error", requestError instanceof Error ? requestError.message : "Unable to withdraw access")
    } finally {
      setBusy(null)
    }
  }

  if (!featureEnabled) return null
  if (loadError) {
    return (
      <section className="rounded-2xl border border-[#dbe2de] bg-white p-5 shadow-sm">
        <h3 className="font-brand text-lg font-bold text-[#17201c]">Pilgrim risk screening</h3>
        <p className="mt-3 rounded-lg border border-[#f3dfb0] bg-[#fff8e6] px-3 py-2 text-sm text-[#8a5a00]">{loadError}</p>
      </section>
    )
  }
  if (!data) {
    return (
      <section className="rounded-2xl border border-[#dbe2de] bg-white p-5 shadow-sm">
        <Loader2 className="size-5 animate-spin text-[#0d7d5f]" />
      </section>
    )
  }
  // No screening generated yet for this pilgrim — nothing to release, so stay out of the way.
  if (!data.screening && data.state === "not_released") return null

  const active = data.state === "active"
  const tone = data.screening ? statusStyle[data.screening.isStale ? "review_required" : data.screening.status] : null
  const Icon = tone?.icon

  return (
    <section className="rounded-2xl border border-[#dbe2de] bg-white p-5 shadow-sm">
      <h3 className="font-brand text-lg font-bold text-[#17201c]">Pilgrim risk screening</h3>
      <p className="mt-1 text-sm text-[#68716d]">
        Share only the screening <strong>status</strong> with {data.operatorName || "the operator"} — not the risk level, match details, or underlying records, which stay admin-only.
      </p>

      {data.screening && tone && Icon && (
        <div className="mt-3 flex items-center gap-2">
          <span className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-bold ${tone.className}`}>
            <Icon className="size-3.5" /> {data.screening.isStale ? "Stale — re-screen before sharing" : tone.label}
          </span>
          <span className="text-xs text-[#68716d]">Screened {formatDate(data.screening.lastScreenedAt)}</span>
        </div>
      )}

      <div className="mt-3 text-xs text-[#68716d]">
        {data.state === "not_released" && "Not shared yet."}
        {active && `Shared${data.release?.releasedBy ? ` by ${data.release.releasedBy}` : ""} on ${formatDate(data.release?.firstReleasedAt)}. Access until ${formatDate(data.accessUntil)}.`}
        {data.state === "revoked" && `Access withdrawn on ${formatDate(data.release?.revokedAt)}${data.release?.revokedBy ? ` by ${data.release.revokedBy}` : ""}.`}
        {data.state === "expired" && "Operator access has ended."}
      </div>

      {data.state !== "expired" && (
        <div className="mt-4 flex flex-wrap gap-2">
          <button
            type="button"
            disabled={busy !== null || !data.screening}
            onClick={() => void release()}
            className="inline-flex h-10 items-center gap-2 rounded-lg bg-[#0d7d5f] px-4 text-sm font-bold text-white hover:bg-[#0b6b51] disabled:opacity-50"
          >
            {busy === "release" ? <Loader2 className="size-4 animate-spin" /> : null}
            {active ? "Re-share status" : "Share status with operator"}
          </button>
          {active && (
            <button
              type="button"
              disabled={busy !== null}
              onClick={() => void revoke()}
              className="inline-flex h-10 items-center gap-2 rounded-lg border border-[#f4d0ca] px-4 text-sm font-bold text-[#a43229] hover:bg-[#fdf1ef] disabled:opacity-50"
            >
              {busy === "revoke" ? <Loader2 className="size-4 animate-spin" /> : <Undo2 className="size-4" />} Withdraw access
            </button>
          )}
        </div>
      )}
    </section>
  )
}
