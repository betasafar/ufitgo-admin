"use client"

import { useState } from "react"
import {
  AlertTriangle,
  ChevronDown,
  Info,
  RefreshCw,
  Send,
  ShieldAlert,
  ShieldCheck,
  ShieldQuestion,
  Undo2,
} from "lucide-react"

/**
 * MOCK PREVIEW ONLY — every value on this page is hardcoded. Nothing here calls the admin API or
 * any backend. It exists purely so the pilgrim risk-screening UI can be reviewed and refined
 * before it's wired to real data. Safe to delete once the design is finalised.
 */

type StatusKey = "cleared" | "review_required" | "flagged" | "stale"

const STATUS: Record<
  StatusKey,
  { label: string; sub: string; ring: string; bg: string; fg: string; icon: typeof ShieldCheck }
> = {
  cleared: { label: "Cleared", sub: "No match found", ring: "ring-[#07845f]", bg: "bg-[#eaf9f3]", fg: "text-[#0c6b50]", icon: ShieldCheck },
  review_required: { label: "Needs review", sub: "Possible match", ring: "ring-[#b45309]", bg: "bg-[#fff7e6]", fg: "text-[#92650a]", icon: ShieldQuestion },
  flagged: { label: "Flagged", sub: "Confirmed match", ring: "ring-[#c23030]", bg: "bg-[#fdecec]", fg: "text-[#9b2c2c]", icon: ShieldAlert },
  stale: { label: "Out of date", sub: "Re-screen needed", ring: "ring-[#64748b]", bg: "bg-[#f1f3f2]", fg: "text-[#52605a]", icon: RefreshCw },
}

type MockScreening = {
  status: "cleared" | "review_required" | "flagged"
  riskLevel: string
  matchStatus: string
  lastScreenedAt: string
  screenedBy: string
  isStale?: boolean
}

/** A single collapsible line of fine print, closed by default, so the page reads as UI first. */
function LearnMore({ children }: { children: React.ReactNode }) {
  const [open, setOpen] = useState(false)
  return (
    <div className="mt-2">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#07845f] hover:underline"
      >
        <Info className="size-3" /> What does this mean? <ChevronDown className={`size-3 transition-transform ${open ? "rotate-180" : ""}`} />
      </button>
      {open && <p className="mt-1.5 max-w-md text-xs leading-5 text-[#78817d]">{children}</p>}
    </div>
  )
}

function StatBadge({ status }: { status: StatusKey }) {
  const s = STATUS[status]
  const Icon = s.icon
  return (
    <div className="flex items-center gap-3">
      <div className={`flex size-11 shrink-0 items-center justify-center rounded-full ${s.bg} ring-1 ${s.ring}`}>
        <Icon className={`size-5 ${s.fg}`} />
      </div>
      <div>
        <p className={`text-sm font-bold leading-tight ${s.fg}`}>{s.label}</p>
        <p className="text-xs leading-tight text-[#9ba39e]">{s.sub}</p>
      </div>
    </div>
  )
}

function StatChip({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg border border-[#edf1ef] bg-white px-3 py-2">
      <p className="text-[9px] font-bold uppercase tracking-wider text-[#9ba39e]">{label}</p>
      <p className="mt-0.5 text-xs font-bold text-[#17201c]">{value}</p>
    </div>
  )
}

function KycTabCard({
  eligible,
  screening,
  isSuperAdmin,
}: {
  eligible: boolean
  screening: MockScreening | null
  isSuperAdmin: boolean
}) {
  const key: StatusKey | null = screening ? (screening.isStale ? "stale" : screening.status) : null

  return (
    <div className="rounded-2xl border border-[#edf1ef] bg-[#f9fbfa] p-5">
      <div className="flex items-start justify-between gap-3">
        <p className="text-[11px] font-bold uppercase tracking-[0.08em] text-[#78817d]">Risk Screening</p>
        {isSuperAdmin && eligible && (
          <button
            type="button"
            className="inline-flex items-center gap-1.5 rounded-full bg-[#07845f] px-3 py-1.5 text-[11px] font-bold text-white hover:bg-[#056b4d]"
          >
            <RefreshCw className="size-3" /> {screening ? "Re-screen" : "Screen now"}
          </button>
        )}
      </div>

      <div className="mt-3">
        {!eligible && (
          <div className="flex items-center gap-3 opacity-60">
            <div className="flex size-11 shrink-0 items-center justify-center rounded-full bg-[#edf1ef]">
              <ShieldAlert className="size-5 text-[#9ba39e]" />
            </div>
            <div>
              <p className="text-sm font-bold text-[#52605a]">Not available</p>
              <p className="text-xs text-[#9ba39e]">No NIN / BVN on file</p>
            </div>
          </div>
        )}
        {eligible && !screening && (
          <div className="flex items-center gap-3">
            <div className="flex size-11 shrink-0 items-center justify-center rounded-full border-2 border-dashed border-[#d3dad7]">
              <ShieldQuestion className="size-5 text-[#9ba39e]" />
            </div>
            <p className="text-sm font-semibold text-[#52605a]">Not screened yet</p>
          </div>
        )}
        {key && screening && <StatBadge status={key} />}
      </div>

      {screening && (
        <div className="mt-4 grid grid-cols-2 gap-2">
          <StatChip label="Risk level" value={screening.riskLevel} />
          <StatChip label="Match" value={screening.matchStatus} />
          <StatChip label="Screened" value={screening.lastScreenedAt.split(",")[0]} />
          <StatChip label="By" value={screening.screenedBy.split("@")[0]} />
        </div>
      )}

      {!isSuperAdmin && eligible && (
        <p className="mt-3 text-[11px] font-semibold text-[#9ba39e]">Super Admin only</p>
      )}

      <LearnMore>
        Checks the pilgrim&apos;s name against sanctions, PEP and adverse-media lists. Run manually by an admin — never
        automatic. Requires a verified NIN and BVN (wallet KYC) on file.
      </LearnMore>
    </div>
  )
}

function BookingReleasePanel({
  state,
  screening,
}: {
  state: "not_released" | "active" | "revoked" | "expired"
  screening: MockScreening | null
}) {
  const key: StatusKey | null = screening ? (screening.isStale ? "stale" : screening.status) : null
  const active = state === "active"

  const shareStateChip = {
    not_released: { label: "Not shared", className: "bg-[#f1f3f2] text-[#52605a]" },
    active: { label: "Shared with operator", className: "bg-[#eaf9f3] text-[#0c6b50]" },
    revoked: { label: "Access withdrawn", className: "bg-[#fdecec] text-[#9b2c2c]" },
    expired: { label: "Access ended", className: "bg-[#f1f3f2] text-[#52605a]" },
  }[state]

  return (
    <div className="rounded-2xl border border-[#dbe2de] bg-white p-5 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-[11px] font-bold uppercase tracking-[0.08em] text-[#78817d]">Share with Al-Safar Travels</p>
        <span className={`rounded-full px-2.5 py-1 text-[10px] font-bold ${shareStateChip.className}`}>{shareStateChip.label}</span>
      </div>

      <div className="mt-3">{key && <StatBadge status={key} />}</div>

      {active && (
        <div className="mt-3 flex gap-4 text-xs text-[#9ba39e]">
          <span>Since <strong className="text-[#52605a]">3 Dec</strong></span>
          <span>Until <strong className="text-[#52605a]">12 Feb</strong></span>
        </div>
      )}
      {state === "revoked" && <p className="mt-3 text-xs text-[#9ba39e]">Withdrawn 5 Dec by sarah.admin</p>}

      {state !== "expired" && (
        <div className="mt-4 flex gap-2">
          <button
            type="button"
            disabled={!screening}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#0d7d5f] px-3.5 text-xs font-bold text-white hover:bg-[#0b6b51] disabled:opacity-50"
          >
            <Send className="size-3.5" /> {active ? "Re-share" : "Share status"}
          </button>
          {active && (
            <button
              type="button"
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#f4d0ca] px-3.5 text-xs font-bold text-[#a43229] hover:bg-[#fdf1ef]"
            >
              <Undo2 className="size-3.5" /> Withdraw
            </button>
          )}
        </div>
      )}
      <LearnMore>
        Only the status badge above is shared — never the risk level, match details or underlying records. Access
        follows the same booking-lifecycle rules as travel documents, and can be withdrawn at any time.
      </LearnMore>
    </div>
  )
}

function OperatorBadgeOnly({ status }: { status: StatusKey }) {
  const s = STATUS[status]
  return (
    <div className="max-w-xs rounded-2xl border border-[#dbe2de] bg-white p-5 shadow-sm">
      <p className="text-[11px] font-bold uppercase tracking-[0.08em] text-[#78817d]">Pilgrim Risk Screening</p>
      <div className="mt-3"><StatBadge status={status} /></div>
      <p className="mt-3 text-[11px] text-[#9ba39e]">Shared by UfitGo · 3 Dec</p>
      {status === "flagged" && (
        <div className="mt-3 flex items-center gap-1.5 rounded-lg bg-[#fdecec] px-2.5 py-2 text-[11px] font-semibold text-[#9b2c2c]">
          <AlertTriangle className="size-3.5 shrink-0" /> Contact UfitGo before proceeding
        </div>
      )}
    </div>
  )
}

const SCENARIOS: Record<string, { eligible: boolean; screening: MockScreening | null; label: string }> = {
  ineligible: { label: "No NIN/BVN", eligible: false, screening: null },
  not_screened: { label: "Not screened", eligible: true, screening: null },
  cleared: {
    label: "Cleared",
    eligible: true,
    screening: { status: "cleared", riskLevel: "Low", matchStatus: "No Match", lastScreenedAt: "3 Dec 2026, 10:42", screenedBy: "sarah.admin@ufitgo.ng" },
  },
  review_required: {
    label: "Review required",
    eligible: true,
    screening: { status: "review_required", riskLevel: "Medium", matchStatus: "Potential Match", lastScreenedAt: "3 Dec 2026, 10:42", screenedBy: "sarah.admin@ufitgo.ng" },
  },
  flagged: {
    label: "Flagged",
    eligible: true,
    screening: { status: "flagged", riskLevel: "High", matchStatus: "Confirmed Match", lastScreenedAt: "3 Dec 2026, 10:42", screenedBy: "sarah.admin@ufitgo.ng" },
  },
  stale: {
    label: "Stale",
    eligible: true,
    screening: { status: "cleared", riskLevel: "Low", matchStatus: "No Match", lastScreenedAt: "14 Aug 2026, 09:10", screenedBy: "jide.ops@ufitgo.ng", isStale: true },
  },
}

export default function RiskScreeningMockPreviewPage() {
  const [scenario, setScenario] = useState<keyof typeof SCENARIOS>("cleared")
  const current = SCENARIOS[scenario]
  const operatorStatus: StatusKey = current.screening ? (current.screening.isStale ? "stale" : current.screening.status) : "cleared"

  return (
    <main className="space-y-6 p-5 sm:p-8">
      <div className="flex items-center gap-2 rounded-lg bg-[#fff8e6] px-3 py-2 text-xs font-semibold text-[#8a5a00]">
        <AlertTriangle className="size-3.5 shrink-0" /> Mock preview — hardcoded data, no API calls.
      </div>

      <h1 className="font-brand text-xl font-bold text-[#17201c]">Pilgrim Risk Screening — Preview</h1>

      <div className="flex flex-wrap gap-1.5">
        {Object.entries(SCENARIOS).map(([id, s]) => (
          <button
            key={id}
            type="button"
            onClick={() => setScenario(id as keyof typeof SCENARIOS)}
            className={`rounded-full px-3 py-1.5 text-xs font-bold transition ${
              scenario === id ? "bg-[#0d7d5f] text-white" : "border border-[#d3dad7] bg-white text-[#35443e] hover:bg-[#eaf9f3]"
            }`}
          >
            {s.label}
          </button>
        ))}
      </div>

      <div className="grid gap-5 lg:grid-cols-3">
        <div>
          <p className="mb-2 text-[11px] font-bold uppercase tracking-[0.08em] text-[#9ba39e]">Customer profile (admin)</p>
          <KycTabCard eligible={current.eligible} screening={current.screening} isSuperAdmin />
        </div>
        <div>
          <p className="mb-2 text-[11px] font-bold uppercase tracking-[0.08em] text-[#9ba39e]">Booking page (admin)</p>
          <BookingReleasePanel state={current.screening ? "active" : "not_released"} screening={current.screening} />
        </div>
        <div>
          <p className="mb-2 text-[11px] font-bold uppercase tracking-[0.08em] text-[#9ba39e]">Operator portal</p>
          <OperatorBadgeOnly status={operatorStatus} />
        </div>
      </div>
    </main>
  )
}
