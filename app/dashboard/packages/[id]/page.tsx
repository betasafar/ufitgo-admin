"use client"

import Link from "next/link"
import { useParams, useRouter } from "next/navigation"
import { useEffect, useMemo, useState } from "react"
import { AppSelect } from "@/components/ui/app-select"
import { AnnouncePriceDialog } from "@/components/packages/announce-price-dialog"
import { SpecialDealDialog } from "@/components/packages/special-deal-dialog"
import { PackagePolicyPicker } from "@/components/packages/package-policy-picker"
import { resolveEffectiveCommission, type CommissionRule } from "@/lib/commissions"
import { fetchReadiness, type Readiness } from "@/components/operators/operator-payment-readiness"
import {
  ArrowLeft,
  Banknote,
  Calendar,
  CheckCircle2,
  Clock,
  Loader2,
  Package as PackageIcon,
  X,
  Percent,
  Save,
  Trash2,
  Users,
} from "lucide-react"

type PackageTier = {
  id?: string | number
  name?: string
  price?: number | string
  serviceLevel?: string
  inclusions?: string[]
}

type PackageDetailRecord = {
  id?: string | number
  title?: string
  description?: string
  type?: string
  serviceLevel?: string
  price?: number | string
  capacity?: number | string
  booked?: number | string
  status?: string
  reviewStatus?: string
  reviewToken?: string
  reviewReason?: string
  reviewSubmittedAt?: string
  itinerary?: string
  accommodation?: string
  accommodationDetails?: Array<{ city?: string; status?: string; hotelName?: string; expectedStandard?: string; nights?: number; roomSharing?: string; substitution?: string }>
  servicesDisclosure?: string
  priceBasis?: string
  exclusions?: string
  requiredDocuments?: string
  childPolicy?: string
  agePricingRule?: { adultAge: number; infantAge: number; childDiscountPercent: number | null; infantDiscountPercent: number | null } | null
  operatorPolicyVersionId?: string
  expectedDepartureStart?: string
  expectedDepartureEnd?: string
  bookingCloseDate?: string
  registrationFeeEnabled?: boolean
  registrationFeeAmount?: number | string
  registrationFeeBasis?: string
  installmentEligible?: boolean
  initialDeposit?: number | string
  finalBalance?: number | string
  installmentSplitPercent?: number | null
  groupDiscountEnabled?: boolean
  groupDiscountThreshold?: number
  groupDiscountPercentage?: number | string
  dealState?: "live" | "scheduled" | "paused" | null
  priceOnRequest?: boolean
  prebookingAmount?: number | string | null
  duration?: number
  extensions?: Array<{ id?: number; name?: string; price?: number | string }>
  salesStatus?: string
  departureDate?: string
  returnDate?: string
  departingFrom?: string
  goingTo?: string
  inclusions?: string[]
  images?: string[]
  commissionConfigId?: number | string | null
  operator?: { id?: string | number; companyName?: string; partnerType?: string }
  tiers?: PackageTier[]
}

type BookingRecord = {
  id?: string | number
  bookingRef?: string
  createdAt?: string
  numberOfPilgrims?: number
  totalAmount?: number | string
  amountPaid?: number | string
  packageCost?: number | string
  totalAmountPayable?: number | string
  totalPaid?: number | string
  totalOutstanding?: number | string
  paymentBreakdown?: {
    packageCost?: number
    totalAmountPayable?: number
    totalPaid?: number
    totalOutstanding?: number
    registration?: { status?: string }
    finalBalance?: { status?: string }
  }
  status?: string
}

type CommissionOption = CommissionRule

function formatDate(value?: string) {
  if (!value) return "TBD"
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return "TBD"
  return date.toLocaleDateString("en-NG", { day: "numeric", month: "short", year: "numeric" })
}

function formatNaira(amount: number | string | undefined) {
  const numeric = Number(amount ?? 0)
  if (!Number.isFinite(numeric)) return "₦0"
  return `₦${numeric.toLocaleString("en-NG")}`
}

function partnerTypeLabel(value?: string) {
  const type = value || "tour-operator"
  const labels: Record<string, string> = {
    "tour-operator": "Tour Operator",
    "exchange-agent": "FX Agent",
    transport: "Transport Provider",
    "sim-seller": "SIM Seller",
    "tour-guide": "Tour Guide",
  }
  return labels[type] || type.replaceAll("-", " ").replace(/\b\w/g, (char) => char.toUpperCase())
}

export default function PackageDetailPage() {
  const params = useParams()
  const router = useRouter()
  const id = String(params?.id ?? "")

  const [pkg, setPkg] = useState<PackageDetailRecord | null>(null)
  const [bookings, setBookings] = useState<BookingRecord[]>([])
  const [commissions, setCommissions] = useState<CommissionOption[]>([])
  const [selectedCommissionId, setSelectedCommissionId] = useState<number | "">("")
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")
  const [statusSaving, setStatusSaving] = useState(false)
  const [submitForReviewSaving, setSubmitForReviewSaving] = useState(false)
  const [reviewSaving, setReviewSaving] = useState(false)
  const [reviewReason, setReviewReason] = useState("")
  const [reviewPolicy, setReviewPolicy] = useState<{ id: string; title: string; content: string; status: string } | null>(null)
  const [reviewPolicyError, setReviewPolicyError] = useState("")
  const [salesStatusSaving, setSalesStatusSaving] = useState(false)
  const [commissionSaving, setCommissionSaving] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [policyDirty, setPolicyDirty] = useState(false)
  const [activeTab, setActiveTab] = useState<"details" | "bookings">("details")
  const [commissionsLoaded, setCommissionsLoaded] = useState(false)
  const [readiness, setReadiness] = useState<Readiness | null>(null)
  const [announcingPrice, setAnnouncingPrice] = useState(false)
  const [editingDeal, setEditingDeal] = useState(false)
  const [notice, setNotice] = useState<{ type: "success" | "error" | "warning"; text: string } | null>(null)

  // Surface the outcome of an action where the admin is looking, instead of failing silently.
  const showNotice = (type: "success" | "error" | "warning", text: string) => {
    setNotice({ type, text })
    window.scrollTo({ top: 0, behavior: "smooth" })
  }

  // `silent` refreshes in the background so the page keeps its place and isn't swapped for a loader.
  const load = async (silent = false): Promise<PackageDetailRecord | null> => {
    if (!silent) setLoading(true)
    setError("")
    try {
      const [pkgRes, bookingsRes, commissionsRes] = await Promise.all([
        fetch(`/api/admin/operator-auth/packages/${id}`, { cache: "no-store" }),
        fetch(`/api/admin/customers/packages/${id}/bookings`, { cache: "no-store" }),
        fetch(`/api/admin/commissions`, { cache: "no-store" }),
      ])

      const pkgPayload = await pkgRes.json().catch(() => null)
      if (!pkgRes.ok) throw new Error(pkgPayload?.message || "Unable to load package")
      const record: PackageDetailRecord = pkgPayload?.data || null
      setPkg(record)
      setSelectedCommissionId(record?.commissionConfigId ? Number(record.commissionConfigId) : "")

      const bookingsPayload = await bookingsRes.json().catch(() => null)
      setBookings(Array.isArray(bookingsPayload?.data) ? bookingsPayload.data : [])

      const commissionsPayload = await commissionsRes.json().catch(() => null)
      const commissionList = Array.isArray(commissionsPayload?.data)
        ? commissionsPayload.data
        : Array.isArray(commissionsPayload)
          ? commissionsPayload
          : []
      setCommissions(commissionList)
      setCommissionsLoaded(commissionsRes.ok)
      return record
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Unable to load package")
      setPkg(null)
      return null
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    if (id) void load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id])

  useEffect(() => {
    if (pkg?.reviewStatus !== "pending" || !pkg.operator?.id || !pkg.operatorPolicyVersionId) {
      setReviewPolicy(null)
      return
    }
    let active = true
    setReviewPolicy(null)
    setReviewPolicyError("")
    fetch(`/api/admin/operator-policies?operatorId=${encodeURIComponent(String(pkg.operator.id))}`, { cache: "no-store" })
      .then(async (response) => {
        const payload = await response.json()
        if (!response.ok || !Array.isArray(payload?.data)) throw new Error("Unable to load the assigned policy.")
        const policy = payload.data.find((item: { id: string; status: string }) => item.id === pkg.operatorPolicyVersionId && item.status === "published")
        if (!policy) throw new Error("The assigned published policy is no longer available.")
        if (active) setReviewPolicy(policy)
      })
      .catch((error: unknown) => { if (active) setReviewPolicyError(error instanceof Error ? error.message : "Unable to load the assigned policy.") })
    return () => { active = false }
  }, [pkg?.reviewStatus, pkg?.operator?.id, pkg?.operatorPolicyVersionId])

  // A package only goes live on approval when the operator can be paid under the payout routing in force.
  const operatorIdForReadiness = pkg?.operator?.id
  const loadReadiness = async (): Promise<Readiness | null> => {
    if (!operatorIdForReadiness) return null
    const result = await fetchReadiness(operatorIdForReadiness)
    setReadiness(result)
    return result
  }
  useEffect(() => {
    void loadReadiness()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [operatorIdForReadiness])

  const stats = useMemo(() => {
    const totalPilgrims = bookings.reduce((sum, b) => sum + Number(b.numberOfPilgrims || 1), 0)
    const totalRevenue = bookings.reduce((sum, b) => sum + Number(b.paymentBreakdown?.totalPaid ?? b.totalPaid ?? b.amountPaid ?? 0), 0)
    return { totalBookings: bookings.length, totalPilgrims, totalRevenue }
  }, [bookings])

  async function submitForReview() {
    if (!pkg) return
    if (!window.confirm("Submit this draft for publication review now?")) return
    setSubmitForReviewSaving(true)
    try {
      const response = await fetch(`/api/admin/operator-auth/packages/${id}/submit-review`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
      })
      const payload = await response.json()
      if (!response.ok) throw new Error(payload?.details?.message || payload?.message || "Unable to submit this package for review")
      await load()
    } catch (error) {
      window.alert(error instanceof Error ? error.message : "Failed to submit package for review.")
    } finally {
      setSubmitForReviewSaving(false)
    }
  }

  async function toggleStatus() {
    if (!pkg) return
    const nextStatus = pkg.status === "active" ? "inactive" : "active"
    setStatusSaving(true)
    try {
      const response = await fetch(`/api/admin/operator-auth/packages/${id}/status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: nextStatus }),
      })
      if (!response.ok) {
        const payload = await response.json()
        throw new Error(payload?.details?.message || payload?.message || "Unable to update status")
      }
      setPkg((current) => (current ? { ...current, status: nextStatus } : current))
    } catch (error) {
      window.alert(error instanceof Error ? error.message : "Failed to update package status.")
    } finally {
      setStatusSaving(false)
    }
  }

  async function decideReview(decision: "approve" | "reject") {
    if (!pkg?.reviewToken) return
    if (decision === "reject" && !reviewReason.trim()) {
      window.alert("Enter the changes required before rejecting this submission.")
      return
    }
    if (!window.confirm(decision === "approve" ? "Approve and publish this reviewed package?" : "Return this package to the operator with the reason entered?")) return
    setReviewSaving(true)
    try {
      const response = await fetch(`/api/admin/operator-auth/packages/${id}/review`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token: pkg.reviewToken, decision, reason: reviewReason }),
      })
      const payload = await response.json()
      if (!response.ok) throw new Error(payload?.details?.message || payload?.message || "Unable to decide review")
      const refreshed = await load(true)
      const goLive = (payload?.data ?? payload)?.goLive as { live?: boolean; reason?: string | null } | undefined
      if (decision === "reject") {
        showNotice("success", "Package returned to the operator for changes. They will see the reason you entered.")
        setReviewReason("")
      } else if (goLive?.live || refreshed?.status === "active") {
        showNotice("success", "Package approved and published. It is live and open for bookings.")
      } else {
        const latest = await loadReadiness()
        const reason = goLive?.reason || latest?.reason || "The current payout routing could not be confirmed for this partner."
        showNotice("warning", `Package approved, but it is not live. ${reason} Fix that on the partner's Payout account tab, then press Activate.`)
      }
    } catch (error) {
      showNotice("error", error instanceof Error ? error.message : "Unable to decide review")
    } finally {
      setReviewSaving(false)
    }
  }

  async function toggleSalesStatus() {
    if (!pkg) return
    const nextSalesStatus = pkg.salesStatus === "paused" ? "open" : "paused"
    setSalesStatusSaving(true)
    try {
      const response = await fetch(`/api/admin/operator-auth/packages/${id}/sales-status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ salesStatus: nextSalesStatus }),
      })
      if (!response.ok) throw new Error("Unable to update sales status")
      setPkg((current) => (current ? { ...current, salesStatus: nextSalesStatus } : current))
    } catch {
      window.alert("Failed to update package sales status.")
    } finally {
      setSalesStatusSaving(false)
    }
  }

  async function saveCommission() {
    if (!selectedCommissionId) return
    setCommissionSaving(true)
    try {
      const response = await fetch(`/api/admin/operator-auth/packages/${id}/commission`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ commissionConfigId: selectedCommissionId }),
      })
      if (!response.ok) throw new Error("Unable to update commission")
      window.alert("Commission tag updated successfully.")
    } catch {
      window.alert("Failed to update commission tag.")
    } finally {
      setCommissionSaving(false)
    }
  }

  async function deletePackage() {
    if (!window.confirm("Are you sure you want to delete this package? This cannot be undone.")) return
    setDeleting(true)
    try {
      const response = await fetch(`/api/admin/operator-auth/packages/${id}`, { method: "DELETE" })
      if (!response.ok) throw new Error("Unable to delete package")
      router.push("/dashboard/packages")
    } catch {
      window.alert("Failed to delete package.")
      setDeleting(false)
    }
  }

  if (loading) {
    return (
      <main className="grid min-h-[60vh] place-items-center p-8">
        <Loader2 className="size-8 animate-spin text-[#0d7d5f]" />
      </main>
    )
  }

  if (error || !pkg) {
    return (
      <main className="p-8">
        <div className="rounded-xl border border-[#f4d0ca] bg-[#fff0ee] p-6 text-sm font-semibold text-[#a43229]">{error || "Package not found."}</div>
        <Link href="/dashboard/packages" className="mt-5 inline-flex items-center gap-2 text-sm font-bold text-[#a43229]">
          <ArrowLeft className="size-4" /> Back to packages
        </Link>
      </main>
    )
  }

  const capacity = Number(pkg.capacity ?? 0)
  const booked = Number(pkg.booked ?? 0)
  const isActive = pkg.status === "active"
  const effectiveCommission = commissionsLoaded ? resolveEffectiveCommission(commissions, id, pkg.operator?.id) : null
  const isSalesPaused = pkg.salesStatus === "paused"

  const packageContent = (
    <>
    <dl className="mt-4 grid gap-3 md:grid-cols-2">
      {([
        ["Description", pkg.description], ["Itinerary", pkg.itinerary], ["Accommodation", pkg.accommodation],
        ["Services", pkg.servicesDisclosure], ["Inclusions", pkg.inclusions?.join(", ")], ["Exclusions", pkg.exclusions],
        ["Required documents", pkg.requiredDocuments], ["Child and infant policy", pkg.childPolicy],
        ["Price", pkg.priceOnRequest ? (Number(pkg.prebookingAmount) > 0 ? `Final price not announced. Pre-booking at ${formatNaira(pkg.prebookingAmount ?? undefined)} per traveller` : "On request") : formatNaira(pkg.price)],
        ...(!pkg.priceOnRequest && Number(pkg.prebookingAmount) > 0 ? [["Pre-booking amount paid", `${formatNaira(pkg.prebookingAmount ?? undefined)} per traveller`] as [string, string]] : []), ["Price basis", pkg.priceBasis],
        ["Registration fee", pkg.registrationFeeEnabled ? `${formatNaira(pkg.registrationFeeAmount)} ${pkg.registrationFeeBasis === "per_booking" ? "per booking" : "per traveller"}` : "None"],
        ["Installments", pkg.installmentEligible ? `${formatNaira(pkg.initialDeposit)} initially, ${formatNaira(pkg.finalBalance)} final${pkg.installmentSplitPercent ? ` (${pkg.installmentSplitPercent}%)` : ""}` : "Full payment"],
        ["Group discount", pkg.groupDiscountEnabled ? `${pkg.groupDiscountPercentage}% for ${pkg.groupDiscountThreshold}+ travellers` : "None"],
        ["Age discounts", pkg.agePricingRule ? `Adult ${pkg.agePricingRule.adultAge}+, child ${pkg.agePricingRule.infantAge}–${pkg.agePricingRule.adultAge - 1}: ${pkg.agePricingRule.childDiscountPercent === null ? "not offered" : `${pkg.agePricingRule.childDiscountPercent}%`}; infant under ${pkg.agePricingRule.infantAge}: ${pkg.agePricingRule.infantDiscountPercent === null ? "not offered" : `${pkg.agePricingRule.infantDiscountPercent}%`}` : "Not enabled"],
        ["Departure", pkg.departureDate || (pkg.expectedDepartureStart && pkg.expectedDepartureEnd ? `${pkg.expectedDepartureStart} to ${pkg.expectedDepartureEnd} (unconfirmed)` : "Not confirmed")],
        ["Return", pkg.returnDate || "Not confirmed"], ["Route", `${pkg.departingFrom || "Unconfirmed"} to ${pkg.goingTo || "Unconfirmed"}`],
        ["Duration and capacity", `${pkg.duration || "Not set"} days; ${pkg.capacity || "Not set"} places`],
        ["Booking closes", pkg.bookingCloseDate || "Not set"], ["Policy version", pkg.operatorPolicyVersionId],
        ["Optional add-ons", pkg.extensions?.map((item) => `${item.name || "Add-on"} (${formatNaira(item.price)})`).join(", ") || "None"],
      ] as Array<[string, string | undefined]>).map(([label, value]) => <div key={label}>
        <dt className="text-xs font-bold uppercase text-[#68716d]">{label}</dt>
        <dd className="mt-1 whitespace-pre-wrap text-sm">{value || "Not provided"}</dd>
      </div>)}
    </dl>
    {pkg.accommodationDetails?.map((hotel, index) => <p key={index} className="mt-3 text-sm">{hotel.city}: {hotel.status === "confirmed" ? hotel.hotelName : "Not confirmed"} {hotel.expectedStandard && `(${hotel.expectedStandard}, expected)`} {hotel.nights && `— ${hotel.nights} nights`} {hotel.roomSharing && `; ${hotel.roomSharing}`} {hotel.substitution && `; ${hotel.substitution}`}</p>)}
    </>
  )

  return (
    <main className="space-y-6 p-5 sm:p-8">
      {editingDeal && pkg && (
        <SpecialDealDialog
          packageId={Number(id)}
          packageTitle={pkg.title ?? "This package"}
          onClose={() => setEditingDeal(false)}
          onDone={(message) => { setEditingDeal(false); showNotice("success", message); void load(true) }}
        />
      )}
      {announcingPrice && pkg && (
        <AnnouncePriceDialog
          packageId={id}
          title={pkg.title ?? ""}
          prebookingAmount={Number(pkg.prebookingAmount)}
          onClose={() => setAnnouncingPrice(false)}
          onDone={(message) => { setAnnouncingPrice(false); showNotice("success", message); void load(true) }}
        />
      )}
      {notice && (
        <div
          role={notice.type === "error" ? "alert" : "status"}
          className={`flex items-start justify-between gap-4 rounded-xl border p-4 text-sm font-semibold ${
            notice.type === "success" ? "border-[#bfe6d6] bg-[#eaf9f3] text-[#0c6b50]"
              : notice.type === "warning" ? "border-[#e4c96b] bg-[#fffdf3] text-[#8a6116]"
                : "border-[#f4d0ca] bg-[#fff0ee] text-[#a43229]"
          }`}
        >
          <span>{notice.text}</span>
          <button type="button" onClick={() => setNotice(null)} aria-label="Dismiss message" className="shrink-0"><X className="size-4" /></button>
        </div>
      )}
      <header className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex items-start gap-4">
          <Link href="/dashboard/packages" className="mt-1 inline-flex size-10 items-center justify-center rounded-lg border border-[#d9dfdc] bg-white text-[#35443e] hover:bg-[#edf3f0]">
            <ArrowLeft className="size-4" />
          </Link>
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#07845f]">Package profile</p>
            <h1 className="mt-2 font-brand flex flex-wrap items-center gap-3 text-3xl font-bold text-[#17201c]">
              {pkg.title || "Untitled package"}
              <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-bold uppercase tracking-[0.04em] ${isActive ? "bg-[#eaf9f3] text-[#0c6b50] border border-[#cfeee0]" : "bg-[#f7f9f8] text-[#68716d] border border-[#dfe7e3]"}`}>
                {pkg.status || "draft"}
              </span>
              {pkg.dealState && (
                <span className="inline-flex items-center rounded-full border border-[#f0d58a] bg-[#ffe9b8] px-2.5 py-1 text-[11px] font-bold uppercase tracking-[0.04em] text-[#7a4b00]">
                  {pkg.dealState === "live" ? "Special deal" : pkg.dealState === "scheduled" ? "Special deal · scheduled" : "Special deal · paused"}
                </span>
              )}
            </h1>
            <p className="mt-2 text-sm text-[#68716d]">
              Operated by{" "}
              {pkg.operator?.id ? (
                <Link href={`/dashboard/operators/${pkg.operator.id}`} className="font-bold text-[#0d7d5f] hover:underline">{pkg.operator.companyName || "Unknown partner"}</Link>
              ) : (
                <span className="font-bold text-[#17201c]">{pkg.operator?.companyName || "Unknown partner"}</span>
              )}
              {" · "}{partnerTypeLabel(pkg.operator?.partnerType)}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link href={`/dashboard/packages/${id}/edit`} className="inline-flex items-center gap-2 rounded-lg border border-[#d9dfdc] bg-white px-4 py-2.5 text-sm font-bold text-[#32443d] hover:bg-[#edf3f0]">Edit package</Link>
          {!isActive && pkg.reviewStatus !== "pending" && <button type="button" onClick={() => void submitForReview()} disabled={submitForReviewSaving} className="inline-flex items-center gap-2 rounded-lg bg-[#0d7d5f] px-4 py-2.5 text-sm font-bold text-white hover:bg-[#0b6b51] disabled:opacity-50">
            {submitForReviewSaving ? <Loader2 className="size-4 animate-spin" /> : null}
            Submit for review
          </button>}
          <button type="button" onClick={() => void toggleStatus()} disabled={statusSaving || pkg.reviewStatus === "pending" || (!isActive && !["approved", "legacy"].includes(pkg.reviewStatus || ""))} className="inline-flex items-center gap-2 rounded-lg border border-[#d9dfdc] bg-white px-4 py-2.5 text-sm font-bold text-[#32443d] hover:bg-[#edf3f0] disabled:opacity-50">
            {statusSaving ? <Loader2 className="size-4 animate-spin" /> : null}
            {isActive ? "Deactivate" : "Activate"}
          </button>
          <button type="button" onClick={() => void toggleSalesStatus()} disabled={salesStatusSaving || !isActive} className="inline-flex items-center gap-2 rounded-lg border border-[#d9dfdc] bg-white px-4 py-2.5 text-sm font-bold text-[#32443d] hover:bg-[#edf3f0] disabled:opacity-50">
            {salesStatusSaving ? <Loader2 className="size-4 animate-spin" /> : null}
            {isSalesPaused ? "Resume sales" : "Pause sales"}
          </button>
          <button type="button" onClick={() => setEditingDeal(true)} className="inline-flex items-center gap-2 rounded-lg border border-[#d9dfdc] bg-white px-4 py-2.5 text-sm font-bold text-[#32443d] hover:bg-[#edf3f0]">{pkg.dealState ? "Remove special deal" : "Special deal"}</button>
          {pkg.priceOnRequest && Number(pkg.prebookingAmount) > 0 && (
            <button type="button" onClick={() => setAnnouncingPrice(true)} className="inline-flex items-center gap-2 rounded-lg bg-[#0d7d5f] px-4 py-2.5 text-sm font-bold text-white hover:bg-[#0b6b51]">Announce final price</button>
          )}
          <button type="button" onClick={() => void deletePackage()} disabled={deleting} className="inline-flex items-center gap-2 rounded-lg border border-[#f4d0ca] bg-[#fff0ee] px-4 py-2.5 text-sm font-bold text-[#a43229] hover:bg-[#fddedb] disabled:opacity-50">
            {deleting ? <Loader2 className="size-4 animate-spin" /> : <Trash2 className="size-4" />}
            Delete
          </button>
        </div>
      </header>

      {pkg.reviewStatus === "pending" && <section className="rounded-2xl border border-[#e4c96b] bg-[#fffdf3] p-5">
        <h2 className="text-lg font-bold">Publication review</h2>
        <p className="mt-2 text-sm">Submitted {formatDate(pkg.reviewSubmittedAt)}. Review the details below and the assigned cancellation policy before approving. The package is locked during review.</p>
        {packageContent}
        <div className="mt-4 rounded-lg border border-[#d9dfdc] bg-white p-4">
          {pkg.operator?.id ? (
            <PackagePolicyPicker
              packageId={id}
              operatorId={pkg.operator.id}
              assignedPolicyId={pkg.operatorPolicyVersionId}
              packageType={pkg.type}
              locked={isActive}
              notify={showNotice}
              onDirtyChange={setPolicyDirty}
              onAssigned={async () => { await load(true) }}
            />
          ) : (
            <p className="text-sm text-[#68716d]">This package has no operator, so UfitGo&apos;s standard cancellation policy applies.</p>
          )}
          {reviewPolicyError && <p className="mt-3 text-sm text-[#b2382f]">{reviewPolicyError} Choose another policy above, or return the package for changes.</p>}
        </div>
        {readiness && (
          readiness.ready
            ? <p className="mt-4 rounded-lg bg-[#eaf9f3] p-3 text-sm font-semibold text-[#0c6b50]">This partner can be paid under the current payout routing, so approving will publish this package.</p>
            : <p className="mt-4 rounded-lg bg-[#fff8e6] p-3 text-sm font-semibold text-[#8a6116]">
                {readiness.reason} Approving will approve the package, but it will stay offline until that is fixed.{" "}
                {pkg.operator?.id && <Link href={`/dashboard/operators/${pkg.operator.id}?tab=payout`} target="_blank" rel="noopener noreferrer" className="font-bold text-[#0d7d5f] hover:underline">Open the partner&apos;s Payout account tab →</Link>}
              </p>
        )}
        {effectiveCommission && (
          <p className={`mt-4 rounded-lg p-3 text-sm font-semibold ${effectiveCommission.warning ? "bg-[#fff8e6] text-[#8a6116]" : "bg-[#f1f5f3] text-[#32443d]"}`}>
            UfitGo&apos;s commission on this package: {effectiveCommission.label}.
            {effectiveCommission.warning && <> {effectiveCommission.warning}{" "}<Link href="/dashboard/commissions" target="_blank" rel="noopener noreferrer" className="font-bold text-[#0d7d5f] hover:underline">Open Commissions →</Link></>}
          </p>
        )}
        <label className="mt-4 block text-sm font-bold">Reason if returning for changes
          <textarea value={reviewReason} maxLength={2000} onChange={(event) => setReviewReason(event.target.value)} className="mt-2 block w-full rounded-lg border border-[#d9dfdc] p-3" />
        </label>
        {policyDirty && <p className="mt-4 text-sm font-semibold text-[#8a6116]">You selected a different cancellation policy. Press &quot;Assign selected policy&quot; before approving.</p>}
        <div className="mt-4 flex gap-3">
          <button type="button" disabled={reviewSaving || policyDirty || (Boolean(pkg.operatorPolicyVersionId) && !reviewPolicy)} onClick={() => void decideReview("approve")} className="rounded-lg bg-[#0d7d5f] px-4 py-2 text-sm font-bold text-white disabled:opacity-50">Approve and publish</button>
          <button type="button" disabled={reviewSaving || !reviewReason.trim()} onClick={() => void decideReview("reject")} className="rounded-lg border border-[#b2382f] px-4 py-2 text-sm font-bold text-[#b2382f] disabled:opacity-50">Return for changes</button>
        </div>
      </section>}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-xl border border-[#dbe2de] bg-white p-4">
          <div className="flex items-center justify-between gap-3">
            <span className="text-[11px] font-bold uppercase tracking-[0.1em] text-[#78817d]">Pilgrims booked</span>
            <Users className="size-4 text-[#0f74c1]" />
          </div>
          <p className="mt-4 text-3xl font-bold text-[#17201c]">{stats.totalPilgrims} <span className="text-base font-semibold text-[#9aa39e]">/ {capacity}</span></p>
        </div>
        <div className="rounded-xl border border-[#dbe2de] bg-white p-4">
          <div className="flex items-center justify-between gap-3">
            <span className="text-[11px] font-bold uppercase tracking-[0.1em] text-[#78817d]">Total tickets</span>
            <PackageIcon className="size-4 text-[#07845f]" />
          </div>
          <p className="mt-4 text-3xl font-bold text-[#17201c]">{stats.totalBookings}</p>
        </div>
        <div className="rounded-xl border border-[#dbe2de] bg-white p-4">
          <div className="flex items-center justify-between gap-3">
            <span className="text-[11px] font-bold uppercase tracking-[0.1em] text-[#78817d]">Travel dates</span>
            <Calendar className="size-4 text-[#0f74c1]" />
          </div>
          <p className="mt-3 text-sm font-bold text-[#17201c]">Dep: {formatDate(pkg.departureDate)}</p>
          <p className="text-sm font-bold text-[#17201c]">Ret: {formatDate(pkg.returnDate)}</p>
        </div>
        <div className="rounded-xl border border-[#dbe2de] bg-white p-4">
          <div className="flex items-center justify-between gap-3">
            <span className="text-[11px] font-bold uppercase tracking-[0.1em] text-[#78817d]">Revenue collected</span>
            <Banknote className="size-4 text-[#8a6500]" />
          </div>
          <p className="mt-4 text-3xl font-bold text-[#17201c]">{formatNaira(stats.totalRevenue)}</p>
        </div>
      </div>

      <nav className="flex gap-1 border-b border-[#dbe2de]" role="tablist" aria-label="Package sections">
        {([["details", "Package details"], ["bookings", `Booking history (${bookings.length})`]] as const).map(([key, label]) => (
          <button key={key} type="button" role="tab" aria-selected={activeTab === key} onClick={() => setActiveTab(key)} className={`relative whitespace-nowrap px-4 py-3 text-sm font-bold transition ${activeTab === key ? "text-[#0d7d5f]" : "text-[#68716d] hover:text-[#17201c]"}`}>
            {label}
            <span className={`absolute inset-x-0 bottom-0 h-[3px] rounded-full bg-[#0d7d5f] ${activeTab === key ? "opacity-100" : "opacity-0"}`} />
          </button>
        ))}
      </nav>

      {activeTab === "details" && <>
      {pkg.reviewStatus !== "pending" && (
        <section className="rounded-2xl border border-[#dbe2de] bg-white p-5 shadow-sm">
          <h2 className="font-brand text-lg font-bold text-[#17201c]">Package content</h2>
          <p className="mt-1 text-sm text-[#68716d]">What customers see for this package.</p>
          {packageContent}
        </section>
      )}

      {pkg.tiers && pkg.tiers.length > 0 && (
        <section className="rounded-2xl border border-[#dbe2de] bg-white p-5 shadow-sm">
          <h2 className="font-brand flex items-center gap-2 text-lg font-bold text-[#17201c]"><PackageIcon className="size-4 text-[#0d7d5f]" /> Package tiers</h2>
          <div className="mt-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {pkg.tiers.map((tier) => (
              <div key={String(tier.id)} className="rounded-xl border border-[#dbe2de] bg-[#f7faf9] p-4">
                <p className="font-bold text-[#17201c]">{tier.name}</p>
                <p className="mt-1 text-lg font-bold text-[#0d7d5f]">{formatNaira(tier.price)}</p>
              </div>
            ))}
          </div>
        </section>
      )}

      <section className="rounded-2xl border border-[#dbe2de] bg-white p-5 shadow-sm">
        <h2 className="font-brand flex items-center gap-2 text-lg font-bold text-[#17201c]"><Percent className="size-4 text-[#0d7d5f]" /> Commission settings</h2>
        {effectiveCommission && <p className={`mt-3 text-sm font-semibold ${effectiveCommission.warning ? "text-[#8a6116]" : "text-[#32443d]"}`}>Effective commission: {effectiveCommission.label}.{effectiveCommission.warning && ` ${effectiveCommission.warning}`}</p>}
        <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-end">
          <div className="flex-1">
            <label className="mb-1 block text-xs font-bold uppercase tracking-[0.06em] text-[#78817d]">Commission tag</label>
            <AppSelect
              value={selectedCommissionId ? String(selectedCommissionId) : ""}
              onValueChange={(value) => setSelectedCommissionId(value ? Number(value) : "")}
              className="sm:max-w-md"
              placeholder="Select a commission rule"
              options={commissions.map((commission) => ({
                value: String(commission.id),
                label: `${commission.name || `Rule #${commission.id}`} (${commission.type === "PERCENTAGE" ? `${commission.value}%` : formatNaira(commission.value)})`,
              }))}
            />
          </div>
          <button
            type="button"
            onClick={() => void saveCommission()}
            disabled={!selectedCommissionId || commissionSaving || selectedCommissionId === Number(pkg.commissionConfigId)}
            className="inline-flex h-11 items-center justify-center gap-2 rounded-lg bg-[#0d7d5f] px-4 text-sm font-bold text-white hover:bg-[#0b6b51] disabled:cursor-not-allowed disabled:opacity-50"
          >
            {commissionSaving ? <Loader2 className="size-4 animate-spin" /> : <Save className="size-4" />}
            Save tag
          </button>
        </div>
      </section>

      </>}

      {activeTab === "bookings" && <section className="overflow-hidden rounded-2xl border border-[#dbe2de] bg-white shadow-sm">
        <div className="border-b border-[#edf1ef] px-5 py-4">
          <h2 className="font-brand text-lg font-bold text-[#17201c]">Booking history</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="min-w-[860px] w-full text-left text-sm">
            <thead className="bg-[#f7f9f8] text-[10px] uppercase tracking-[0.12em] text-[#7b8580]">
              <tr>
                <th className="px-5 py-3 font-bold">Booking ref</th>
                <th className="px-5 py-3 font-bold">Date</th>
                <th className="px-5 py-3 font-bold">Pilgrims</th>
                <th className="px-5 py-3 font-bold">Total</th>
                <th className="px-5 py-3 font-bold">Paid</th>
                <th className="px-5 py-3 font-bold">Balance</th>
                <th className="px-5 py-3 font-bold">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#edf1ef]">
              {bookings.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-5 py-14 text-center text-sm text-[#7b8580]">No bookings yet for this package.</td>
                </tr>
              ) : (
                bookings.map((booking) => {
                  const total = Number(booking.paymentBreakdown?.totalAmountPayable ?? booking.totalAmountPayable ?? booking.totalAmount ?? 0)
                  const paid = Number(booking.paymentBreakdown?.totalPaid ?? booking.totalPaid ?? booking.amountPaid ?? 0)
                  const balance = Number(booking.paymentBreakdown?.totalOutstanding ?? booking.totalOutstanding ?? total - paid)
                  const isPaid = booking.status === "PAID" || balance <= 0

                  return (
                    <tr key={String(booking.id ?? booking.bookingRef)} className="transition-colors hover:bg-[#f7faf9]">
                      <td className="px-5 py-4 font-bold text-[#0d7d5f]">{booking.bookingRef || "—"}</td>
                      <td className="px-5 py-4 text-[#68716d]">{formatDate(booking.createdAt)}</td>
                      <td className="px-5 py-4 font-bold text-[#17201c]">{booking.numberOfPilgrims ?? 1}</td>
                      <td className="px-5 py-4 text-[#17201c]">{formatNaira(total)}</td>
                      <td className="px-5 py-4 font-semibold text-[#0c6b50]">{formatNaira(paid)}</td>
                      <td className="px-5 py-4 font-semibold text-[#a43229]">{balance > 0 ? formatNaira(balance) : "₦0"}</td>
                      <td className="px-5 py-4">
                        <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-bold uppercase tracking-[0.04em] ${isPaid ? "bg-[#eaf9f3] text-[#0c6b50] border border-[#cfeee0]" : "bg-[#fff6dc] text-[#8a6500] border border-[#f1e0a9]"}`}>
                          {isPaid ? <CheckCircle2 className="size-3.5" /> : <Clock className="size-3.5" />}
                          {isPaid ? "Paid" : booking.paymentBreakdown?.finalBalance?.status?.replaceAll("_", " ") || "Pending"}
                        </span>
                      </td>
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>
      </section>}
    </main>
  )
}
