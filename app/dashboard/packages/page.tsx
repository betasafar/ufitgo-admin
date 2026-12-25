"use client"

import Link from "next/link"
import { useEffect, useMemo, useState } from "react"
import { useQuery } from "@tanstack/react-query"
import { AppSelect } from "@/components/ui/app-select"
import { PaginationBar } from "@/components/ui/pagination-bar"
import { SpecialDealDialog } from "@/components/packages/special-deal-dialog"
import { RowActionsMenu } from "@/components/ui/row-actions-menu"
import { BulkDatesDialog } from "@/components/packages/bulk-dates-dialog"
import { AddVariantDialog, GroupTripDialog } from "@/components/packages/trip-dialogs"
import { BulkPublishDialog, type PolicyChoice } from "@/components/packages/bulk-publish-dialog"
import { OrganizeCategoriesDialog } from "@/components/operators/organize-categories-dialog"
import { AddToCategoryDialog } from "@/components/operators/add-to-category-dialog"
import { ManageCategoriesDialog } from "@/components/operators/manage-categories-dialog"
import { OperatorSelect } from "@/components/operators/operator-select"
import { PackageGallerySheet, type GalleryTarget } from "@/components/packages/gallery/package-gallery-sheet"
import { thumbUrl } from "@/lib/package-gallery"
import { BULK_ACTIONS, lifecycleActions, planBulkAction, runLifecycleAction, type LifecycleAction } from "@/lib/package-lifecycle"
import { describeFailures, type DateChanges } from "@/lib/package-bulk"
import { Banknote, Calendar, Eye, FileText, ImagePlus, Loader2, Package as PackageIcon, Pencil, Plus, Search, Sparkles, Tags, TicketPercent, Trash2, TriangleAlert, Users, X } from "lucide-react"

type PackageRecord = {
  id?: string | number
  title?: string
  type?: string
  serviceLevel?: string
  price?: number | string
  capacity?: number | string
  booked?: number | string
  status?: string
  reviewStatus?: string
  salesStatus?: string
  variantLabel?: string
  tripGroupId?: string
  images?: string[]
  categoryName?: string
  dealState?: "live" | "scheduled" | "paused" | null
  departureDate?: string
  returnDate?: string
  operatorId?: string | number
  operatorName?: string
  operatorPartnerType?: string
}

const partnerTypeOptions = [
  { value: "all", label: "All partners" },
  { value: "tour-operator", label: "Tour operators" },
  { value: "exchange-agent", label: "FX agents" },
  { value: "transport", label: "Transport" },
  { value: "sim-seller", label: "SIM sellers" },
  { value: "tour-guide", label: "Tour guides" },
] as const

// Only tour-operator / tour-guide products live in the packages table today.
// Other partner types don't have a product catalog yet, so we say so instead of pretending there's data.
const PARTNER_TYPES_WITHOUT_CATALOG = new Set(["transport", "sim-seller", "exchange-agent"])

const collectionOptions = [
  { value: "all", label: "All collections" },
  { value: "hajj", label: "Hajj" },
  { value: "ramadan", label: "Ramadan" },
  { value: "deal-of-week", label: "Special deals" },
  { value: "others", label: "Others" },
] as const

function pick<T>(...values: Array<T | undefined | null>): T | undefined {
  return values.find((value): value is T => value !== undefined && value !== null && value !== "")
}

function normalizePackage(raw: any): PackageRecord {
  return {
    id: pick(raw?.id, raw?.packageId),
    title: pick(raw?.title, raw?.name),
    type: pick(raw?.type, raw?.category),
    serviceLevel: pick(raw?.serviceLevel, raw?.service_level),
    price: pick(raw?.price, raw?.priceFrom),
    capacity: pick(raw?.capacity, 0),
    booked: pick(raw?.booked, 0),
    status: pick(raw?.status, "draft"),
    reviewStatus: raw?.reviewStatus,
    salesStatus: raw?.salesStatus,
    variantLabel: raw?.variantLabel || undefined,
    tripGroupId: raw?.tripGroupId || undefined,
    images: Array.isArray(raw?.images) ? raw.images.filter((url: unknown) => typeof url === "string" && url) : [],
    categoryName: raw?.category?.name || undefined,
    dealState: raw?.dealState ?? null,
    departureDate: pick(raw?.departureDate, raw?.departure_date),
    returnDate: pick(raw?.returnDate, raw?.return_date),
    operatorId: pick(raw?.operator?.id, raw?.operatorId),
    operatorName: pick(raw?.operator?.companyName, raw?.operatorName),
    operatorPartnerType: pick(raw?.operator?.partnerType, raw?.operatorPartnerType, "tour-operator"),
  }
}

function galleryTargetOf(pkg: PackageRecord): GalleryTarget {
  return { id: Number(pkg.id), title: pkg.title || "", images: pkg.images ?? [] }
}

function formatDate(value?: string) {
  if (!value) return "TBD"
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return "TBD"
  return date.toLocaleDateString("en-NG", { day: "numeric", month: "short", year: "numeric" })
}

function formatNaira(amount: number) {
  return `₦${amount.toLocaleString("en-NG")}`
}

function formatCompactNaira(amount: number) {
  if (amount >= 1_000_000_000) return `₦${(amount / 1_000_000_000).toFixed(1)}B`
  if (amount >= 1_000_000) return `₦${(amount / 1_000_000).toFixed(1)}M`
  if (amount >= 1_000) return `₦${(amount / 1_000).toFixed(1)}K`
  return formatNaira(amount)
}

function statusTone(status?: string) {
  const value = (status || "draft").toLowerCase()
  if (value === "active") return "bg-[#eaf9f3] text-[#0c6b50] border border-[#cfeee0]"
  if (value === "draft") return "bg-[#f7f9f8] text-[#68716d] border border-[#dfe7e3]"
  return "bg-[#fff0ee] text-[#b2382f] border border-[#f4d0ca]"
}

type PackagesQueryResult = {
  packages: PackageRecord[]
  total: number
  page: number
  limit: number
  totalPages: number
  summary: { activeCount: number; totalCapacity: number; totalBooked: number; projectedRevenue: number }
  partnerTypeCounts: Record<string, number>
}

const PACKAGES_PAGE_SIZE = 20

async function fetchPackages(params: { search: string; status: string; collection: string; partnerType: string; operatorId: string; page: number }): Promise<PackagesQueryResult> {
  const query = new URLSearchParams({ page: String(params.page), limit: String(PACKAGES_PAGE_SIZE) })
  if (params.search.trim()) query.set("search", params.search.trim())
  if (params.status !== "all") query.set("status", params.status)
  if (params.collection !== "all") query.set("collection", params.collection)
  if (params.partnerType !== "all") query.set("partnerType", params.partnerType)
  if (params.operatorId) query.set("operatorId", params.operatorId)

  const response = await fetch(`/api/admin/operator-auth/packages?${query.toString()}`, { cache: "no-store" })
  const payload = await response.json().catch(() => null)
  if (!response.ok) throw new Error(payload?.message || "Unable to load packages")

  const list: any[] = Array.isArray(payload?.data) ? payload.data : []
  return {
    packages: list.map((pkg: any) => normalizePackage(pkg)),
    total: Number(payload?.meta?.total ?? list.length),
    page: Number(payload?.meta?.page ?? params.page),
    limit: Number(payload?.meta?.limit ?? PACKAGES_PAGE_SIZE),
    totalPages: Number(payload?.meta?.totalPages ?? 1),
    summary: {
      activeCount: Number(payload?.summary?.activeCount ?? 0),
      totalCapacity: Number(payload?.summary?.totalCapacity ?? 0),
      totalBooked: Number(payload?.summary?.totalBooked ?? 0),
      projectedRevenue: Number(payload?.summary?.projectedRevenue ?? 0),
    },
    partnerTypeCounts: (payload?.partnerTypeCounts as Record<string, number>) || {},
  }
}

export default function PackagesPage() {
  const [search, setSearch] = useState("")
  const [debouncedSearch, setDebouncedSearch] = useState("")
  const [statusFilter, setStatusFilter] = useState("all")
  const [collectionFilter, setCollectionFilter] = useState("all")
  const [operatorFilter, setOperatorFilter] = useState("")
  const [partnerFilter, setPartnerFilter] = useState<(typeof partnerTypeOptions)[number]["value"]>("all")
  const [page, setPage] = useState(1)
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set())
  const [confirmingBulkDelete, setConfirmingBulkDelete] = useState(false)
  const [bulkDeleting, setBulkDeleting] = useState(false)
  const [bulkDeleteError, setBulkDeleteError] = useState("")
  const [rowNotice, setRowNotice] = useState<{ tone: "ok" | "error"; text: string } | null>(null)
  const [busyPackageId, setBusyPackageId] = useState<string | null>(null)
  const [bulkBusy, setBulkBusy] = useState(false)
  const [showDatesDialog, setShowDatesDialog] = useState(false)
  const [showGroupDialog, setShowGroupDialog] = useState(false)
  const [showPublishDialog, setShowPublishDialog] = useState(false)
  const [showCategoriesDialog, setShowCategoriesDialog] = useState(false)
  const [showAddToCategory, setShowAddToCategory] = useState(false)
  const [showManageCategories, setShowManageCategories] = useState(false)
  const [gallery, setGallery] = useState<{ targets: GalleryTarget[] } | null>(null)
  const [variantSource, setVariantSource] = useState<PackageRecord | null>(null)
  const [dealTarget, setDealTarget] = useState<PackageRecord | null>(null)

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

  useEffect(() => setPage(1), [debouncedSearch, statusFilter, collectionFilter, partnerFilter, operatorFilter])

  // The selectable set changes whenever the underlying page/filter/search changes, so a stale
  // selection referring to rows no longer on screen would be confusing — clear it alongside.
  useEffect(() => setSelectedIds(new Set()), [debouncedSearch, statusFilter, collectionFilter, partnerFilter, operatorFilter, page])

  const { data, isLoading, isFetching, error, refetch } = useQuery<PackagesQueryResult>({
    queryKey: ["packages", debouncedSearch, statusFilter, collectionFilter, partnerFilter, operatorFilter, page],
    queryFn: () => fetchPackages({ search: debouncedSearch, status: statusFilter, collection: collectionFilter, partnerType: partnerFilter, operatorId: operatorFilter, page }),
    placeholderData: (previous) => previous,
  })

  const packages = data?.packages ?? []
  const partnerTypeCounts = data?.partnerTypeCounts ?? {}
  const summary = data?.summary ?? { activeCount: 0, totalCapacity: 0, totalBooked: 0, projectedRevenue: 0 }

  const totalPartnerCount = useMemo(
    () => Object.values(partnerTypeCounts).reduce((sum, value) => sum + value, 0),
    [partnerTypeCounts],
  )

  const seatsFilledPercent = summary.totalCapacity > 0 ? Math.round((summary.totalBooked / summary.totalCapacity) * 100) : 0
  const showsCatalogNotice = PARTNER_TYPES_WITHOUT_CATALOG.has(partnerFilter)

  // Any package can be selected for status or date changes. Delete stays limited to drafts: a live
  // package may already have bookings against it.
  const allSelected = packages.length > 0 && packages.every((pkg) => selectedIds.has(String(pkg.id)))
  const selectedCount = selectedIds.size
  const selectedPackages = useMemo(() => packages.filter((pkg) => selectedIds.has(String(pkg.id))), [packages, selectedIds])
  const sameOperatorSelected = new Set(selectedPackages.map((pkg) => String(pkg.operatorId ?? ""))).size === 1
  const anySelectedGrouped = selectedPackages.some((pkg) => pkg.tripGroupId)
  // Unpublished packages can be submitted or approved together; live and already-approved ones are left out.
  const publishable = selectedPackages.filter((pkg) => pkg.status !== "active" && pkg.reviewStatus !== "approved")
  const canPublish = publishable.length > 0 && sameOperatorSelected
  const onlyDraftsSelected = selectedPackages.length > 0 && selectedPackages.every((pkg) => (pkg.status || "draft") === "draft")

  function toggleSelectAll() {
    setSelectedIds(allSelected ? new Set() : new Set(packages.map((pkg) => String(pkg.id))))
  }

  function toggleSelectOne(id: string) {
    setSelectedIds((current) => {
      const next = new Set(current)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  async function runRowAction(pkg: PackageRecord, action: LifecycleAction) {
    if (action.confirm && !window.confirm(`${pkg.title || "This package"}: ${action.confirm}`)) return
    setBusyPackageId(String(pkg.id))
    setRowNotice(null)
    try {
      await runLifecycleAction(String(pkg.id), action)
      setRowNotice({ tone: "ok", text: `${pkg.title || "Package"}: ${action.label.toLowerCase()} done.` })
      await refetch()
    } catch (error) {
      setRowNotice({ tone: "error", text: `${pkg.title || "Package"}: ${error instanceof Error ? error.message : "could not be updated."}` })
    } finally {
      setBusyPackageId(null)
    }
  }

  async function runBulkLifecycle(key: LifecycleAction["key"], label: string) {
    const { run, skipped } = planBulkAction(selectedPackages.map((pkg) => ({ ...pkg, id: String(pkg.id) })), key)
    if (!run.length) return
    const needsConfirm = run.some((item) => item.action.confirm)
    const skipNote = skipped.length ? ` ${skipped.length} selected package${skipped.length === 1 ? " does" : "s do"} not apply and will be left alone.` : ""
    if (needsConfirm && !window.confirm(`${label} for ${run.length} package${run.length === 1 ? "" : "s"}?${skipNote}`)) return
    setBulkBusy(true)
    setRowNotice(null)
    const failures: Array<{ title: string; error: string }> = []
    for (const { target, action } of run) {
      try {
        // eslint-disable-next-line no-await-in-loop
        await runLifecycleAction(target.id, action)
      } catch (error) {
        failures.push({ title: target.title || `#${target.id}`, error: error instanceof Error ? error.message : "could not be updated" })
      }
    }
    setBulkBusy(false)
    const done = run.length - failures.length
    const parts = [`${label}: ${done} of ${run.length} updated.`]
    if (skipped.length) parts.push(`${skipped.length} skipped (${Array.from(new Set(skipped.map((item) => item.reason))).join(", ")}).`)
    if (failures.length) parts.push(`Failed: ${describeFailures(failures)}.`)
    setRowNotice({ tone: failures.length ? "error" : "ok", text: parts.join(" ") })
    setSelectedIds(new Set())
    void refetch()
  }

  async function applyBulkDates(changes: DateChanges) {
    const response = await fetch("/api/admin/operator-auth/packages/bulk/dates", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ids: selectedPackages.map((pkg) => Number(pkg.id)), ...changes }),
    })
    const payload = await response.json().catch(() => null)
    if (!response.ok) {
      setRowNotice({ tone: "error", text: payload?.details?.message || payload?.message || "Unable to change the dates." })
      setShowDatesDialog(false)
      return
    }
    const results: Array<{ id: number; ok: boolean; error?: string }> = Array.isArray(payload?.data) ? payload.data : []
    const titles = new Map(selectedPackages.map((pkg) => [Number(pkg.id), pkg.title || `#${pkg.id}`]))
    const failures = results.filter((result) => !result.ok).map((result) => ({ title: titles.get(result.id) || `#${result.id}`, error: result.error || "could not be updated" }))
    const done = results.length - failures.length
    setRowNotice({
      tone: failures.length ? "error" : "ok",
      text: `Dates updated on ${done} of ${results.length} package${results.length === 1 ? "" : "s"}.${failures.length ? ` Skipped: ${describeFailures(failures)}.` : ""}`,
    })
    setShowDatesDialog(false)
    setSelectedIds(new Set(results.filter((result) => !result.ok).map((result) => String(result.id))))
    void refetch()
  }

  async function publishSelected(mode: "submit" | "publish", policy: PolicyChoice) {
    const body: Record<string, unknown> = { ids: publishable.map((pkg) => Number(pkg.id)), mode }
    if (policy === "standard") body.policyId = null
    else if (policy !== "keep") body.policyId = policy
    const response = await fetch("/api/admin/operator-auth/packages/bulk/publish", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    })
    const payload = await response.json().catch(() => null)
    setShowPublishDialog(false)
    if (!response.ok) {
      setRowNotice({ tone: "error", text: payload?.details?.message || payload?.message || "Unable to publish these packages." })
      return
    }
    const results: Array<{ id: number; ok: boolean; outcome: string; message?: string }> = Array.isArray(payload?.data) ? payload.data : []
    const titles = new Map(publishable.map((pkg) => [Number(pkg.id), pkg.title || `#${pkg.id}`]))
    const count = (outcome: string) => results.filter((result) => result.outcome === outcome).length
    const problems = results.filter((result) => result.outcome === "failed" || result.outcome === "skipped")
      .map((result) => ({ title: titles.get(result.id) || `#${result.id}`, error: result.message || result.outcome }))
    const offline = results.find((result) => result.outcome === "approved_offline")
    const parts = [
      count("published") ? `${count("published")} published.` : "",
      count("approved_offline") ? `${count("approved_offline")} approved but offline (${offline?.message ?? "partner cannot be paid yet"}).` : "",
      count("submitted") ? `${count("submitted")} submitted for review.` : "",
      problems.length ? `Not done: ${describeFailures(problems)}.` : "",
    ].filter(Boolean)
    setRowNotice({ tone: problems.length || count("approved_offline") ? "error" : "ok", text: parts.join(" ") || "Nothing to do." })
    setSelectedIds(new Set(results.filter((result) => result.outcome === "failed").map((result) => String(result.id))))
    void refetch()
  }

  async function groupSelected(labels: Record<string, string>) {
    const response = await fetch("/api/admin/operator-auth/packages/bulk/trip-group", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ids: selectedPackages.map((pkg) => Number(pkg.id)), variantLabels: labels }),
    })
    const payload = await response.json().catch(() => null)
    setShowGroupDialog(false)
    if (!response.ok) {
      setRowNotice({ tone: "error", text: payload?.details?.message || payload?.message || "Unable to group these packages." })
      return
    }
    setRowNotice({ tone: "ok", text: `${selectedPackages.length} packages are now one trip.` })
    setSelectedIds(new Set())
    void refetch()
  }

  async function ungroupSelected() {
    if (!window.confirm(`Take ${selectedCount} package${selectedCount === 1 ? "" : "s"} out of their trip? They will be listed separately again.`)) return
    setBulkBusy(true)
    try {
      const response = await fetch("/api/admin/operator-auth/packages/bulk/trip-group", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ids: selectedPackages.map((pkg) => Number(pkg.id)), ungroup: true }),
      })
      const payload = await response.json().catch(() => null)
      setRowNotice(response.ok
        ? { tone: "ok", text: "Packages ungrouped." }
        : { tone: "error", text: payload?.details?.message || payload?.message || "Unable to ungroup." })
      if (response.ok) setSelectedIds(new Set())
      void refetch()
    } finally {
      setBulkBusy(false)
    }
  }

  async function addVariant(label: string) {
    if (!variantSource) return
    const response = await fetch(`/api/admin/operator-auth/packages/${variantSource.id}/variant`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ variantLabel: label }),
    })
    const payload = await response.json().catch(() => null)
    if (!response.ok) throw new Error(payload?.details?.message || payload?.message || "Could not create the option.")
    window.location.assign(`/dashboard/packages/${payload?.data?.id}/edit`)
  }

  async function confirmBulkDelete() {
    setBulkDeleting(true)
    setBulkDeleteError("")
    const ids = Array.from(selectedIds)
    const failures: string[] = []
    for (const id of ids) {
      try {
        // eslint-disable-next-line no-await-in-loop
        const response = await fetch(`/api/admin/operator-auth/packages/${id}`, { method: "DELETE" })
        if (!response.ok) {
          const payload = await response.json().catch(() => null)
          failures.push(`#${id}: ${payload?.details?.message || payload?.message || "Unable to delete"}`)
        }
      } catch {
        failures.push(`#${id}: Network error`)
      }
    }
    setBulkDeleting(false)
    setConfirmingBulkDelete(false)
    setSelectedIds(new Set())
    if (failures.length) {
      setBulkDeleteError(`${ids.length - failures.length} of ${ids.length} deleted. Failed: ${failures.join("; ")}`)
    }
    void refetch()
  }

  return (
    <main className="space-y-6 p-5 sm:p-8">
      <header className="flex flex-col gap-4 xl:flex-row xl:items-end xl:justify-between">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#07845f]">Operations</p>
          <h1 className="mt-2 font-brand text-3xl font-bold text-[#17201c]">Package management</h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-[#68716d]">Centralized view of every product listed across all partner types, from Hajj and Umrah packages to future transport, SIM, and FX catalogs.</p>
        </div>
        <button type="button" onClick={() => void refetch()} className="inline-flex items-center justify-center rounded-lg border border-[#cbd5d0] bg-white px-4 py-2.5 text-sm font-bold text-[#32443d] hover:bg-[#edf3f0]">
          Refresh
        </button>
          <button type="button" onClick={() => setGallery({ targets: [] })} className="inline-flex items-center gap-2 rounded-lg border border-[#cbd5d0] bg-white px-4 py-2.5 text-sm font-bold text-[#32443d] hover:bg-[#edf3f0]"><ImagePlus className="size-4" /> Image gallery</button>
          <button type="button" onClick={() => setShowManageCategories(true)} className="inline-flex items-center gap-2 rounded-lg border border-[#cbd5d0] bg-white px-4 py-2.5 text-sm font-bold text-[#32443d] hover:bg-[#edf3f0]"><Tags className="size-4" /> Manage categories</button>
          <button type="button" onClick={() => window.location.assign("/dashboard/packages/templates")} className="inline-flex items-center gap-2 rounded-lg border border-[#cbd5d0] bg-white px-4 py-2.5 text-sm font-bold text-[#32443d] hover:bg-[#edf3f0]"><FileText className="size-4" /> Manage templates</button>
          <button type="button" onClick={() => window.location.assign("/dashboard/packages/import")} className="inline-flex items-center gap-2 rounded-lg border border-[#cbd5d0] bg-white px-4 py-2.5 text-sm font-bold text-[#32443d] hover:bg-[#edf3f0]"><Sparkles className="size-4" /> Import with AI</button>
          <button type="button" onClick={() => window.location.assign("/dashboard/packages/create")} className="inline-flex items-center gap-2 rounded-lg bg-[#0d7d5f] px-4 py-2.5 text-sm font-bold text-white hover:bg-[#0b6b51]"><Plus className="size-4" /> Create package</button>
      </header>

      <div className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-[#dbe2de] bg-white p-4">
          <div className="flex items-center justify-between gap-3">
            <span className="text-[11px] font-bold uppercase tracking-[0.1em] text-[#78817d]">Active packages</span>
            <PackageIcon className="size-4 text-[#07845f]" />
          </div>
          <p className="mt-4 text-3xl font-bold text-[#17201c]">{summary.activeCount}</p>
          <p className="mt-1 text-xs text-[#7b8580]">Currently bookable{partnerFilter !== "all" ? ` for ${partnerTypeOptions.find((o) => o.value === partnerFilter)?.label.toLowerCase()}` : ""}</p>
        </div>
        <div className="rounded-xl border border-[#dbe2de] bg-white p-4">
          <div className="flex items-center justify-between gap-3">
            <span className="text-[11px] font-bold uppercase tracking-[0.1em] text-[#78817d]">Seats filled</span>
            <Users className="size-4 text-[#0f74c1]" />
          </div>
          <p className="mt-4 text-3xl font-bold text-[#17201c]">{summary.totalBooked} <span className="text-base font-semibold text-[#9aa39e]">/ {summary.totalCapacity}</span></p>
          <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[#edf1ef]"><div className="h-full rounded-full bg-[#0f74c1]" style={{ width: `${Math.min(seatsFilledPercent, 100)}%` }} /></div>
        </div>
        <div className="rounded-xl border border-[#dbe2de] bg-white p-4">
          <div className="flex items-center justify-between gap-3">
            <span className="text-[11px] font-bold uppercase tracking-[0.1em] text-[#78817d]">Revenue projected</span>
            <Banknote className="size-4 text-[#8a6500]" />
          </div>
          <p className="mt-4 text-3xl font-bold text-[#17201c]">{formatCompactNaira(summary.projectedRevenue)}</p>
          <p className="mt-1 text-xs text-[#7b8580]">Booked seats × listed price</p>
        </div>
      </div>

      <div className="rounded-xl border border-[#dbe2de] bg-white p-4 shadow-sm">
        <div className="flex flex-wrap gap-2">
          {partnerTypeOptions.map((option) => {
            const isActive = partnerFilter === option.value
            const count = option.value === "all" ? totalPartnerCount : partnerTypeCounts[option.value] ?? 0
            return (
              <button
                key={option.value}
                type="button"
                onClick={() => selectPartnerFilter(option.value)}
                className={`inline-flex items-center gap-2 rounded-full border px-3 py-2 text-sm font-bold transition ${
                  isActive
                    ? "border-[#0d7d5f] bg-[#eaf9f3] text-[#0d7d5f]"
                    : "border-[#d9dfdc] bg-white text-[#44544e] hover:bg-[#eef4f1]"
                }`}
              >
                <span>{option.label}</span>
                <span className={`rounded-full px-1.5 py-0.5 text-[10px] ${isActive ? "bg-white text-[#0d7d5f]" : "bg-[#edf3f0] text-[#4f5d58]"}`}>{count}</span>
              </button>
            )
          })}
        </div>
      </div>

      <section className="rounded-xl border border-[#dbe2de] bg-white p-4 shadow-sm sm:p-5">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="relative w-full max-w-xl">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-[#7b8580]" />
            <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search by package title or partner" className="h-11 w-full rounded-lg border border-[#d3dad7] bg-[#f8faf9] pl-10 pr-3 text-sm text-[#17201c] outline-none ring-0 transition focus:border-[#0d7d5f]" />
          </div>
          <div className="flex flex-col gap-3 sm:flex-row">
            <AppSelect
              value={statusFilter}
              onValueChange={setStatusFilter}
              className="w-44"
              options={[
                { value: "active", label: "Active" },
                { value: "past", label: "Past" },
                { value: "draft", label: "Draft" },
                { value: "pending_review", label: "Pending review" },
                { value: "inactive", label: "Inactive" },
                { value: "all", label: "All statuses" },
              ]}
            />
            <div className="w-full sm:w-64"><OperatorSelect value={operatorFilter} onChange={setOperatorFilter} allowAll hideLabel label="Filter by operator" /></div>
            <AppSelect value={collectionFilter} onValueChange={setCollectionFilter} className="w-52" options={collectionOptions.map((option) => ({ value: option.value, label: option.label }))} />
          </div>
        </div>
      </section>

      {rowNotice && (
        <div role={rowNotice.tone === "error" ? "alert" : "status"} className={`flex items-start justify-between gap-3 rounded-lg px-4 py-3 text-sm font-semibold ${rowNotice.tone === "error" ? "bg-[#fff0ee] text-[#a43229]" : "bg-[#eaf9f3] text-[#0c6b50]"}`}>
          <span>{rowNotice.text}</span>
          <button type="button" onClick={() => setRowNotice(null)} aria-label="Dismiss" className="shrink-0"><X className="size-4" /></button>
        </div>
      )}

      {bulkDeleteError && (
        <div className="flex items-start justify-between gap-3 rounded-lg bg-[#fff0ee] px-4 py-3 text-sm leading-6 text-[#a43229]">
          <span>{bulkDeleteError}</span>
          <button type="button" onClick={() => setBulkDeleteError("")} aria-label="Dismiss" className="shrink-0"><X className="size-4" /></button>
        </div>
      )}

      {selectedCount > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#0d7d5f] bg-[#eaf9f3] px-4 py-3">
          <p className="text-sm font-bold text-[#0d7d5f]">{selectedCount} package{selectedCount === 1 ? "" : "s"} selected</p>
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" onClick={() => setSelectedIds(new Set())} className="text-sm font-bold text-[#52605a] hover:underline">Clear</button>
            <RowActionsMenu
              actions={BULK_ACTIONS.map(({ key, label }) => {
                const { run } = planBulkAction(selectedPackages.map((pkg) => ({ ...pkg, id: String(pkg.id) })), key)
                return {
                  label: `${label} (${run.length} of ${selectedCount})`,
                  disabled: bulkBusy || run.length === 0,
                  onClick: () => void runBulkLifecycle(key, label),
                }
              })}
            />
            <button type="button" disabled={bulkBusy} onClick={() => setGallery({ targets: selectedPackages.map(galleryTargetOf) })} className="inline-flex h-10 items-center gap-2 rounded-lg border border-[#0d7d5f] bg-white px-4 text-sm font-bold text-[#0d7d5f] hover:bg-[#f2fbf7] disabled:opacity-50"><ImagePlus className="size-4" /> Add images…</button>
            <button type="button" disabled={bulkBusy || !sameOperatorSelected} title={sameOperatorSelected ? undefined : "Choose packages from one operator"} onClick={() => setShowAddToCategory(true)} className="inline-flex h-10 items-center gap-2 rounded-lg bg-[#0d7d5f] px-4 text-sm font-bold text-white hover:bg-[#0b6b51] disabled:opacity-50">Add to category…</button>
            <button type="button" disabled={bulkBusy || !sameOperatorSelected} title={sameOperatorSelected ? undefined : "Choose packages from one operator"} onClick={() => setShowCategoriesDialog(true)} className="inline-flex h-10 items-center gap-2 rounded-lg border border-[#0d7d5f] bg-white px-4 text-sm font-bold text-[#0d7d5f] hover:bg-[#f2fbf7] disabled:opacity-50">Auto-organise…</button>
            <button type="button" disabled={bulkBusy || !canPublish} title={!sameOperatorSelected ? "Publish packages from one operator at a time" : publishable.length === 0 ? "These packages are already live or approved" : undefined} onClick={() => setShowPublishDialog(true)} className="inline-flex h-10 items-center gap-2 rounded-lg bg-[#0d7d5f] px-4 text-sm font-bold text-white hover:bg-[#0b6b51] disabled:opacity-50">Publish…</button>
            <button type="button" disabled={bulkBusy || selectedCount < 2 || !sameOperatorSelected} title={selectedCount < 2 ? "Select at least two packages" : !sameOperatorSelected ? "Packages must belong to the same operator" : undefined} onClick={() => setShowGroupDialog(true)} className="inline-flex h-10 items-center gap-2 rounded-lg border border-[#0d7d5f] bg-white px-4 text-sm font-bold text-[#0d7d5f] hover:bg-[#f2fbf7] disabled:opacity-50">Group as trip</button>
            {anySelectedGrouped && <button type="button" disabled={bulkBusy} onClick={() => void ungroupSelected()} className="inline-flex h-10 items-center gap-2 rounded-lg border border-[#d9dfdc] bg-white px-4 text-sm font-bold text-[#36413d] hover:bg-[#f7f9f8] disabled:opacity-50">Ungroup</button>}
            <button type="button" disabled={bulkBusy} onClick={() => setShowDatesDialog(true)} className="inline-flex h-10 items-center gap-2 rounded-lg border border-[#0d7d5f] bg-white px-4 text-sm font-bold text-[#0d7d5f] hover:bg-[#f2fbf7] disabled:opacity-50"><Calendar className="size-4" /> Change dates</button>
            <button type="button" disabled={!onlyDraftsSelected || bulkBusy} title={onlyDraftsSelected ? undefined : "Only draft packages can be deleted in bulk"} onClick={() => setConfirmingBulkDelete(true)} className="inline-flex h-10 items-center gap-2 rounded-lg bg-[#a43229] px-4 text-sm font-bold text-white hover:bg-[#8c2a22] disabled:opacity-40"><Trash2 className="size-4" /> Delete</button>
          </div>
        </div>
      )}

      <section className="overflow-hidden rounded-xl border border-[#dbe2de] bg-white shadow-sm">
        <div className="overflow-x-auto">
          <table className="min-w-[1100px] w-full text-left text-sm">
            <thead className="bg-[#f7f9f8] text-[10px] uppercase tracking-[0.12em] text-[#7b8580]">
              <tr>
                <th className="w-12 px-5 py-3 text-center">#</th>
                <th className="w-10 px-5 py-3">
                  <input
                    type="checkbox"
                    aria-label="Select all packages on this page"
                    checked={allSelected}
                    disabled={packages.length === 0}
                    onChange={toggleSelectAll}
                    className="size-4 accent-[#0d7d5f]"
                  />
                </th>
                <th className="px-5 py-3 font-bold">Package</th>
                <th className="px-5 py-3 font-bold">Partner</th>
                <th className="px-5 py-3 font-bold">Dates</th>
                <th className="px-5 py-3 font-bold">Capacity</th>
                <th className="px-5 py-3 font-bold">Price</th>
                <th className="px-5 py-3 font-bold">Status</th>
                <th className="px-5 py-3 text-right font-bold">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#edf1ef]">
              {isLoading ? (
                <tr>
                  <td colSpan={9} className="px-5 py-14 text-center text-sm text-[#7b8580]">Loading packages…</td>
                </tr>
              ) : error ? (
                <tr>
                  <td colSpan={9} className="px-5 py-14 text-center text-sm text-[#a43229]">{error instanceof Error ? error.message : "Unable to load packages"}</td>
                </tr>
              ) : packages.length === 0 ? (
                <tr>
                  <td colSpan={9} className="px-5 py-14 text-center text-sm text-[#7b8580]">
                    {showsCatalogNotice
                      ? "This partner type doesn't have a product catalog in the package system yet. It'll show up here once that's built."
                      : "No packages match the current filters."}
                  </td>
                </tr>
              ) : (
                packages.map((pkg, index) => {
                  const capacity = Number(pkg.capacity ?? 0)
                  const booked = Number(pkg.booked ?? 0)
                  const fillPercent = capacity > 0 ? Math.min(Math.round((booked / capacity) * 100), 100) : 0
                  const partnerLabel = (pkg.operatorPartnerType || "tour-operator").replaceAll("-", " ")
                  const isDraft = (pkg.status || "draft") === "draft"
                  const isSelected = selectedIds.has(String(pkg.id))
                  // Numbering continues across pages (e.g. page 2 of a 20-per-page list starts at 21)
                  // rather than resetting to 1, so a row's number is a stable position in the full result set.
                  const rowNumber = ((data?.page ?? page) - 1) * (data?.limit ?? PACKAGES_PAGE_SIZE) + index + 1


                  return (
                    <tr key={String(pkg.id)} className="cursor-pointer transition-colors hover:bg-[#f7faf9]" onClick={() => window.location.assign(`/dashboard/packages/${pkg.id}`)}>
                      <td className="px-5 py-4 text-center text-xs font-bold text-[#9aa39e]">{rowNumber}</td>
                      <td className="px-5 py-4" onClick={(event) => event.stopPropagation()}>
                        <input
                          type="checkbox"
                          aria-label={`Select ${pkg.title || "package"}`}
                          checked={isSelected}
                          onChange={() => toggleSelectOne(String(pkg.id))}
                          className="size-4 accent-[#0d7d5f]"
                        />
                      </td>
                      <td className="px-5 py-4">
                        <div className="flex items-center gap-3">
                          <button type="button" onClick={() => setGallery({ targets: [galleryTargetOf(pkg)] })} title={pkg.images?.length ? "Change images" : "Add an image"} aria-label={pkg.images?.length ? `Change images for ${pkg.title || "package"}` : `Add an image to ${pkg.title || "package"}`} className="group relative grid size-12 shrink-0 place-items-center overflow-hidden rounded-lg bg-[#eaf9f3] text-[#0d7d5f] ring-1 ring-[#dbe2de] hover:ring-[#0d7d5f]">
                            {pkg.images?.length ? (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img src={thumbUrl(pkg.images[0], 96)} alt="" loading="lazy" className="size-full object-cover" />
                            ) : (
                              <ImagePlus className="size-4" />
                            )}
                          </button>
                          <span className="min-w-0">
                            <span className="block truncate text-sm font-bold text-[#17201c]">{pkg.title || "Untitled package"}</span>
                            <span className="mt-0.5 block text-xs uppercase tracking-[0.06em] text-[#72807b]">{(pkg.type || "package").replaceAll("_", " ")}{pkg.categoryName && <span className="ml-2 rounded bg-[#e3f6ec] px-1.5 py-0.5 text-[10px] font-bold normal-case tracking-normal text-[#0c6b50]">{pkg.categoryName}</span>}{pkg.variantLabel && <span className="ml-2 rounded bg-[#fff4d6] px-1.5 py-0.5 text-[10px] font-bold normal-case tracking-normal text-[#8a5b00]">{pkg.variantLabel}</span>}{pkg.tripGroupId && !pkg.variantLabel && <span className="ml-2 rounded bg-[#eef3f1] px-1.5 py-0.5 text-[10px] font-bold normal-case tracking-normal text-[#52605a]">Grouped</span>}{pkg.dealState && <span className="ml-2 rounded bg-[#ffe9b8] px-1.5 py-0.5 text-[10px] font-bold normal-case tracking-normal text-[#7a4b00]">{pkg.dealState === "live" ? "Special deal" : pkg.dealState === "scheduled" ? "Special deal · scheduled" : "Special deal · paused"}</span>}</span>
                          </span>
                        </div>
                      </td>
                      <td className="px-5 py-4">
                        <span className="block text-sm font-semibold text-[#17201c]">{pkg.operatorName || "—"}</span>
                        <span className="mt-0.5 inline-block rounded-full border border-[#dfe7e3] bg-[#f7faf9] px-2 py-0.5 text-[10px] font-bold uppercase tracking-[0.06em] text-[#68716d]">{partnerLabel}</span>
                      </td>
                      <td className="px-5 py-4">
                        <div className="space-y-1 text-xs text-[#68716d]">
                          <div className="flex items-center gap-2"><Calendar className="size-3.5 text-[#6a7771]" /> Dep: {formatDate(pkg.departureDate)}</div>
                          <div className="flex items-center gap-2"><Calendar className="size-3.5 text-[#6a7771]" /> Ret: {formatDate(pkg.returnDate)}</div>
                        </div>
                      </td>
                      <td className="px-5 py-4">
                        <span className="text-sm font-bold text-[#17201c]">{booked} <span className="font-normal text-[#9aa39e]">/ {capacity}</span></span>
                        <div className="mt-1.5 h-1.5 w-24 overflow-hidden rounded-full bg-[#edf1ef]"><div className={`h-full rounded-full ${fillPercent >= 100 ? "bg-[#b2382f]" : "bg-[#0d7d5f]"}`} style={{ width: `${fillPercent}%` }} /></div>
                      </td>
                      <td className="px-5 py-4"><span className="text-sm font-bold text-[#17201c]">{formatNaira(Number(pkg.price ?? 0))}</span></td>
                      <td className="px-5 py-4"><span className={`inline-flex items-center gap-2 rounded-full px-2.5 py-1 text-[11px] font-bold uppercase tracking-[0.04em] ${statusTone(pkg.status)}`}><TicketPercent className="size-3.5" />{pkg.status || "draft"}</span></td>
                      <td className="px-5 py-4 text-right" onClick={(event) => event.stopPropagation()}>
                        <div className="inline-flex items-center gap-2">
                          <Link href={`/dashboard/packages/${pkg.id}/edit`} className="inline-flex items-center gap-1.5 rounded-lg border border-[#d9dfdc] bg-white px-3 py-1.5 text-xs font-bold text-[#0d7d5f] hover:bg-[#eaf9f3]"><Pencil className="size-3.5" /> Edit</Link>
                          <RowActionsMenu
                            actions={[
                              { label: "View details", icon: <Eye className="size-3.5" />, onClick: () => window.location.assign(`/dashboard/packages/${pkg.id}`) },
                              { label: "Images…", icon: <ImagePlus className="size-3.5" />, onClick: () => setGallery({ targets: [galleryTargetOf(pkg)] }) },
                              { label: "Add another option", onClick: () => setVariantSource(pkg) },
                              { label: pkg.dealState ? "Remove special deal…" : "Make special deal…", onClick: () => setDealTarget(pkg) },
                              ...lifecycleActions(pkg).map((action) => ({
                                label: action.disabledReason ? `${action.label} (${action.disabledReason.toLowerCase()})` : action.label,
                                disabled: Boolean(action.disabledReason) || busyPackageId === String(pkg.id),
                                onClick: () => void runRowAction(pkg, action),
                              })),
                            ]}
                          />
                        </div>
                      </td>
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

      {confirmingBulkDelete && (
        <div role="dialog" aria-modal="true" aria-label="Confirm bulk delete" className="fixed inset-0 z-50 flex items-center justify-center bg-[#17201c]/45 p-3">
          <div className="w-full max-w-md bg-white p-6 shadow-2xl">
            <div className="flex items-start gap-3">
              <span className="grid size-10 shrink-0 place-items-center rounded-full bg-[#fff0ee] text-[#a43229]"><TriangleAlert className="size-5" /></span>
              <div>
                <h2 className="font-brand text-lg font-bold text-[#17201c]">Delete {selectedCount} draft package{selectedCount === 1 ? "" : "s"}?</h2>
                <p className="mt-2 text-sm leading-6 text-[#52605a]">This cannot be undone. Only drafts can be bulk-deleted this way, so none of these have any bookings against them.</p>
              </div>
            </div>
            <div className="mt-6 flex justify-end gap-3">
              <button type="button" disabled={bulkDeleting} onClick={() => setConfirmingBulkDelete(false)} className="h-11 px-4 text-sm font-bold text-[#52605a] disabled:opacity-50">Cancel</button>
              <button type="button" disabled={bulkDeleting} onClick={() => void confirmBulkDelete()} className="inline-flex h-11 items-center gap-2 bg-[#a43229] px-4 text-sm font-bold text-white hover:bg-[#8c2a22] disabled:opacity-50">
                {bulkDeleting ? <Loader2 className="size-4 animate-spin" /> : <Trash2 className="size-4" />}
                {bulkDeleting ? "Deleting..." : `Delete ${selectedCount}`}
              </button>
            </div>
          </div>
        </div>
      )}
      <PackageGallerySheet
        open={gallery !== null}
        onOpenChange={(open) => { if (!open) setGallery(null) }}
        targets={gallery?.targets ?? []}
        onChanged={() => void refetch()}
      />
      {showManageCategories && (
        <ManageCategoriesDialog initialOperatorId={operatorFilter || undefined} onClose={() => setShowManageCategories(false)} onChanged={() => void refetch()} />
      )}
      {showAddToCategory && sameOperatorSelected && selectedPackages.length > 0 && (
        <AddToCategoryDialog
          operatorId={String(selectedPackages[0].operatorId)}
          operatorName={selectedPackages[0].operatorName || "this operator"}
          packageIds={selectedPackages.map((pkg) => Number(pkg.id))}
          onCancel={() => setShowAddToCategory(false)}
          onDone={(message) => { setShowAddToCategory(false); setRowNotice({ tone: "ok", text: message }); setSelectedIds(new Set()); void refetch() }}
        />
      )}
      {showCategoriesDialog && sameOperatorSelected && selectedPackages.length > 0 && (
        <OrganizeCategoriesDialog
          operatorId={String(selectedPackages[0].operatorId)}
          operatorName={selectedPackages[0].operatorName || "this operator"}
          packageIds={selectedPackages.map((pkg) => Number(pkg.id))}
          onCancel={() => setShowCategoriesDialog(false)}
          onDone={(message) => { setShowCategoriesDialog(false); setRowNotice({ tone: "ok", text: message }); setSelectedIds(new Set()); void refetch() }}
        />
      )}
      {showPublishDialog && canPublish && (
        <BulkPublishDialog
          operatorId={String(publishable[0].operatorId)}
          operatorName={publishable[0].operatorName || "this operator"}
          packages={publishable.map((pkg) => ({ id: String(pkg.id), title: pkg.title || `#${pkg.id}`, variantLabel: pkg.variantLabel, price: pkg.price, reviewStatus: pkg.reviewStatus }))}
          skippedCount={selectedCount - publishable.length}
          onCancel={() => setShowPublishDialog(false)}
          onApply={publishSelected}
        />
      )}
      {showGroupDialog && (
        <GroupTripDialog
          packages={selectedPackages.map((pkg) => ({ id: String(pkg.id), title: pkg.title || `#${pkg.id}`, variantLabel: pkg.variantLabel }))}
          onCancel={() => setShowGroupDialog(false)}
          onApply={groupSelected}
        />
      )}
      {dealTarget && (
        <SpecialDealDialog
          packageId={Number(dealTarget.id)}
          packageTitle={dealTarget.title || `#${dealTarget.id}`}
          onClose={() => setDealTarget(null)}
          onDone={(message) => { setDealTarget(null); setRowNotice({ tone: "ok", text: message }); void refetch() }}
        />
      )}
      {variantSource && (
        <AddVariantDialog title={variantSource.title || `#${variantSource.id}`} onCancel={() => setVariantSource(null)} onApply={addVariant} />
      )}
      {showDatesDialog && (
        <BulkDatesDialog count={selectedCount} onCancel={() => setShowDatesDialog(false)} onApply={applyBulkDates} />
      )}
    </main>
  )
}
