"use client"

import { useMemo, useState } from "react"
import { useQuery } from "@tanstack/react-query"
import Link from "next/link"
import { Download, Search, ShieldAlert } from "lucide-react"

type LicenceStatus = "expired" | "within_30" | "within_90" | "valid"

type LicenceRow = {
  id: number
  companyName?: string
  location?: string
  partnerType?: string
  licenceNumber: string
  expiryDate: string
  daysLeft: number
  status: LicenceStatus
  reminderCount: number
  reminderLastSentAt?: string | null
}

type LicenceMonitorResult = {
  rows: LicenceRow[]
  counts: { expired: number; within30: number; within90: number; valid: number }
}

async function fetchLicenceMonitor(): Promise<LicenceMonitorResult> {
  const response = await fetch("/api/admin/operator-auth/operators/licences", { cache: "no-store" })
  const payload = await response.json().catch(() => null)
  if (!response.ok) throw new Error(payload?.message || "Unable to load licences")
  const data = payload?.data || payload
  return {
    rows: Array.isArray(data?.rows) ? data.rows : [],
    counts: data?.counts || { expired: 0, within30: 0, within90: 0, valid: 0 },
  }
}

async function sendLicenceReminder(id: number) {
  const response = await fetch(`/api/admin/operator-auth/operators/${id}/send-licence-reminder`, { method: "POST" })
  const payload = await response.json().catch(() => null)
  if (!response.ok) throw new Error(payload?.message || "Unable to send reminder")
}

function formatDate(value?: string) {
  if (!value) return "—"
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return "—"
  return date.toLocaleDateString("en-NG", { day: "numeric", month: "short", year: "numeric" })
}

function daysLeftLabel(daysLeft: number) {
  if (daysLeft < 0) return `${Math.abs(daysLeft)} day${Math.abs(daysLeft) === 1 ? "" : "s"} overdue`
  if (daysLeft === 0) return "Today"
  return `${daysLeft} day${daysLeft === 1 ? "" : "s"}`
}

function daysLeftTone(status: LicenceStatus) {
  if (status === "expired") return "text-[#a43229]"
  if (status === "within_30") return "text-[#b45309]"
  if (status === "within_90") return "text-[#8a6500]"
  return "text-[#17201c]"
}

function partnerLabel(partnerType?: string) {
  return (partnerType || "").replaceAll("-", " ")
}

function downloadCsv(rows: LicenceRow[]) {
  const header = ["Partner", "Location", "Partner type", "Licence no.", "Expires", "Days left", "Reminders sent"]
  const lines = rows.map((row) => [
    row.companyName || "",
    row.location || "",
    partnerLabel(row.partnerType),
    row.licenceNumber,
    row.expiryDate,
    String(row.daysLeft),
    String(row.reminderCount),
  ].map((value) => `"${String(value).replaceAll('"', '""')}"`).join(","))
  const csv = [header.join(","), ...lines].join("\n")
  const blob = new Blob([csv], { type: "text/csv" })
  const url = window.URL.createObjectURL(blob)
  const link = document.createElement("a")
  link.href = url
  link.download = `licences-${new Date().toISOString().slice(0, 10)}.csv`
  document.body.appendChild(link)
  link.click()
  link.remove()
  window.URL.revokeObjectURL(url)
}

export default function LicencesPage() {
  const [search, setSearch] = useState("")
  const [remindingId, setRemindingId] = useState<number | null>(null)
  const [remindError, setRemindError] = useState("")
  const [remindedIds, setRemindedIds] = useState<Set<number>>(new Set())

  const { data, isLoading, error, refetch } = useQuery<LicenceMonitorResult>({
    queryKey: ["licence-monitor"],
    queryFn: fetchLicenceMonitor,
  })

  const rows = data?.rows ?? []
  const counts = data?.counts ?? { expired: 0, within30: 0, within90: 0, valid: 0 }

  const filteredRows = useMemo(() => {
    const term = search.trim().toLowerCase()
    if (!term) return rows
    return rows.filter((row) =>
      (row.companyName || "").toLowerCase().includes(term) ||
      (row.licenceNumber || "").toLowerCase().includes(term) ||
      (row.location || "").toLowerCase().includes(term),
    )
  }, [rows, search])

  const remind = async (id: number) => {
    setRemindingId(id)
    setRemindError("")
    try {
      await sendLicenceReminder(id)
      setRemindedIds((current) => new Set(current).add(id))
    } catch (err) {
      setRemindError(err instanceof Error ? err.message : "Unable to send reminder")
    } finally {
      setRemindingId(null)
    }
  }

  return (
    <main className="space-y-6 p-5 sm:p-8">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#07845f]">Compliance</p>
          <h1 className="mt-2 font-brand text-3xl font-bold text-[#17201c]">Licences</h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-[#68716d]">Expiry monitoring for approved partners</p>
        </div>
        <button
          type="button"
          disabled={!rows.length}
          onClick={() => downloadCsv(filteredRows)}
          className="inline-flex items-center justify-center gap-2 rounded-lg border border-[#cbd5d0] bg-white px-4 py-2.5 text-sm font-bold text-[#32443d] hover:bg-[#edf3f0] disabled:opacity-50"
        >
          <Download className="size-4" /> Export
        </button>
      </header>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-[#dbe2de] bg-white p-4">
          <p className="text-xs font-bold uppercase tracking-[0.08em] text-[#78817d]">Expired</p>
          <p className="mt-2 text-3xl font-bold text-[#a43229]">{counts.expired}</p>
        </div>
        <div className="rounded-xl border border-[#dbe2de] bg-white p-4">
          <p className="text-xs font-bold uppercase tracking-[0.08em] text-[#78817d]">Within 30 days</p>
          <p className="mt-2 text-3xl font-bold text-[#b45309]">{counts.within30}</p>
        </div>
        <div className="rounded-xl border border-[#dbe2de] bg-white p-4">
          <p className="text-xs font-bold uppercase tracking-[0.08em] text-[#78817d]">Within 90 days</p>
          <p className="mt-2 text-3xl font-bold text-[#8a6500]">{counts.within90}</p>
        </div>
        <div className="rounded-xl border border-[#dbe2de] bg-white p-4">
          <p className="text-xs font-bold uppercase tracking-[0.08em] text-[#78817d]">Valid</p>
          <p className="mt-2 text-3xl font-bold text-[#0c6b50]">{counts.valid}</p>
        </div>
      </div>

      <section className="rounded-xl border border-[#dbe2de] bg-white p-4 shadow-sm sm:p-5">
        <div className="relative w-full max-w-xl">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-[#7b8580]" />
          <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search partners, licence no." className="h-11 w-full rounded-lg border border-[#d3dad7] bg-[#f8faf9] pl-10 pr-3 text-sm text-[#17201c] outline-none transition focus:border-[#0d7d5f]" />
        </div>
      </section>

      {remindError && (
        <div className="rounded-lg border border-[#f4d0ca] bg-[#fff0ee] px-4 py-3 text-sm font-semibold text-[#a43229]">{remindError}</div>
      )}

      <section className="overflow-hidden rounded-xl border border-[#dbe2de] bg-white shadow-sm">
        <div className="overflow-x-auto">
          <table className="min-w-[860px] w-full text-left text-sm">
            <thead className="bg-[#f7f9f8] text-[10px] uppercase tracking-[0.12em] text-[#7b8580]">
              <tr>
                <th className="px-5 py-3 font-bold">Partner</th>
                <th className="px-5 py-3 font-bold">Licence no.</th>
                <th className="px-5 py-3 font-bold">Expires</th>
                <th className="px-5 py-3 font-bold">Days left</th>
                <th className="px-5 py-3 font-bold">Status</th>
                <th className="px-5 py-3 font-bold" />
              </tr>
            </thead>
            <tbody className="divide-y divide-[#edf1ef]">
              {isLoading ? (
                <tr><td colSpan={6} className="px-5 py-14 text-center text-sm text-[#7b8580]">Loading licences…</td></tr>
              ) : error ? (
                <tr><td colSpan={6} className="px-5 py-14 text-center text-sm text-[#a43229]">{error instanceof Error ? error.message : "Unable to load licences"}</td></tr>
              ) : filteredRows.length === 0 ? (
                <tr><td colSpan={6} className="px-5 py-14 text-center text-sm text-[#7b8580]">
                  {rows.length === 0 ? "No approved partners have a tracked licence number and expiry date yet." : "No licences match your search."}
                </td></tr>
              ) : (
                filteredRows.map((row) => {
                  const companyName = row.companyName || "Partner"
                  const justReminded = remindedIds.has(row.id)
                  return (
                    <tr key={row.id} className="hover:bg-[#f7faf9]">
                      <td className="px-5 py-4">
                        <Link href={`/dashboard/operators/${row.id}`} className="flex items-center gap-3 hover:underline">
                          <span className="grid size-9 shrink-0 place-items-center rounded-full bg-[#eaf9f3] text-xs font-bold text-[#0d7d5f]">{companyName.slice(0, 1).toUpperCase()}</span>
                          <span className="min-w-0">
                            <span className="block truncate text-sm font-bold text-[#17201c]">{companyName}</span>
                            <span className="block truncate text-xs text-[#72807b]">{row.location || partnerLabel(row.partnerType)}</span>
                          </span>
                        </Link>
                      </td>
                      <td className="px-5 py-4 text-sm text-[#36413d]">{row.licenceNumber}</td>
                      <td className="px-5 py-4 text-sm text-[#68716d]">{formatDate(row.expiryDate)}</td>
                      <td className={`px-5 py-4 text-sm font-bold ${daysLeftTone(row.status)}`}>{daysLeftLabel(row.daysLeft)}</td>
                      <td className="px-5 py-4 text-sm text-[#68716d]">
                        {(() => {
                          const effectiveCount = row.reminderCount + (justReminded ? 1 : 0)
                          return effectiveCount > 0 ? `Reminder sent (${effectiveCount})` : "None sent"
                        })()}
                      </td>
                      <td className="px-5 py-4 text-right">
                        <button
                          type="button"
                          disabled={remindingId === row.id}
                          onClick={() => void remind(row.id)}
                          className="inline-flex items-center justify-center rounded-lg border border-[#07845f] px-3 py-2 text-xs font-bold text-[#0c6b50] hover:bg-[#eaf9f3] disabled:opacity-50"
                        >
                          {remindingId === row.id ? "Sending…" : justReminded ? "Sent" : "Remind"}
                        </button>
                      </td>
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      {!isLoading && !error && rows.length === 0 && (
        <div className="flex items-start gap-3 rounded-xl border border-[#f1e0a9] bg-[#fff6dc] p-4 text-sm text-[#8a6500]">
          <ShieldAlert className="mt-0.5 size-4 shrink-0" />
          <p>Licences are tracked once a partner is approved and has both a licence number and an expiry date on file. Add these from a partner&apos;s profile to have them appear here.</p>
        </div>
      )}
    </main>
  )
}
