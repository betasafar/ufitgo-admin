"use client"

import Link from "next/link"
import { useMemo, useState } from "react"
import { useQuery } from "@tanstack/react-query"
import { Loader2 } from "lucide-react"
import { useAdminSession } from "@/components/auth/session-provider"

type QueueRow = {
  operatorId: number
  companyName: string | null
  state: string | null
  applicationId: string
  assignedReviewerAdminId: number | null
  resubmissionCount: number
  submittedAt: string | null
  sectionsApproved: string | number
}

type AdminRow = { id: number; companyName?: string; email?: string }

const SECTION_TOTAL = 5
const SLA_TARGET_DAYS = 2

async function fetchQueue(): Promise<QueueRow[]> {
  const response = await fetch("/api/admin/operator-onboarding/queue", { cache: "no-store" })
  const payload = await response.json().catch(() => null)
  if (!response.ok) throw new Error(payload?.message || "Unable to load the onboarding queue")
  return Array.isArray(payload) ? payload : Array.isArray(payload?.data) ? payload.data : []
}

async function fetchAdmins(): Promise<AdminRow[]> {
  const response = await fetch("/api/admin/operator-auth/users", { cache: "no-store" })
  const payload = await response.json().catch(() => null)
  if (!response.ok) return []
  const list = Array.isArray(payload) ? payload : Array.isArray(payload?.data) ? payload.data : []
  return list
}

function initialsOf(name: string) {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]).join("").toUpperCase() || "?"
}

function formatSubmitted(value: string | null) {
  if (!value) return "—"
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return "—"
  return date.toLocaleString("en-NG", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })
}

function waitingInfo(value: string | null) {
  if (!value) return { label: "—", overdue: false }
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return { label: "—", overdue: false }
  const diffMs = Date.now() - date.getTime()
  const diffHours = Math.floor(diffMs / 3_600_000)
  const diffDays = Math.floor(diffHours / 24)
  const overdue = diffDays >= SLA_TARGET_DAYS
  if (diffHours < 1) return { label: "Just now", overdue: false }
  if (diffHours < 24) return { label: `${diffHours} hour${diffHours === 1 ? "" : "s"}`, overdue }
  return { label: `${diffDays} day${diffDays === 1 ? "" : "s"}`, overdue }
}

export default function PartnerOnboardingQueuePage() {
  const { admin } = useAdminSession()
  const [tab, setTab] = useState<"all" | "mine" | "unassigned" | "resubmitted">("all")
  const [claiming, setClaiming] = useState(false)
  const [claimError, setClaimError] = useState("")

  const { data: queue, isLoading, error, refetch } = useQuery<QueueRow[]>({
    queryKey: ["onboarding-queue"],
    queryFn: fetchQueue,
  })
  const { data: admins } = useQuery<AdminRow[]>({ queryKey: ["admins"], queryFn: fetchAdmins })

  const adminNames = useMemo(() => {
    const map = new Map<number, string>()
    for (const row of admins || []) map.set(row.id, row.companyName || row.email || `Admin #${row.id}`)
    return map
  }, [admins])

  const rows = queue || []
  const counts = useMemo(() => ({
    all: rows.length,
    mine: rows.filter((row) => row.assignedReviewerAdminId === admin.id).length,
    unassigned: rows.filter((row) => row.assignedReviewerAdminId === null).length,
    resubmitted: rows.filter((row) => row.resubmissionCount > 0).length,
  }), [rows, admin.id])

  const filtered = useMemo(() => {
    switch (tab) {
      case "mine":
        return rows.filter((row) => row.assignedReviewerAdminId === admin.id)
      case "unassigned":
        return rows.filter((row) => row.assignedReviewerAdminId === null)
      case "resubmitted":
        return rows.filter((row) => row.resubmissionCount > 0)
      default:
        return rows
    }
  }, [rows, tab, admin.id])

  const claimOldestUnassigned = async () => {
    const next = rows
      .filter((row) => row.assignedReviewerAdminId === null)
      .sort((a, b) => new Date(a.submittedAt || 0).getTime() - new Date(b.submittedAt || 0).getTime())[0]
    if (!next) {
      setClaimError("There are no unassigned applications to claim.")
      return
    }
    setClaiming(true)
    setClaimError("")
    try {
      const response = await fetch(`/api/admin/operator-onboarding/${next.operatorId}/assign-reviewer`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ actor: `admin:${admin.id}`, adminId: admin.id }),
      })
      if (!response.ok) {
        const payload = await response.json().catch(() => null)
        throw new Error(payload?.message || "Unable to assign this application")
      }
      await refetch()
    } catch (err) {
      setClaimError(err instanceof Error ? err.message : "Unable to assign this application")
    } finally {
      setClaiming(false)
    }
  }

  return (
    <main className="space-y-6 p-5 sm:p-8">
      <header className="flex flex-col gap-4 xl:flex-row xl:items-end xl:justify-between">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#07845f]">Operations</p>
          <h1 className="mt-2 font-brand text-3xl font-bold text-[#17201c]">Partner onboarding</h1>
          <p className="mt-2 text-sm text-[#68716d]">Oldest first. Target: {SLA_TARGET_DAYS} business days.</p>
        </div>
        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            disabled={claiming}
            onClick={() => void claimOldestUnassigned()}
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#07845f] px-4 py-2.5 text-sm font-bold text-white hover:bg-[#056b4d] disabled:opacity-60"
          >
            {claiming && <Loader2 className="size-4 animate-spin" />}
            Assign to me
          </button>
        </div>
      </header>

      {claimError && (
        <div className="rounded-lg border border-[#f4d0ca] bg-[#fff0ee] px-4 py-3 text-sm font-semibold text-[#a43229]">{claimError}</div>
      )}

      <div className="border-b border-[#d9dfdc]">
        <nav className="flex flex-wrap gap-1 overflow-x-auto">
          {([
            { value: "all", label: "All" },
            { value: "mine", label: "Mine" },
            { value: "unassigned", label: "Unassigned" },
            { value: "resubmitted", label: "Resubmitted" },
          ] as const).map((option) => {
            const isActive = tab === option.value
            return (
              <button
                key={option.value}
                type="button"
                onClick={() => setTab(option.value)}
                className={`relative flex items-center gap-2 whitespace-nowrap px-4 py-3 text-sm font-semibold transition ${isActive ? "text-[#0d7d5f]" : "text-[#68716d] hover:text-[#17201c]"}`}
              >
                <span className={`absolute inset-x-0 bottom-0 h-[3px] rounded-full bg-[#0d7d5f] ${isActive ? "opacity-100" : "opacity-0"}`} />
                <span>{option.label}</span>
                <span className={`rounded-full px-1.5 py-0.5 text-[11px] font-bold ${isActive ? "bg-[#eaf9f3] text-[#0d7d5f]" : "bg-[#edf3f0] text-[#4f5d58]"}`}>{counts[option.value]}</span>
              </button>
            )
          })}
        </nav>
      </div>

      <section className="overflow-hidden rounded-xl border border-[#dbe2de] bg-white shadow-sm">
        <div className="overflow-x-auto">
          <table className="min-w-[900px] w-full text-left text-sm">
            <thead className="bg-[#f7f9f8] text-[10px] uppercase tracking-[0.12em] text-[#7b8580]">
              <tr>
                <th className="px-5 py-3 font-bold">Partner</th>
                <th className="px-5 py-3 font-bold">Submitted</th>
                <th className="px-5 py-3 font-bold">Waiting</th>
                <th className="px-5 py-3 font-bold">Sections reviewed</th>
                <th className="px-5 py-3 font-bold">Reviewer</th>
                <th className="px-5 py-3 font-bold" />
              </tr>
            </thead>
            <tbody className="divide-y divide-[#edf1ef]">
              {isLoading ? (
                <tr><td colSpan={6} className="px-5 py-14 text-center text-sm text-[#7b8580]">Loading queue…</td></tr>
              ) : error ? (
                <tr><td colSpan={6} className="px-5 py-14 text-center text-sm text-[#a43229]">{error instanceof Error ? error.message : "Unable to load the queue"}</td></tr>
              ) : filtered.length === 0 ? (
                <tr><td colSpan={6} className="px-5 py-14 text-center text-sm text-[#7b8580]">Nothing in this view. Nice work.</td></tr>
              ) : (
                filtered.map((row) => {
                  const waiting = waitingInfo(row.submittedAt)
                  const approved = Number(row.sectionsApproved) || 0
                  const reviewerName = row.assignedReviewerAdminId ? adminNames.get(row.assignedReviewerAdminId) : null
                  return (
                    <tr key={row.applicationId} className="transition-colors hover:bg-[#f7faf9]">
                      <td className="px-5 py-4">
                        <div className="flex items-center gap-3">
                          <span className="grid size-10 place-items-center rounded-full bg-[#eaf9f3] text-sm font-bold text-[#0d7d5f]">{initialsOf(row.companyName || "P")}</span>
                          <span className="min-w-0">
                            <span className="block truncate text-sm font-bold text-[#17201c]">{row.companyName || "Unnamed partner"}</span>
                            <span className="mt-0.5 block text-xs text-[#72807b]">{row.state || "—"}</span>
                          </span>
                        </div>
                      </td>
                      <td className="px-5 py-4"><span className="text-sm text-[#68716d]">{formatSubmitted(row.submittedAt)}</span></td>
                      <td className="px-5 py-4">
                        <span className={`text-sm font-bold ${waiting.overdue ? "text-[#a43229]" : "text-[#17201c]"}`}>{waiting.label}</span>
                        {row.resubmissionCount > 0 && <span className="ml-2 rounded-full bg-[#eef3f1] px-2 py-0.5 text-[10px] font-bold uppercase tracking-[0.06em] text-[#49615b]">resubmitted</span>}
                      </td>
                      <td className="px-5 py-4">
                        <div className="flex items-center gap-1.5">
                          {Array.from({ length: SECTION_TOTAL }).map((_, index) => (
                            <span key={index} className={`size-2.5 rounded-full ${index < approved ? "bg-[#0d7d5f]" : "bg-[#e3e9e6]"}`} />
                          ))}
                          <span className="ml-1 text-xs text-[#7b8580]">{approved}/{SECTION_TOTAL}</span>
                        </div>
                      </td>
                      <td className="px-5 py-4">
                        {reviewerName ? (
                          <div className="flex items-center gap-2">
                            <span className="grid size-6 place-items-center rounded-full bg-[#0f2330] text-[10px] font-bold text-white">{initialsOf(reviewerName)}</span>
                            <span className="text-sm text-[#49615b]">{reviewerName}</span>
                          </div>
                        ) : (
                          <span className="text-sm text-[#9aa39e]">Unassigned</span>
                        )}
                      </td>
                      <td className="px-5 py-4 text-right">
                        <Link
                          href={`/dashboard/operators/onboarding/${row.operatorId}`}
                          className="inline-flex items-center justify-center rounded-lg border border-[#0d7d5f] px-3 py-2 text-xs font-bold text-[#0d7d5f] hover:bg-[#eaf9f3]"
                        >
                          Review
                        </Link>
                      </td>
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>
      </section>
    </main>
  )
}
