"use client"

import Link from "next/link"
import { useParams } from "next/navigation"
import { useEffect, useMemo, useState } from "react"
import { ConciergeCallWidget } from "@/components/calls/concierge-call-widget"
import { CallHistoryAndCtaPanel } from "@/components/calls/call-history-and-cta-panel"
import { useAdminSession } from "@/components/auth/session-provider"
import { FaceMatchCard, type FaceMatchData } from "@/components/customers/face-match-card"
import { RiskScreeningCard } from "@/components/customers/risk-screening-card"
import {
  ArrowLeft,
  ArrowRight,
  Building,
  CalendarDays,
  CreditCard,
  ExternalLink,
  Loader2,
  Mail,
  Map,
  MapPin,
  Phone,
  ShieldAlert,
  ShieldCheck,
  Target,
  Trash2,
  Upload,
  User,
  Wallet,
} from "lucide-react"

type CustomerRecord = {
  id?: string | number
  firstName?: string
  lastName?: string
  email?: string
  phone?: string
  phoneNumber?: string
  createdAt?: string
  kycStatus?: string
  status?: string
  isVerified?: boolean
  walletBalance?: number | string
  role?: string
  country?: string
  city?: string
  state?: string
  lga?: string
  address?: string
  dob?: string
  gender?: string
  maritalStatus?: string
  authProvider?: string
  referredByCode?: string
}

type BookingRecord = {
  id?: string | number
  bookingRef?: string
  status?: string
  totalPrice?: number | string
  totalPayable?: number | string
  amountPaid?: number | string
  registrationPaid?: number | string
  packagePaid?: number | string
  createdAt?: string
  packageName?: string
  destination?: string
}

type SavingsGoal = {
  id?: string | number
  title?: string
  targetAmount?: number | string
  autoSaveAmount?: number | string
  currentAmount?: number | string
  status?: string
}

type SetupStagesState = {
  ninAndAccount?: {
    locked?: boolean
    done?: boolean
    accountNumber?: string | null
    provider?: string | null
  }
  pin?: { done?: boolean }
  device?: { done?: boolean; count?: number }
  face_bvn?: { done?: boolean; tier?: number }
  address?: { done?: boolean; status?: string }
  withdrawal_bank?: { done?: boolean; count?: number }
}

type WithdrawalBankRecord = {
  id?: string
  bankName?: string
  accountNumber?: string
  accountName?: string
  bankCode?: string
  isVerified?: boolean
}

type ApprovedDeviceRecord = {
  deviceId: string
  deviceName?: string
  approvedAt?: string
}

type KycData = {
  status?: string
  tier?: number
  bvn?: string | number | null
  nin?: string | number | null
  passportNo?: string | null
  verifiedName?: string
  dob?: string | null
  gender?: string | null
  address?: string | null
  city?: string | null
  lga?: string | null
  state?: string | null
  landmark?: string | null
  latitude?: number | null
  longitude?: number | null
  addressVerificationMethod?: string | null
  utilityBillUrl?: string | null
  livenessSelfieUrl?: string | null
  livenessConfidence?: number | null
  faceMatch?: FaceMatchData | null
  securityQuestion?: string | null
  approvedDevices?: ApprovedDeviceRecord[]
  withdrawalBanks?: WithdrawalBankRecord[]
  docStatus?: string
  setupStages?: SetupStagesState
}

type AuditAccount = {
  id?: string
  provider?: string
  accountId?: string
  nubanAccountNumber?: string | null
  activeTier?: number
  status?: string
  balanceLimit?: number | string
  createdAt?: string
}

type AuditEvent = {
  id?: string
  eventType?: string
  credentialType?: string | null
  maskedCredential?: string | null
  provider?: string
  accountNumber?: string | null
  tier?: number | null
  status?: string
  actorType?: string
  ipAddress?: string | null
  userAgent?: string | null
  source?: string
  deviceType?: string | null
  createdAt?: string
}

type TravelVaultDoc = {
  id: string
  type: "PASSPORT" | "VISA" | "HEALTH_CARD"
  status?: string
  viewUrl?: string
  expiryDate?: string
  createdAt?: string
}

const VAULT_DOC_TYPES: Array<{
  type: "PASSPORT" | "VISA" | "HEALTH_CARD"
  label: string
  hint: string
}> = [
  {
    type: "PASSPORT",
    label: "International Passport",
    hint: "Bio-data page · Min. 6 months validity",
  },
  {
    type: "VISA",
    label: "Visa",
    hint: "Saudi Umrah / Hajj e-Visa image or PDF",
  },
  {
    type: "HEALTH_CARD",
    label: "Health Card",
    hint: "Yellow Fever vaccination certificate",
  },
]

function pick<T>(...values: Array<T | undefined | null>): T | undefined {
  return values.find((value): value is T => value !== undefined && value !== null && value !== "")
}

function formatDate(value?: string) {
  if (!value) return "—"
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return "—"
  return date.toLocaleDateString("en-NG", { day: "numeric", month: "short", year: "numeric" })
}

function formatCurrency(value: number | string | undefined) {
  const numeric = Number(value ?? 0)
  if (!Number.isFinite(numeric)) return "₦0"
  return `₦${numeric.toLocaleString("en-NG")}`
}

function formatBalanceLimit(value: number | string | undefined, tier?: number) {
  const numeric = Number(value ?? 0)
  if (tier === 3 || numeric >= 1_000_000_000_000) {
    return "Unlimited"
  }
  return formatCurrency(value)
}

function formatBankDisplayName(provider?: string) {
  const p = String(provider || "").toUpperCase()
  if (p === "PAYSTACK") return "Paystack-Titan"
  if (p === "PROVIDUS") return "Providus Bank"
  if (p === "FCMB") return "FCMB MFB"
  if (p === "SAFEHAVEN") return "SafeHaven MFB"
  return provider || "Not assigned"
}

function isPositiveStatus(status?: string) {
  if (!status) return false
  const value = status.toLowerCase()
  return value.includes("verified") || value.includes("approved") || value.includes("active") || value.includes("paid")
}

function statusTone(status?: string) {
  const value = (status || "pending").toLowerCase()
  if (isPositiveStatus(status) || value.includes("completed") || value.includes("active")) {
    return "bg-[#eaf9f3] text-[#0c6b50] border border-[#cfeee0]"
  }
  if (value.includes("pending") || value.includes("review") || value.includes("in_progress")) {
    return "bg-[#fff6dc] text-[#8a6500] border border-[#f1e0a9]"
  }
  return "bg-[#fff0ee] text-[#b2382f] border border-[#f4d0ca]"
}

function KycBadge({ status }: { status?: string }) {
  const display = status ? status.replaceAll("_", " ").replace(/\b\w/g, (char) => char.toUpperCase()) : "Unverified"
  return (
    <span className={`inline-flex items-center gap-2 rounded-full px-2.5 py-1 text-[11px] font-bold ${statusTone(status)}`}>
      {isPositiveStatus(status) ? <ShieldCheck className="size-3.5" /> : <ShieldAlert className="size-3.5" />}
      {display}
    </span>
  )
}

export default function CustomerDetailPage() {
  const { admin } = useAdminSession()
  const isSuperAdmin =
    admin?.role === "SUPER_ADMIN" || Boolean(admin?.permissions?.includes("*"))
  const params = useParams<{ id: string }>()
  const customerId = params.id
  const [activeTab, setActiveTab] = useState("overview")
  const [customer, setCustomer] = useState<CustomerRecord | null>(null)
  const [bookings, setBookings] = useState<BookingRecord[]>([])
  const [savings, setSavings] = useState<SavingsGoal[]>([])
  const [wefitSummary, setWefitSummary] = useState<any | null>(null)
  const [kyc, setKyc] = useState<KycData | null>(null)
  const [auditAccounts, setAuditAccounts] = useState<AuditAccount[]>([])
  const [auditEvents, setAuditEvents] = useState<AuditEvent[]>([])
  const [travelDocs, setTravelDocs] = useState<TravelVaultDoc[]>([])
  const [uploadingDocType, setUploadingDocType] = useState<string | null>(null)
  const [docActionMessage, setDocActionMessage] = useState("")
  const [resettingStage, setResettingStage] = useState<string | null>(null)
  const [stageResetMessage, setStageResetMessage] = useState("")
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")
  const [riskScreeningEnabled, setRiskScreeningEnabled] = useState(false)

  useEffect(() => {
    fetch("/api/admin/customers/system/config", { cache: "no-store" })
      .then((response) => (response.ok ? response.json() : null))
      .then((payload) => {
        const config = payload?.data || payload
        setRiskScreeningEnabled(config?.features?.enablePilgrimRiskScreening === true)
      })
      .catch(() => undefined)
  }, [])

  const loadTravelDocs = async () => {
    if (!customerId) return
    try {
      const response = await fetch(`/api/admin/customers/${customerId}/travel-docs`, { cache: "no-store" })
      const payload = await response.json().catch(() => null)
      const list = Array.isArray(payload?.data) ? payload.data : Array.isArray(payload) ? payload : []
      setTravelDocs(list)
    } catch {
      // Non-blocking
    }
  }

  const handleConciergeDocUpload = async (docType: "PASSPORT" | "VISA" | "HEALTH_CARD", file: File) => {
    if (!customerId) return
    setUploadingDocType(docType)
    setDocActionMessage("")
    try {
      const formData = new FormData()
      formData.append("type", docType)
      formData.append("file", file)
      const response = await fetch(`/api/admin/customers/${customerId}/travel-docs`, {
        method: "POST",
        body: formData,
      })
      const payload = await response.json().catch(() => null)
      if (!response.ok) {
        throw new Error(payload?.details?.message || payload?.message || "Upload failed")
      }
      await loadTravelDocs()
      setDocActionMessage(`${docType.replace("_", " ")} uploaded & synced to the customer's Travel Docs Vault.`)
    } catch (uploadError) {
      setDocActionMessage(uploadError instanceof Error ? uploadError.message : "Unable to upload document.")
    } finally {
      setUploadingDocType(null)
    }
  }

  const handleConciergeDocDelete = async (docId: string) => {
    if (!customerId || !window.confirm("Remove this document from the customer's Travel Docs Vault?")) return
    setDocActionMessage("")
    try {
      const response = await fetch(`/api/admin/customers/${customerId}/travel-docs/${docId}`, {
        method: "DELETE",
      })
      if (!response.ok) throw new Error("Unable to remove document")
      await loadTravelDocs()
      setDocActionMessage("Document removed from customer's Travel Docs Vault.")
    } catch (deleteError) {
      setDocActionMessage(deleteError instanceof Error ? deleteError.message : "Unable to remove document.")
    }
  }

  const handleResetSetupStage = async (
    stage:
      | "pin"
      | "device"
      | "face_bvn"
      | "address"
      | "withdrawal_bank"
      | "all_testable",
    label: string,
  ) => {
    if (
      !customerId ||
      !window.confirm(
        `Reset "${label}" for this customer so they can re-run this step in the mobile app?`,
      )
    ) {
      return
    }
    setResettingStage(stage)
    setStageResetMessage("")
    try {
      const response = await fetch(
        `/api/admin/customers/${encodeURIComponent(String(customerId))}/setup-stage/reset`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ stage }),
        },
      )
      const payload = await response.json().catch(() => null)
      if (!response.ok) {
        throw new Error(
          payload?.details?.message ||
            payload?.message ||
            "Failed to reset setup stage",
        )
      }
      const updated = payload?.data ?? payload
      setKyc((prev) => ({
        ...prev,
        status: updated?.kycStatus ?? prev?.status,
        tier: Number(updated?.tier ?? prev?.tier ?? 1),
        setupStages: updated?.setupStages ?? prev?.setupStages,
      }))
      setStageResetMessage(
        payload?.message ||
          `${label} cleared. Re-open "Complete your setup" in the mobile app to test again.`,
      )
    } catch (err) {
      setStageResetMessage(
        err instanceof Error ? err.message : "Failed to reset setup stage.",
      )
    } finally {
      setResettingStage(null)
    }
  }

  useEffect(() => {
    const tab = new URLSearchParams(window.location.search).get("tab")
    if (tab && ["overview", "kyc", "financials", "audit", "bookings"].includes(tab)) setActiveTab(tab)
  }, [])

  const selectTab = (tab: string) => {
    setActiveTab(tab)
    const url = new URL(window.location.href)
    if (tab === "overview") url.searchParams.delete("tab")
    else url.searchParams.set("tab", tab)
    window.history.replaceState(null, "", url)
  }

  useEffect(() => {
    if (!customerId) return

    const load = async () => {
      setLoading(true)
      setError("")

      try {
        const [customerResponse, kycResponse, bookingsResponse, savingsResponse, auditResponse] = await Promise.all([
          fetch(`/api/admin/customers/${customerId}`, { cache: "no-store" }),
          fetch(`/api/admin/customers/${customerId}/kyc`, { cache: "no-store" }),
          fetch(`/api/admin/customers/${customerId}/bookings`, { cache: "no-store" }),
          fetch(`/api/admin/customers/${customerId}/savings`, { cache: "no-store" }),
          fetch(`/api/admin/customers/${customerId}/audit`, { cache: "no-store" }),
        ])

        const customerPayload = await customerResponse.json().catch(() => null)
        const kycPayload = await kycResponse.json().catch(() => null)
        const bookingsPayload = await bookingsResponse.json().catch(() => null)
        const savingsPayload = await savingsResponse.json().catch(() => null)
        const auditPayload = await auditResponse.json().catch(() => null)

        if (!customerResponse.ok) throw new Error(customerPayload?.message || "Unable to load customer")

        const detail = customerPayload?.data || customerPayload || {}
        const bookingList = Array.isArray(bookingsPayload?.data)
          ? bookingsPayload.data
          : Array.isArray(bookingsPayload)
            ? bookingsPayload
            : Array.isArray(detail?.bookings)
              ? detail.bookings
              : []

        const savingsList = Array.isArray(savingsPayload?.ufitSaveGoals)
          ? savingsPayload.ufitSaveGoals
          : Array.isArray(savingsPayload?.data)
            ? savingsPayload.data
            : Array.isArray(savingsPayload)
              ? savingsPayload
              : []

        if (savingsPayload?.wefitSummary) {
          setWefitSummary(savingsPayload.wefitSummary)
        }

        setCustomer({
          id: pick(detail?.id, customerId),
          firstName: pick(detail?.firstName, detail?.first_name, detail?.name?.split(" ")?.[0]),
          lastName: pick(detail?.lastName, detail?.last_name, detail?.name?.split(" ")?.slice(1).join(" ")),
          email: pick(detail?.email, detail?.emailAddress),
          phone: pick(detail?.phone, detail?.phoneNumber, detail?.mobile, detail?.phone_number),
          phoneNumber: pick(detail?.phoneNumber, detail?.phone_number, detail?.phone, detail?.mobile),
          createdAt: pick(detail?.createdAt, detail?.created_at, detail?.joinedAt),
          kycStatus: pick(detail?.kycStatus, detail?.kyc_status, detail?.verificationStatus),
          status: pick(detail?.status, detail?.accountStatus),
          isVerified: Boolean(detail?.isVerified ?? (String(detail?.kycStatus || "").toLowerCase().includes("verified"))),
          walletBalance: pick(detail?.walletBalance, detail?.wallet_balance, detail?.balance, detail?.availableBalance),
          role: pick(detail?.role, detail?.accountType),
          country: pick(detail?.country, detail?.countryCode, "Nigeria"),
          city: pick(detail?.city, detail?.location, kycPayload?.city),
          state: pick(detail?.state, kycPayload?.state),
          lga: pick(detail?.lga, kycPayload?.lga),
          address: pick(detail?.address, kycPayload?.address, detail?.location),
          dob: pick(detail?.dob, kycPayload?.dob),
          gender: pick(detail?.gender, kycPayload?.gender),
          maritalStatus: pick(detail?.maritalStatus),
          authProvider: pick(detail?.authProvider),
          referredByCode: pick(detail?.referredByCode),
        })

        setKyc({
          status: pick(kycPayload?.status, kycPayload?.kycStatus, detail?.kycStatus, "pending"),
          tier: Number(pick(kycPayload?.tier, kycPayload?.level, detail?.kycTier, 0) ?? 0),
          bvn: pick(kycPayload?.bvn, kycPayload?.bvnNumber, "Not provided"),
          nin: pick(kycPayload?.nin, kycPayload?.nationalId, "Not provided"),
          passportNo: pick(kycPayload?.passportNo),
          verifiedName: pick(kycPayload?.verifiedName, detail?.verifiedName),
          dob: pick(kycPayload?.dob, detail?.dob),
          gender: pick(kycPayload?.gender, detail?.gender),
          address: pick(kycPayload?.address, detail?.address, detail?.location),
          city: pick(kycPayload?.city, detail?.city),
          lga: pick(kycPayload?.lga, detail?.lga),
          state: pick(kycPayload?.state, detail?.state),
          landmark: pick(kycPayload?.landmark),
          latitude: typeof kycPayload?.latitude === "number" ? kycPayload.latitude : null,
          longitude: typeof kycPayload?.longitude === "number" ? kycPayload.longitude : null,
          addressVerificationMethod: pick(kycPayload?.addressVerificationMethod),
          utilityBillUrl: pick(kycPayload?.utilityBillUrl),
          livenessSelfieUrl: pick(kycPayload?.livenessSelfieUrl),
          livenessConfidence: typeof kycPayload?.livenessConfidence === "number" ? kycPayload.livenessConfidence : null,
          faceMatch: kycPayload?.faceMatch ?? null,
          securityQuestion: pick(kycPayload?.securityQuestion),
          approvedDevices: Array.isArray(kycPayload?.approvedDevices) ? kycPayload.approvedDevices : [],
          withdrawalBanks: Array.isArray(kycPayload?.withdrawalBanks) ? kycPayload.withdrawalBanks : [],
          docStatus: pick(kycPayload?.docStatus, kycPayload?.documentStatus, "Not uploaded"),
          setupStages: kycPayload?.setupStages,
        })

        setBookings(bookingList.map((booking: any) => ({
          id: pick(booking?.id, booking?.bookingId),
          bookingRef: pick(booking?.bookingRef, booking?.reference, booking?.booking_reference),
          status: pick(booking?.status, booking?.bookingStatus),
          totalPrice: pick(booking?.totalPrice, booking?.total_price, booking?.amount, booking?.finalAmount),
          amountPaid: pick(booking?.paymentBreakdown?.totalPaid, booking?.totalPaid, booking?.amountPaid, booking?.amount_paid, booking?.paidAmount),
          totalPayable: pick(booking?.paymentBreakdown?.totalAmountPayable, booking?.totalAmountPayable, booking?.totalAmount),
          registrationPaid: pick(booking?.paymentBreakdown?.registration?.paid, booking?.registrationAmountPaid),
          packagePaid: pick(booking?.paymentBreakdown?.packageAmountPaid, booking?.packageAmountPaid),
          createdAt: pick(booking?.createdAt, booking?.created_at, booking?.bookingDate),
          packageName: pick(booking?.packageName, booking?.package_name, booking?.tourName),
          destination: pick(booking?.destination, booking?.city, booking?.packageDestination),
        })))

        setSavings(savingsList.map((goal: any) => ({
          id: pick(goal?.id, goal?.goalId),
          title: pick(goal?.title, goal?.name),
          targetAmount: pick(goal?.targetAmount, goal?.target_amount, goal?.goalAmount),
          autoSaveAmount: pick(goal?.autoSaveAmount, goal?.auto_save_amount),
          currentAmount: pick(goal?.currentAmount, goal?.savedAmount),
          status: pick(goal?.status, goal?.goalStatus),
        })))

        const rawAuditAccounts: AuditAccount[] = Array.isArray(auditPayload?.accounts)
          ? auditPayload.accounts
          : []
        const byAccountKey: Record<string, AuditAccount> = {}
        for (const acc of rawAuditAccounts) {
          const key = `${String(acc.provider || "DEFAULT").toUpperCase()}:${String(acc.nubanAccountNumber || acc.accountId || acc.id || "")}`
          const existing = byAccountKey[key]
          if (
            !existing ||
            Number(acc.activeTier ?? 0) > Number(existing.activeTier ?? 0)
          ) {
            byAccountKey[key] = acc
          }
        }
        setAuditAccounts(Object.values(byAccountKey))
        const registrationEvents = Array.isArray(auditPayload?.registrationEvents)
          ? auditPayload.registrationEvents.map((event: AuditEvent) => ({ ...event, eventType: "ACCOUNT_REGISTERED" }))
          : []
        const kycEvents = Array.isArray(auditPayload?.kycEvents) ? auditPayload.kycEvents : []
        setAuditEvents([...registrationEvents, ...kycEvents].sort((left, right) =>
          new Date(right.createdAt || 0).getTime() - new Date(left.createdAt || 0).getTime(),
        ))
      } catch (requestError) {
        setError(requestError instanceof Error ? requestError.message : "Unable to load customer.")
      } finally {
        setLoading(false)
      }
    }

      void load()
      void loadTravelDocs()
  }, [customerId])

  const summary = useMemo(() => {
    const totalBookings = bookings.length
    const totalValue = bookings.reduce((sum, booking) => sum + Number(booking.totalPayable ?? booking.totalPrice ?? 0), 0)
    const paidValue = bookings.reduce((sum, booking) => sum + Number(booking.amountPaid ?? 0), 0)
    return {
      totalBookings,
      totalValue,
      paidValue,
      activeBookings: bookings.filter((booking) => !/cancelled|completed|rejected|failed/i.test(booking.status || "")).length,
    }
  }, [bookings])

  const tabs = [
    { id: "overview", label: "Overview", icon: User },
    { id: "kyc", label: "KYC & Docs", icon: ShieldCheck },
    { id: "financials", label: "Target Savings", icon: Wallet },
    { id: "audit", label: "Account & Audit", icon: Building },
    { id: "bookings", label: "Bookings", icon: Map },
  ]

  if (loading) {
    return (
      <main className="p-5 sm:p-8">
        <div className="rounded-xl border border-[#dbe2de] bg-white p-10 text-center text-sm text-[#7b8580]">
          <div className="flex items-center justify-center gap-3">
            <Loader2 className="size-5 animate-spin text-[#07845f]" />
            Loading customer profile…
          </div>
        </div>
      </main>
    )
  }

  if (error || !customer) {
    return (
      <main className="p-5 sm:p-8">
        <div className="rounded-xl border border-[#f4d0ca] bg-[#fff0ee] p-6 text-[#a43229]">
          <p className="font-bold">Unable to load this customer</p>
          <p className="mt-2 text-sm">{error || "The profile could not be loaded."}</p>
          <Link href="/dashboard/customers" className="mt-5 inline-flex items-center gap-2 text-sm font-bold text-[#a43229]">
            <ArrowLeft className="size-4" /> Back to customers
          </Link>
        </div>
      </main>
    )
  }

  const fullName = [customer.firstName, customer.lastName].filter(Boolean).join(" ") || "Customer"
  const contactPhone = customer.phone || customer.phoneNumber || "Not provided"
  const customerKycStatus = customer.kycStatus || (customer.isVerified ? "verified" : "pending")

  return (
    <main className="space-y-6 p-5 sm:p-8">
      <header className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex items-start gap-4">
          <Link href="/dashboard/customers" className="mt-1 inline-flex size-10 items-center justify-center rounded-lg border border-[#d9dfdc] bg-white text-[#35443e] hover:bg-[#edf3f0]">
            <ArrowLeft className="size-4" />
          </Link>
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#07845f]">Customer profile</p>
            <h1 className="mt-2 font-brand flex items-center gap-3 text-3xl font-bold text-[#17201c]">
              {fullName}
              {customer.isVerified && <ShieldCheck className="size-5 text-[#0c6b50]" />}
            </h1>
            <p className="mt-2 text-sm text-[#68716d]">Customer ID: #{String(customer.id ?? "—")}</p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <ConciergeCallWidget
            customerId={String(customer.id ?? customerId)}
            customerName={fullName}
            customerPhone={contactPhone}
          />
          <KycBadge status={customerKycStatus} />
          <Link href="/dashboard/customers" className="inline-flex items-center gap-2 rounded-lg border border-[#cbd5d0] bg-white px-4 py-2.5 text-sm font-bold text-[#32443d] hover:bg-[#edf3f0]">
            Back to list <ArrowRight className="size-4" />
          </Link>
        </div>
      </header>

      <div className="border-b border-[#d9dfdc]">
        <nav className="flex gap-1 overflow-x-auto">
          {tabs.map((tab) => {
            const Icon = tab.icon
            const isActive = activeTab === tab.id
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => selectTab(tab.id)}
                className={`relative flex items-center gap-2 whitespace-nowrap px-4 py-3 text-sm font-semibold transition ${isActive ? "text-[#0d7d5f]" : "text-[#68716d] hover:text-[#17201c]"}`}
              >
                <span className={`absolute inset-x-0 bottom-0 h-[3px] rounded-full bg-[#0d7d5f] ${isActive ? "opacity-100" : "opacity-0"}`} />
                <Icon className="relative z-10 size-4" />
                <span className="relative z-10">{tab.label}</span>
              </button>
            )
          })}
        </nav>
      </div>

      {activeTab === "overview" && (
        <div className="grid gap-6 xl:grid-cols-[350px_1fr]">
          <aside className="space-y-6">
            <section className="rounded-2xl border border-[#dbe2de] bg-white p-6">
              <div className="flex flex-col items-center text-center">
                <div className="grid size-24 place-items-center rounded-full bg-[#eaf9f3] text-3xl font-bold text-[#0d7d5f]">
                  {fullName.slice(0, 1).toUpperCase()}
                </div>
                <h2 className="mt-4 text-xl font-bold text-[#17201c]">{fullName}</h2>
                <span className="mt-2 rounded-full border border-[#dbe2de] bg-[#f7faf9] px-3 py-1 text-[11px] font-bold uppercase tracking-[0.08em] text-[#68716d]">
                  {customer.role ? customer.role.replaceAll("_", " ") : "Customer"}
                </span>
              </div>

              <div className="mt-8 space-y-4 text-sm text-[#68716d]">
                <div className="flex items-center gap-3"><Mail className="size-4 shrink-0 text-[#66716c]" /> <span className="break-all">{customer.email || "No email on file"}</span></div>
                <div className="flex items-center gap-3"><Phone className="size-4 shrink-0 text-[#66716c]" /> <span>{contactPhone}</span></div>
                <div className="flex items-center gap-3"><CalendarDays className="size-4 shrink-0 text-[#66716c]" /> <span>Joined {formatDate(customer.createdAt)}</span></div>
                <div className="flex items-start gap-3">
                  <MapPin className="mt-0.5 size-4 shrink-0 text-[#66716c]" />
                  <div>
                    <div className="font-medium text-[#17201c]">
                      {customer.address || kyc?.address || [customer.city, customer.state, customer.country].filter(Boolean).join(", ") || "Address not specified"}
                    </div>
                    {(kyc?.city || kyc?.state) && customer.address && (
                      <div className="mt-0.5 text-xs text-[#7b8580]">
                        {[kyc?.city, kyc?.state].filter(Boolean).join(", ")}
                      </div>
                    )}
                  </div>
                </div>
              </div>

              <div className="mt-6 grid grid-cols-2 gap-2.5 border-t border-[#edf1ef] pt-5 text-xs">
                <div className="rounded-lg bg-[#f7faf9] p-2.5">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-[#78817d]">Date of birth</div>
                  <div className="mt-1 font-bold text-[#17201c]">{customer.dob || kyc?.dob || "—"}</div>
                </div>
                <div className="rounded-lg bg-[#f7faf9] p-2.5">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-[#78817d]">Gender</div>
                  <div className="mt-1 font-bold capitalize text-[#17201c]">{customer.gender || kyc?.gender || "—"}</div>
                </div>
                <div className="rounded-lg bg-[#f7faf9] p-2.5">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-[#78817d]">Sign-in method</div>
                  <div className="mt-1 font-bold text-[#17201c]">{customer.authProvider || "Email"}</div>
                </div>
                <div className="rounded-lg bg-[#f7faf9] p-2.5">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-[#78817d]">KYC Tier</div>
                  <div className="mt-1 font-bold text-[#0c6b50]">Tier {kyc?.tier ?? 0}</div>
                </div>
              </div>
            </section>
          </aside>

          <section className="space-y-6">
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <div className="rounded-xl border border-[#dbe2de] bg-white p-4">
                <div className="flex items-center justify-between gap-3">
                  <span className="text-[11px] font-bold uppercase tracking-[0.1em] text-[#78817d]">UfitFlex Balance</span>
                  <Wallet className="size-4 text-[#0d7d5f]" />
                </div>
                <p className="mt-4 text-2xl font-bold text-[#17201c]">{formatCurrency(customer.walletBalance)}</p>
                <p className="mt-1 text-xs text-[#7b8580]">Available Plan &amp; Save balance</p>
              </div>
              <div className="rounded-xl border border-[#dbe2de] bg-white p-4">
                <div className="flex items-center justify-between gap-3">
                  <span className="text-[11px] font-bold uppercase tracking-[0.1em] text-[#78817d]">Bookings</span>
                  <Map className="size-4 text-[#07845f]" />
                </div>
                <p className="mt-4 text-3xl font-bold text-[#17201c]">{summary.totalBookings}</p>
                <p className="mt-1 text-xs text-[#7b8580]">Trips linked to this account</p>
              </div>
              <div className="rounded-xl border border-[#dbe2de] bg-white p-4">
                <div className="flex items-center justify-between gap-3">
                  <span className="text-[11px] font-bold uppercase tracking-[0.1em] text-[#78817d]">Active</span>
                  <ShieldCheck className="size-4 text-[#0c6b50]" />
                </div>
                <p className="mt-4 text-3xl font-bold text-[#17201c]">{summary.activeBookings}</p>
                <p className="mt-1 text-xs text-[#7b8580]">Bookings still in progress</p>
              </div>
              <div className="rounded-xl border border-[#dbe2de] bg-white p-4">
                <div className="flex items-center justify-between gap-3">
                  <span className="text-[11px] font-bold uppercase tracking-[0.1em] text-[#78817d]">Value</span>
                  <CreditCard className="size-4 text-[#0d7d5f]" />
                </div>
                <p className="mt-4 text-2xl font-bold text-[#17201c]">{formatCurrency(summary.totalValue)}</p>
                <p className="mt-1 text-xs text-[#7b8580]">Amount on bookings</p>
              </div>
            </div>

            <div className="rounded-2xl border border-[#dbe2de] bg-white p-5">
              <h3 className="font-brand text-xl font-bold text-[#17201c]">Recent activity</h3>
              <div className="mt-5 overflow-hidden rounded-lg border border-[#edf1ef]">
                <div className="overflow-x-auto">
                  <table className="min-w-[640px] w-full text-left text-sm">
                    <thead className="bg-[#f7f9f8] text-[10px] uppercase tracking-[0.12em] text-[#7b8580]">
                      <tr>
                        <th className="px-4 py-3 font-bold">Ref</th>
                        <th className="px-4 py-3 font-bold">Package</th>
                        <th className="px-4 py-3 font-bold">Destination</th>
                        <th className="px-4 py-3 font-bold">Status</th>
                        <th className="px-4 py-3 font-bold">Amount</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#edf1ef]">
                      {bookings.length === 0 ? (
                        <tr>
                          <td colSpan={5} className="px-4 py-8 text-center text-sm text-[#7b8580]">No recent activity to display.</td>
                        </tr>
                      ) : (
                        bookings.slice(0, 5).map((booking) => (
                          <tr key={String(booking.id ?? booking.bookingRef ?? Math.random())}>
                            <td className="px-4 py-3 font-bold text-[#17201c]">{booking.bookingRef || `#${booking.id || "—"}`}</td>
                            <td className="px-4 py-3 text-[#49615b]">{booking.packageName || "Package"}</td>
                            <td className="px-4 py-3 text-[#49615b]">{booking.destination || "—"}</td>
                            <td className="px-4 py-3"><span className={`inline-flex rounded-full px-2 py-1 text-[10px] font-bold ${statusTone(booking.status)}`}>{booking.status || "Unknown"}</span></td>
                            <td className="px-4 py-3 font-bold text-[#17201c]">{formatCurrency(booking.totalPayable ?? booking.totalPrice)}</td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>

            <CallHistoryAndCtaPanel customerId={String(customerId)} />
          </section>
        </div>
      )}

      {activeTab === "kyc" && (
        <section className="rounded-2xl border border-[#dbe2de] bg-white p-6">
          <div className="flex items-center justify-between gap-4">
            <div>
              <h3 className="font-brand text-xl font-bold text-[#17201c]">KYC verification</h3>
              <p className="mt-1 text-sm text-[#68716d]">Manage user identity and travel documents.</p>
            </div>
            <span className={`inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-[11px] font-bold ${statusTone(customerKycStatus)}`}>
              {customerKycStatus ? customerKycStatus.replaceAll("_", " ").replace(/\b\w/g, (char) => char.toUpperCase()) : "Unverified"}
            </span>
          </div>

          <div className="mt-6 grid gap-6 md:grid-cols-2">
            <div className="space-y-4">
              <h4 className="text-[11px] font-bold uppercase tracking-[0.12em] text-[#78817d]">Identity &amp; Demographics</h4>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="rounded-xl border border-[#edf1ef] bg-[#f9fbfa] p-4">
                  <div className="text-[11px] font-bold uppercase tracking-[0.08em] text-[#78817d]">Verified Legal Name</div>
                  <div className="mt-1.5 text-sm font-bold text-[#17201c]">{kyc?.verifiedName || fullName || "Pending"}</div>
                </div>
                <div className="rounded-xl border border-[#edf1ef] bg-[#f9fbfa] p-4">
                  <div className="text-[11px] font-bold uppercase tracking-[0.08em] text-[#78817d]">Active CBN Tier</div>
                  <div className="mt-1.5 text-sm font-bold text-[#0c6b50]">
                    Tier {kyc?.tier ?? 0} {Number(kyc?.tier ?? 0) >= 3 ? "(Unlimited)" : Number(kyc?.tier ?? 0) === 2 ? "(₦500k cap)" : Number(kyc?.tier ?? 0) === 1 ? "(₦300k cap)" : "(No account)"}
                  </div>
                </div>
                <div className="rounded-xl border border-[#edf1ef] bg-[#f9fbfa] p-4">
                  <div className="text-[11px] font-bold uppercase tracking-[0.08em] text-[#78817d]">NIN (National ID)</div>
                  <div className="mt-1.5 font-mono text-sm font-bold text-[#17201c]">{kyc?.nin || "Not provided"}</div>
                </div>
                <div className="rounded-xl border border-[#edf1ef] bg-[#f9fbfa] p-4">
                  <div className="text-[11px] font-bold uppercase tracking-[0.08em] text-[#78817d]">BVN (Bank Verification)</div>
                  <div className="mt-1.5 font-mono text-sm font-bold text-[#17201c]">{kyc?.bvn || "Not provided"}</div>
                </div>
                <div className="rounded-xl border border-[#edf1ef] bg-[#f9fbfa] p-4">
                  <div className="text-[11px] font-bold uppercase tracking-[0.08em] text-[#78817d]">Date of Birth</div>
                  <div className="mt-1.5 text-sm font-bold text-[#17201c]">{kyc?.dob || customer.dob || "Not provided"}</div>
                </div>
                <div className="rounded-xl border border-[#edf1ef] bg-[#f9fbfa] p-4">
                  <div className="text-[11px] font-bold uppercase tracking-[0.08em] text-[#78817d]">Gender</div>
                  <div className="mt-1.5 text-sm font-bold capitalize text-[#17201c]">{kyc?.gender || customer.gender || "Not provided"}</div>
                </div>
              </div>

              {/* Residential Address & Tier 3 Verification Details */}
              <div className="rounded-xl border border-[#edf1ef] bg-[#f9fbfa] p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-[11px] font-bold uppercase tracking-[0.08em] text-[#78817d]">
                    Residential Address &amp; Tier 3 Verification
                  </div>
                  <span className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-bold ${statusTone(kyc?.setupStages?.address?.status || "unverified")}`}>
                    {(kyc?.setupStages?.address?.status || "unverified").replaceAll("_", " ").toUpperCase()}
                  </span>
                </div>
                <div className="text-sm font-bold text-[#17201c]">
                  {kyc?.address || customer.address || "No residential address submitted yet"}
                </div>
                {(kyc?.city || kyc?.lga || kyc?.state || kyc?.landmark) && (
                  <div className="grid grid-cols-2 gap-2 text-xs text-[#68716d] pt-1">
                    <div>
                      <span className="font-semibold text-[#17201c]">City / LGA:</span>{" "}
                      {[kyc?.city, kyc?.lga && kyc?.lga !== kyc?.city ? kyc.lga : null].filter(Boolean).join(" / ") || "—"}
                    </div>
                    <div>
                      <span className="font-semibold text-[#17201c]">State:</span>{" "}
                      {kyc?.state || "—"}
                    </div>
                    {kyc?.landmark && (
                      <div className="col-span-2">
                        <span className="font-semibold text-[#17201c]">Landmark:</span> {kyc.landmark}
                      </div>
                    )}
                  </div>
                )}
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  {kyc?.addressVerificationMethod && (
                    <span className="rounded-md border border-[#dbe2de] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#32443d]">
                      Method: {kyc.addressVerificationMethod.replaceAll("_", " ")}
                    </span>
                  )}
                  {kyc?.latitude != null && kyc?.longitude != null && (
                    <a
                      href={`https://www.google.com/maps?q=${kyc.latitude},${kyc.longitude}`}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 rounded-md border border-[#cbd5d0] bg-white px-2.5 py-1 text-[11px] font-bold text-[#07845f] hover:bg-[#edf3f0]"
                    >
                      GPS ({kyc.latitude.toFixed(4)}, {kyc.longitude.toFixed(4)}) <ExternalLink className="size-3" />
                    </a>
                  )}
                  {kyc?.utilityBillUrl && (
                    <a
                      href={kyc.utilityBillUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 rounded-md bg-[#07845f] px-2.5 py-1 text-[11px] font-bold text-white hover:bg-[#056b4d]"
                    >
                      View Utility Bill <ExternalLink className="size-3" />
                    </a>
                  )}
                  {kyc?.livenessSelfieUrl && (
                    <a
                      href={kyc.livenessSelfieUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 rounded-md border border-[#cbd5d0] bg-white px-2.5 py-1 text-[11px] font-bold text-[#32443d] hover:bg-[#edf3f0]"
                    >
                      View Liveness Selfie {kyc?.livenessConfidence ? `(${kyc.livenessConfidence}%)` : ""} <ExternalLink className="size-3" />
                    </a>
                  )}
                </div>
              </div>

              <FaceMatchCard customerId={customerId} faceMatch={kyc?.faceMatch} />
              <RiskScreeningCard customerId={customerId} featureEnabled={riskScreeningEnabled} isSuperAdmin={isSuperAdmin} />

              {/* Temporary Super-Admin-Only Setup Stage Reset Controls (matches Mobile "Complete your setup") */}
              {isSuperAdmin && (
              <div className="rounded-xl border border-[#dbe2de] bg-[#f7faf9] p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.1em] text-[#07845f]">
                      <span>Mobile &ldquo;Complete Your Setup&rdquo; Controls</span>
                      <span className="inline-flex items-center gap-1 rounded-full border border-[#cfeee0] bg-[#eaf9f3] px-2 py-0.5 text-[10px] font-bold text-[#0c6b50]">
                        <ShieldCheck className="size-3" /> Super Admin Only
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs text-[#68716d]">
                      Clear individual setup stages so you can re-test PIN, Device Approval, MediaPipe 3D Liveness, or Address checks in the mobile app.
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={resettingStage !== null}
                    onClick={() =>
                      void handleResetSetupStage(
                        "all_testable",
                        "All Testable Setup Stages",
                      )
                    }
                    className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#f4d0ca] bg-[#fff0ee] px-2.5 text-[11px] font-bold text-[#a43229] hover:bg-[#ffe1dc] disabled:opacity-50"
                  >
                    {resettingStage === "all_testable" ? (
                      <Loader2 className="size-3 animate-spin" />
                    ) : null}
                    Reset All 5 Testable Stages
                  </button>
                </div>

                {stageResetMessage && (
                  <div className="mt-3 rounded-lg border border-[#cfeee0] bg-[#eaf9f3] px-3 py-2 text-xs font-semibold text-[#0c6b50]">
                    {stageResetMessage}
                  </div>
                )}

                <div className="mt-3 space-y-2">
                  {/* Locked Stage 1 & 2: NIN + Virtual Account Number */}
                  <div className="flex items-center justify-between gap-2 rounded-lg border border-[#e3e9e6] bg-white px-3 py-2.5">
                    <div>
                      <p className="text-xs font-bold text-[#17201c]">
                        1 &amp; 2. Verify NIN &amp; Virtual Bank Account Number
                      </p>
                      <p className="text-[11px] text-[#78817d]">
                        {kyc?.setupStages?.ninAndAccount?.accountNumber
                          ? `Provisioned (${kyc.setupStages.ninAndAccount.accountNumber}) — Protected (not necessary to override)`
                          : "Protected BaaS NUBAN stage"}
                      </p>
                    </div>
                    <span className="rounded-full bg-[#edf2ef] px-2.5 py-1 text-[10px] font-bold uppercase text-[#52605a]">
                      Protected
                    </span>
                  </div>

                  {[
                    {
                      stage: "pin" as const,
                      title: "3. Secure your account with a PIN",
                      subtitle: "4-digit transaction PIN & secret recovery question",
                      done: Boolean(kyc?.setupStages?.pin?.done),
                    },
                    {
                      stage: "device" as const,
                      title: "4. Approve this device",
                      subtitle: `Approved devices (${kyc?.setupStages?.device?.count ?? 0})`,
                      done: Boolean(kyc?.setupStages?.device?.done),
                    },
                    {
                      stage: "face_bvn" as const,
                      title: "5. Match your face to your BVN (Tier 2 Liveness)",
                      subtitle: `Current KYC Tier: Tier ${kyc?.setupStages?.face_bvn?.tier ?? kyc?.tier ?? 1}`,
                      done:
                        Boolean(kyc?.setupStages?.face_bvn?.done) ||
                        Number(kyc?.tier ?? 0) >= 2,
                    },
                    {
                      stage: "address" as const,
                      title: "6. Verify your address (Tier 3)",
                      subtitle: `Address status: ${kyc?.setupStages?.address?.status || "unverified"}`,
                      done:
                        Boolean(kyc?.setupStages?.address?.done) ||
                        Number(kyc?.tier ?? 0) >= 3,
                    },
                    {
                      stage: "withdrawal_bank" as const,
                      title: "7. Add a withdrawal bank or card",
                      subtitle: `Saved payout banks (${kyc?.setupStages?.withdrawal_bank?.count ?? 0})`,
                      done: Boolean(kyc?.setupStages?.withdrawal_bank?.done),
                    },
                  ].map((row) => (
                    <div
                      key={row.stage}
                      className="flex items-center justify-between gap-2 rounded-lg border border-[#e3e9e6] bg-white px-3 py-2.5"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <p className="text-xs font-bold text-[#17201c]">
                            {row.title}
                          </p>
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                              row.done
                                ? "bg-[#eaf9f3] text-[#0c6b50]"
                                : "bg-[#f1f5f3] text-[#68716d]"
                            }`}
                          >
                            {row.done ? "Completed ✓" : "Cleared / Pending"}
                          </span>
                        </div>
                        <p className="mt-0.5 text-[11px] text-[#78817d]">
                          {row.subtitle}
                        </p>
                      </div>

                      <button
                        type="button"
                        disabled={resettingStage !== null}
                        onClick={() =>
                          void handleResetSetupStage(row.stage, row.title)
                        }
                        className="shrink-0 inline-flex h-8 items-center gap-1 rounded-lg border border-[#cbd5d0] bg-[#f8faf9] px-2.5 text-xs font-bold text-[#17201c] hover:border-[#a43229] hover:bg-[#fff0ee] hover:text-[#a43229] disabled:opacity-50"
                      >
                        {resettingStage === row.stage ? (
                          <Loader2 className="size-3 animate-spin" />
                        ) : null}
                        Clear Stage
                      </button>
                    </div>
                  ))}
                </div>
              </div>
              )}
            </div>

            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h4 className="text-[11px] font-bold uppercase tracking-[0.12em] text-[#78817d]">
                  Travel Docs Vault ({travelDocs.length} of 3 ready)
                </h4>
                <span className="text-xs font-semibold text-[#0d7d5f]">
                  Synced with customer mobile app
                </span>
              </div>

              {docActionMessage && (
                <div className="rounded-lg border border-[#cfeee0] bg-[#eaf9f3] px-3 py-2 text-xs font-semibold text-[#0c6b50]">
                  {docActionMessage}
                </div>
              )}

              <div className="space-y-3">
                {VAULT_DOC_TYPES.map((item) => {
                  const uploaded = travelDocs.find((d) => d.type === item.type)
                  const isUploading = uploadingDocType === item.type
                  return (
                    <div
                      key={item.type}
                      className="flex flex-col gap-3 rounded-xl border border-[#edf1ef] bg-[#f9fbfa] p-4 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-bold text-[#17201c]">{item.label}</span>
                          {uploaded && (
                            <span className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-bold ${statusTone(uploaded.status || "VERIFIED")}`}>
                              {(uploaded.status || "VERIFIED").replaceAll("_", " ")}
                            </span>
                          )}
                        </div>
                        <p className="mt-1 text-xs text-[#7b8580]">
                          {uploaded ? `Uploaded ${formatDate(uploaded.createdAt)}` : item.hint}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        {uploaded?.viewUrl && (
                          <a
                            href={uploaded.viewUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#cbd5d0] bg-white px-3 text-xs font-bold text-[#32443d] hover:bg-[#edf3f0]"
                          >
                            View <ExternalLink className="size-3.5" />
                          </a>
                        )}

                        <label className={`inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg bg-[#07845f] px-3 text-xs font-bold text-white hover:bg-[#056b4d] ${isUploading ? "pointer-events-none opacity-60" : ""}`}>
                          {isUploading ? <Loader2 className="size-3.5 animate-spin" /> : <Upload className="size-3.5" />}
                          {uploaded ? "Replace" : "Upload for user"}
                          <input
                            type="file"
                            accept="image/jpeg,image/png,application/pdf"
                            className="sr-only"
                            disabled={isUploading}
                            onChange={(event) => {
                              const file = event.target.files?.[0]
                              event.target.value = ""
                              if (file) void handleConciergeDocUpload(item.type, file)
                            }}
                          />
                        </label>

                        {uploaded && (
                          <button
                            type="button"
                            onClick={() => void handleConciergeDocDelete(uploaded.id)}
                            className="inline-flex h-9 items-center justify-center rounded-lg border border-[#f4d0ca] bg-[#fff0ee] px-2.5 text-[#a43229] hover:bg-[#ffe1dc]"
                            title="Remove document"
                          >
                            <Trash2 className="size-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>
          </div>
        </section>
      )}

      {activeTab === "financials" && (
        <div className="space-y-6">
          <section className="rounded-2xl border border-[#dbe2de] bg-white p-6">
            <h3 className="font-brand text-xl font-bold text-[#17201c] flex items-center gap-2">
              <Building className="size-5 text-[#07845f]" />
              Virtual bank account
            </h3>
            <div className="mt-6 grid gap-4 md:grid-cols-3">
              <div className="rounded-xl border border-[#edf1ef] bg-[#f9fbfa] p-4">
                <div className="text-[11px] font-bold uppercase tracking-[0.08em] text-[#78817d]">Account name</div>
                <div className="mt-2 text-sm font-bold text-[#17201c]">{fullName}</div>
              </div>
              <div className="rounded-xl border border-[#edf1ef] bg-[#f9fbfa] p-4">
                <div className="text-[11px] font-bold uppercase tracking-[0.08em] text-[#78817d]">Account number</div>
                <div className="mt-2 text-sm font-bold text-[#17201c]">
                  {auditAccounts[0]?.nubanAccountNumber || kyc?.setupStages?.ninAndAccount?.accountNumber || "Not assigned"}
                </div>
              </div>
              <div className="rounded-xl border border-[#edf1ef] bg-[#f9fbfa] p-4">
                <div className="text-[11px] font-bold uppercase tracking-[0.08em] text-[#78817d]">Bank name</div>
                <div className="mt-2 text-sm font-bold text-[#17201c]">
                  {auditAccounts[0]?.provider || kyc?.setupStages?.ninAndAccount?.provider
                    ? formatBankDisplayName(auditAccounts[0]?.provider || kyc?.setupStages?.ninAndAccount?.provider || undefined)
                    : "Not assigned"}
                </div>
              </div>
            </div>
          </section>

          <section className="rounded-2xl border border-[#dbe2de] bg-white p-6">
            <h3 className="font-brand text-xl font-bold text-[#17201c] flex items-center gap-2">
              <CreditCard className="size-5 text-[#07845f]" />
              Saved withdrawal bank accounts ({kyc?.withdrawalBanks?.length ?? 0})
            </h3>
            <div className="mt-4">
              {!kyc?.withdrawalBanks?.length ? (
                <div className="rounded-xl border border-dashed border-[#d9dfdc] bg-[#f9fbfa] p-6 text-center text-sm text-[#7b8580]">
                  No payout bank account linked by this customer yet.
                </div>
              ) : (
                <div className="grid gap-4 md:grid-cols-2">
                  {kyc.withdrawalBanks.map((bank, idx) => (
                    <div key={bank.id || idx} className="rounded-xl border border-[#edf1ef] bg-[#f9fbfa] p-4 flex items-center justify-between gap-3">
                      <div>
                        <div className="text-sm font-bold text-[#17201c]">{bank.accountName || fullName}</div>
                        <div className="mt-1 text-xs font-semibold text-[#49615b]">{bank.bankName} • <span className="font-mono">{bank.accountNumber}</span></div>
                      </div>
                      <span className="rounded-full bg-[#eaf9f3] px-2.5 py-1 text-[10px] font-bold text-[#0c6b50]">
                        {bank.isVerified ? "Verified" : "Saved"}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </section>

          <section className="rounded-2xl border border-[#dbe2de] bg-white p-6">
            <h3 className="font-brand text-xl font-bold text-[#17201c] flex items-center gap-2">
              <Target className="size-5 text-[#07845f]" />
              UfitSave personal goals
            </h3>
            <div className="mt-6 space-y-4">
              {savings.length === 0 ? (
                <div className="rounded-xl border border-dashed border-[#d9dfdc] bg-[#f9fbfa] p-8 text-center text-sm text-[#7b8580]">
                  No active personal UfitSave goals.
                </div>
              ) : (
                savings.map((goal) => (
                  <div key={String(goal.id ?? goal.title ?? Math.random())} className="rounded-xl border border-[#edf1ef] bg-[#f9fbfa] p-4">
                    <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                      <div>
                        <h4 className="text-sm font-bold text-[#17201c]">{goal.title || "Savings goal"}</h4>
                        <p className="mt-1 text-xs text-[#7b8580]">Target: {formatCurrency(goal.targetAmount)} • Auto-save: {formatCurrency(goal.autoSaveAmount)}</p>
                      </div>
                      <div className="text-right">
                        <div className="text-sm font-bold text-[#17201c]">{formatCurrency(goal.currentAmount)}</div>
                        <span className={`inline-flex rounded-full px-2 py-1 text-[10px] font-bold ${statusTone(goal.status)}`}>{goal.status || "Active"}</span>
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>
          </section>

          <section className="rounded-2xl border border-[#dbe2de] bg-white p-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-brand text-xl font-bold text-[#17201c] flex items-center gap-2">
                <User className="size-5 text-[#6d28d9]" />
                WefitSave group pools &amp; contributions
              </h3>
              {wefitSummary?.myTotalContribution != null && (
                <span className="rounded-full bg-[#f3e8ff] px-3 py-1 text-xs font-bold text-[#6d28d9]">
                  Customer&apos;s Total Group Share: {formatCurrency(wefitSummary.myTotalContribution)}
                </span>
              )}
            </div>

            <div className="mt-6 space-y-4">
              {!wefitSummary?.goals?.length && !wefitSummary?.myPendingJoinRequests?.length ? (
                <div className="rounded-xl border border-dashed border-[#d9dfdc] bg-[#f9fbfa] p-8 text-center text-sm text-[#7b8580]">
                  Not participating in any WefitSave group pool yet.
                </div>
              ) : (
                <>
                  {(wefitSummary?.goals || []).map((g: any) => (
                    <div key={String(g.id)} className="rounded-xl border border-[#edf1ef] bg-[#f9fbfa] p-4">
                      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <h4 className="text-sm font-bold text-[#17201c]">{g.title}</h4>
                            <span className="rounded bg-[#ede9fe] px-2 py-0.5 font-mono text-[11px] font-bold text-[#6d28d9]">
                              {g.inviteCode}
                            </span>
                            <span className="rounded-full bg-[#eaf9f3] px-2 py-0.5 text-[10px] font-bold text-[#0c6b50]">
                              {g.isAdmin ? "Group Admin" : "Approved Member"}
                            </span>
                          </div>
                          <p className="mt-1 text-xs text-[#7b8580]">
                            Group Saved: {formatCurrency(g.savedAmount)} of {formatCurrency(g.targetAmount)} • {g.membersCount} Members • Maturity: {g.deadline || "Flexible"}
                          </p>
                        </div>
                        <div className="text-right">
                          <div className="text-xs text-[#7b8580]">Personal Share</div>
                          <div className="text-sm font-bold text-[#07845f]">{formatCurrency(g.myContribution)}</div>
                        </div>
                      </div>
                    </div>
                  ))}

                  {(wefitSummary?.myPendingJoinRequests || []).map((req: any) => (
                    <div key={String(req.id || req.memberId)} className="rounded-xl border border-[#fde68a] bg-[#fffbeb] p-4">
                      <div className="flex items-center justify-between">
                        <div>
                          <h4 className="text-sm font-bold text-[#92400e]">{req.goalTitle}</h4>
                          <p className="text-xs text-[#b45309]">Requested {req.requestedAt} • Invite Code: {req.inviteCode}</p>
                        </div>
                        <span className="rounded-full bg-[#fef3c7] px-2.5 py-1 text-[10px] font-bold text-[#b45309]">
                          Pending Admin Approval
                        </span>
                      </div>
                    </div>
                  ))}
                </>
              )}
            </div>
          </section>
        </div>
      )}

      {activeTab === "audit" && (
        <div className="space-y-6">
          <section className="rounded-2xl border border-[#dbe2de] bg-white p-6">
            <h3 className="font-brand flex items-center gap-2 text-xl font-bold text-[#17201c]">
              <Building className="size-5 text-[#07845f]" />
              Bank account details
            </h3>
            <div className="mt-6 grid gap-4 md:grid-cols-2 xl:grid-cols-4">
              {auditAccounts.length === 0 ? (
                <div className="col-span-full rounded-xl border border-dashed border-[#d9dfdc] bg-[#f9fbfa] p-8 text-center text-sm text-[#7b8580]">
                  No Bank account has been created for this customer.
                </div>
              ) : auditAccounts.map((account) => (
                <div key={account.id || account.accountId} className="contents">
                  <div className="rounded-xl border border-[#edf1ef] bg-[#f9fbfa] p-4"><div className="text-[11px] font-bold uppercase tracking-[0.08em] text-[#78817d]">Bank / provider</div><div className="mt-2 text-sm font-bold text-[#17201c]">{account.provider || "FCMB"}</div></div>
                  <div className="rounded-xl border border-[#edf1ef] bg-[#f9fbfa] p-4"><div className="text-[11px] font-bold uppercase tracking-[0.08em] text-[#78817d]">Account number</div><div className="mt-2 text-sm font-bold text-[#17201c]">{account.nubanAccountNumber || "Not assigned"}</div></div>
                  <div className="rounded-xl border border-[#edf1ef] bg-[#f9fbfa] p-4"><div className="text-[11px] font-bold uppercase tracking-[0.08em] text-[#78817d]">Tier / status</div><div className="mt-2 text-sm font-bold text-[#17201c]">Tier {account.activeTier ?? "—"} · {account.status || "Unknown"}</div></div>
                  <div className="rounded-xl border border-[#edf1ef] bg-[#f9fbfa] p-4"><div className="text-[11px] font-bold uppercase tracking-[0.08em] text-[#78817d]">Balance limit</div><div className="mt-2 text-sm font-bold text-[#0c6b50]">{formatBalanceLimit(account.balanceLimit, account.activeTier)}</div></div>
                </div>
              ))}
            </div>
          </section>

          <section className="rounded-2xl border border-[#dbe2de] bg-white p-6">
            <h3 className="font-brand text-xl font-bold text-[#17201c]">Registration and verification audit</h3>
            <div className="mt-6 overflow-hidden rounded-xl border border-[#edf1ef]"><div className="overflow-x-auto"><table className="min-w-[900px] w-full text-left text-sm"><thead className="bg-[#f7f9f8] text-[10px] uppercase tracking-[0.12em] text-[#7b8580]"><tr><th className="px-4 py-3 font-bold">Event</th><th className="px-4 py-3 font-bold">Credential</th><th className="px-4 py-3 font-bold">Actor / device</th><th className="px-4 py-3 font-bold">IP address</th><th className="px-4 py-3 font-bold">Date</th></tr></thead><tbody className="divide-y divide-[#edf1ef]">
              {auditEvents.length === 0 ? <tr><td colSpan={5} className="px-4 py-10 text-center text-sm text-[#7b8580]">Not recorded (pre-audit customer).</td></tr> : auditEvents.map((event) => <tr key={event.id || `${event.eventType}-${event.createdAt}`}><td className="px-4 py-3 font-bold text-[#17201c]">{event.eventType?.replaceAll("_", " ") || "Recorded event"}<div className="mt-1 text-xs font-normal text-[#68716d]">{event.status || event.source || "Recorded"}</div></td><td className="px-4 py-3 text-[#49615b]">{event.credentialType ? `${event.credentialType}: ${event.maskedCredential || "masked"}` : "—"}</td><td className="px-4 py-3 text-[#49615b]">{event.actorType || "USER"}{event.deviceType ? ` · ${event.deviceType}` : ""}<div className="mt-1 max-w-[280px] truncate text-xs text-[#7b8580]" title={event.userAgent || ""}>{event.userAgent || "—"}</div></td><td className="px-4 py-3 text-[#49615b]">{event.ipAddress || "Not recorded"}</td><td className="px-4 py-3 text-[#68716d]">{formatDate(event.createdAt)}</td></tr>)}
            </tbody></table></div></div>
          </section>
        </div>
      )}

      {activeTab === "bookings" && (
        <section className="rounded-2xl border border-[#dbe2de] bg-white p-6">
          <h3 className="font-brand text-xl font-bold text-[#17201c] flex items-center gap-2">
            <Map className="size-5 text-[#07845f]" />
            Trip bookings
          </h3>

          <div className="mt-6 overflow-hidden rounded-xl border border-[#edf1ef]">
            <div className="overflow-x-auto">
              <table className="min-w-[720px] w-full text-left text-sm">
                <thead className="bg-[#f7f9f8] text-[10px] uppercase tracking-[0.12em] text-[#7b8580]">
                  <tr>
                    <th className="px-4 py-3 font-bold">Package</th>
                    <th className="px-4 py-3 font-bold">Destination</th>
                    <th className="px-4 py-3 font-bold">Booking Ref</th>
                    <th className="px-4 py-3 font-bold">Status</th>
                    <th className="px-4 py-3 font-bold">Date</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#edf1ef]">
                  {bookings.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-4 py-10 text-center text-sm text-[#7b8580]">This customer has not booked any packages yet.</td>
                    </tr>
                  ) : (
                    bookings.map((booking) => (
                      <tr key={String(booking.id ?? booking.bookingRef ?? Math.random())}>
                        <td className="px-4 py-3 font-bold text-[#17201c]">{booking.packageName || "Package"}</td>
                        <td className="px-4 py-3 text-[#49615b]">{booking.destination || "—"}</td>
                        <td className="px-4 py-3 text-[#49615b]">{booking.bookingRef || `#${booking.id || "—"}`}</td>
                        <td className="px-4 py-3"><span className={`inline-flex rounded-full px-2 py-1 text-[10px] font-bold ${statusTone(booking.status)}`}>{booking.status || "Unknown"}</span></td>
                        <td className="px-4 py-3 text-[#68716d]">{formatDate(booking.createdAt)}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </section>
      )}
    </main>
  )
}
