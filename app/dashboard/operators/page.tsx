"use client"

import { useEffect, useMemo, useState } from "react"
import { useQuery } from "@tanstack/react-query"
import { PaginationBar } from "@/components/ui/pagination-bar"
import { AppSelect } from "@/components/ui/app-select"
import Link from "next/link"
import { Download, Plus, Search, ShieldAlert, ShieldCheck, Users } from "lucide-react"

type OperatorRecord = {
  id?: string | number
  companyName?: string
  email?: string
  phone?: string
  partnerType?: string
  verificationStatus?: string
  isActive?: boolean
  closedAt?: string | null
  createdAt?: string
  updatedAt?: string
  tier?: string
  cacNumber?: string
  licenceExpiryDate?: string | null
  location?: string
  packageCount?: number | string
  totalPackages?: number | string
  totalBookings?: number | string
  fleetSize?: string
  supportedNetworks?: string
  supportedCurrencies?: string[]
  guideExpertise?: string[]
}

function pick<T>(...values: Array<T | undefined | null>): T | undefined {
  return values.find((value): value is T => value !== undefined && value !== null && value !== "")
}

function formatDate(value?: string) {
  if (!value) return "—"
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return "—"
  return date.toLocaleDateString("en-NG", { day: "numeric", month: "short", year: "numeric" })
}

function normalizeOperator(raw: any): OperatorRecord {
  return {
    id: pick(raw?.id, raw?.userId, raw?.operatorId),
    companyName: pick(raw?.companyName, raw?.company_name, raw?.name),
    email: pick(raw?.closedEmail, raw?.email, raw?.emailAddress),
    phone: pick(raw?.closedPhone, raw?.phone, raw?.phoneNumber, raw?.whatsappNumber, raw?.mobile),
    partnerType: pick(raw?.partnerType, raw?.partner_type, raw?.type),
    verificationStatus: pick(raw?.verificationStatus, raw?.verification_status, raw?.status, "pending"),
    isActive: Boolean(raw?.isActive ?? raw?.active ?? true),
    closedAt: pick(raw?.closedAt, raw?.closed_at) ?? null,
    createdAt: pick(raw?.createdAt, raw?.created_at, raw?.joinedAt),
    updatedAt: pick(raw?.updatedAt, raw?.updated_at),
    tier: pick(raw?.tier, raw?.commissionTier),
    cacNumber: pick(raw?.cacNumber, raw?.cac_number),
    licenceExpiryDate: pick(raw?.licenceExpiryDate, raw?.licence_expiry_date) ?? null,
    location: pick(raw?.location, raw?.state, raw?.address),
    packageCount: pick(raw?.packageCount, raw?.packagesCount, raw?.totalPackages, raw?.total_packages, raw?.activePackagesCount),
    totalBookings: pick(raw?.totalBookings, raw?.bookingsCount, raw?.bookings),
    fleetSize: pick(raw?.fleetSize, raw?.fleet_size),
    supportedNetworks: pick(raw?.supportedNetworks, raw?.supported_networks),
    supportedCurrencies: Array.isArray(raw?.supported_currencies)
      ? raw.supported_currencies
      : Array.isArray(raw?.supportedCurrencies)
        ? raw.supportedCurrencies
        : undefined,
    guideExpertise: Array.isArray(raw?.guideExpertise) ? raw.guideExpertise : undefined,
  }
}


function statusTone(status?: string) {
  const value = (status || "pending").toLowerCase()
  if (value.includes("approved") || value.includes("verified") || value.includes("active")) {
    return "bg-[#eaf9f3] text-[#0c6b50] border border-[#cfeee0]"
  }
  if (value.includes("review") || value.includes("pending")) {
    return "bg-[#fff6dc] text-[#8a6500] border border-[#f1e0a9]"
  }
  return "bg-[#fff0ee] text-[#b2382f] border border-[#f4d0ca]"
}

// Aligns raw backend status values with the partner-list taxonomy (Not submitted/Pending
// review/Action required/Approved/Suspended) so the same word is used everywhere on this page.
// "Not submitted" and "Pending review" were picked over "Draft"/"Submitted" because the two
// previous labels read as near-synonyms even though they require opposite admin actions (nudge
// the partner to finish vs. go review their application).
function statusLabel(status?: string) {
  switch ((status || "pending").toLowerCase()) {
    case "pending":
      return "Not submitted"
    case "under_review":
      return "Pending review"
    case "rejected":
      return "Action required"
    case "suspended":
      return "Suspended"
    case "closed":
      return "Closed"
    case "approved":
      return "Approved"
    default:
      return status ? status.replaceAll("_", " ").replace(/\b\w/g, (char) => char.toUpperCase()) : "Not submitted"
  }
}

function VerificationPill({ status }: { status?: string }) {
  return (
    <span className={`inline-flex items-center gap-2 rounded-full px-2.5 py-1 text-[11px] font-bold ${statusTone(status)}`}>
      {status && /approved|verified|active/i.test(status) ? <ShieldCheck className="size-3.5" /> : <ShieldAlert className="size-3.5" />}
      {statusLabel(status)}
    </span>
  )
}

const partnerTypeOptions = [
  { value: "all", label: "All partners" },
  { value: "tour-operator", label: "Tour operators" },
  { value: "exchange-agent", label: "FX agents" },
  { value: "transport", label: "Transport" },
  { value: "sim-seller", label: "SIM sellers" },
  { value: "tour-guide", label: "Tour guides" },
] as const

const accountStatusOptions = [
  { value: "all", label: "All" },
  { value: "draft", label: "Not submitted" },
  { value: "submitted", label: "Pending review" },
  { value: "action_required", label: "Action required" },
  { value: "approved", label: "Approved" },
  { value: "suspended", label: "Suspended" },
] as const

type StatusCounts = { all: number; draft: number; submitted: number; action_required: number; approved: number; suspended: number }

function formatRelativeTime(value?: string) {
  if (!value) return "—"
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return "—"
  const diffMs = Date.now() - date.getTime()
  const diffMinutes = Math.floor(diffMs / 60_000)
  if (diffMinutes < 1) return "Just now"
  if (diffMinutes < 60) return `${diffMinutes} min${diffMinutes === 1 ? "" : "s"} ago`
  const diffHours = Math.floor(diffMinutes / 60)
  if (diffHours < 24) return `${diffHours} hour${diffHours === 1 ? "" : "s"} ago`
  const diffDays = Math.floor(diffHours / 24)
  if (diffDays === 0) return "Today"
  if (diffDays === 1) return "Yesterday"
  if (diffDays < 7) return `${diffDays} days ago`
  if (diffDays < 30) return `${Math.floor(diffDays / 7)} week${Math.floor(diffDays / 7) === 1 ? "" : "s"} ago`
  return formatDate(value)
}

const PAGE_SIZE = 20

type OperatorsQueryResult = {
  operators: OperatorRecord[]
  total: number
  page: number
  limit: number
  totalPages: number
  partnerTypeCounts: Record<string, number>
  statusCounts: StatusCounts
}

async function fetchOperators(params: { search: string; accountStatus: string; partnerType: string; page: number }): Promise<OperatorsQueryResult> {
  const query = new URLSearchParams({ page: String(params.page), limit: String(PAGE_SIZE) })
  if (params.search.trim()) query.set("search", params.search.trim())
  if (params.accountStatus !== "all") query.set("accountStatus", params.accountStatus)
  if (params.partnerType !== "all") query.set("partnerType", params.partnerType)

  const response = await fetch(`/api/admin/operator-auth/operators?${query.toString()}`, { cache: "no-store" })
  const payload = await response.json().catch(() => null)
  if (!response.ok) throw new Error(payload?.message || "Unable to load operators")

  const list: any[] = Array.isArray(payload?.data) ? payload.data : Array.isArray(payload?.operators) ? payload.operators : Array.isArray(payload) ? payload : []
  const emptyStatusCounts: StatusCounts = { all: 0, draft: 0, submitted: 0, action_required: 0, approved: 0, suspended: 0 }
  return {
    operators: list.map((operator: any) => normalizeOperator(operator)),
    total: Number(payload?.total ?? list.length),
    page: Number(payload?.page ?? params.page),
    limit: Number(payload?.limit ?? PAGE_SIZE),
    totalPages: Number(payload?.totalPages ?? 1),
    partnerTypeCounts: (payload?.partnerTypeCounts as Record<string, number>) || {},
    statusCounts: { ...emptyStatusCounts, ...(payload?.statusCounts || {}) },
  }
}

async function downloadOperatorsCsv(params: { search: string; accountStatus: string; partnerType: string }) {
  const query = new URLSearchParams()
  if (params.search.trim()) query.set("search", params.search.trim())
  if (params.accountStatus !== "all") query.set("accountStatus", params.accountStatus)
  if (params.partnerType !== "all") query.set("partnerType", params.partnerType)

  const response = await fetch(`/api/admin/operator-auth/operators/export?${query.toString()}`, { cache: "no-store" })
  if (!response.ok) throw new Error("Unable to export partners")
  const blob = await response.blob()
  const url = window.URL.createObjectURL(blob)
  const link = document.createElement("a")
  link.href = url
  link.download = `partners-${new Date().toISOString().slice(0, 10)}.csv`
  document.body.appendChild(link)
  link.click()
  link.remove()
  window.URL.revokeObjectURL(url)
}

export default function OperatorsPage() {
  const [search, setSearch] = useState("")
  const [debouncedSearch, setDebouncedSearch] = useState("")
  const [accountStatusFilter, setAccountStatusFilter] = useState<(typeof accountStatusOptions)[number]["value"]>("all")
  const [partnerFilter, setPartnerFilter] = useState("all")
  const [page, setPage] = useState(1)
  const [exporting, setExporting] = useState(false)
  const [exportError, setExportError] = useState("")

  useEffect(() => {
    const partner = new URLSearchParams(window.location.search).get("partner")
    if (partnerTypeOptions.some((option) => option.value === partner)) setPartnerFilter(partner as (typeof partnerTypeOptions)[number]["value"])
  }, [])

  const selectPartnerFilter = (partner: (typeof partnerTypeOptions)[number]["value"]) => {
    setPartnerFilter(partner)
    const url = new URL(window.location.href)
    if (partner === "all") url.searchParams.delete("partner")
    else url.searchParams.set("partner", partner)
    window.history.replaceState(null, "", url)
  }

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedSearch(search), 300)
    return () => window.clearTimeout(timer)
  }, [search])

  // Any filter change should reset back to page 1.
  useEffect(() => setPage(1), [debouncedSearch, accountStatusFilter, partnerFilter])

  const { data, isLoading, isFetching, error, refetch } = useQuery<OperatorsQueryResult>({
    queryKey: ["operators", debouncedSearch, accountStatusFilter, partnerFilter, page],
    queryFn: () => fetchOperators({ search: debouncedSearch, accountStatus: accountStatusFilter, partnerType: partnerFilter, page }),
    placeholderData: (previous) => previous,
  })

  // Lightweight, separate from the operators list above: admin-created drafts live in their own
  // table and aren't real operator accounts yet, so they can't be a status filter on that query -
  // this only fetches the count, shown as its own tab that links out to the drafts list/page.
  const { data: draftsData } = useQuery<{ total: number }>({
    queryKey: ["operator-drafts-count"],
    queryFn: async () => {
      const response = await fetch("/api/admin/operator-onboarding-drafts", { cache: "no-store" })
      const payload = await response.json().catch(() => null)
      if (!response.ok) throw new Error(payload?.message || "Unable to load drafts")
      return { total: Number(payload?.total ?? 0) }
    },
    staleTime: 30_000,
  })

  const operators = data?.operators ?? []
  const partnerCounts = useMemo(() => {
    const counts: Record<string, number> = data?.partnerTypeCounts || {}
    const total = Object.values(counts).reduce((sum, value) => sum + value, 0)
    return { all: total, ...counts } as Record<string, number>
  }, [data])
  const statusCounts = data?.statusCounts

  const handleExport = async () => {
    setExporting(true)
    setExportError("")
    try {
      await downloadOperatorsCsv({ search: debouncedSearch, accountStatus: accountStatusFilter, partnerType: partnerFilter })
    } catch (err) {
      setExportError(err instanceof Error ? err.message : "Unable to export partners")
    } finally {
      setExporting(false)
    }
  }

  return (
    <main className="space-y-6 p-5 sm:p-8">
      <header className="flex flex-col gap-4 xl:flex-row xl:items-end xl:justify-between">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#07845f]">Operations</p>
          <h1 className="mt-2 font-brand text-3xl font-bold text-[#17201c]">Partner management</h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-[#68716d]">{data?.total ?? 0} partners across every status</p>
        </div>
        <div className="flex flex-wrap gap-3">
          <button type="button" onClick={() => void refetch()} className="inline-flex items-center justify-center rounded-lg border border-[#cbd5d0] bg-white px-4 py-2.5 text-sm font-bold text-[#32443d] hover:bg-[#edf3f0]">
            Refresh
          </button>
          <button type="button" disabled={exporting} onClick={() => void handleExport()} className="inline-flex items-center justify-center gap-2 rounded-lg border border-[#cbd5d0] bg-white px-4 py-2.5 text-sm font-bold text-[#32443d] hover:bg-[#edf3f0] disabled:opacity-60">
            <Download className="size-4" />
            {exporting ? "Exporting…" : "Export"}
          </button>
          <Link href="/dashboard/operators/drafts" className="inline-flex items-center justify-center rounded-lg border border-[#cbd5d0] bg-white px-4 py-2.5 text-sm font-bold text-[#32443d] hover:bg-[#edf3f0]">Partner drafts</Link>
          <Link href="/dashboard/operators/create" className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#07845f] px-4 py-2.5 text-sm font-bold text-white hover:bg-[#056b4d]">
            <Plus className="size-4" />
            New partner draft
          </Link>
        </div>
      </header>

      {exportError && (
        <div className="rounded-lg border border-[#f4d0ca] bg-[#fff0ee] px-4 py-3 text-sm font-semibold text-[#a43229]">{exportError}</div>
      )}

      <div className="border-b border-[#d9dfdc]">
        <nav className="flex flex-wrap gap-1 overflow-x-auto">
          {accountStatusOptions.map((option) => {
            const isActive = accountStatusFilter === option.value
            const count = statusCounts?.[option.value as keyof StatusCounts] ?? 0
            return (
              <button
                key={option.value}
                type="button"
                onClick={() => setAccountStatusFilter(option.value)}
                className={`relative flex items-center gap-2 whitespace-nowrap px-4 py-3 text-sm font-semibold transition ${isActive ? "text-[#0d7d5f]" : "text-[#68716d] hover:text-[#17201c]"}`}
              >
                <span className={`absolute inset-x-0 bottom-0 h-[3px] rounded-full bg-[#0d7d5f] ${isActive ? "opacity-100" : "opacity-0"}`} />
                <span>{option.label}</span>
                <span className={`rounded-full px-1.5 py-0.5 text-[11px] font-bold ${isActive ? "bg-[#eaf9f3] text-[#0d7d5f]" : "bg-[#edf3f0] text-[#4f5d58]"}`}>{count}</span>
              </button>
            )
          })}
          <Link
            href="/dashboard/operators/drafts"
            className="relative flex items-center gap-2 whitespace-nowrap px-4 py-3 text-sm font-semibold text-[#68716d] transition hover:text-[#17201c]"
          >
            <span>Drafts</span>
            <span className="rounded-full bg-[#edf3f0] px-1.5 py-0.5 text-[11px] font-bold text-[#4f5d58]">{draftsData?.total ?? 0}</span>
          </Link>
        </nav>
      </div>

      <section className="rounded-xl border border-[#dbe2de] bg-white p-4 shadow-sm sm:p-5">
        <div className="flex flex-col gap-3 sm:flex-row">
          <div className="relative w-full max-w-xl flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-[#7b8580]" />
            <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search partners, CAC, licence no." className="h-11 w-full rounded-lg border border-[#d3dad7] bg-[#f8faf9] pl-10 pr-3 text-sm text-[#17201c] outline-none ring-0 transition focus:border-[#0d7d5f]" />
          </div>
          <AppSelect
            value={partnerFilter}
            onValueChange={(value) => selectPartnerFilter(value as (typeof partnerTypeOptions)[number]["value"])}
            options={partnerTypeOptions.map((option) => ({ value: option.value, label: `${option.label} (${partnerCounts[option.value] ?? 0})` }))}
            icon={<Users className="size-4" />}
            className="sm:w-60"
            aria-label="Filter by partner type"
            showOptionLabel
          />
        </div>
      </section>

      <section className="overflow-hidden rounded-xl border border-[#dbe2de] bg-white shadow-sm">
        <div className="overflow-x-auto">
          <table className="min-w-[980px] w-full text-left text-sm">
            <thead className="bg-[#f7f9f8] text-[10px] uppercase tracking-[0.12em] text-[#7b8580]">
              <tr>
                <th className="px-5 py-3 font-bold">Partner</th>
                <th className="px-5 py-3 font-bold">Status</th>
                <th className="px-5 py-3 font-bold" title="Section-by-section application progress — coming soon">Progress</th>
                <th className="px-5 py-3 font-bold">Licence expires</th>
                <th className="px-5 py-3 font-bold">Last activity</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#edf1ef]">
              {isLoading ? (
                <tr>
                  <td colSpan={5} className="px-5 py-14 text-center text-sm text-[#7b8580]">Loading partners…</td>
                </tr>
              ) : error ? (
                <tr>
                  <td colSpan={5} className="px-5 py-14 text-center text-sm text-[#a43229]">{error instanceof Error ? error.message : "Unable to load operators"}</td>
                </tr>
              ) : operators.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-5 py-14 text-center text-sm text-[#7b8580]">No partners match the current filters.</td>
                </tr>
              ) : (
                operators.map((operator) => {
                  const companyName = operator.companyName || "Partner"
                  const partnerLabel = (operator.partnerType || "tour-operator").replaceAll("-", " ")

                  return (
                    <tr key={String(operator.id)} className="cursor-pointer transition-colors hover:bg-[#f7faf9]" onClick={() => window.location.assign(`/dashboard/operators/${operator.id}`)}>
                      <td className="px-5 py-4">
                        <div className="flex items-center gap-3">
                          <span className="grid size-10 shrink-0 place-items-center rounded-full bg-[#eaf9f3] text-sm font-bold text-[#0d7d5f]">{companyName.slice(0, 1).toUpperCase()}</span>
                          <span className="min-w-0">
                            <span className="block truncate text-sm font-bold text-[#17201c]">{companyName}</span>
                            <span className="mt-0.5 flex items-center gap-1.5 text-xs text-[#72807b]">
                              <span className="truncate">{operator.location || operator.email || `#${String(operator.id ?? "—")}`}</span>
                              <span className="shrink-0 rounded-full border border-[#dfe7e3] bg-[#f7faf9] px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-[0.06em] text-[#68716d]">{partnerLabel}</span>
                            </span>
                          </span>
                        </div>
                      </td>
                      <td className="px-5 py-4"><VerificationPill status={operator.closedAt ? "closed" : !operator.isActive ? "suspended" : operator.verificationStatus || "pending"} /></td>
                      <td className="px-5 py-4"><span className="text-sm text-[#9aa39e]">—</span></td>
                      <td className="px-5 py-4"><span className="text-sm text-[#68716d]">{formatDate(operator.licenceExpiryDate || undefined)}</span></td>
                      <td className="px-5 py-4"><span className="text-sm text-[#68716d]">{formatRelativeTime(operator.updatedAt || operator.createdAt)}</span></td>
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>
        {data && (
          <PaginationBar page={data.page} totalPages={data.totalPages} total={data.total} limit={data.limit} onPageChange={setPage} isFetching={isFetching} />
        )}
      </section>
    </main>
  )
}
