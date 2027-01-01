"use client"

import Link from "next/link"
import { useParams } from "next/navigation"
import { useEffect, useMemo, useState } from "react"
import { CancellationAgreementCard } from "@/components/operators/cancellation-agreement-card"
import {
  ArrowLeft,
  ArrowRight,
  BriefcaseBusiness,
  Building2,
  CalendarDays,
  CheckCircle2,
  Circle,
  CircleDollarSign,
  CircleHelp,
  Clock,
  ExternalLink,
  Eye,
  EyeOff,
  History,
  FileText,
  Landmark,
  Loader2,
  Mail,
  MapPin,
  Pencil,
  Phone,
  Power,
  Send,
  ShieldAlert,
  ShieldCheck,
  Star,
  Sparkles,
  Trash2,
  Users,
  UserRound,
  Video,
  Wallet,
  X,
} from "lucide-react"
import { OperatorReviewsAdminPanel } from "@/components/calls/operator-reviews-admin-panel"
import { OperatorDocumentContacts } from "@/components/operators/operator-document-contacts"
import { OperatorPayoutAccount } from "@/components/operators/operator-payout-account"
import { OperatorPaymentReadiness } from "@/components/operators/operator-payment-readiness"
import { OperatorChangeHistory } from "@/components/operators/operator-change-history"
import { OperatorPackageCategories } from "@/components/operators/operator-package-categories"
import { OperatorLifecycleActions } from "@/components/operators/operator-lifecycle-actions"
import { OperatorEmailChangeAction } from "@/components/operators/operator-email-change-action"
import { OperatorTeamPanel } from "@/components/operators/operator-team-panel"
import { DocumentPreview } from "@/components/ui/document-preview"

type PackageRecord = {
  id?: string | number
  title?: string
  type?: string
  price?: number | string
  departureDate?: string
  returnDate?: string
  isActive?: boolean
}

type BusinessOwner = {
  title?: string
  firstName?: string
  lastName?: string
  phone?: string
  nin?: string
  idUrl?: string
}

type DocumentRecord = {
  id?: string | number
  type?: string
  status?: string
  filename?: string
  url?: string
  createdAt?: string
  metadata?: Record<string, any>
}

type OperatorMedia = {
  id: number
  platform: "tiktok" | "instagram" | "youtube"
  videoUrl: string
  caption?: string
  packageId?: number
  sortOrder: number
  isActive: boolean
}

type MediaDraft = {
  platform: OperatorMedia["platform"]
  videoUrl: string
  caption: string
  packageId: string
  sortOrder: string
  isActive: boolean
}

const emptyMediaDraft: MediaDraft = {
  platform: "tiktok",
  videoUrl: "",
  caption: "",
  packageId: "",
  sortOrder: "0",
  isActive: false,
}

function detectMediaPlatform(value: string): OperatorMedia["platform"] | null {
  try {
    const hostname = new URL(value).hostname.toLowerCase().replace(/^www\./, "")
    if (hostname === "tiktok.com" || hostname.endsWith(".tiktok.com")) return "tiktok"
    if (hostname === "instagram.com" || hostname.endsWith(".instagram.com")) return "instagram"
    if (hostname === "youtube.com" || hostname.endsWith(".youtube.com") || hostname === "youtu.be") return "youtube"
  } catch {
    return null
  }
  return null
}

type OperatorRecord = {
  id?: string | number
  companyName?: string
  email?: string
  phone?: string
  whatsappNumber?: string
  partnerType?: string
  verificationStatus?: string
  isActive?: boolean
  closedAt?: string | null
  createdAt?: string
  tier?: string
  country?: string
  location?: string
  state?: string
  address?: string
  description?: string
  tradingName?: string
  cacNumber?: string
  foundedAt?: number | string
  nahconId?: string
  capacity?: string | number
  transportReg?: string
  fleetSize?: string | number
  telecomPermit?: string
  supportedNetworks?: string
  guideLanguages?: string
  guideExperience?: string
  guideExpertise?: string[] | string
  bdcLicense?: string
  dailyVolume?: string
  airport_proximity?: string
  location_tier?: string
  supported_currencies?: string[] | string
  stock_status?: string
  google_maps_url?: string
  cbn_license_verified?: boolean
  is_premium_partner?: boolean
  businessOwner?: BusinessOwner | null
  packages?: PackageRecord[]
  documents?: DocumentRecord[]
  totalBookings?: number | string
  totalRevenue?: number | string
  trustScore?: number | string
  onboardingReminderCount?: number
  onboardingReminderLastSentAt?: string | null
}

type FxLeadSummary = {
  bdcId: number
  totalLeads: number
  calls: number
  whatsappClicks: number
  directions: number
}

type OperatorSettlementConfig = {
  inAppWalletEnabled?: boolean
  paystackSubaccountId?: string | null
  settlementStatus?: string
  virtualAccountDetails?: {
    provider?: string
    accountNumber?: string
    bankName?: string
    accountName?: string
    reference?: string
    inAppWalletEnabled?: boolean
  } | null
  settlementBankAccount?: {
    bankCode?: string
    bankName?: string
    accountNumber?: string
    accountName?: string
  } | null
}

function pick<T>(...values: Array<T | null | undefined>): T | undefined {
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

function getRequiredDocuments(partnerType?: string) {
  const docs: Record<string, Array<{ key: string; label: string }>> = {
    "tour-operator": [
      { key: "cac", label: "CAC Certificate" },
      { key: "license", label: "Business License" },
      { key: "insurance", label: "Insurance" },
      { key: "tax", label: "Tax Document" },
      { key: "id_card", label: "ID Card" },
    ],
    "exchange-agent": [
      { key: "cac", label: "CAC Certificate" },
      { key: "license", label: "FX/BDC License" },
      { key: "bank_statement", label: "Bank Statement" },
      { key: "id_card", label: "ID Card" },
    ],
    transport: [
      { key: "license", label: "Vehicle / Fleet License" },
      { key: "insurance", label: "Insurance" },
      { key: "bank_statement", label: "Bank Statement" },
      { key: "id_card", label: "ID Card" },
    ],
    "sim-seller": [
      { key: "cac", label: "CAC Certificate" },
      { key: "license", label: "Telecom Permit" },
      { key: "bank_statement", label: "Bank Statement" },
      { key: "id_card", label: "ID Card" },
    ],
    "tour-guide": [
      { key: "id_card", label: "ID Card" },
      { key: "license", label: "Guide License" },
      { key: "cac", label: "Business Registration" },
    ],
  }

  return docs[partnerType || "tour-operator"] || docs["tour-operator"]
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

// Matches the partner-list taxonomy (Not submitted/Pending review/Action required/Approved/
// Suspended) so the same operator reads the same status word on both the list and this detail
// page. See the list page's statusLabel() for why "Draft"/"Submitted" were renamed.
function statusLabel(status?: string) {
  switch ((status || "pending").toLowerCase()) {
    case "pending":
      return "Not submitted"
    case "under_review":
      return "Pending review"
    case "rejected":
      return "Action required"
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

function normalizeOperatorDetail(detail: any, operatorId: string): OperatorRecord {
  const documentSource = Array.isArray(detail?.tierDocuments)
    ? detail.tierDocuments
    : Array.isArray(detail?.documents)
      ? detail.documents
      : []
  const documents = documentSource.map((doc: any) => ({
    id: pick(doc?.id, doc?.documentId),
    type: pick(doc?.type, doc?.documentType),
    status: pick(doc?.status, doc?.documentStatus),
    filename: pick(doc?.filename, doc?.name),
    url: pick(doc?.url, doc?.documentUrl, doc?.fileUrl),
    createdAt: pick(doc?.createdAt, doc?.created_at),
    metadata: doc?.metadata || {},
  }))

  return {
    id: pick(detail?.id, operatorId),
    companyName: pick(detail?.companyName, detail?.company_name, detail?.name),
    email: pick(detail?.closedEmail, detail?.email, detail?.emailAddress),
    phone: pick(detail?.closedPhone, detail?.phone, detail?.phoneNumber, detail?.whatsappNumber, detail?.mobile),
    whatsappNumber: pick(detail?.whatsappNumber, detail?.whatsapp_number),
    partnerType: pick(detail?.partnerType, detail?.partner_type, detail?.type),
    verificationStatus: pick(detail?.verificationStatus, detail?.verification_status, detail?.status, "pending"),
    isActive: Boolean(detail?.isActive ?? detail?.active ?? true),
    closedAt: pick(detail?.closedAt, detail?.closed_at) ?? null,
    createdAt: pick(detail?.createdAt, detail?.created_at, detail?.joinedAt),
    tier: pick(detail?.tier, detail?.commissionTier),
    country: pick(detail?.country, detail?.countryCode),
    location: pick(detail?.location, detail?.city),
    state: pick(detail?.state, detail?.location),
    address: pick(detail?.address, detail?.physicalAddress),
    description: pick(detail?.description, detail?.bio),
    tradingName: pick(detail?.tradingName, detail?.trading_name),
    cacNumber: pick(detail?.cacNumber, detail?.cac_number),
    foundedAt: pick(detail?.foundedAt, detail?.founded_at),
    nahconId: pick(detail?.nahconId, detail?.nahcon_id),
    capacity: pick(detail?.capacity, detail?.operatorCapacity),
    transportReg: pick(detail?.transportReg, detail?.transport_reg),
    fleetSize: pick(detail?.fleetSize, detail?.fleet_size),
    telecomPermit: pick(detail?.telecomPermit, detail?.telecom_permit),
    supportedNetworks: pick(detail?.supportedNetworks, detail?.supported_networks),
    guideLanguages: pick(detail?.guideLanguages, detail?.guide_languages),
    guideExperience: pick(detail?.guideExperience, detail?.guide_experience),
    guideExpertise: pick(detail?.guideExpertise, detail?.guide_expertise),
    bdcLicense: pick(detail?.bdcLicense, detail?.bdc_license),
    dailyVolume: pick(detail?.dailyVolume, detail?.daily_volume),
    airport_proximity: pick(detail?.airport_proximity, detail?.airportProximity),
    location_tier: pick(detail?.location_tier, detail?.locationTier),
    supported_currencies: pick(detail?.supported_currencies, detail?.supportedCurrencies),
    stock_status: pick(detail?.stock_status, detail?.stockStatus, "In Stock"),
    google_maps_url: pick(detail?.google_maps_url, detail?.googleMapsUrl),
    cbn_license_verified: Boolean(detail?.cbn_license_verified ?? detail?.cbnLicenseVerified),
    is_premium_partner: Boolean(detail?.is_premium_partner ?? detail?.isPremiumPartner),
    businessOwner: detail?.businessOwner || null,
    packages: (Array.isArray(detail?.packages) ? detail.packages : []).map((pkg: any) => ({
      id: pick(pkg?.id, pkg?.packageId),
      title: pick(pkg?.title, pkg?.name),
      type: pick(pkg?.type, pkg?.packageType),
      price: pick(pkg?.price, pkg?.amount, pkg?.startingPrice),
      departureDate: pick(pkg?.departureDate, pkg?.departure_date),
      returnDate: pick(pkg?.returnDate, pkg?.return_date),
      isActive: Boolean(pkg?.isActive ?? pkg?.active ?? true),
    })),
    documents,
    totalBookings: pick(detail?.totalBookings, detail?.bookingsCount),
    totalRevenue: pick(detail?.totalRevenue, detail?.revenue, detail?.grossRevenue),
    trustScore: pick(detail?.trustScore, detail?.rating, detail?.score),
    onboardingReminderCount: Number(pick(detail?.onboardingReminderCount, detail?.onboarding_reminder_count) ?? 0),
    onboardingReminderLastSentAt: pick(detail?.onboardingReminderLastSentAt, detail?.onboarding_reminder_last_sent_at) ?? null,
  }
}

async function fetchOptionalData<T>(url: string): Promise<T | null> {
  try {
    const response = await fetch(url, { cache: "no-store" })
    const payload = await response.json().catch(() => null)
    const data = payload?.data || payload
    return data && typeof data === "object" ? data as T : null
  } catch {
    return null
  }
}

type AccountStep = { key: string; label: string; complete: boolean; completedAt: string | null }
type ApplicationStage = { state: string; complete: boolean }
type ApplicationProgress = {
  available: boolean
  reason?: string
  accountSteps: AccountStep[]
  stages?: {
    businessDetails: ApplicationStage
    businessDocuments: ApplicationStage
    settlementAccount: ApplicationStage
    accountActivation: ApplicationStage
  }
  submitted?: boolean
}

const SUBMISSION_SECTION_LABELS: Record<string, string> = {
  company_information: "Company information",
  licence: "Licence",
  director_contacts: "Director & contacts",
  documents: "Documents",
  bank_account: "Bank account",
}
const SUBMISSION_SECTION_ORDER = ["company_information", "licence", "director_contacts", "documents", "bank_account"]

type SubmissionSummary = {
  available: boolean
  submittedAt?: string | null
  approvedAt?: string | null
  resubmissionCount?: number
  sections?: Record<string, string | null>
}
type SectionReview = {
  sectionKey: string
  status: "pending" | "approved" | "needs_changes"
  reviewedBy: string | null
  reviewedAt: string | null
}

type ComplianceCheck = {
  key: string
  label: string
  detail: string | null
  status: "pending" | "approved" | "needs_changes" | null
  checkedAt: string | null
}
type ComplianceSummary = {
  overallStatus: "compliant" | "action_needed" | "pending"
  licenceDaysLeft: number | null
  checks: ComplianceCheck[]
  pendingChanges: number
  duplicateFlags: number
  reminders: { count: number; lastSentAt: string | null }
}

export default function OperatorDetailPage() {
  const params = useParams<{ id: string }>()
  const operatorId = params.id
  const [activeTab, setActiveTab] = useState("overview")
  const [showLegacyDocuments, setShowLegacyDocuments] = useState(false)
  const [operator, setOperator] = useState<OperatorRecord | null>(null)
  const [media, setMedia] = useState<OperatorMedia[]>([])
  const [mediaLoading, setMediaLoading] = useState(false)
  const [mediaSaving, setMediaSaving] = useState(false)
  const [mediaError, setMediaError] = useState("")
  const [showMediaHelp, setShowMediaHelp] = useState(false)
  const [mediaDraft, setMediaDraft] = useState<MediaDraft>(emptyMediaDraft)
  const [editingMediaId, setEditingMediaId] = useState<number | null>(null)
  const [accountActionLoading, setAccountActionLoading] = useState(false)
  const [accountActionError, setAccountActionError] = useState("")
  const [fxLeads, setFxLeads] = useState<FxLeadSummary>({
    bdcId: Number(operatorId || 0),
    totalLeads: 0,
    calls: 0,
    whatsappClicks: 0,
    directions: 0,
  })
  const [settlementConfig, setSettlementConfig] = useState<OperatorSettlementConfig | null>(null)
  const [togglingPayoutMode, setTogglingPayoutMode] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")
  const [applicationProgress, setApplicationProgress] = useState<ApplicationProgress | null>(null)
  const [submissionSummary, setSubmissionSummary] = useState<SubmissionSummary | null>(null)
  const [sectionReviews, setSectionReviews] = useState<SectionReview[]>([])
  const [complianceSummary, setComplianceSummary] = useState<ComplianceSummary | null>(null)
  const [reminderBusy, setReminderBusy] = useState(false)
  const [reminderError, setReminderError] = useState("")
  const [reminderJustSent, setReminderJustSent] = useState(false)

  useEffect(() => {
    const tab = new URLSearchParams(window.location.search).get("tab")
    if (tab && ["overview", "application", "compliance", "packages", "categories", "owner", "payout", "history", "media", "reviews"].includes(tab)) setActiveTab(tab)
  }, [])

  const selectTab = (tab: string) => {
    setActiveTab(tab)
    const url = new URL(window.location.href)
    if (tab === "overview") url.searchParams.delete("tab")
    else url.searchParams.set("tab", tab)
    window.history.replaceState(null, "", url)
  }

  useEffect(() => {
    if (!operatorId) return

    const load = async () => {
      setLoading(true)
      setError("")

      try {
        const response = await fetch(`/api/admin/operator-auth/operators/${operatorId}/dossier`, { cache: "no-store" })
        const payload = await response.json().catch(() => null)
        if (!response.ok) throw new Error(payload?.message || "Unable to load operator")

        const detail = payload?.data || payload || {}
        const normalizedOperator = normalizeOperatorDetail(detail, operatorId)
        setOperator(normalizedOperator)

        const settlement = await fetchOptionalData<OperatorSettlementConfig>(`/api/admin/operator-auth/operators/${operatorId}/settlement-config`)
        if (settlement) setSettlementConfig(settlement)

        const progress = await fetchOptionalData<ApplicationProgress>(`/api/admin/operator-onboarding/${operatorId}/application-progress`)
        if (progress) setApplicationProgress(progress)

        if (progress?.submitted) {
          const summary = await fetchOptionalData<SubmissionSummary>(`/api/admin/operator-onboarding/${operatorId}/submission-summary`)
          if (summary) setSubmissionSummary(summary)
          const sections = await fetchOptionalData<{ sections: SectionReview[] }>(`/api/admin/operator-onboarding/${operatorId}/sections`)
          if (sections?.sections) setSectionReviews(sections.sections)
        }

        const compliance = await fetchOptionalData<ComplianceSummary>(`/api/admin/operator-onboarding/${operatorId}/compliance-summary`)
        if (compliance) setComplianceSummary(compliance)

        if (normalizedOperator.partnerType === "exchange-agent") {
          const leads = await fetchOptionalData<FxLeadSummary>(`/api/admin/operator-auth/operators/${operatorId}/fx-leads`)
          if (typeof leads?.totalLeads === "number") setFxLeads(leads)
        }
      } catch (requestError) {
        setError(requestError instanceof Error ? requestError.message : "Unable to load operator.")
      } finally {
        setLoading(false)
      }
    }

    void load()
  }, [operatorId])

  const loadMedia = async () => {
    if (!operatorId) return

    setMediaLoading(true)
    setMediaError("")
    try {
      const response = await fetch(`/api/admin/operator-auth/operators/${operatorId}/media`, { cache: "no-store" })
      const payload = await response.json().catch(() => null)
      if (response.status === 404) {
        throw new Error("Video links are not available yet. The media API deployment is still pending.")
      }
      if (!response.ok) throw new Error(payload?.message || "Unable to load operator media")
      const items = Array.isArray(payload?.data) ? payload.data : []
      setMedia(items)
      setMediaDraft((current) => current.videoUrl ? current : {
        ...current,
        sortOrder: String(Math.max(-1, ...items.map((item: OperatorMedia) => item.sortOrder)) + 1),
      })
    } catch (requestError) {
      setMediaError(requestError instanceof Error ? requestError.message : "Unable to load operator media.")
    } finally {
      setMediaLoading(false)
    }
  }

  useEffect(() => {
    void loadMedia()
  }, [operatorId])

  const resetMediaDraft = () => {
    setEditingMediaId(null)
    setMediaDraft({
      ...emptyMediaDraft,
      sortOrder: String(Math.max(-1, ...media.map((item) => item.sortOrder)) + 1),
    })
  }

  const updateVideoUrl = (videoUrl: string) => {
    const platform = detectMediaPlatform(videoUrl)
    const defaultCaption = `Past journey with ${operator?.companyName || "this operator"}`
    setMediaDraft((current) => ({
      ...current,
      videoUrl,
      ...(platform ? { platform } : {}),
      ...(!current.caption || current.caption === defaultCaption ? { caption: defaultCaption } : {}),
    }))
  }

  const saveMedia: React.FormEventHandler<HTMLFormElement> = async (event) => {
    event.preventDefault()
    if (!operatorId || !mediaDraft.videoUrl.trim()) return

    setMediaSaving(true)
    setMediaError("")
    try {
      const body = {
        platform: mediaDraft.platform,
        videoUrl: mediaDraft.videoUrl.trim(),
        caption: mediaDraft.caption.trim() || undefined,
        packageId: mediaDraft.packageId ? Number(mediaDraft.packageId) : undefined,
        sortOrder: Number(mediaDraft.sortOrder || 0),
        isActive: mediaDraft.isActive,
      }
      const isEditing = editingMediaId !== null
      const response = await fetch(
        isEditing
          ? `/api/admin/operator-auth/operators/${operatorId}/media/${editingMediaId}`
          : `/api/admin/operator-auth/operators/${operatorId}/media`,
        {
          method: isEditing ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        },
      )
      const payload = await response.json().catch(() => null)
      if (!response.ok) throw new Error(payload?.message || "Unable to save operator media")
      resetMediaDraft()
      await loadMedia()
    } catch (requestError) {
      setMediaError(requestError instanceof Error ? requestError.message : "Unable to save operator media.")
    } finally {
      setMediaSaving(false)
    }
  }

  const editMedia = (item: OperatorMedia) => {
    setEditingMediaId(item.id)
    setMediaDraft({
      platform: item.platform,
      videoUrl: item.videoUrl,
      caption: item.caption || "",
      packageId: item.packageId ? String(item.packageId) : "",
      sortOrder: String(item.sortOrder),
      isActive: item.isActive,
    })
    setMediaError("")
  }

  const deleteMedia = async (mediaId: number) => {
    if (!operatorId || !window.confirm("Remove this video link?")) return

    setMediaError("")
    try {
      const response = await fetch(`/api/admin/operator-auth/operators/${operatorId}/media/${mediaId}`, { method: "DELETE" })
      const payload = await response.json().catch(() => null)
      if (!response.ok) throw new Error(payload?.message || "Unable to remove operator media")
      if (editingMediaId === mediaId) resetMediaDraft()
      await loadMedia()
    } catch (requestError) {
      setMediaError(requestError instanceof Error ? requestError.message : "Unable to remove operator media.")
    }
  }

  const updateTier = async (tier: string) => {
    if (!operatorId || !operator || tier === operator.tier) return

    setAccountActionLoading(true)
    setAccountActionError("")
    try {
      const response = await fetch(`/api/admin/operator-auth/operators/${operatorId}/tier`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tier }),
      })
      const payload = await response.json().catch(() => null)
      if (!response.ok) throw new Error(payload?.message || "Unable to update operator tier")
      setOperator((current) => current ? { ...current, tier: payload?.data?.tier || tier } : current)
    } catch (requestError) {
      setAccountActionError(requestError instanceof Error ? requestError.message : "Unable to update operator tier.")
    } finally {
      setAccountActionLoading(false)
    }
  }

  const toggleAccountStatus = async () => {
    if (!operatorId || !operator) return
    const action = operator.isActive ? "suspend" : "reactivate"
    if (!window.confirm(`${action === "suspend" ? "Suspend" : "Reactivate"} this operator account?`)) return

    setAccountActionLoading(true)
    setAccountActionError("")
    try {
      const response = await fetch(`/api/admin/operator-auth/users/${operatorId}/toggle-status`, { method: "PATCH" })
      const payload = await response.json().catch(() => null)
      if (!response.ok) throw new Error(payload?.message || `Unable to ${action} operator account`)
      setOperator((current) => current ? { ...current, isActive: typeof payload?.isActive === "boolean" ? payload.isActive : !current.isActive } : current)
    } catch (requestError) {
      setAccountActionError(requestError instanceof Error ? requestError.message : "Unable to update account status.")
    } finally {
      setAccountActionLoading(false)
    }
  }

  const sendReminder = async () => {
    if (!operatorId) return
    setReminderBusy(true)
    setReminderError("")
    setReminderJustSent(false)
    try {
      const response = await fetch(`/api/admin/operator-auth/operators/${operatorId}/send-reminder`, { method: "POST" })
      const payload = await response.json().catch(() => null)
      if (!response.ok) throw new Error(payload?.message || "Unable to send reminder")
      setOperator((current) => current ? {
        ...current,
        onboardingReminderCount: typeof payload?.reminderCount === "number" ? payload.reminderCount : (current.onboardingReminderCount || 0) + 1,
        onboardingReminderLastSentAt: payload?.lastSentAt || new Date().toISOString(),
      } : current)
      setReminderJustSent(true)
    } catch (requestError) {
      setReminderError(requestError instanceof Error ? requestError.message : "Unable to send reminder")
    } finally {
      setReminderBusy(false)
    }
  }

  const summary = useMemo(() => {
    const packages = operator?.packages?.length ?? 0
    const activePackages = operator?.packages?.filter((pkg) => pkg.isActive).length ?? 0
    const bookings = Number(operator?.totalBookings ?? 0)
    const revenue = Number(operator?.totalRevenue ?? 0)
    return { packages, activePackages, bookings, revenue }
  }, [operator])

  const tabs = [
    { id: "overview", label: "Overview", icon: Building2 },
    { id: "application", label: "Application", icon: FileText },
    { id: "compliance", label: "Compliance", icon: ShieldCheck },
    { id: "packages", label: "Packages", icon: BriefcaseBusiness },
    { id: "categories", label: "Categories", icon: BriefcaseBusiness },
    { id: "owner", label: "Owner", icon: UserRound },
    { id: "payout", label: "Payout account", icon: Landmark },
    { id: "history", label: "Change history", icon: History },
    { id: "team", label: "Team & access", icon: Users },
    { id: "media", label: "Video showcase", icon: Video },
    { id: "reviews", label: "Pilgrim feedback", icon: Star },
  ]

  if (loading) {
    return (
      <main className="p-5 sm:p-8">
        <div className="rounded-xl border border-[#dbe2de] bg-white p-10 text-center text-sm text-[#7b8580]">
          <div className="flex items-center justify-center gap-3">
            <Loader2 className="size-5 animate-spin text-[#07845f]" />
            Loading operator profile…
          </div>
        </div>
      </main>
    )
  }

  if (error || !operator) {
    return (
      <main className="p-5 sm:p-8">
        <div className="rounded-xl border border-[#f4d0ca] bg-[#fff0ee] p-6 text-[#a43229]">
          <p className="font-bold">Unable to load this operator</p>
          <p className="mt-2 text-sm">{error || "The operator profile could not be loaded."}</p>
          <Link href="/dashboard/operators" className="mt-5 inline-flex items-center gap-2 text-sm font-bold text-[#a43229]">
            <ArrowLeft className="size-4" /> Back to operators
          </Link>
        </div>
      </main>
    )
  }

  const companyName = operator.companyName || "Partner"
  const initials = companyName.split(" ").slice(0, 2).map((word) => word[0]).join("").toUpperCase() || "OP"
  const partnerLabel = partnerTypeLabel(operator.partnerType)
  const ownerName = operator.businessOwner ? [operator.businessOwner.title, operator.businessOwner.firstName, operator.businessOwner.lastName].filter(Boolean).join(" ") : "Not linked"
  const verificationStatus = operator.verificationStatus || "pending"
  const requiredDocuments = getRequiredDocuments(operator.partnerType)
  const submittedDocuments = operator.documents || []
  const documentMap = new Map(submittedDocuments.map((doc) => [String(doc.type || "").toLowerCase(), doc]))

  // Combines the two pre-application signup milestones with the 4 application-draft stages
  // the backend actually tracks, for the Overview tab's Draft-state "Onboarding progress" card
  // and the Application tab. Not a 1:1 match to a fixed "6 steps" label - it's as many items as
  // are genuinely tracked today, honestly named after what each one really checks.
  const combinedSteps: Array<{ key: string; label: string; complete: boolean; completedAt: string | null }> = applicationProgress ? [
    ...applicationProgress.accountSteps,
    ...(applicationProgress.available && applicationProgress.stages ? [
      { key: "business_details", label: "Business details", complete: applicationProgress.stages.businessDetails.complete, completedAt: null },
      { key: "business_documents", label: "Documents", complete: applicationProgress.stages.businessDocuments.complete, completedAt: null },
      { key: "settlement_account", label: "Settlement account", complete: applicationProgress.stages.settlementAccount.complete, completedAt: null },
      { key: "submitted", label: "Submitted for review", complete: Boolean(applicationProgress.submitted), completedAt: null },
    ] : []),
  ] : []
  const completedStepsCount = combinedSteps.filter((step) => step.complete).length

  return (
    <main className="space-y-6 p-5 sm:p-8">
      <header className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex items-start gap-4">
          <Link href="/dashboard/operators" className="mt-1 inline-flex size-10 items-center justify-center rounded-lg border border-[#d9dfdc] bg-white text-[#35443e] hover:bg-[#edf3f0]">
            <ArrowLeft className="size-4" />
          </Link>
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#07845f]">Partner profile</p>
            <h1 className="mt-2 font-brand flex items-center gap-3 text-3xl font-bold text-[#17201c]">
              {companyName}
              {operator.isActive && <CheckCircle2 className="size-5 text-[#0c6b50]" />}
            </h1>
            <p className="mt-2 text-sm text-[#68716d]">Partner ID: #{String(operator.id ?? "—")}</p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <VerificationPill status={verificationStatus} />
          {operator.closedAt || !operator.isActive ? (
            <>
              <Link href={`/dashboard/operators/${operatorId}/edit`} className="inline-flex items-center gap-2 rounded-lg bg-[#07845f] px-4 py-2.5 text-sm font-bold text-white hover:bg-[#056b4d]">
                <Pencil className="size-4" /> Edit partner
              </Link>
              <Link href="/dashboard/operators" className="inline-flex items-center gap-2 rounded-lg border border-[#cbd5d0] bg-white px-4 py-2.5 text-sm font-bold text-[#32443d] hover:bg-[#edf3f0]">
                Back to list <ArrowRight className="size-4" />
              </Link>
            </>
          ) : verificationStatus === "pending" ? (
            <>
              {operator.email && (
                <a href={`mailto:${operator.email}`} className="inline-flex items-center gap-2 rounded-lg border border-[#cbd5d0] bg-white px-4 py-2.5 text-sm font-bold text-[#32443d] hover:bg-[#edf3f0]">
                  Contact partner
                </a>
              )}
              <button
                type="button"
                disabled={reminderBusy || !operator.email}
                onClick={() => void sendReminder()}
                title={!operator.email ? "No email on file" : undefined}
                className="inline-flex items-center gap-2 rounded-lg bg-[#07845f] px-4 py-2.5 text-sm font-bold text-white hover:bg-[#056b4d] disabled:opacity-60"
              >
                <Send className="size-4" /> {reminderBusy ? "Sending…" : "Send reminder"}
              </button>
            </>
          ) : verificationStatus === "approved" ? (
            <>
              <Link href={`/dashboard/operators/${operatorId}/edit`} className="inline-flex items-center gap-2 rounded-lg bg-[#07845f] px-4 py-2.5 text-sm font-bold text-white hover:bg-[#056b4d]">
                <Pencil className="size-4" /> Edit partner
              </Link>
              <Link href="/dashboard/operators" className="inline-flex items-center gap-2 rounded-lg border border-[#cbd5d0] bg-white px-4 py-2.5 text-sm font-bold text-[#32443d] hover:bg-[#edf3f0]">
                Back to list <ArrowRight className="size-4" />
              </Link>
            </>
          ) : (
            <>
              <Link
                href={`/dashboard/operators/onboarding/${operatorId}`}
                className="inline-flex items-center gap-2 rounded-lg border border-[#f4d0ca] bg-[#fff0ee] px-4 py-2.5 text-sm font-bold text-[#a43229] hover:bg-[#ffe1dc]"
              >
                Request changes
              </Link>
              <Link
                href={`/dashboard/operators/onboarding/${operatorId}`}
                className="inline-flex items-center gap-2 rounded-lg bg-[#07845f] px-4 py-2.5 text-sm font-bold text-white hover:bg-[#056b4d]"
              >
                Review application
              </Link>
            </>
          )}
        </div>
      </header>

      {reminderError && <p className="-mt-3 text-sm font-semibold text-[#a43229]">{reminderError}</p>}
      {reminderJustSent && <p className="-mt-3 text-sm font-semibold text-[#0c6b50]">Reminder email sent.</p>}

      <div className="rounded-2xl border border-[#dbe2de] bg-[#0f2330] p-5 text-white shadow-sm">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-center gap-4">
            <div className="grid size-16 place-items-center rounded-2xl bg-white/10 text-2xl font-bold text-white">{initials}</div>
            <div>
              <h2 className="text-xl font-bold">{companyName}</h2>
              <p className="mt-1 text-sm text-white/70">{partnerLabel}</p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-sm text-white/80">
            <span className="rounded-full border border-white/15 bg-white/5 px-2.5 py-1">Tier {operator.tier || "Standard"}</span>
            <span className="rounded-full border border-white/15 bg-white/5 px-2.5 py-1">{operator.closedAt ? "Closed" : operator.isActive ? "Active" : "Suspended"}</span>
          </div>
        </div>
      </div>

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
        <div className="grid items-start gap-6 xl:grid-cols-[320px_1fr]">
          <aside className="space-y-5 xl:col-start-1 xl:row-span-2 xl:row-start-1">
            <section className="rounded-2xl border border-[#dbe2de] bg-white p-5">
              <h3 className="font-brand text-lg font-bold text-[#17201c]">Contact</h3>
              <div className="mt-4 space-y-3 text-sm text-[#68716d]">
                <div className="flex items-start gap-3"><Mail className="mt-0.5 size-4 text-[#66716c]" /> <span className="break-all">{operator.email || "No email on file"}</span></div>
                <div className="flex items-start gap-3"><Phone className="mt-0.5 size-4 text-[#66716c]" /> <span>{operator.phone || operator.whatsappNumber || "No phone number"}</span></div>
                <div className="flex items-start gap-3"><MapPin className="mt-0.5 size-4 text-[#66716c]" /> <span>{[operator.location, operator.country].filter(Boolean).join(", ") || "Location not provided"}</span></div>
                <div className="flex items-start gap-3"><CalendarDays className="mt-0.5 size-4 text-[#66716c]" /> <span>Joined {formatDate(operator.createdAt)}</span></div>
              </div>
            </section>

            {(operator.tradingName || operator.cacNumber || operator.foundedAt || operator.description) && (
              <section className="rounded-2xl border border-[#dbe2de] bg-white p-5">
                <h3 className="font-brand text-lg font-bold text-[#17201c]">Company details</h3>
                <div className="mt-4 space-y-3 text-sm text-[#68716d]">
                  {operator.tradingName && <div className="flex items-start gap-3"><Building2 className="mt-0.5 size-4 text-[#66716c]" /> <span>Trading as {operator.tradingName}</span></div>}
                  {operator.cacNumber && <div className="flex items-start gap-3"><FileText className="mt-0.5 size-4 text-[#66716c]" /> <span>CAC: {operator.cacNumber}</span></div>}
                  {Boolean(operator.foundedAt) && <div className="flex items-start gap-3"><CalendarDays className="mt-0.5 size-4 text-[#66716c]" /> <span>Founded {operator.foundedAt}</span></div>}
                </div>
                {operator.description && <p className="mt-4 border-t border-[#edf1ef] pt-4 text-sm leading-6 text-[#4d5d59]">{operator.description}</p>}
              </section>
            )}

            <OperatorDocumentContacts operatorId={String(operatorId)} />

            <section className="rounded-2xl border border-[#dbe2de] bg-white p-5">
              <h3 className="font-brand text-lg font-bold text-[#17201c]">Business owner</h3>
              <div className="mt-4 space-y-2 text-sm text-[#68716d]">
                <div className="font-bold text-[#17201c]">{ownerName}</div>
                {operator.businessOwner?.phone && <div>{operator.businessOwner.phone}</div>}
                {operator.businessOwner?.nin && <div>NIN: {operator.businessOwner.nin}</div>}
              </div>
            </section>

            {!operator.closedAt && (
              <OperatorEmailChangeAction
                operatorId={String(operatorId)}
                companyName={operator.companyName || ""}
                currentEmail={operator.email || ""}
                onChanged={(email) => setOperator((current) => current ? { ...current, email } : current)}
              />
            )}

            {verificationStatus.toLowerCase() === "approved" && (
              <OperatorLifecycleActions
                operatorId={String(operatorId)}
                companyName={operator.companyName || ""}
                verificationStatus={operator.verificationStatus}
                isActive={Boolean(operator.isActive)}
                closedAt={operator.closedAt}
                onClosed={() => setOperator((current) => current
                  ? { ...current, isActive: false, closedAt: new Date().toISOString() }
                  : current)}
                onTransferred={(details) => setOperator((current) => current
                  ? {
                      ...current,
                      email: details.memberEmail,
                      businessOwner: {
                        ...(current.businessOwner || {}),
                        title: details.title,
                        firstName: details.firstName,
                        lastName: details.lastName,
                        phone: details.phone,
                        nin: details.nin,
                      },
                    }
                  : current)}
              />
            )}
          </aside>

          {/* Operational cards sit under Account controls on wide screens to keep the left column short. */}
          <div className="order-last grid items-start gap-5 lg:grid-cols-2 xl:col-start-2 xl:row-start-2">
            <CancellationAgreementCard operatorId={operatorId} />

            <section className="rounded-2xl border border-[#dbe2de] bg-white p-5">
              <div className="flex items-center justify-between">
                <h3 className="font-brand flex items-center gap-2 text-lg font-bold text-[#17201c]">
                  <Wallet className="size-4 text-[#07845f]" /> Settlement routing
                </h3>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                    settlementConfig?.inAppWalletEnabled
                      ? "bg-[#dcfce7] text-[#15803d]"
                      : "bg-[#fef3c7] text-[#b45309]"
                  }`}
                >
                  {settlementConfig?.inAppWalletEnabled
                    ? "Primary: In-App Wallet"
                    : "Secondary: Direct Bank"}
                </span>
              </div>
              <p className="mt-2 text-xs text-[#68716d]">This legacy operator setting applies only when no central settlement policy is active.</p>

              <div className="mt-3 space-y-3 text-xs text-[#68716d]">
                <div className="rounded-xl border border-[#e5ede8] bg-[#f9fbfa] p-3">
                  <div className="font-bold text-[#17201c]">
                    1. Primary Account (In-App Wallet & DVA)
                  </div>
                  {settlementConfig?.virtualAccountDetails?.accountNumber ? (
                    <div className="mt-1 space-y-0.5">
                      <div>
                        Bank: <strong>{settlementConfig.virtualAccountDetails.bankName}</strong>
                      </div>
                      <div>
                        DVA:{" "}
                        <strong className="font-mono">
                          {settlementConfig.virtualAccountDetails.accountNumber}
                        </strong>
                      </div>
                    </div>
                  ) : (
                    <div className="mt-1 text-[#78817d]">
                      Auto-provisioned on settlement setup or when toggled below.
                    </div>
                  )}
                </div>

                <div className="rounded-xl border border-[#e5ede8] bg-[#f9fbfa] p-3">
                  <div className="font-bold text-[#17201c]">
                    2. Secondary Account (Locked Payout Bank)
                  </div>
                  {settlementConfig?.settlementBankAccount?.accountNumber ? (
                    <div className="mt-1 space-y-0.5">
                      <div>
                        Bank:{" "}
                        <strong>
                          {settlementConfig.settlementBankAccount.bankName ||
                            settlementConfig.settlementBankAccount.bankCode}
                        </strong>
                      </div>
                      <div>
                        NUBAN:{" "}
                        <strong className="font-mono">
                          {settlementConfig.settlementBankAccount.accountNumber}
                        </strong>
                      </div>
                      <div className="truncate">
                        {settlementConfig.settlementBankAccount.accountName}
                      </div>
                    </div>
                  ) : (
                    <div className="mt-1 text-[#78817d]">
                      Subaccount: {settlementConfig?.paystackSubaccountId || "Not set yet"}
                    </div>
                  )}
                </div>

                <button
                  type="button"
                  disabled={togglingPayoutMode}
                  onClick={async () => {
                    if (!operatorId) return
                    const nextMode = !settlementConfig?.inAppWalletEnabled
                    setTogglingPayoutMode(true)
                    try {
                      const res = await fetch(
                        `/api/admin/operator-auth/operators/${operatorId}/payout-mode`,
                        {
                          method: "POST",
                          headers: { "Content-Type": "application/json" },
                          body: JSON.stringify({ inAppWalletEnabled: nextMode }),
                        }
                      )
                      const data = await res.json().catch(() => null)
                      if (res.ok && data) {
                        setSettlementConfig((prev) => ({
                          ...prev,
                          inAppWalletEnabled: Boolean(data.inAppWalletEnabled),
                          virtualAccountDetails:
                            data.virtualAccountDetails || prev?.virtualAccountDetails || null,
                        }))
                      }
                    } finally {
                      setTogglingPayoutMode(false)
                    }
                  }}
                  className="w-full rounded-lg border border-[#07845f] bg-white px-3 py-2 text-xs font-bold text-[#07845f] transition hover:bg-[#edf5f0] disabled:opacity-50"
                >
                  {togglingPayoutMode
                    ? "Updating..."
                    : settlementConfig?.inAppWalletEnabled
                      ? "Switch to Secondary (Direct Bank Payout)"
                      : "Enable Primary (In-App Wallet + DVA)"}
                </button>
              </div>
            </section>
          </div>

          <section className="space-y-5 xl:col-start-2 xl:row-start-1">
            {verificationStatus === "pending" && (
              <div className="grid gap-4 lg:grid-cols-[1fr_300px]">
                <div className="rounded-2xl border border-[#dbe2de] bg-white p-5">
                  <div className="flex items-center justify-between gap-3">
                    <h3 className="font-brand text-lg font-bold text-[#17201c]">Onboarding progress</h3>
                    {combinedSteps.length > 0 && (
                      <span className="text-xs font-semibold text-[#68716d]">{completedStepsCount} of {combinedSteps.length} steps</span>
                    )}
                  </div>
                  {combinedSteps.length === 0 ? (
                    <p className="mt-3 text-sm text-[#68716d]">Loading progress…</p>
                  ) : (
                    <div className="mt-4">
                      {combinedSteps.map((step) => (
                        <div key={step.key} className="flex items-center justify-between gap-3 border-b border-[#f0f2f1] py-3 first:pt-0 last:border-0 last:pb-0">
                          <div className="flex items-center gap-2.5">
                            {step.complete ? <CheckCircle2 className="size-4 shrink-0 text-[#0c6b50]" /> : <Circle className="size-4 shrink-0 text-[#cbd5d0]" />}
                            <span className={`text-sm font-semibold ${step.complete ? "text-[#17201c]" : "text-[#9aa39e]"}`}>{step.label}</span>
                          </div>
                          <span className="shrink-0 text-xs text-[#9aa39e]">{step.completedAt ? formatDate(step.completedAt) : "Not started"}</span>
                        </div>
                      ))}
                    </div>
                  )}
                  {applicationProgress?.available === false && (
                    <p className="mt-3 text-xs text-[#9aa39e]">{applicationProgress.reason}</p>
                  )}
                </div>
                <div className="space-y-4">
                  <div className="rounded-2xl border border-[#dbe2de] bg-white p-5">
                    <h3 className="font-brand text-lg font-bold text-[#17201c]">Account</h3>
                    <dl className="mt-4 space-y-3 text-sm">
                      <div className="flex items-center justify-between gap-3"><dt className="text-[#68716d]">Email</dt><dd className="truncate font-semibold text-[#17201c]">{operator.email || "—"}</dd></div>
                      <div className="flex items-center justify-between gap-3"><dt className="text-[#68716d]">Created</dt><dd className="font-semibold text-[#17201c]">{formatDate(operator.createdAt)}</dd></div>
                      <div className="flex items-center justify-between gap-3"><dt className="text-[#68716d]">Reminders sent</dt><dd className="font-semibold text-[#17201c]">{operator.onboardingReminderCount ?? 0}</dd></div>
                    </dl>
                  </div>
                  {applicationProgress && !applicationProgress.submitted && (
                    <div className="flex items-start gap-2 rounded-xl border border-[#edf1ef] bg-[#f9fbfa] p-4 text-xs text-[#68716d]">
                      <FileText className="mt-0.5 size-4 shrink-0 text-[#9aa39e]" />
                      Not submitted yet. Review opens once they finish every step.
                    </div>
                  )}
                </div>
              </div>
            )}
            {operator.partnerType === "exchange-agent" ? (
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                <div className="rounded-xl border border-[#dbe2de] bg-white p-4">
                  <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-[0.1em] text-[#78817d]">
                    <span>Total FX Leads</span>
                    <BriefcaseBusiness className="size-4 text-[#07845f]" />
                  </div>
                  <p className="mt-4 text-3xl font-bold text-[#17201c]">{fxLeads.totalLeads}</p>
                  <p className="mt-1 text-xs text-[#7b8580]">Traveler inquiries</p>
                </div>
                <div className="rounded-xl border border-[#dbe2de] bg-white p-4">
                  <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-[0.1em] text-[#78817d]">
                    <span>Phone Calls</span>
                    <Phone className="size-4 text-[#0d7d5f]" />
                  </div>
                  <p className="mt-4 text-3xl font-bold text-[#17201c]">{fxLeads.calls}</p>
                  <p className="mt-1 text-xs text-[#7b8580]">Direct call clicks</p>
                </div>
                <div className="rounded-xl border border-[#dbe2de] bg-white p-4">
                  <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-[0.1em] text-[#78817d]">
                    <span>WhatsApp Inquiries</span>
                    <CircleDollarSign className="size-4 text-[#07845f]" />
                  </div>
                  <p className="mt-4 text-3xl font-bold text-[#17201c]">{fxLeads.whatsappClicks}</p>
                  <p className="mt-1 text-xs text-[#7b8580]">Rate & BTA chats</p>
                </div>
                <div className="rounded-xl border border-[#dbe2de] bg-white p-4">
                  <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-[0.1em] text-[#78817d]">
                    <span>Map Directions</span>
                    <MapPin className="size-4 text-[#0c6b50]" />
                  </div>
                  <p className="mt-4 text-3xl font-bold text-[#17201c]">{fxLeads.directions}</p>
                  <p className="mt-1 text-xs text-[#7b8580]">Branch navigation</p>
                </div>
              </div>
            ) : (
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                <div className="rounded-xl border border-[#dbe2de] bg-white p-4">
                  <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-[0.1em] text-[#78817d]">
                    <span>Packages</span>
                    <BriefcaseBusiness className="size-4 text-[#07845f]" />
                  </div>
                  <p className="mt-4 text-3xl font-bold text-[#17201c]">{summary.packages}</p>
                  <p className="mt-1 text-xs text-[#7b8580]">Live board</p>
                </div>
                <div className="rounded-xl border border-[#dbe2de] bg-white p-4">
                  <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-[0.1em] text-[#78817d]">
                    <span>Bookings</span>
                    <Wallet className="size-4 text-[#0d7d5f]" />
                  </div>
                  <p className="mt-4 text-3xl font-bold text-[#17201c]">{summary.bookings}</p>
                  <p className="mt-1 text-xs text-[#7b8580]">Total</p>
                </div>
                <div className="rounded-xl border border-[#dbe2de] bg-white p-4">
                  <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-[0.1em] text-[#78817d]">
                    <span>Revenue</span>
                    <CircleDollarSign className="size-4 text-[#07845f]" />
                  </div>
                  <p className="mt-4 text-2xl font-bold text-[#17201c]">{formatCurrency(summary.revenue)}</p>
                  <p className="mt-1 text-xs text-[#7b8580]">Gross</p>
                </div>
                <div className="rounded-xl border border-[#dbe2de] bg-white p-4">
                  <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-[0.1em] text-[#78817d]">
                    <span>Trust</span>
                    <ShieldCheck className="size-4 text-[#0c6b50]" />
                  </div>
                  <p className="mt-4 text-3xl font-bold text-[#17201c]">{operator.trustScore ?? "—"}</p>
                  <p className="mt-1 text-xs text-[#7b8580]">Score</p>
                </div>
              </div>
            )}

            {operator.partnerType === "exchange-agent" && (
              <div className="rounded-2xl border border-[#dbe2de] bg-white p-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="font-brand text-xl font-bold text-[#17201c]">Travel FX Directory Profile</h3>
                    <p className="mt-1 text-sm text-[#68716d]">CBN Bureau De Change verification, currency availability, and airport corridor placement.</p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className={`rounded-full px-3 py-1 text-xs font-bold ${operator.cbn_license_verified ? "bg-[#eaf9f3] text-[#0c6b50]" : "bg-[#fff6dc] text-[#8a6500]"}`}>
                      {operator.cbn_license_verified ? "CBN Licence Verified" : "CBN Unverified"}
                    </span>
                    {operator.is_premium_partner && (
                      <span className="rounded-full border border-[#f1e0a9] bg-[#fff9c4] px-3 py-1 text-xs font-bold text-[#8a6500]">
                        ★ Premium Partner
                      </span>
                    )}
                  </div>
                </div>

                <div className="mt-5 grid gap-4 md:grid-cols-3">
                  <div className="rounded-xl border border-[#edf1ef] bg-[#f9fbfa] p-4">
                    <div className="text-[11px] font-bold uppercase tracking-[0.08em] text-[#78817d]">CBN BDC Licence</div>
                    <div className="mt-2 text-sm font-bold text-[#17201c]">{operator.bdcLicense || "Not provided"}</div>
                  </div>
                  <div className="rounded-xl border border-[#edf1ef] bg-[#f9fbfa] p-4">
                    <div className="text-[11px] font-bold uppercase tracking-[0.08em] text-[#78817d]">Airport Proximity</div>
                    <div className="mt-2 text-sm font-bold text-[#17201c]">{operator.airport_proximity || "Not configured"}</div>
                  </div>
                  <div className="rounded-xl border border-[#edf1ef] bg-[#f9fbfa] p-4">
                    <div className="text-[11px] font-bold uppercase tracking-[0.08em] text-[#78817d]">Stock Status</div>
                    <div className="mt-2 text-sm font-bold text-[#0c6b50]">{operator.stock_status || "In Stock"}</div>
                  </div>
                  <div className="rounded-xl border border-[#edf1ef] bg-[#f9fbfa] p-4">
                    <div className="text-[11px] font-bold uppercase tracking-[0.08em] text-[#78817d]">Supported Currencies</div>
                    <div className="mt-2 text-sm font-bold text-[#17201c]">
                      {Array.isArray(operator.supported_currencies)
                        ? operator.supported_currencies.join(", ")
                        : operator.supported_currencies || "USD, SAR"}
                    </div>
                  </div>
                  <div className="rounded-xl border border-[#edf1ef] bg-[#f9fbfa] p-4">
                    <div className="text-[11px] font-bold uppercase tracking-[0.08em] text-[#78817d]">Location Tier</div>
                    <div className="mt-2 text-sm font-bold text-[#17201c]">Tier {operator.location_tier || "A"}</div>
                  </div>
                  <div className="rounded-xl border border-[#edf1ef] bg-[#f9fbfa] p-4">
                    <div className="text-[11px] font-bold uppercase tracking-[0.08em] text-[#78817d]">State / Corridor</div>
                    <div className="mt-2 text-sm font-bold text-[#17201c]">{operator.state || operator.location || "Nigeria"}</div>
                  </div>
                </div>
              </div>
            )}

            <div className="rounded-2xl border border-[#dbe2de] bg-white p-5">
              <h3 className="font-brand text-xl font-bold text-[#17201c]">Operator essentials</h3>
              <div className="mt-5 grid gap-4 md:grid-cols-2">
                <div className="rounded-xl border border-[#edf1ef] bg-[#f9fbfa] p-4">
                  <div className="text-[11px] font-bold uppercase tracking-[0.08em] text-[#78817d]">Address</div>
                  <div className="mt-2 text-sm font-bold text-[#17201c]">{operator.address || "Not provided"}</div>
                </div>
                <div className="rounded-xl border border-[#edf1ef] bg-[#f9fbfa] p-4">
                  <div className="text-[11px] font-bold uppercase tracking-[0.08em] text-[#78817d]">Partner type</div>
                  <div className="mt-2 text-sm font-bold text-[#17201c]">{partnerLabel}</div>
                </div>
                <div className="rounded-xl border border-[#edf1ef] bg-[#f9fbfa] p-4">
                  <div className="text-[11px] font-bold uppercase tracking-[0.08em] text-[#78817d]">Verification</div>
                  <div className="mt-2"><VerificationPill status={verificationStatus} /></div>
                </div>
                <div className="rounded-xl border border-[#edf1ef] bg-[#f9fbfa] p-4">
                  <div className="text-[11px] font-bold uppercase tracking-[0.08em] text-[#78817d]">Tier</div>
                  <div className="mt-2 text-sm font-bold text-[#17201c]">{operator.tier || "Standard"}</div>
                </div>
              </div>
              {operator.description && (
                <div className="mt-5 rounded-xl border border-[#edf1ef] bg-[#f9fbfa] p-4 text-sm leading-6 text-[#4d5d59]">{operator.description}</div>
              )}
            </div>

            <section className="rounded-2xl border border-[#dbe2de] bg-white p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h3 className="font-brand text-xl font-bold text-[#17201c]">Account controls</h3>
                  <p className="mt-1 text-sm text-[#68716d]">Manage account access and customer-facing service tier.</p>
                </div>
                {accountActionLoading && <Loader2 className="size-5 animate-spin text-[#07845f]" />}
              </div>

              {accountActionError && <div className="mt-4 rounded-lg border border-[#f4d0ca] bg-[#fff0ee] px-4 py-3 text-sm text-[#a43229]">{accountActionError}</div>}

              <div className="mt-5 grid gap-4 md:grid-cols-3">
                <label className="rounded-xl border border-[#edf1ef] bg-[#f9fbfa] p-4">
                  <span className="text-[11px] font-bold uppercase tracking-[0.08em] text-[#78817d]">Service tier</span>
                  <select value={operator.tier || "BRONZE"} disabled={accountActionLoading} onChange={(event) => void updateTier(event.target.value)} className="mt-3 h-10 w-full rounded-lg border border-[#cbd5d0] bg-white px-3 text-sm font-bold text-[#17201c] outline-none focus:border-[#0d7d5f] disabled:opacity-60">
                    <option value="BRONZE">Bronze</option>
                    <option value="SILVER">Silver</option>
                    <option value="GOLD">Gold</option>
                    <option value="PLATINUM">Platinum</option>
                  </select>
                  <span className="mt-2 block text-xs leading-5 text-[#68716d]">Affects eligibility and public operator ordering.</span>
                </label>

                <div className="rounded-xl border border-[#edf1ef] bg-[#f9fbfa] p-4">
                  <div className="text-[11px] font-bold uppercase tracking-[0.08em] text-[#78817d]">Account access</div>
                  <div className="mt-3 flex items-center justify-between gap-3">
                    <span className={`rounded-full px-2.5 py-1 text-xs font-bold ${operator.closedAt ? "bg-[#fff0ee] text-[#a43229]" : operator.isActive ? "bg-[#eaf9f3] text-[#0c6b50]" : "bg-[#fff6dc] text-[#8a6500]"}`}>{operator.closedAt ? "Closed" : operator.isActive ? "Active" : "Suspended"}</span>
                    <button type="button" disabled={accountActionLoading || Boolean(operator.closedAt)} onClick={() => void toggleAccountStatus()} className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-bold disabled:opacity-60 ${operator.isActive ? "bg-[#fff0ee] text-[#a43229] hover:bg-[#ffe1dc]" : "bg-[#eaf9f3] text-[#0c6b50] hover:bg-[#d7f3e6]"}`}>
                      <Power className="size-3.5" /> {operator.closedAt ? "Permanently closed" : operator.isActive ? "Suspend" : "Reactivate"}
                    </button>
                  </div>
                  <span className="mt-3 block text-xs leading-5 text-[#68716d]">{operator.closedAt ? `Closed ${formatDate(operator.closedAt)}. This cannot be reactivated.` : "Suspension blocks operator account access and operational changes."}</span>
                </div>

                <div className="rounded-xl border border-[#edf1ef] bg-[#f9fbfa] p-4">
                  <div className="text-[11px] font-bold uppercase tracking-[0.08em] text-[#78817d]">Trust score</div>
                  <div className="mt-2 text-2xl font-bold text-[#17201c]">{operator.trustScore ?? "—"}</div>
                  <span className="mt-2 block text-xs leading-5 text-[#68716d]">Automatic score from bookings, confirmations, and cancellations. It is not manually editable.</span>
                </div>
              </div>
            </section>
          </section>
        </div>
      )}

      {activeTab === "application" && (
        <section className="rounded-2xl border border-[#dbe2de] bg-white p-6">
          {submissionSummary?.available ? (
            <>
              <h3 className="font-brand text-xl font-bold text-[#17201c]">Application</h3>
              <p className="mt-2 text-sm text-[#68716d]">
                Submitted {formatDate(submissionSummary.submittedAt || undefined)}.
                {submissionSummary.approvedAt && ` Approved ${formatDate(submissionSummary.approvedAt)}.`}
                {Boolean(submissionSummary.resubmissionCount) && ` ${submissionSummary.resubmissionCount} round${submissionSummary.resubmissionCount === 1 ? "" : "s"} of changes.`}
              </p>
              <div className="mt-6 overflow-x-auto">
                <table className="min-w-[760px] w-full text-left text-sm">
                  <thead className="text-[10px] uppercase tracking-[0.1em] text-[#78817d]">
                    <tr>
                      <th className="py-2 pr-4 font-bold">Section</th>
                      <th className="py-2 pr-4 font-bold">Submitted details</th>
                      <th className="py-2 pr-4 font-bold">Review</th>
                      <th className="py-2 pr-4 font-bold">Reviewed by</th>
                      <th className="py-2 pr-4 font-bold" />
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#edf1ef]">
                    {SUBMISSION_SECTION_ORDER.map((key) => {
                      const review = sectionReviews.find((section) => section.sectionKey === key)
                      const details = submissionSummary.sections?.[key]
                      return (
                        <tr key={key}>
                          <td className="py-4 pr-4 align-top font-bold text-[#17201c]">{SUBMISSION_SECTION_LABELS[key]}</td>
                          <td className="py-4 pr-4 align-top text-[#36413d]">{details || "—"}</td>
                          <td className="py-4 pr-4 align-top">
                            {review?.status === "approved" ? (
                              <span className="rounded-full bg-[#eaf9f3] px-2.5 py-1 text-[11px] font-bold text-[#0c6b50]">Approved</span>
                            ) : review?.status === "needs_changes" ? (
                              <span className="rounded-full bg-[#fff0ee] px-2.5 py-1 text-[11px] font-bold text-[#a43229]">Needs changes</span>
                            ) : (
                              <span className="rounded-full bg-[#fff6dc] px-2.5 py-1 text-[11px] font-bold text-[#8a6500]">Pending</span>
                            )}
                          </td>
                          <td className="py-4 pr-4 align-top text-xs text-[#68716d]">
                            {review?.reviewedBy ? <>{review.reviewedBy}{review.reviewedAt ? <>, {formatDate(review.reviewedAt)}</> : null}</> : "—"}
                          </td>
                          <td className="py-4 pr-4 align-top text-right">
                            <Link href={`/dashboard/operators/onboarding/${operatorId}`} className="text-xs font-bold text-[#0d7d5f] hover:underline">View</Link>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            </>
          ) : (
            <>
              <div className="flex items-center justify-between gap-3">
                <h3 className="font-brand text-xl font-bold text-[#17201c]">Application progress</h3>
                {combinedSteps.length > 0 && (
                  <span className="rounded-full bg-[#eaf9f3] px-2.5 py-1 text-[11px] font-bold uppercase tracking-[0.08em] text-[#0d7d5f]">{completedStepsCount} of {combinedSteps.length} steps</span>
                )}
              </div>
              {applicationProgress?.available === false && (
                <p className="mt-2 text-sm text-[#68716d]">{applicationProgress.reason}</p>
              )}
              {combinedSteps.length === 0 ? (
                <p className="mt-5 text-sm text-[#68716d]">Loading progress…</p>
              ) : (
                <div className="mt-6 max-w-2xl">
                  {combinedSteps.map((step) => (
                    <div key={step.key} className="flex items-center justify-between gap-3 border-b border-[#edf1ef] py-3.5 first:pt-0 last:border-0 last:pb-0">
                      <div className="flex items-center gap-3">
                        {step.complete ? <CheckCircle2 className="size-5 shrink-0 text-[#0c6b50]" /> : <Circle className="size-5 shrink-0 text-[#cbd5d0]" />}
                        <span className={`text-sm font-bold ${step.complete ? "text-[#17201c]" : "text-[#9aa39e]"}`}>{step.label}</span>
                      </div>
                      <span className="shrink-0 text-xs font-semibold text-[#9aa39e]">{step.completedAt ? formatDate(step.completedAt) : "Not started"}</span>
                    </div>
                  ))}
                </div>
              )}
              {applicationProgress && !applicationProgress.submitted && applicationProgress.available !== false && (
                <div className="mt-6 flex max-w-2xl items-start gap-2 rounded-xl border border-[#edf1ef] bg-[#f9fbfa] p-4 text-sm text-[#68716d]">
                  <FileText className="mt-0.5 size-4 shrink-0 text-[#9aa39e]" />
                  Not submitted yet. Review opens once they finish every step.
                </div>
              )}
              {applicationProgress?.submitted && (
                <div className="mt-6 flex max-w-2xl items-start gap-2 rounded-xl border border-[#cfeee0] bg-[#eaf9f3] p-4 text-sm text-[#0c6b50]">
                  <CheckCircle2 className="mt-0.5 size-4 shrink-0" />
                  Application submitted. Review it from the Compliance tab or the onboarding queue.
                </div>
              )}
            </>
          )}
        </section>
      )}

      {activeTab === "compliance" && (
        <section className="rounded-2xl border border-[#dbe2de] bg-white p-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h3 className="font-brand text-xl font-bold text-[#17201c]">Compliance</h3>
              <p className="mt-1 text-sm text-[#68716d]">Partner business verification (CAC, licences, settlement account). Separate from the traveler identity (BVN/NIN) queue in the top navigation.</p>
            </div>
            {verificationStatus === "under_review" && (
              <Link
                href={`/dashboard/operators/onboarding/${operatorId}`}
                className="inline-flex items-center justify-center rounded-lg bg-[#07845f] px-4 py-2.5 text-sm font-bold text-white hover:bg-[#056b4d]"
              >
                Review section-by-section
              </Link>
            )}
          </div>

          {complianceSummary && (
            <div className={`mt-6 flex items-start gap-3 rounded-xl p-4 text-sm ${
              complianceSummary.overallStatus === "compliant" ? "border border-[#cfeee0] bg-[#eaf9f3] text-[#0c6b50]"
              : complianceSummary.overallStatus === "action_needed" ? "border border-[#f1d2cd] bg-[#fff7f5] text-[#8f3028]"
              : "border border-[#edf1ef] bg-[#f9fbfa] text-[#68716d]"
            }`}>
              {complianceSummary.overallStatus === "compliant" ? <CheckCircle2 className="mt-0.5 size-5 shrink-0" /> : <ShieldAlert className="mt-0.5 size-5 shrink-0" />}
              <div>
                <p className="font-bold">
                  {complianceSummary.overallStatus === "compliant" ? "Compliant" : complianceSummary.overallStatus === "action_needed" ? "Action needed" : "Review pending"}
                </p>
                <p className="mt-0.5">
                  {complianceSummary.overallStatus === "compliant"
                    ? "All checks passed."
                    : complianceSummary.pendingChanges > 0
                      ? `${complianceSummary.pendingChanges} section${complianceSummary.pendingChanges === 1 ? "" : "s"} flagged for changes.`
                      : complianceSummary.duplicateFlags > 0
                        ? `${complianceSummary.duplicateFlags} possible duplicate match${complianceSummary.duplicateFlags === 1 ? "" : "es"} found.`
                        : "Not every check has been reviewed yet."}
                  {complianceSummary.licenceDaysLeft !== null && (
                    complianceSummary.licenceDaysLeft < 0
                      ? ` Licence expired ${Math.abs(complianceSummary.licenceDaysLeft)} day${Math.abs(complianceSummary.licenceDaysLeft) === 1 ? "" : "s"} ago.`
                      : ` Next licence expiry in ${complianceSummary.licenceDaysLeft} day${complianceSummary.licenceDaysLeft === 1 ? "" : "s"}.`
                  )}
                </p>
              </div>
            </div>
          )}

          <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_280px]">
            <div className="overflow-hidden rounded-xl border border-[#edf1ef]">
              <table className="min-w-[640px] w-full text-left text-sm">
                <thead className="bg-[#f7f9f8] text-[10px] uppercase tracking-[0.1em] text-[#78817d]">
                  <tr>
                    <th className="px-4 py-3 font-bold">Check</th>
                    <th className="px-4 py-3 font-bold">Detail</th>
                    <th className="px-4 py-3 font-bold">Status</th>
                    <th className="px-4 py-3 font-bold">Checked</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#edf1ef]">
                  {!complianceSummary || complianceSummary.checks.length === 0 ? (
                    <tr><td colSpan={4} className="px-4 py-8 text-center text-sm text-[#7b8580]">Nothing on file to check yet.</td></tr>
                  ) : (
                    complianceSummary.checks.map((check) => (
                      <tr key={check.key}>
                        <td className="px-4 py-4 align-top font-bold text-[#17201c]">{check.label}</td>
                        <td className="px-4 py-4 align-top text-[#36413d]">{check.detail}</td>
                        <td className="px-4 py-4 align-top">
                          {check.status === "approved" ? (
                            <span className="rounded-full bg-[#eaf9f3] px-2.5 py-1 text-[11px] font-bold text-[#0c6b50]">Verified</span>
                          ) : check.status === "needs_changes" ? (
                            <span className="rounded-full bg-[#fff0ee] px-2.5 py-1 text-[11px] font-bold text-[#a43229]">Needs changes</span>
                          ) : check.status === "pending" ? (
                            <span className="rounded-full bg-[#fff6dc] px-2.5 py-1 text-[11px] font-bold text-[#8a6500]">Pending</span>
                          ) : (
                            <span className="rounded-full bg-[#edf3f0] px-2.5 py-1 text-[11px] font-bold text-[#68716d]">Not reviewed</span>
                          )}
                        </td>
                        <td className="px-4 py-4 align-top text-xs text-[#68716d]">{check.checkedAt ? formatDate(check.checkedAt) : "—"}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            <div className="space-y-4">
              <div className="rounded-xl border border-[#edf1ef] bg-[#f9fbfa] p-4">
                <h4 className="text-sm font-bold text-[#17201c]">Monitoring</h4>
                <div className="mt-3 space-y-2.5 text-sm">
                  <div className="flex items-center justify-between gap-2"><span className="text-[#68716d]">Expiry reminders</span><span className="font-bold text-[#17201c]">{complianceSummary?.reminders.count ? `${complianceSummary.reminders.count} sent` : "None sent"}</span></div>
                  <div className="flex items-center justify-between gap-2"><span className="text-[#68716d]">Pending changes</span><span className="font-bold text-[#17201c]">{complianceSummary?.pendingChanges || "None"}</span></div>
                  <div className="flex items-center justify-between gap-2"><span className="text-[#68716d]">Duplicate flags</span><span className={`font-bold ${complianceSummary?.duplicateFlags ? "text-[#a43229]" : "text-[#17201c]"}`}>{complianceSummary?.duplicateFlags || "None"}</span></div>
                </div>
              </div>
              <div className="rounded-xl border border-[#edf1ef] bg-[#f9fbfa] p-4">
                <h4 className="text-sm font-bold text-[#17201c]">Account control</h4>
                <p className="mt-1 text-xs leading-5 text-[#68716d]">Suspending pauses packages and withdrawals.</p>
                <button type="button" disabled={accountActionLoading || Boolean(operator.closedAt)} onClick={() => void toggleAccountStatus()} className={`mt-3 inline-flex w-full items-center justify-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-bold disabled:opacity-60 ${operator.isActive ? "border-[#f4d0ca] bg-white text-[#a43229] hover:bg-[#fff0ee]" : "border-[#07845f] bg-white text-[#0c6b50] hover:bg-[#eaf9f3]"}`}>
                  <Power className="size-3.5" /> {operator.closedAt ? "Permanently closed" : operator.isActive ? "Suspend partner" : "Reactivate partner"}
                </button>
              </div>
              {(operator.partnerType === "exchange-agent" || operator.capacity) && (
                <div className="rounded-xl border border-[#edf1ef] bg-[#f9fbfa] p-4">
                  <h4 className="text-sm font-bold text-[#17201c]">Additional details</h4>
                  <div className="mt-3 space-y-2.5 text-sm">
                    {operator.partnerType === "exchange-agent" && (
                      <div className="flex items-center justify-between gap-2"><span className="text-[#68716d]">CBN directory</span><span className="font-bold text-[#17201c]">{operator.cbn_license_verified ? "Listed" : "Unlisted"}</span></div>
                    )}
                    {operator.capacity && (
                      <div className="flex items-center justify-between gap-2"><span className="text-[#68716d]">Capacity</span><span className="font-bold text-[#17201c]">{operator.capacity}</span></div>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>

          {operator.verificationStatus === "under_review" && operator.id && (
            <section className="rounded-2xl border border-[#07845f]/30 bg-[#f6fbf9] p-6">
              <span className="inline-flex rounded-full bg-[#fff6dc] px-2.5 py-1 text-[11px] font-bold uppercase tracking-[0.08em] text-[#8a6500]">Action required</span>
              <h4 className="mt-2 font-brand text-xl font-bold text-[#17201c]">Owner onboarding review</h4>
              <p className="mt-2 max-w-2xl text-sm leading-6 text-[#68716d]">
                Review each of the five sections and tick every verification item. The application can only be approved once all five are approved.
              </p>
              <Link href={`/dashboard/operators/onboarding/${operator.id}`} className="mt-4 inline-flex rounded-lg bg-[#07845f] px-4 py-2.5 text-sm font-bold text-white hover:bg-[#056b4d]">
                Open review
              </Link>
            </section>
          )}

          <div className="mt-8 rounded-2xl border border-[#edf1ef] bg-[#fafcfa] p-5">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h4 className="font-brand text-lg font-bold text-[#17201c]">Legacy partner documents</h4>
                <p className="mt-1 text-xs text-[#68716d]">Old-style document uploads (separate from the onboarding application review above). Most operators onboarded through the newer flow will not have any.</p>
              </div>
              <span className="rounded-full bg-[#eaf9f3] px-2.5 py-1 text-[11px] font-bold uppercase tracking-[0.08em] text-[#0d7d5f]">{submittedDocuments.length} files</span>
            </div>

            {submittedDocuments.length === 0 && !showLegacyDocuments ? (
              <button
                type="button"
                onClick={() => setShowLegacyDocuments(true)}
                className="mt-4 text-xs font-bold text-[#0d7d5f] hover:underline"
              >
                No legacy documents on file — show the empty checklist anyway
              </button>
            ) : (
              <div className="mt-5 grid gap-3 md:grid-cols-2">
                {requiredDocuments.map((doc) => {
                  const submitted = documentMap.get(doc.key)
                  const status = submitted?.status || "not_uploaded"
                  const label = submitted?.filename || doc.label
                  const href = submitted?.url

                  return (
                    <div key={doc.key} className="rounded-xl border border-[#e5ebe8] bg-white p-4">
                      <div className="flex items-center justify-between gap-3">
                        <div className="text-sm font-bold text-[#17201c]">{doc.label}</div>
                        <span className={`rounded-full px-2 py-1 text-[10px] font-bold uppercase tracking-[0.08em] ${status === "approved" ? "bg-[#eaf9f3] text-[#0c6b50]" : status === "rejected" ? "bg-[#fff0ee] text-[#b2382f]" : "bg-[#fff6dc] text-[#8a6500]"}`}>
                          {status === "approved" ? "Verified" : status === "rejected" ? "Rejected" : status === "pending" ? "Pending" : "Not uploaded"}
                        </span>
                      </div>
                      <div className="mt-3">
                        <DocumentPreview src={href} filename={label} label={null} />
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        </section>
      )}

      {activeTab === "packages" && (
        <section className="rounded-2xl border border-[#dbe2de] bg-white p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h3 className="font-brand text-xl font-bold text-[#17201c]">Packages</h3>
            <Link href={`/dashboard/packages/import?operatorId=${operatorId}`} className="inline-flex items-center gap-2 rounded-lg border border-[#cbd5d0] bg-white px-4 py-2 text-sm font-bold text-[#32443d] hover:bg-[#edf3f0]"><Sparkles className="size-4" /> Import packages with AI</Link>
          </div>
          <div className="mt-6 overflow-hidden rounded-xl border border-[#edf1ef]">
            <table className="min-w-[720px] w-full text-left text-sm">
              <thead className="bg-[#f7f9f8] text-[10px] uppercase tracking-[0.12em] text-[#7b8580]">
                <tr>
                  <th className="px-4 py-3 font-bold">Title</th>
                  <th className="px-4 py-3 font-bold">Type</th>
                  <th className="px-4 py-3 font-bold">Price</th>
                  <th className="px-4 py-3 font-bold">Departure</th>
                  <th className="px-4 py-3 font-bold">Return</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#edf1ef]">
                {(!operator.packages || operator.packages.length === 0) ? (
                  <tr><td colSpan={5} className="px-4 py-10 text-center text-sm text-[#7b8580]">No packages yet.</td></tr>
                ) : (
                  operator.packages.map((pkg) => (
                    <tr key={String(pkg.id ?? pkg.title ?? Math.random())}>
                      <td className="px-4 py-3 font-bold text-[#17201c]">{pkg.title || "Package"}</td>
                      <td className="px-4 py-3 text-[#49615b]">{pkg.type || "Custom"}</td>
                      <td className="px-4 py-3 font-bold text-[#17201c]">{formatCurrency(pkg.price)}</td>
                      <td className="px-4 py-3 text-[#49615b]">{formatDate(pkg.departureDate)}</td>
                      <td className="px-4 py-3 text-[#49615b]">{formatDate(pkg.returnDate)}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {activeTab === "owner" && (
        <section className="rounded-2xl border border-[#dbe2de] bg-white p-6">
          <h3 className="font-brand text-xl font-bold text-[#17201c]">Business owner</h3>
          {!operator.businessOwner ? (
            <div className="mt-6 rounded-xl border border-dashed border-[#d9dfdc] bg-[#f9fbfa] p-8 text-center text-sm text-[#7b8580]">No owner linked.</div>
          ) : (
            <div className="mt-6 grid gap-4 md:grid-cols-2">
              <div className="rounded-xl border border-[#edf1ef] bg-[#f9fbfa] p-4"><div className="text-[11px] font-bold uppercase tracking-[0.08em] text-[#78817d]">Full name</div><div className="mt-2 text-sm font-bold text-[#17201c]">{ownerName}</div></div>
              <div className="rounded-xl border border-[#edf1ef] bg-[#f9fbfa] p-4"><div className="text-[11px] font-bold uppercase tracking-[0.08em] text-[#78817d]">Phone</div><div className="mt-2 text-sm font-bold text-[#17201c]">{operator.businessOwner.phone || "Not provided"}</div></div>
              <div className="rounded-xl border border-[#edf1ef] bg-[#f9fbfa] p-4"><div className="text-[11px] font-bold uppercase tracking-[0.08em] text-[#78817d]">NIN</div><div className="mt-2 text-sm font-bold text-[#17201c]">{operator.businessOwner.nin || "Not provided"}</div></div>
              {operator.businessOwner.idUrl && (
                <div className="rounded-xl border border-[#edf1ef] bg-[#f9fbfa] p-4"><div className="text-[11px] font-bold uppercase tracking-[0.08em] text-[#78817d]">ID document</div><a className="mt-2 inline-flex text-sm font-bold text-[#0d7d5f] underline" href={operator.businessOwner.idUrl} target="_blank" rel="noreferrer">View document</a></div>
              )}
            </div>
          )}
        </section>
      )}

      {activeTab === "payout" && (
        <div className="space-y-6">
          <OperatorPaymentReadiness operatorId={String(operatorId)} />
          <OperatorPayoutAccount operatorId={String(operatorId)} />
        </div>
      )}

      {activeTab === "history" && <OperatorChangeHistory operatorId={String(operatorId)} />}
      {activeTab === "categories" && <OperatorPackageCategories operatorId={String(operatorId)} />}

      {activeTab === "team" && (
        <OperatorTeamPanel operatorId={String(operatorId)} companyName={operator.companyName || ""} />
      )}

      {activeTab === "media" && (
        <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_360px]">
          <section className="rounded-2xl border border-[#dbe2de] bg-white p-6">
            <div className="flex items-center justify-between gap-4">
              <div>
                <h3 className="font-brand text-xl font-bold text-[#17201c]">Video showcase</h3>
                <p className="mt-1 text-sm text-[#68716d]">Marketing videos proving past operations (TikTok/Instagram/YouTube) — not a bookings or trip history log.</p>
              </div>
              <span className="rounded-full bg-[#edf3f0] px-2.5 py-1 text-[11px] font-bold uppercase tracking-[0.08em] text-[#49615b]">{media.length} links</span>
            </div>

            {mediaError && (
              <div className="mt-5 rounded-lg border border-[#f4d0ca] bg-[#fff0ee] px-4 py-3 text-sm text-[#a43229]">{mediaError}</div>
            )}

            {mediaLoading ? (
              <div className="flex min-h-48 items-center justify-center gap-3 text-sm text-[#7b8580]">
                <Loader2 className="size-4 animate-spin text-[#07845f]" /> Loading video links…
              </div>
            ) : media.length === 0 ? (
              <div className="mt-6 rounded-xl border border-dashed border-[#d9dfdc] bg-[#f9fbfa] p-10 text-center text-sm text-[#7b8580]">No video links yet.</div>
            ) : (
              <div className="mt-6 space-y-3">
                {media.map((item) => {
                  const packageTitle = operator.packages?.find((pkg) => String(pkg.id) === String(item.packageId))?.title
                  return (
                    <article key={item.id} className="flex flex-col gap-4 rounded-xl border border-[#e2e9e5] bg-[#fbfcfb] p-4 sm:flex-row sm:items-center sm:justify-between">
                      <div className="min-w-0 flex items-start gap-3">
                        <div className="grid size-10 shrink-0 place-items-center rounded-lg bg-[#eaf9f3] text-[#0c6b50]"><Video className="size-4" /></div>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-sm font-bold capitalize text-[#17201c]">{item.platform}</span>
                            <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-[0.08em] ${item.isActive ? "bg-[#eaf9f3] text-[#0c6b50]" : "bg-[#f0f2f1] text-[#68716d]"}`}>
                              {item.isActive ? <Eye className="size-3" /> : <EyeOff className="size-3" />}{item.isActive ? "Live" : "Hidden"}
                            </span>
                          </div>
                          <p className="mt-1 truncate text-sm text-[#49615b]">{item.caption || "No caption"}</p>
                          <p className="mt-1 text-xs text-[#7b8580]">{packageTitle ? `Package: ${packageTitle}` : "All operator packages"}</p>
                        </div>
                      </div>
                      <div className="flex shrink-0 items-center gap-1">
                        <a href={item.videoUrl} target="_blank" rel="noreferrer" title="Open video" className="inline-flex size-8 items-center justify-center rounded-full text-[#49615b] hover:bg-[#e8efeb] hover:text-[#0d7d5f]"><ExternalLink className="size-4" /></a>
                        <button type="button" onClick={() => editMedia(item)} title="Edit video link" className="inline-flex size-8 items-center justify-center rounded-full text-[#49615b] hover:bg-[#e8efeb] hover:text-[#0d7d5f]"><Pencil className="size-4" /></button>
                        <button type="button" onClick={() => void deleteMedia(item.id)} title="Remove video link" className="inline-flex size-8 items-center justify-center rounded-full text-[#a43229] hover:bg-[#fff0ee]"><Trash2 className="size-4" /></button>
                      </div>
                    </article>
                  )
                })}
              </div>
            )}
          </section>

          <section className="h-fit rounded-2xl border border-[#dbe2de] bg-white p-6">
            <div className="flex items-center justify-between gap-3">
              <h3 className="font-brand text-lg font-bold text-[#17201c]">{editingMediaId ? "Edit video link" : "Add video link"}</h3>
              <button type="button" onClick={() => setShowMediaHelp(true)} className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-xs font-bold text-[#0d7d5f] hover:bg-[#eaf9f3]">
                <CircleHelp className="size-4" /> How it works
              </button>
            </div>
            <form className="mt-5 space-y-4" onSubmit={saveMedia}>
              <label className="block text-sm font-bold text-[#32443d]">
                Platform
                <select value={mediaDraft.platform} onChange={(event) => setMediaDraft((current) => ({ ...current, platform: event.target.value as OperatorMedia["platform"] }))} className="mt-1.5 h-10 w-full rounded-lg border border-[#cbd5d0] bg-white px-3 text-sm text-[#17201c] outline-none focus:border-[#0d7d5f]">
                  <option value="tiktok">TikTok</option>
                  <option value="instagram">Instagram</option>
                  <option value="youtube">YouTube</option>
                </select>
              </label>
              <label className="block text-sm font-bold text-[#32443d]">
                Video link
                <input type="url" required value={mediaDraft.videoUrl} onChange={(event) => updateVideoUrl(event.target.value)} placeholder="Paste a direct video link" className="mt-1.5 h-10 w-full rounded-lg border border-[#cbd5d0] bg-white px-3 text-sm text-[#17201c] outline-none placeholder:text-[#9aa39f] focus:border-[#0d7d5f]" />
                {mediaDraft.videoUrl && !detectMediaPlatform(mediaDraft.videoUrl) && <span className="mt-1.5 block text-xs font-normal text-[#a43229]">Use a direct TikTok, Instagram Reel, or YouTube video link.</span>}
                {mediaDraft.videoUrl && detectMediaPlatform(mediaDraft.videoUrl) && <span className="mt-1.5 block text-xs font-normal text-[#0c6b50]">Platform and draft caption filled from this link. Review before publishing.</span>}
              </label>
              <label className="block text-sm font-bold text-[#32443d]">
                Caption <span className="font-normal text-[#7b8580]">optional</span>
                <textarea value={mediaDraft.caption} maxLength={160} rows={3} onChange={(event) => setMediaDraft((current) => ({ ...current, caption: event.target.value }))} className="mt-1.5 w-full resize-y rounded-lg border border-[#cbd5d0] bg-white px-3 py-2 text-sm text-[#17201c] outline-none placeholder:text-[#9aa39f] focus:border-[#0d7d5f]" />
              </label>
              <label className="block text-sm font-bold text-[#32443d]">
                Package <span className="font-normal text-[#7b8580]">optional</span>
                <select value={mediaDraft.packageId} onChange={(event) => setMediaDraft((current) => ({ ...current, packageId: event.target.value }))} className="mt-1.5 h-10 w-full rounded-lg border border-[#cbd5d0] bg-white px-3 text-sm text-[#17201c] outline-none focus:border-[#0d7d5f]">
                  <option value="">All operator packages</option>
                  {operator.packages?.map((pkg) => <option key={String(pkg.id)} value={String(pkg.id)}>{pkg.title || `Package #${pkg.id}`}</option>)}
                </select>
              </label>
              <div className="grid grid-cols-[1fr_auto] items-end gap-4">
                <label className="block text-sm font-bold text-[#32443d]">
                  Display order
                  <input type="number" min="0" value={mediaDraft.sortOrder} onChange={(event) => setMediaDraft((current) => ({ ...current, sortOrder: event.target.value }))} className="mt-1.5 h-10 w-full rounded-lg border border-[#cbd5d0] bg-white px-3 text-sm text-[#17201c] outline-none focus:border-[#0d7d5f]" />
                </label>
                <label className="flex h-10 items-center gap-2 pb-0.5 text-sm font-bold text-[#32443d]">
                  <input type="checkbox" checked={mediaDraft.isActive} onChange={(event) => setMediaDraft((current) => ({ ...current, isActive: event.target.checked }))} className="size-4 accent-[#0d7d5f]" /> Live
                </label>
              </div>
              <div className="flex items-center justify-end gap-2 pt-2">
                {editingMediaId && <button type="button" onClick={resetMediaDraft} className="rounded-lg px-3 py-2 text-sm font-bold text-[#49615b] hover:bg-[#edf3f0]">Cancel</button>}
                <button type="submit" disabled={mediaSaving} className="inline-flex items-center gap-2 rounded-lg bg-[#0d7d5f] px-4 py-2 text-sm font-bold text-white hover:bg-[#0a694f] disabled:opacity-60">
                  {mediaSaving && <Loader2 className="size-4 animate-spin" />}{editingMediaId ? "Save changes" : "Add for review"}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}

      {activeTab === "reviews" && (
        <OperatorReviewsAdminPanel
          operatorId={operatorId}
          operatorName={companyName}
          packages={operator.packages || []}
        />
      )}

      {showMediaHelp && (
        <div role="dialog" aria-modal="true" aria-labelledby="media-help-title" className="fixed inset-0 z-50 flex items-center justify-center bg-[#17201c]/45 p-4">
          <section className="w-full max-w-lg rounded-xl bg-white p-6 shadow-xl">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#07845f]">Video showcase</p>
                <h2 id="media-help-title" className="mt-1 font-brand text-xl font-bold text-[#17201c]">Add a video link</h2>
              </div>
              <button type="button" onClick={() => setShowMediaHelp(false)} aria-label="Close help" className="inline-flex size-8 items-center justify-center rounded-full text-[#68716d] hover:bg-[#edf3f0] hover:text-[#17201c]"><X className="size-4" /></button>
            </div>

            <ol className="mt-5 space-y-3 text-sm leading-6 text-[#49615b]">
              <li><span className="mr-2 font-bold text-[#0d7d5f]">1.</span>Ask the operator for a past-operation video.</li>
              <li><span className="mr-2 font-bold text-[#0d7d5f]">2.</span>Open the specific Reel, TikTok post, or YouTube video.</li>
              <li><span className="mr-2 font-bold text-[#0d7d5f]">3.</span>Use that platform&apos;s Copy link or Share link action.</li>
              <li><span className="mr-2 font-bold text-[#0d7d5f]">4.</span>Paste the direct video link in this form and set it live.</li>
            </ol>

            <div className="mt-5 rounded-lg border border-[#dbe2de] bg-[#f9fbfa] p-4">
              <p className="text-xs font-bold uppercase tracking-[0.1em] text-[#68716d]">Valid examples</p>
              <code className="mt-3 block break-all text-xs text-[#17201c]">instagram.com/reel/...</code>
              <code className="mt-2 block break-all text-xs text-[#17201c]">tiktok.com/@operator/video/...</code>
              <code className="mt-2 block break-all text-xs text-[#17201c]">youtu.be/...</code>
            </div>

            <div className="mt-4 rounded-lg border border-[#f1e0a9] bg-[#fff6dc] p-4 text-sm leading-6 text-[#725300]">
              Do not save an operator&apos;s Instagram or TikTok profile link. Save the exact video post link. Confirm it plays in a private browser window before publishing.
            </div>
          </section>
        </div>
      )}
    </main>
  )
}
