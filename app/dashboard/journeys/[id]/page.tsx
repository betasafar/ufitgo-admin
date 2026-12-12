"use client"

import Link from "next/link"
import { useParams, useRouter } from "next/navigation"
import { useEffect, useMemo, useState } from "react"
import { OperatorReleasePanel } from "./operator-release-panel"
import { RiskScreeningReleasePanel } from "./risk-screening-release-panel"
import { HelpButton, TitleWithHelp, travelersHelp, visaHelp } from "./staff-help"
import { TravelerDetailsForm, detailsFromTraveler, emptyTravelerDetails, type TravelerDetails } from "./traveler-details-form"
import { AppSelect } from "@/components/ui/app-select"
import { ConciergeCallWidget } from "@/components/calls/concierge-call-widget"
import { CallHistoryAndCtaPanel } from "@/components/calls/call-history-and-cta-panel"
import noteTemplates from "@/data/booking-note-templates.json"
import {
  ArrowLeft,
  Banknote,
  Calendar,
  ClipboardCheck,
  IdCard,
  Loader2,
  Mail,
  MessageSquare,
  Package as PackageIcon,
  Pencil,
  Phone,
  Receipt,
  Save,
  Send,
  Stamp,
  Trash2,
  Upload,
  UserPlus,
  UserRound,
  X,
} from "lucide-react"

type BookingRecord = {
  id?: string | number
  userId?: string
  bookingRef?: string
  pilgrimName?: string
  pilgrimPhone?: string
  pilgrimEmail?: string
  numberOfPilgrims?: number
  packageName?: string
  operatorName?: string
  totalAmount?: number | string
  amountPaid?: number | string
  totalAmountPayable?: number | string
  totalPaid?: number | string
  totalOutstanding?: number | string
  paymentBreakdown?: { totalAmountPayable?: number; totalPaid?: number; totalOutstanding?: number }
  status?: string
  currentJourneyStage?: string
  stageEnteredAt?: string
  stageNotes?: string
  assignedConcierge?: string
  followUpCount?: number
  nextFollowUpAt?: string
  lastContactedAt?: string
  createdAt?: string
  departureDate?: string
  conciergeDocumentReview?: Record<string, { status?: string; notes?: string; url?: string; updatedAt?: string }>
  visaProgress?: {
    status?: string
    applicationNumber?: string
    passportNumberMasked?: string
    submittedAt?: string
    note?: string
    updatedAt?: string
    history?: Array<{ status: string; note?: string; updatedAt: string; updatedBy?: string }>
  }
}

type TravelerDocument = { id: string; type: string; viewUrl?: string; status?: string; reviewNote?: string | null; expiryDate?: string | null; documentNumber?: string | null }
type PassportDetails = { documentNumber: string; expiryDate: string }
type ChecklistStatus = "missing" | "pending_review" | "verified" | "needs_new_copy" | "expired" | "expires_too_soon" | "to_be_issued"
type DocumentChecklist = {
  ready: number
  total: number
  travelersNotAddedYet: number
  travelers: {
    travelerId: string
    fullName: string
    relationship?: string
    isAccountHolder: boolean
    items: { key: string; type: string; label: string; status: ChecklistStatus; note: string | null; documentId: string | null; expiryDate: string | null; fromVault?: boolean }[]
  }[]
}
type VisaProgressView = { status: string; note?: string; applicationNumber?: string; updatedAt?: string; history?: { status: string; note?: string; updatedAt: string; updatedBy?: string }[] }
type Traveler = {
  id: string
  fullName: string
  firstName?: string | null
  middleName?: string | null
  lastName?: string | null
  gender?: string | null
  dateOfBirth?: string | null
  nationality?: string | null
  relationship?: string
  nin?: string
  linkedUserId?: string
  bookingId?: number | null
  isMainApplicant?: boolean
  travelling?: boolean
  visaProgress?: VisaProgressView | null
}
type TravelersMeta = { accountHolderTravelling: boolean; expectedTravelers: number; travellingCount: number }

function operationalAction(stage: string | undefined, booking: BookingRecord) {
  const normalized = stage || "CHECKOUT_INITIATED"
  const outstanding = Number(booking.paymentBreakdown?.totalOutstanding ?? booking.totalOutstanding ?? Number(booking.totalAmountPayable ?? booking.totalAmount ?? 0) - Number(booking.totalPaid ?? booking.amountPaid ?? 0))
  const owner = booking.assignedConcierge || "You"
  if (normalized === "AWAITING_CONCIERGE" || normalized === "BOOKING_SECURED") return { owner, waitingFor: "Concierge contact", nextAction: "Contact the customer and start document collection." }
  if (["CONCIERGE_PROCESSING", "CONCIERGE_REVIEW", "DOCUMENTS_PENDING"].includes(normalized)) return { owner, waitingFor: "Customer documents or assistance outcome", nextAction: "Record the latest customer conversation and update the document checklist." }
  if (["DOCUMENTS_VERIFIED", "PAYMENT_PHASE", "PAYMENT_PENDING"].includes(normalized)) return { owner: outstanding > 0 ? "Customer" : "UfitGo Operations", waitingFor: outstanding > 0 ? "Outstanding package payment" : "Operator handoff", nextAction: outstanding > 0 ? "Monitor the payment stages and follow up when needed." : "Confirm the handoff and begin operator follow-up." }
  if (normalized === "FULFILLMENT_READY") return { owner: "UfitGo Operations", waitingFor: "Operator fulfilment update", nextAction: "Follow up with the operator and record visa or travel progress." }
  if (normalized === "COMPLETED") return { owner: "UfitGo Operations", waitingFor: "Nothing outstanding", nextAction: "Keep the completed booking record available for support." }
  return { owner: "UfitGo Operations", waitingFor: "Registration payment", nextAction: outstanding > 0 ? "Monitor registration payment." : "Move the booking into Concierge processing." }
}

const journeySteps = [
  { key: "REGISTRATION", label: "Registration", description: "Secure booking" },
  { key: "CONCIERGE", label: "Concierge & documents", description: "Collect information" },
  { key: "PAYMENT", label: "Package payment", description: "Initial and final payment" },
  { key: "HANDOFF", label: "Operator handoff", description: "Begin fulfilment" },
  { key: "VISA", label: "Visa processing", description: "Monitor operator progress" },
  { key: "TRAVEL_READY", label: "Travel ready", description: "Ready for departure" },
]

function journeyStepIndex(stage?: string) {
  const normalized = stage || "CHECKOUT_INITIATED"
  if (["CHECKOUT_INITIATED", "PENDING", "BOOKING_SECURED"].includes(normalized)) return 0
  if (["AWAITING_CONCIERGE", "CONCIERGE_PROCESSING", "CONCIERGE_REVIEW", "DOCUMENTS_PENDING"].includes(normalized)) return 1
  if (["DOCUMENTS_VERIFIED", "PAYMENT_PHASE", "PAYMENT_PENDING", "DEPOSIT_PAID"].includes(normalized)) return 2
  if (["OPERATOR_HANDOFF", "HANDOFF"].includes(normalized)) return 3
  if (["VISA_PROCESSING", "VISA_ISSUED"].includes(normalized)) return 4
  if (["FULFILLMENT_READY", "TRAVEL_READY", "COMPLETED", "FULLY_PAID"].includes(normalized)) return 5
  return 0
}

function BookingJourneyTracker({ stage }: { stage?: string }) {
  const currentIndex = journeyStepIndex(stage)
  return (
    <section className="rounded-2xl border border-[#dbe2de] bg-white p-5 shadow-sm">
      <div className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.1em] text-[#07845f]">Booking journey</p>
          <h2 className="mt-1 font-brand text-xl font-bold text-[#17201c]">Where this booking is now</h2>
        </div>
        <p className="text-xs font-semibold text-[#78817d]">Step {currentIndex + 1} of {journeySteps.length}</p>
      </div>
      <div className="mt-6 grid gap-4 md:grid-cols-6">
        {journeySteps.map((step, index) => {
          const completed = index < currentIndex
          const current = index === currentIndex
          return (
            <div key={step.key} className="relative min-w-0">
              {index < journeySteps.length - 1 && <span className={`absolute left-8 right-[-1rem] top-4 hidden h-0.5 md:block ${index < currentIndex ? "bg-[#0d7d5f]" : "bg-[#dfe7e3]"}`} />}
              <div className="relative z-10 flex items-start gap-2 md:block">
                <span className={`grid size-8 shrink-0 place-items-center rounded-full border-2 text-xs font-bold ${completed ? "border-[#0d7d5f] bg-[#0d7d5f] text-white" : current ? "border-[#0d7d5f] bg-[#eaf9f3] text-[#0d7d5f]" : "border-[#dfe7e3] bg-white text-[#9aa39e]"}`}>{completed ? "✓" : index + 1}</span>
                <div className="mt-0.5 md:mt-3">
                  <p className={`text-sm font-bold ${current ? "text-[#0d7d5f]" : completed ? "text-[#32443d]" : "text-[#9aa39e]"}`}>{step.label}</p>
                  <p className={`mt-1 text-xs ${current || completed ? "text-[#78817d]" : "text-[#b1bab5]"}`}>{step.description}</p>
                </div>
              </div>
            </div>
          )
        })}
      </div>
    </section>
  )
}

type PaymentEvent = {
  id: string | number
  amount: number
  status: string
  reference?: string
  createdAt?: string
  stages: string[]
  platformCommission?: number
  operatorAmount?: number
  paymentStatus?: string
}

type PaymentBreakdown = {
  numberOfPilgrims?: number
  registrationFeeAmount?: number
  registrationAmountPaid?: number
  basePackageAmount?: number
  discountAmount?: number
  packageAmountPaid?: number
  totalAmount?: number
  amountPaid?: number
  packageCost?: number
  registrationFee?: number
  totalAmountPayable?: number
  totalPaid?: number
  totalOutstanding?: number
  paymentPolicy?: {
    mode?: "FULL_PAYMENT" | "INSTALLMENTS"
    finalPaymentStatus?: "NOT_APPLICABLE" | "DUE" | "OVERDUE"
    finalPaymentDueDate?: string | null
    checkoutAllowed?: boolean
    checkoutBlockReason?: string | null
  }
  paymentStages?: Array<{ key: string; label: string; amount: number; paid: number; balance: number; status: string; enabled: boolean }>
  paymentBreakdown?: {
    registration?: { amount: number; paid: number; balance: number; status: string }
    initialPayment?: { amount: number; paid: number; balance: number; status: string }
    finalBalance?: { amount: number; paid: number; balance: number; status: string }
  }
  payments: PaymentEvent[]
}

const officialStages = [
  { value: "CHECKOUT_INITIATED", label: "Checkout initiated" },
  { value: "AWAITING_CONCIERGE", label: "Awaiting concierge" },
  { value: "CONCIERGE_PROCESSING", label: "Concierge processing" },
  { value: "DOCUMENTS_VERIFIED", label: "Documents verified" },
  { value: "PAYMENT_PHASE", label: "Payment phase" },
  { value: "FULFILLMENT_READY", label: "Fulfillment ready" },
  { value: "COMPLETED", label: "Completed" },
]

const stageGuidance: Record<string, { meaning: string; beforeAdvancing: string; tab?: (typeof tabs)[number]["id"] }> = {
  CHECKOUT_INITIATED: { meaning: "The booking exists, but registration payment has not been confirmed.", beforeAdvancing: "Wait for the registration payment record before starting concierge work." },
  AWAITING_CONCIERGE: { meaning: "Registration is paid and the customer needs first contact.", beforeAdvancing: "Contact the customer, record the conversation outcome, and assign a concierge.", tab: "documents" },
  CONCIERGE_PROCESSING: { meaning: "Document collection or customer assistance is in progress.", beforeAdvancing: "Update the document checklist or record the assistance outcome before marking documents verified.", tab: "documents" },
  DOCUMENTS_VERIFIED: { meaning: "The document review is complete or outstanding items have an acknowledged exception.", beforeAdvancing: "Confirm the payment plan is ready and move the booking to payment phase.", tab: "payments" },
  PAYMENT_PHASE: { meaning: "The customer is responsible for the remaining package payment.", beforeAdvancing: "Use payment records as the source of truth; do not manually mark money as paid.", tab: "payments" },
  FULFILLMENT_READY: { meaning: "Payment and operational fulfilment are ready for final travel preparation.", beforeAdvancing: "Record operator or visa updates before completing the booking.", tab: "visa" },
  COMPLETED: { meaning: "The booking workflow is complete.", beforeAdvancing: "Keep the record available for support and audit." },
}

// Vaccination is arranged with the operator after handoff, so it is not part of the UfitGo checklist
const documentRequirements = [
  { key: "passport", label: "Valid passport", hint: "At least 6 months validity after departure and 2 blank pages.", alwaysRequired: true },
  { key: "passport_photo", label: "Passport photos", hint: "Recent colour passport photos on a white background.", alwaysRequired: true },
  { key: "relationship_proof", label: "Proof of relationship", hint: "Marriage certificate for spouses or birth certificates for children.", alwaysRequired: false },
  { key: "shahadah", label: "Shahadah certificate", hint: "Official Islamic centre letter when a convert passport has no Muslim name.", alwaysRequired: false },
]

const requirementOptions = (alwaysRequired: boolean) => [
  { value: "required", label: "Required for this trip" },
  { value: "not_applicable", label: alwaysRequired ? "Not needed for this trip" : "Not requested" },
  { value: "to_be_issued", label: "Will be issued later" },
]

const checklistStatusView: Record<ChecklistStatus, { label: string; tone: string }> = {
  missing: { label: "Not in vault", tone: "border-[#dbe2de] bg-[#f7faf9] text-[#36413d]" },
  pending_review: { label: "Uploaded by traveller · needs review", tone: "border-[#f1e0a9] bg-[#fff6dc] text-[#8a6500]" },
  verified: { label: "Verified", tone: "border-[#cfeee0] bg-[#eaf9f3] text-[#0c6b50]" },
  needs_new_copy: { label: "New copy requested", tone: "border-[#f4d0ca] bg-[#fff0ee] text-[#a43229]" },
  expired: { label: "Expired", tone: "border-[#f4d0ca] bg-[#fff0ee] text-[#a43229]" },
  expires_too_soon: { label: "Expires too soon", tone: "border-[#f4d0ca] bg-[#fff0ee] text-[#a43229]" },
  to_be_issued: { label: "Will be issued later", tone: "border-[#cfe0f5] bg-[#eef5fd] text-[#1d4ed8]" },
}

const visaStatusOptions = [
  "NOT_STARTED", "DOCUMENTS_REQUESTED", "DOCUMENTS_RECEIVED", "SUBMITTED_TO_OPERATOR",
  "SUBMITTED_TO_AUTHORITY", "ADDITIONAL_INFORMATION_REQUIRED", "UNDER_PROCESSING",
  "APPROVED", "REJECTED_OR_DELAYED",
]

const travelerDocTypes = [
  { type: "PASSPORT", label: "Passport" },
  { type: "PASSPORT_PHOTO", label: "Passport photos" },
  { type: "RELATIONSHIP_PROOF", label: "Proof of relationship" },
  { type: "SHAHADAH", label: "Shahadah certificate" },
  { type: "VISA", label: "Visa" },
  { type: "HEALTH_CARD", label: "Health card" },
]

const tabs = [
  { id: "overview", label: "Overview", icon: UserRound },
  { id: "payments", label: "Payments", icon: Receipt },
  { id: "documents", label: "Documents", icon: ClipboardCheck },
  { id: "visa", label: "Visa progress", icon: Stamp },
  { id: "travelers", label: "Travelers", icon: IdCard },
  { id: "operator", label: "Share with operator", icon: Send },
] as const

const stageLabels: Record<string, string> = {
  REGISTRATION: "Registration",
  INITIAL_PAYMENT: "Initial payment",
  FINAL_PAYMENT: "Final balance",
  FULL_PAYMENT: "Full package payment",
}

const paymentStatusTone: Record<string, string> = {
  successful: "bg-[#eaf9f3] text-[#0c6b50] border border-[#cfeee0]",
  pending: "bg-[#fff6dc] text-[#8a6500] border border-[#f1e0a9]",
  failed: "bg-[#fff0ee] text-[#a43229] border border-[#f4d0ca]",
  cancelled: "bg-[#f7f9f8] text-[#68716d] border border-[#dfe7e3]",
}

function formatDate(value?: string) {
  if (!value) return "—"
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return "—"
  return date.toLocaleDateString("en-NG", { day: "numeric", month: "short", year: "numeric" })
}

function formatDateTime(value?: string) {
  if (!value) return "—"
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return "—"
  return date.toLocaleString("en-NG", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" })
}

function formatNaira(amount?: number | string) {
  const numeric = Number(amount ?? 0)
  if (!Number.isFinite(numeric)) return "₦0"
  return `₦${numeric.toLocaleString("en-NG")}`
}

function paymentTileStatus(paid: number, total: number) {
  if (total <= 0) return { label: "Not applicable", tone: "text-[#9aa39e]" }
  if (paid <= 0) return { label: "Not started", tone: "text-[#9aa39e]" }
  if (paid >= total) return { label: "Paid in full", tone: "text-[#0c6b50]" }
  return { label: "Partially paid", tone: "text-[#8a6500]" }
}

function PaymentSummaryTile({ label, paid, total }: { label: string; paid: number; total: number }) {
  const percent = total > 0 ? Math.min(Math.round((paid / total) * 100), 100) : 0
  const { label: statusLabel, tone } = paymentTileStatus(paid, total)
  return (
    <div className="rounded-xl border border-[#dbe2de] bg-white p-4">
      <span className="text-[11px] font-bold uppercase tracking-[0.1em] text-[#78817d]">{label}</span>
      <p className="mt-3 text-2xl font-bold text-[#17201c]">{formatNaira(paid)} <span className="text-sm font-semibold text-[#9aa39e]">/ {formatNaira(total)}</span></p>
      <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[#edf1ef]"><div className="h-full rounded-full bg-[#0d7d5f]" style={{ width: `${percent}%` }} /></div>
      <p className={`mt-2 text-xs font-bold ${tone}`}>{statusLabel}</p>
    </div>
  )
}

function PaymentsTab({ data, loading }: { data: PaymentBreakdown | null; loading: boolean }) {
  if (loading) {
    return (
      <div className="grid place-items-center rounded-2xl border border-[#dbe2de] bg-white p-14">
        <Loader2 className="size-6 animate-spin text-[#0d7d5f]" />
      </div>
    )
  }

  if (!data || !Array.isArray(data.payments)) {
    return (
      <div className="rounded-2xl border border-[#dbe2de] bg-white p-8 text-center text-sm text-[#7b8580]">Unable to load payment history for this booking.</div>
    )
  }

  const packageCost = Number(data.packageCost ?? Math.max(Number(data.basePackageAmount || 0) - Number(data.discountAmount || 0), 0))
  const registration = data.paymentBreakdown?.registration
  const initialPayment = data.paymentBreakdown?.initialPayment
  const finalBalance = data.paymentBreakdown?.finalBalance
  const registrationTotal = Number(registration?.amount ?? data.registrationFee ?? data.registrationFeeAmount ?? 0)
  const registrationPaid = Number(registration?.paid ?? data.registrationAmountPaid ?? 0)
  const packagePaid = Number(data.packageAmountPaid ?? 0)
  const totalPayable = Number(data.totalAmountPayable ?? Number(data.totalAmount || 0))
  const totalPaid = Number(data.totalPaid ?? data.amountPaid ?? registrationPaid + packagePaid)
  const events = [...data.payments].sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime())
  const stages = data.paymentStages?.length ? data.paymentStages : [
    { key: "REGISTRATION", label: "Registration fee", amount: registrationTotal, paid: registrationPaid, balance: Math.max(0, registrationTotal - registrationPaid), status: registrationTotal <= 0 ? "NOT_APPLICABLE" : registrationPaid >= registrationTotal ? "PAID" : "DUE", enabled: registrationTotal > 0 },
    ...(data.paymentPolicy?.mode === "INSTALLMENTS" || (!data.paymentPolicy?.mode && (initialPayment || finalBalance))
      ? [
          { key: "INITIAL_PAYMENT", label: "Initial payment", amount: Number(initialPayment?.amount ?? packageCost), paid: Number(initialPayment?.paid ?? Math.min(packagePaid, packageCost)), balance: Number(initialPayment?.balance ?? 0), status: initialPayment?.status || "DUE", enabled: true },
          { key: "FINAL_PAYMENT", label: "Final balance", amount: Number(finalBalance?.amount ?? 0), paid: Number(finalBalance?.paid ?? 0), balance: Number(finalBalance?.balance ?? 0), status: finalBalance?.status || "NOT_APPLICABLE", enabled: Boolean(finalBalance?.amount) },
        ]
      : [{ key: "FULL_PAYMENT", label: "Full package payment", amount: packageCost, paid: packagePaid, balance: Math.max(0, packageCost - packagePaid), status: packagePaid >= packageCost ? "PAID" : "DUE", enabled: packageCost > 0 }]),
  ]

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {stages.filter((stage) => stage.enabled).map((stage) => <PaymentSummaryTile key={stage.key} label={stage.label || stageLabels[stage.key] || stage.key} paid={Number(stage.paid)} total={Number(stage.amount)} />)}
        <PaymentSummaryTile label="Total payable" paid={totalPaid} total={totalPayable} />
      </div>

      {typeof data.numberOfPilgrims === "number" && (
        <p className="text-xs text-[#7b8580]">Covers {data.numberOfPilgrims} pilgrim{data.numberOfPilgrims === 1 ? "" : "s"} on this booking — stage amounts already reflect the full group, not per-traveler splits.</p>
      )}

      <section className="overflow-hidden rounded-2xl border border-[#dbe2de] bg-white shadow-sm">
        <div className="border-b border-[#edf1ef] px-5 py-4">
          <h2 className="font-brand text-lg font-bold text-[#17201c]">Payment history</h2>
          <p className="mt-0.5 text-xs text-[#7b8580]">Every tranche received for this booking, most recent first.</p>
        </div>
        {events.length === 0 ? (
          <div className="px-5 py-14 text-center text-sm text-[#7b8580]">No payments recorded yet.</div>
        ) : (
          <div className="divide-y divide-[#edf1ef]">
            {events.map((event) => (
              <div key={String(event.id)} className="flex flex-col gap-2 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-start gap-3">
                  <span className="mt-0.5 grid size-9 place-items-center rounded-full bg-[#eaf9f3] text-[#0d7d5f]"><Receipt className="size-4" /></span>
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-bold text-[#17201c]">{formatNaira(event.amount)}</span>
                      {event.stages.length > 0 ? (
                        event.stages.map((stage) => (
                          <span key={stage} className="rounded-full border border-[#dfe7e3] bg-[#f7faf9] px-2 py-0.5 text-[10px] font-bold uppercase tracking-[0.06em] text-[#68716d]">{stageLabels[stage] || stage}</span>
                        ))
                      ) : (
                        <span className="rounded-full border border-[#dfe7e3] bg-[#f7faf9] px-2 py-0.5 text-[10px] font-bold uppercase tracking-[0.06em] text-[#68716d]">Unspecified stage</span>
                      )}
                    </div>
                    <p className="mt-0.5 text-xs text-[#9aa39e]">{formatDateTime(event.createdAt)} {event.reference ? `· Ref ${event.reference}` : ""}</p>
                    {(event.operatorAmount !== undefined || event.platformCommission !== undefined) && (
                      <p className="mt-0.5 text-xs text-[#9aa39e]">Partner receives {formatNaira(event.operatorAmount)} · Platform fee {formatNaira(event.platformCommission)}</p>
                    )}
                  </div>
                </div>
                <span className={`inline-flex w-fit items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-bold uppercase tracking-[0.04em] ${paymentStatusTone[event.status] || paymentStatusTone.pending}`}>{event.status}</span>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  )
}

function stageTone(stage?: string) {
  switch (stage) {
    case "COMPLETED": return "bg-[#eaf9f3] text-[#0c6b50] border border-[#cfeee0]"
    case "FULFILLMENT_READY": return "bg-[#e8f2ff] text-[#0f5fa8] border border-[#cfe3f7]"
    case "PAYMENT_PHASE":
    case "PAYMENT_PENDING": return "bg-[#fff6dc] text-[#8a6500] border border-[#f1e0a9]"
    case "DOCUMENTS_VERIFIED": return "bg-[#f1ecff] text-[#5b3fb0] border border-[#e0d6fb]"
    case "CONCIERGE_PROCESSING":
    case "CONCIERGE_REVIEW":
    case "DOCUMENTS_PENDING": return "bg-[#e8fbff] text-[#0f7f9a] border border-[#cdeef5]"
    default: return "bg-[#f7f9f8] text-[#68716d] border border-[#dfe7e3]"
  }
}

function parseStageNotes(notes?: string) {
  if (!notes) return []
  return notes.split("\n").filter(Boolean).reverse()
}

// Activity lines look like "[timestamp (Admin)]: message" — split so only the
// free-text message is editable, leaving the timestamp/author prefix intact.
function parseActivityEntry(raw: string) {
  const match = raw.match(/^(\[[^\]]*\]:\s?)([\s\S]*)$/)
  if (match) return { prefix: match[1], message: match[2] }
  return { prefix: "", message: raw }
}

// The stored prefix keeps its original "M/D/YYYY, h:mm:ss AM" text (from the
// server's toLocaleString()); reformat only for display, e.g. "20 Sep 2026, 5:17 am".
function formatActivityPrefix(prefix: string) {
  const match = prefix.match(/^\[(.+?)(\s\(Admin\))?\]:\s?$/)
  if (!match) return prefix
  const [, rawDate, suffix = ""] = match
  const date = new Date(rawDate)
  if (Number.isNaN(date.getTime())) return prefix
  const formatted = date.toLocaleString("en-NG", { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" })
  return `[${formatted}${suffix}]: `
}

function todayInputValue() {
  const now = new Date()
  const offset = now.getTimezoneOffset() * 60000
  return new Date(now.getTime() - offset).toISOString().slice(0, 10)
}

export default function JourneyDetailPage() {
  const params = useParams()
  const router = useRouter()
  const id = String(params?.id ?? "")

  const [booking, setBooking] = useState<BookingRecord | null>(null)
  const [visaFeatureEnabled, setVisaFeatureEnabled] = useState(true)
  const [riskScreeningEnabled, setRiskScreeningEnabled] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")
  const [toast, setToast] = useState<{ type: "success" | "error"; text: string } | null>(null)
  const [activeTab, setActiveTab] = useState<(typeof tabs)[number]["id"]>("overview")
  const [actionWorkspaceOpen, setActionWorkspaceOpen] = useState(false)

  const [stage, setStage] = useState("")
  const [concierge, setConcierge] = useState("")
  const [stageNotes, setStageNotes] = useState("")
  const [savingStage, setSavingStage] = useState(false)

  const [followUpNotes, setFollowUpNotes] = useState("")
  const [selectedStageTemplate, setSelectedStageTemplate] = useState("")
  const [selectedFollowUpTemplate, setSelectedFollowUpTemplate] = useState("")
  const [nextFollowUpAt, setNextFollowUpAt] = useState(todayInputValue)
  const [savingFollowUp, setSavingFollowUp] = useState(false)
  const [activityOpen, setActivityOpen] = useState(false)
  const [editingActivityIndex, setEditingActivityIndex] = useState<number | null>(null)
  const [editingActivityText, setEditingActivityText] = useState("")
  const [savingActivityEdit, setSavingActivityEdit] = useState(false)

  const [surchargeAmount, setSurchargeAmount] = useState("")
  const [surchargeReason, setSurchargeReason] = useState("")
  const [savingSurcharge, setSavingSurcharge] = useState(false)
  const [cancelling, setCancelling] = useState(false)

  const [travelers, setTravelers] = useState<Traveler[]>([])
  const [travelersLoading, setTravelersLoading] = useState(false)
  const [travelerDocs, setTravelerDocs] = useState<Record<string, TravelerDocument[]>>({})
  const [travelersMeta, setTravelersMeta] = useState<TravelersMeta | null>(null)
  const [editingTravelerId, setEditingTravelerId] = useState<string | null>(null)
  const [visaSelection, setVisaSelection] = useState<string[]>([])
  const [travelerVisaForm, setTravelerVisaForm] = useState({ status: "DOCUMENTS_REQUESTED", applicationNumber: "", note: "" })

  const [savingVisa, setSavingVisa] = useState(false)

  const [docSaving, setDocSaving] = useState<string | null>(null)
  // Passport uploads must carry number + expiry so expiry reminders and the 6-month rule work
  const [passportPrompt, setPassportPrompt] = useState<{ file: File; upload: (details: PassportDetails) => Promise<void> } | null>(null)
  const [passportForm, setPassportForm] = useState<PassportDetails>({ documentNumber: "", expiryDate: "" })
  const [checklist, setChecklist] = useState<DocumentChecklist | null>(null)
  const [checklistLoading, setChecklistLoading] = useState(false)

  const [payments, setPayments] = useState<PaymentBreakdown | null>(null)
  const [paymentsLoading, setPaymentsLoading] = useState(false)

  function showToast(type: "success" | "error", text: string) {
    setToast({ type, text })
    window.setTimeout(() => setToast(null), 3500)
  }

  const load = async () => {
    setLoading(true)
    setError("")
    try {
      const [bookingsRes, configRes] = await Promise.all([
        fetch("/api/admin/bookings/journey-tracker", { cache: "no-store" }),
        fetch("/api/admin/customers/system/config", { cache: "no-store" }),
      ])
      const bookingsPayload = await bookingsRes.json().catch(() => null)
      if (!bookingsRes.ok) throw new Error(bookingsPayload?.message || "Unable to load booking")
      const list: BookingRecord[] = Array.isArray(bookingsPayload) ? bookingsPayload : Array.isArray(bookingsPayload?.data) ? bookingsPayload.data : []
      const found = list.find((item) => String(item.id) === id) || null
      if (!found) throw new Error("Booking not found")
      setBooking(found)
      setStage(found.currentJourneyStage || "CHECKOUT_INITIATED")
      setConcierge(found.assignedConcierge || "")

      const configPayload = await configRes.json().catch(() => null)
      setVisaFeatureEnabled(configPayload?.features?.enableVisaProgress !== false)
      setRiskScreeningEnabled(configPayload?.features?.enablePilgrimRiskScreening === true)

    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Unable to load booking")
      setBooking(null)
    } finally {
      setLoading(false)
    }
  }

  const loadTravelers = async () => {
    setTravelersLoading(true)
    try {
      const response = await fetch(`/api/admin/bookings/${id}/travelers`, { cache: "no-store" })
      const payload = await response.json().catch(() => null)
      const list: Traveler[] = Array.isArray(payload?.data) ? payload.data : []
      setTravelers(list)
      setTravelersMeta(payload?.meta || null)
      setVisaSelection((current) => current.filter((travelerId) => list.some((t) => t.id === travelerId && t.travelling !== false)))
      for (const traveler of list) {
        void loadTravelerDocs(traveler.id)
      }
    } finally {
      setTravelersLoading(false)
    }
  }

  const refreshBookingSilently = async () => {
    const response = await fetch("/api/admin/bookings/journey-tracker", { cache: "no-store" })
    const payload = await response.json().catch(() => null)
    if (!response.ok) throw new Error(payload?.message || "Unable to refresh booking")
    const list: BookingRecord[] = Array.isArray(payload) ? payload : Array.isArray(payload?.data) ? payload.data : []
    const found = list.find((item) => String(item.id) === id)
    if (!found) throw new Error("Booking not found")
    setBooking(found)
    setStage(found.currentJourneyStage || "CHECKOUT_INITIATED")
    setConcierge(found.assignedConcierge || "")
  }

  function startEditingActivity(reversedIndex: number, currentMessage: string) {
    setEditingActivityIndex(reversedIndex)
    setEditingActivityText(currentMessage)
  }

  function cancelEditingActivity() {
    setEditingActivityIndex(null)
    setEditingActivityText("")
  }

  async function saveActivityEdit() {
    if (!booking || editingActivityIndex === null) return
    const rawLines = (booking.stageNotes || "").split("\n").filter(Boolean)
    const originalIndex = rawLines.length - 1 - editingActivityIndex
    const { prefix } = parseActivityEntry(rawLines[originalIndex] || "")
    rawLines[originalIndex] = `${prefix}${editingActivityText}`

    setSavingActivityEdit(true)
    try {
      const response = await fetch(`/api/admin/bookings/${id}/stage-notes`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rawNotes: rawLines.join("\n") }),
      })
      if (!response.ok) throw new Error("Unable to save")
      await refreshBookingSilently()
      showToast("success", "Note updated.")
      cancelEditingActivity()
    } catch (requestError) {
      showToast("error", requestError instanceof Error ? requestError.message : "Failed to update note.")
    } finally {
      setSavingActivityEdit(false)
    }
  }

  const loadTravelerDocs = async (travelerId: string) => {
    const response = await fetch(`/api/admin/bookings/travelers/${travelerId}/documents`, { cache: "no-store" })
    const payload = await response.json().catch(() => null)
    setTravelerDocs((current) => ({ ...current, [travelerId]: Array.isArray(payload?.data) ? payload.data : [] }))
  }

  const loadPayments = async () => {
    setPaymentsLoading(true)
    try {
      const response = await fetch(`/api/admin/bookings/${id}/payments`, { cache: "no-store" })
      const payload = await response.json().catch(() => null)
      setPayments(response.ok && Array.isArray(payload?.payments) ? payload : null)
    } finally {
      setPaymentsLoading(false)
    }
  }

  useEffect(() => {
    if (id) void load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id])

  useEffect(() => {
    if ((activeTab === "travelers" || activeTab === "visa") && id) void loadTravelers()
    if (activeTab === "documents" && id) void loadChecklist()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTab, id])

  useEffect(() => {
    if (activeTab === "payments" && id) void loadPayments()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTab, id])

  async function saveStage() {
    if (!booking) return
    if (stage !== booking.currentJourneyStage) {
      const selectedLabel = officialStages.find((item) => item.value === stage)?.label || stage
      const confirmed = window.confirm(`Move this booking to "${selectedLabel}"? Confirm that the current stage work is complete or that the exception has been recorded.`)
      if (!confirmed) return
    }
    setSavingStage(true)
    try {
      const data: Record<string, unknown> = {}
      if (stage !== booking.currentJourneyStage) data.stage = stage
      if (concierge !== (booking.assignedConcierge || "")) data.assignedConcierge = concierge
      if (stageNotes.trim()) data.notes = stageNotes.trim()
      const response = await fetch(`/api/admin/bookings/${id}/update-stage`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      })
      if (!response.ok) throw new Error("Unable to save")
      setStageNotes("")
      setSelectedStageTemplate("")
      await refreshBookingSilently()
      showToast("success", "Booking stage updated.")
    } catch (requestError) {
      showToast("error", requestError instanceof Error ? requestError.message : "Failed to update booking.")
    } finally {
      setSavingStage(false)
    }
  }

  async function saveFollowUp() {
    if (!followUpNotes.trim()) {
      window.alert("Follow-up notes are required.")
      return
    }
    setSavingFollowUp(true)
    try {
      const data: Record<string, unknown> = { notes: followUpNotes.trim() }
      if (nextFollowUpAt) data.nextFollowUpAt = nextFollowUpAt
      const response = await fetch(`/api/admin/bookings/${id}/follow-up`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      })
      if (!response.ok) throw new Error("Unable to save")
      setFollowUpNotes("")
      setSelectedFollowUpTemplate("")
      setNextFollowUpAt(todayInputValue())
      await refreshBookingSilently()
      showToast("success", "Follow-up saved.")
    } catch (requestError) {
      showToast("error", requestError instanceof Error ? requestError.message : "Failed to record follow-up.")
    } finally {
      setSavingFollowUp(false)
    }
  }

  async function applySurcharge() {
    const amount = Number(surchargeAmount)
    if (!amount || !surchargeReason.trim()) {
      window.alert("A surcharge amount and reason are required.")
      return
    }
    setSavingSurcharge(true)
    try {
      const response = await fetch(`/api/admin/bookings/${id}/surcharge`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ amount, reason: surchargeReason.trim() }),
      })
      if (!response.ok) throw new Error("Unable to apply surcharge")
      setSurchargeAmount("")
      setSurchargeReason("")
      await refreshBookingSilently()
      showToast("success", "Surcharge applied.")
    } catch (requestError) {
      showToast("error", requestError instanceof Error ? requestError.message : "Failed to apply surcharge.")
    } finally {
      setSavingSurcharge(false)
    }
  }

  async function cancelBooking() {
    const reason = window.prompt("Enter cancellation reason (required):")
    if (!reason) return
    setCancelling(true)
    try {
      const response = await fetch(`/api/admin/bookings/${id}`, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason }),
      })
      if (!response.ok) throw new Error("Unable to cancel booking")
      router.push("/dashboard/journeys")
    } catch {
      window.alert("Failed to cancel booking.")
      setCancelling(false)
    }
  }

  async function loadChecklist() {
    setChecklistLoading(true)
    try {
      const response = await fetch(`/api/admin/bookings/${id}/document-checklist`, { cache: "no-store" })
      const payload = await response.json().catch(() => null)
      setChecklist(response.ok ? (payload as DocumentChecklist) : null)
    } finally {
      setChecklistLoading(false)
    }
  }

  async function reviewTravelDocument(docId: string, decision: "verify" | "reject") {
    let note: string | undefined
    if (decision === "reject") {
      note = window.prompt("What should the traveller fix? This is sent to them.")?.trim()
      if (!note) return
    }
    setDocSaving(docId)
    try {
      const response = await fetch(`/api/admin/bookings/travel-documents/${docId}/review`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ decision, note }),
      })
      if (!response.ok) throw new Error("Unable to save review")
      showToast("success", decision === "verify" ? "Document verified. Traveller notified." : "New copy requested. Traveller notified.")
      await loadChecklist()
      if (travelers.length) await Promise.all(travelers.map((t) => loadTravelerDocs(t.id)))
    } catch (requestError) {
      showToast("error", requestError instanceof Error ? requestError.message : "Failed to review document.")
    } finally {
      setDocSaving(null)
    }
  }

  async function saveDocumentReview(documentType: string, status: string) {
    setDocSaving(documentType)
    try {
      const response = await fetch(`/api/admin/bookings/${id}/document-review`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ documentType, status }),
      })
      if (!response.ok) throw new Error("Unable to save")
      await refreshBookingSilently()
      await loadChecklist()
      showToast("success", "Trip requirement updated.")
    } catch (requestError) {
      showToast("error", requestError instanceof Error ? requestError.message : "Failed to update document status.")
    } finally {
      setDocSaving(null)
    }
  }

  async function responseError(response: Response, fallback: string) {
    const body = await response.json().catch(() => null)
    const message = body?.message
    return new Error(Array.isArray(message) ? message.join(" ") : message || fallback)
  }

  function askPassportDetails(file: File, upload: (details: PassportDetails) => Promise<void>) {
    setPassportForm({ documentNumber: "", expiryDate: "" })
    setPassportPrompt({ file, upload })
  }

  async function uploadDocument(documentType: string, file: File, travelerId?: string, details?: PassportDetails) {
    setDocSaving(`${documentType}:${travelerId || "self"}`)
    try {
      const form = new FormData()
      form.append("documentType", documentType)
      if (travelerId) form.append("travelerId", travelerId)
      if (details) {
        form.append("documentNumber", details.documentNumber)
        form.append("expiryDate", details.expiryDate)
      }
      form.append("file", file)
      const response = await fetch(`/api/admin/bookings/${id}/upload-document`, { method: "POST", body: form })
      if (!response.ok) throw await responseError(response, "Unable to upload document")
      await refreshBookingSilently()
      await loadChecklist()
      showToast("success", "Saved to the traveller's vault. They have been notified.")
    } catch (requestError) {
      showToast("error", requestError instanceof Error ? requestError.message : "Failed to upload document.")
    } finally {
      setDocSaving(null)
    }
  }

  const travelerPayload = (details: TravelerDetails) => ({
    firstName: details.firstName,
    middleName: details.middleName || null,
    lastName: details.lastName,
    gender: details.gender || null,
    dateOfBirth: details.dateOfBirth || null,
    nationality: details.nationality || null,
    relationship: details.relationship || null,
    nin: details.nin || null,
  })

  async function addTraveler(details: TravelerDetails) {
    try {
      const response = await fetch(`/api/admin/bookings/${id}/travelers`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(travelerPayload(details)),
      })
      if (!response.ok) throw await responseError(response, "Unable to add traveller")
      await loadTravelers()
      showToast("success", "Traveller added to this booking.")
      return true
    } catch (requestError) {
      showToast("error", requestError instanceof Error ? requestError.message : "Failed to add traveller.")
      return false
    }
  }

  async function saveTravelerDetails(travelerId: string, details: TravelerDetails) {
    try {
      const response = await fetch(`/api/admin/bookings/travelers/${travelerId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(travelerPayload(details)),
      })
      if (!response.ok) throw await responseError(response, "Unable to save traveller")
      setEditingTravelerId(null)
      await loadTravelers()
      showToast("success", "Traveller details saved.")
      return true
    } catch (requestError) {
      showToast("error", requestError instanceof Error ? requestError.message : "Failed to save traveller.")
      return false
    }
  }

  async function setAccountHolderTravelling(travelling: boolean) {
    try {
      const response = await fetch(`/api/admin/bookings/${id}/account-holder-travelling`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ travelling }),
      })
      if (!response.ok) throw await responseError(response, "Unable to update")
      await loadTravelers()
      showToast("success", travelling ? "Account holder marked as travelling." : "Account holder marked as not travelling.")
    } catch (requestError) {
      showToast("error", requestError instanceof Error ? requestError.message : "Failed to update.")
    }
  }

  async function saveTravelerVisa() {
    if (visaSelection.length === 0) return
    setSavingVisa(true)
    try {
      const response = await fetch(`/api/admin/bookings/${id}/traveler-visa-progress`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          travelerIds: visaSelection,
          status: travelerVisaForm.status,
          applicationNumber: visaSelection.length === 1 ? travelerVisaForm.applicationNumber || undefined : undefined,
          note: travelerVisaForm.note || undefined,
        }),
      })
      if (!response.ok) throw await responseError(response, "Unable to save visa update")
      setTravelerVisaForm((current) => ({ ...current, applicationNumber: "", note: "" }))
      setVisaSelection([])
      await Promise.all([loadTravelers(), refreshBookingSilently()])
      showToast("success", "Visa update saved. The account holder has been notified.")
    } catch (requestError) {
      showToast("error", requestError instanceof Error ? requestError.message : "Failed to update visa progress.")
    } finally {
      setSavingVisa(false)
    }
  }

  async function removeTraveler(travelerId: string) {
    if (!window.confirm("Remove this traveler?")) return
    await fetch(`/api/admin/bookings/travelers/${travelerId}`, { method: "DELETE" })
    await loadTravelers()
  }

  async function saveTravelerNin(travelerId: string, nin: string) {
    await fetch(`/api/admin/bookings/travelers/${travelerId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ nin }),
    })
  }

  async function uploadTravelerDocument(travelerId: string, type: string, file: File, details?: PassportDetails) {
    const form = new FormData()
    form.append("type", type)
    if (details) {
      form.append("documentNumber", details.documentNumber)
      form.append("expiryDate", details.expiryDate)
    }
    form.append("file", file)
    try {
      const response = await fetch(`/api/admin/bookings/travelers/${travelerId}/documents`, { method: "POST", body: form })
      if (!response.ok) throw await responseError(response, "Unable to upload document")
      showToast("success", "Saved to the traveller's vault.")
    } catch (requestError) {
      showToast("error", requestError instanceof Error ? requestError.message : "Failed to upload document.")
    }
    await loadTravelerDocs(travelerId)
  }

  async function removeTravelerDocument(travelerId: string, docId: string) {
    await fetch(`/api/admin/bookings/travelers/${travelerId}/documents/${docId}`, { method: "DELETE" })
    await loadTravelerDocs(travelerId)
  }

  const balance = useMemo(() => {
    if (!booking) return 0
    return Number(booking.paymentBreakdown?.totalOutstanding ?? booking.totalOutstanding ?? Number(booking.totalAmountPayable ?? booking.totalAmount ?? 0) - Number(booking.totalPaid ?? booking.amountPaid ?? 0))
  }, [booking])

  if (loading) {
    return (
      <main className="grid min-h-[60vh] place-items-center p-8">
        <Loader2 className="size-8 animate-spin text-[#0d7d5f]" />
      </main>
    )
  }

  if (error || !booking) {
    return (
      <main className="p-8">
        <div className="rounded-xl border border-[#f4d0ca] bg-[#fff0ee] p-6 text-sm font-semibold text-[#a43229]">{error || "Booking not found."}</div>
        <Link href="/dashboard/journeys" className="mt-5 inline-flex items-center gap-2 text-sm font-bold text-[#a43229]">
          <ArrowLeft className="size-4" /> Back to bookings
        </Link>
      </main>
    )
  }

  const review = booking.conciergeDocumentReview || {}
  const action = operationalAction(booking.currentJourneyStage, booking)
  const guidance = stageGuidance[booking.currentJourneyStage || "CHECKOUT_INITIATED"] || stageGuidance.CHECKOUT_INITIATED
  const activity = parseStageNotes(booking.stageNotes)

  function renderActivityRow(note: string, index: number) {
    const { prefix, message } = parseActivityEntry(note)
    const isEditing = editingActivityIndex === index
    // activity is newest-first, so the top row carries the highest number and it counts down.
    const sequenceNumber = activity.length - index
    if (isEditing) {
      return (
        <div key={index} className="rounded-lg border border-[#0d7d5f] bg-white px-3 py-2">
          <div className="mb-1 flex items-center gap-2">
            <span className="grid size-5 shrink-0 place-items-center rounded-full bg-[#0d7d5f] text-[10px] font-bold text-white">{sequenceNumber}</span>
            {prefix && <p className="text-xs font-semibold text-[#9aa19e]">{formatActivityPrefix(prefix).replace(/:\s?$/, "")}</p>}
          </div>
          <textarea value={editingActivityText} onChange={(event) => setEditingActivityText(event.target.value)} className="h-20 w-full resize-none rounded-lg border border-[#d3dad7] bg-[#f8faf9] px-2 py-1.5 text-sm outline-none focus:border-[#0d7d5f]" autoFocus />
          <div className="mt-2 flex justify-end gap-2">
            <button type="button" onClick={cancelEditingActivity} disabled={savingActivityEdit} className="inline-flex items-center gap-1 rounded-lg border border-[#d3dad7] px-2.5 py-1 text-xs font-bold text-[#68716d] hover:bg-[#f7faf9] disabled:opacity-50"><X className="size-3" /> Cancel</button>
            <button type="button" onClick={() => void saveActivityEdit()} disabled={savingActivityEdit} className="inline-flex items-center gap-1 rounded-lg bg-[#0d7d5f] px-2.5 py-1 text-xs font-bold text-white hover:bg-[#0b6b51] disabled:opacity-50">{savingActivityEdit ? <Loader2 className="size-3 animate-spin" /> : <Save className="size-3" />} Save</button>
          </div>
        </div>
      )
    }
    return (
      <div key={index} className="group flex items-start justify-between gap-2 rounded-lg border border-[#edf1ef] bg-[#f7faf9] px-3 py-2 text-sm text-[#42504a]">
        <div className="flex min-w-0 flex-1 items-start gap-2">
          <span className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-full bg-[#dfe7e3] text-[10px] font-bold text-[#52625b]">{sequenceNumber}</span>
          <span className="min-w-0 flex-1 whitespace-pre-wrap">{prefix ? `${formatActivityPrefix(prefix)}${message}` : note}</span>
        </div>
        {prefix && (
          <button type="button" title="Edit this note" aria-label="Edit this note" onClick={() => startEditingActivity(index, message)} className="shrink-0 rounded-md p-1 text-[#9aa19e] opacity-0 transition group-hover:opacity-100 hover:bg-[#edf1ef] hover:text-[#0d7d5f]">
            <Pencil className="size-3.5" />
          </button>
        )}
      </div>
    )
  }

  return (
    <main className="space-y-6 p-5 sm:p-8">
      <header className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex items-start gap-4">
          <Link href="/dashboard/journeys" className="mt-1 inline-flex size-10 items-center justify-center rounded-lg border border-[#d9dfdc] bg-white text-[#35443e] hover:bg-[#edf3f0]">
            <ArrowLeft className="size-4" />
          </Link>
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#07845f]">Booking</p>
            <h1 className="mt-2 font-brand flex flex-wrap items-center gap-3 text-3xl font-bold text-[#17201c]">
              {booking.pilgrimName || "Pilgrim"}
              <span className={`inline-flex items-center rounded-full px-2.5 py-1 text-[11px] font-bold uppercase tracking-[0.04em] ${stageTone(booking.currentJourneyStage)}`}>{(booking.currentJourneyStage || "").replaceAll("_", " ")}</span>
            </h1>
            <p className="mt-2 text-sm text-[#68716d]">{booking.bookingRef || `#${booking.id}`} · {booking.packageName || "Package unavailable"}</p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {booking.userId && (
            <ConciergeCallWidget
              customerId={booking.userId}
              customerName={booking.pilgrimName || "Pilgrim"}
              customerPhone={booking.pilgrimPhone}
              bookingId={booking.id}
            />
          )}
          {booking.status === "pending" && (
            <button type="button" onClick={() => void cancelBooking()} disabled={cancelling} className="inline-flex items-center gap-2 rounded-lg border border-[#f4d0ca] bg-[#fff0ee] px-4 py-2.5 text-sm font-bold text-[#a43229] hover:bg-[#fddedb] disabled:opacity-50">
              {cancelling ? <Loader2 className="size-4 animate-spin" /> : <Trash2 className="size-4" />}
              Cancel booking
            </button>
          )}
        </div>
      </header>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-xl border border-[#dbe2de] bg-white p-4">
          <div className="flex items-center justify-between gap-3">
            <span className="text-[11px] font-bold uppercase tracking-[0.1em] text-[#78817d]">Pilgrims</span>
            <UserRound className="size-4 text-[#0f74c1]" />
          </div>
          <p className="mt-4 text-3xl font-bold text-[#17201c]">{booking.numberOfPilgrims ?? 1}</p>
        </div>
        <div className="rounded-xl border border-[#dbe2de] bg-white p-4">
          <div className="flex items-center justify-between gap-3">
            <span className="text-[11px] font-bold uppercase tracking-[0.1em] text-[#78817d]">Total amount</span>
            <Banknote className="size-4 text-[#8a6500]" />
          </div>
          <p className="mt-4 text-2xl font-bold text-[#17201c]">{formatNaira(booking.paymentBreakdown?.totalAmountPayable ?? booking.totalAmountPayable ?? booking.totalAmount)}</p>
        </div>
        <div className="rounded-xl border border-[#dbe2de] bg-white p-4">
          <div className="flex items-center justify-between gap-3">
            <span className="text-[11px] font-bold uppercase tracking-[0.1em] text-[#78817d]">Balance</span>
            <PackageIcon className="size-4 text-[#07845f]" />
          </div>
          <p className={`mt-4 text-2xl font-bold ${balance > 0 ? "text-[#a43229]" : "text-[#0c6b50]"}`}>{formatNaira(balance > 0 ? balance : 0)}</p>
        </div>
        <div className="rounded-xl border border-[#dbe2de] bg-white p-4">
          <div className="flex items-center justify-between gap-3">
            <span className="text-[11px] font-bold uppercase tracking-[0.1em] text-[#78817d]">Departure</span>
            <Calendar className="size-4 text-[#0f74c1]" />
          </div>
          <p className="mt-4 text-lg font-bold text-[#17201c]">{formatDate(booking.departureDate)}</p>
        </div>
      </div>

      <BookingJourneyTracker stage={booking.currentJourneyStage} />

      <section className="rounded-2xl border border-[#cfeee0] bg-[#f5fbf8] p-5 shadow-sm">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.1em] text-[#07845f]">Current action</p>
            <h2 className="mt-2 font-brand text-xl font-bold text-[#17201c]">{action.nextAction}</h2>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex w-fit rounded-full border border-[#cfeee0] bg-white px-3 py-1 text-xs font-bold text-[#0c6b50]">{action.owner}</span>
            <button type="button" onClick={() => { setActiveTab("overview"); setActionWorkspaceOpen(true); window.setTimeout(() => document.getElementById("action-workspace")?.scrollIntoView({ behavior: "smooth", block: "start" }), 0) }} className="inline-flex items-center rounded-lg bg-[#0d7d5f] px-3 py-2 text-xs font-bold text-white hover:bg-[#0b6b51]">Open action workspace</button>
          </div>
        </div>
        <div className="mt-4 grid gap-3 text-sm sm:grid-cols-2">
          <div className="rounded-xl border border-[#dbeee4] bg-white p-3"><p className="text-xs font-bold uppercase tracking-[0.06em] text-[#78817d]">Waiting for</p><p className="mt-1 font-semibold text-[#32443d]">{action.waitingFor}</p></div>
          <div className="rounded-xl border border-[#dbeee4] bg-white p-3"><p className="text-xs font-bold uppercase tracking-[0.06em] text-[#78817d]">Last stage update</p><p className="mt-1 font-semibold text-[#32443d]">{formatDate(booking.stageEnteredAt)}</p></div>
        </div>
      </section>

      <div className="border-b border-[#d9dfdc]">
        <nav className="flex gap-1 overflow-x-auto">
          {tabs.map((tab) => {
            const Icon = tab.icon
            const isActive = activeTab === tab.id
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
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
        <div className="grid gap-6 xl:grid-cols-[320px_1fr]">
          <aside className="space-y-5">
            <section className="rounded-2xl border border-[#dbe2de] bg-white p-5">
              <h3 className="font-brand text-lg font-bold text-[#17201c]">Contact</h3>
              <div className="mt-4 space-y-3 text-sm text-[#68716d]">
                <div className="flex items-start gap-3"><Mail className="mt-0.5 size-4 text-[#66716c]" /> <span className="break-all">{booking.pilgrimEmail || "No email"}</span></div>
                <div className="flex items-start gap-3"><Phone className="mt-0.5 size-4 text-[#66716c]" /> <span>{booking.pilgrimPhone || "No phone"}</span></div>
                <div className="flex items-start gap-3"><PackageIcon className="mt-0.5 size-4 text-[#66716c]" /> <span>{booking.operatorName || "Unknown partner"}</span></div>
                <div className="flex items-start gap-3"><Calendar className="mt-0.5 size-4 text-[#66716c]" /> <span>Booked {formatDate(booking.createdAt)}</span></div>
              </div>
            </section>

            <section className="rounded-2xl border border-[#dbe2de] bg-white p-5">
              <h3 className="font-brand text-lg font-bold text-[#17201c]">Apply surcharge</h3>
              <p className="mt-1 text-xs text-[#7b8580]">Adds to the balance the traveller owes and notifies them. If they had paid in full, their payment step reopens. <strong>The reason is shown to the traveller</strong>, so write it for them (e.g. &quot;Hotel upgrade to Makkah Clock Tower&quot;).</p>
              <div className="mt-3 space-y-2">
                <input type="number" value={surchargeAmount} onChange={(event) => setSurchargeAmount(event.target.value)} placeholder="Amount (₦)" className="h-10 w-full rounded-lg border border-[#d3dad7] bg-[#f8faf9] px-3 text-sm outline-none focus:border-[#0d7d5f]" />
                <textarea value={surchargeReason} onChange={(event) => setSurchargeReason(event.target.value)} placeholder="Reason the traveller will see" className="h-20 w-full resize-none rounded-lg border border-[#d3dad7] bg-[#f8faf9] px-3 py-2 text-sm outline-none focus:border-[#0d7d5f]" />
                <button type="button" onClick={() => void applySurcharge()} disabled={savingSurcharge} className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-[#8a6500] px-4 text-sm font-bold text-white hover:bg-[#725300] disabled:opacity-50">
                  {savingSurcharge ? <Loader2 className="size-4 animate-spin" /> : null} Apply surcharge
                </button>
              </div>
            </section>
          </aside>

          <div id="action-workspace" className="space-y-6">
            {booking.userId && (
              <CallHistoryAndCtaPanel
                customerId={booking.userId}
                bookingId={booking.id}
              />
            )}
            {!actionWorkspaceOpen && (
              <div className="rounded-2xl border border-dashed border-[#cbdad3] bg-[#f8fbf9] p-5 text-sm text-[#68716d]">
                The operational workspace is closed. Use <span className="font-bold text-[#0d7d5f]">Open action workspace</span> above when you are ready to update the stage, record notes, or schedule a follow-up.
              </div>
            )}
            {actionWorkspaceOpen && <>
            <section className="rounded-2xl border border-[#dbe2de] bg-white p-5 shadow-sm">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div><h2 className="font-brand text-lg font-bold text-[#17201c]">Stage & concierge</h2><p className="mt-1 text-sm text-[#68716d]">{guidance.meaning}</p></div>
                {guidance.tab && <button type="button" onClick={() => setActiveTab(guidance.tab!)} className="inline-flex w-fit items-center rounded-lg border border-[#b9d8ca] bg-[#f5fbf8] px-3 py-2 text-xs font-bold text-[#0d7d5f]">Open {guidance.tab === "documents" ? "documents" : guidance.tab === "payments" ? "payments" : "visa progress"}</button>}
              </div>
              <div className="mt-4 rounded-xl border border-[#dbeee4] bg-[#f5fbf8] p-3 text-sm text-[#42504a]"><span className="font-bold text-[#0d7d5f]">Before advancing:</span> {guidance.beforeAdvancing}</div>
              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-bold uppercase tracking-[0.06em] text-[#78817d]">Advanced stage override</label>
                  <AppSelect value={stage} onValueChange={setStage} options={officialStages} />
                  <p className="mt-1 text-xs text-[#9aa39e]">Use only after completing the current stage or recording an exception.</p>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold uppercase tracking-[0.06em] text-[#78817d]">Assigned concierge</label>
                  <input value={concierge} onChange={(event) => setConcierge(event.target.value)} placeholder="e.g. Sarah Smith" className="h-11 w-full rounded-lg border border-[#d3dad7] bg-[#f8faf9] px-3 text-sm outline-none focus:border-[#0d7d5f]" />
                </div>
              </div>
              <div className="mt-3">
                <div className="mb-1 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between"><label htmlFor="stage-note" className="block text-xs font-bold uppercase tracking-[0.06em] text-[#78817d]">Notes (optional)</label><select aria-label="Insert a note template" value={selectedStageTemplate} onChange={(event) => { const template = noteTemplates.stageNotes.find((item) => item.title === event.target.value); setSelectedStageTemplate(event.target.value); if (template) setStageNotes(template.text) }} className="h-8 max-w-full rounded-md border border-[#d3dad7] bg-white px-2 text-xs font-semibold text-[#52625b] outline-none focus:border-[#0d7d5f]"><option value="">Insert common note...</option>{noteTemplates.stageNotes.map((template) => <option key={template.title} value={template.title}>{template.title}</option>)}</select></div>
                <textarea id="stage-note" value={stageNotes} onChange={(event) => setStageNotes(event.target.value)} placeholder="Add a note about this update…" className="h-20 w-full resize-none rounded-lg border border-[#d3dad7] bg-[#f8faf9] px-3 py-2 text-sm outline-none focus:border-[#0d7d5f]" />
              </div>
              <button type="button" onClick={() => void saveStage()} disabled={savingStage} className="mt-3 inline-flex h-11 items-center justify-center gap-2 rounded-lg bg-[#0d7d5f] px-5 text-sm font-bold text-white hover:bg-[#0b6b51] disabled:opacity-50">
                {savingStage ? <Loader2 className="size-4 animate-spin" /> : <Save className="size-4" />} Save changes
              </button>
            </section>

            <section className="rounded-2xl border border-[#dbe2de] bg-white p-5 shadow-sm">
              <h2 className="font-brand flex items-center gap-2 text-lg font-bold text-[#17201c]"><MessageSquare className="size-4 text-[#0d7d5f]" /> Follow-ups</h2>
              <div className="mt-4 flex flex-col gap-3 sm:flex-row">
                <div className="flex-1"><div className="mb-1 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between"><label htmlFor="follow-up-note" className="text-xs font-bold uppercase tracking-[0.06em] text-[#78817d]">Follow-up note</label><select aria-label="Insert a follow-up template" value={selectedFollowUpTemplate} onChange={(event) => { const template = noteTemplates.followUps.find((item) => item.title === event.target.value); setSelectedFollowUpTemplate(event.target.value); if (template) setFollowUpNotes(template.text) }} className="h-8 max-w-full rounded-md border border-[#d3dad7] bg-white px-2 text-xs font-semibold text-[#52625b] outline-none focus:border-[#0d7d5f]"><option value="">Insert common follow-up...</option>{noteTemplates.followUps.map((template) => <option key={template.title} value={template.title}>{template.title}</option>)}</select></div><textarea id="follow-up-note" value={followUpNotes} onChange={(event) => setFollowUpNotes(event.target.value)} placeholder="Summarize the conversation or action taken…" className="h-20 w-full resize-none rounded-lg border border-[#d3dad7] bg-[#f8faf9] px-3 py-2 text-sm outline-none focus:border-[#0d7d5f]" /></div>
                <div className="flex flex-col gap-2 sm:w-48">
                  <input type="date" value={nextFollowUpAt} onChange={(event) => setNextFollowUpAt(event.target.value)} className="h-11 w-full rounded-lg border border-[#d3dad7] bg-[#f8faf9] px-3 text-sm outline-none focus:border-[#0d7d5f]" />
                  <button type="button" onClick={() => void saveFollowUp()} disabled={savingFollowUp} className="inline-flex h-11 items-center justify-center gap-2 rounded-lg bg-[#0d7d5f] px-4 text-sm font-bold text-white hover:bg-[#0b6b51] disabled:opacity-50">
                    {savingFollowUp ? <Loader2 className="size-4 animate-spin" /> : "Save"}
                  </button>
                </div>
              </div>
              {activity.length > 0 && (
                <div className="mt-5 border-t border-[#edf1ef] pt-4">
                  <div className="flex items-center justify-between gap-3"><p className="text-xs font-bold uppercase tracking-[0.08em] text-[#78817d]">Recent activity</p><button type="button" onClick={() => setActivityOpen(true)} className="text-xs font-bold text-[#0d7d5f] hover:underline">View message sequence ({activity.length})</button></div>
                  <div className="mt-3 space-y-2">{activity.slice(0, 3).map((note, index) => renderActivityRow(note, index))}</div>
                </div>
              )}
            </section>
            </>}
          </div>
        </div>
      )}

      {passportPrompt && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-[#17201c]/35 p-5" role="dialog" aria-modal="true" aria-label="Passport details">
          <form
            className="w-full max-w-md rounded-2xl border border-[#dbe2de] bg-white p-5 shadow-xl"
            onSubmit={(event) => {
              event.preventDefault()
              const details = { documentNumber: passportForm.documentNumber.trim().toUpperCase(), expiryDate: passportForm.expiryDate }
              if (!details.documentNumber || !details.expiryDate) return
              const { upload } = passportPrompt
              setPassportPrompt(null)
              void upload(details)
            }}
          >
            <p className="text-[11px] font-bold uppercase tracking-[0.1em] text-[#07845f]">Passport details</p>
            <h2 className="mt-1 font-brand text-xl font-bold text-[#17201c]">Copy these from the passport</h2>
            <p className="mt-1 text-sm text-[#68716d]">Needed to remind the traveller before it expires and to check the 6-month rule. File: {passportPrompt.file.name}</p>
            <label className="mt-4 block text-xs font-bold text-[#17201c]">Passport number
              <input required value={passportForm.documentNumber} onChange={(event) => setPassportForm((current) => ({ ...current, documentNumber: event.target.value }))} placeholder="e.g. A01234567" pattern="[A-Za-z0-9-]{5,20}" className="mt-1 h-11 w-full rounded-lg border border-[#d3dad7] bg-[#f8faf9] px-3 text-sm uppercase outline-none focus:border-[#0d7d5f]" />
            </label>
            <label className="mt-3 block text-xs font-bold text-[#17201c]">Expiry date
              <input required type="date" min={new Date().toISOString().slice(0, 10)} value={passportForm.expiryDate} onChange={(event) => setPassportForm((current) => ({ ...current, expiryDate: event.target.value }))} className="mt-1 h-11 w-full rounded-lg border border-[#d3dad7] bg-[#f8faf9] px-3 text-sm outline-none focus:border-[#0d7d5f]" />
            </label>
            <div className="mt-5 flex justify-end gap-2">
              <button type="button" onClick={() => setPassportPrompt(null)} className="rounded-lg border border-[#d3dad7] px-4 py-2 text-sm font-bold text-[#68716d]">Cancel</button>
              <button type="submit" className="rounded-lg bg-[#0d7d5f] px-4 py-2 text-sm font-bold text-white">Upload passport</button>
            </div>
          </form>
        </div>
      )}

      {activityOpen && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-[#17201c]/35 p-5" role="dialog" aria-modal="true" aria-label="Booking activity sequence">
          <div className="max-h-[80vh] w-full max-w-2xl overflow-hidden rounded-2xl border border-[#dbe2de] bg-white shadow-xl">
            <div className="flex items-start justify-between gap-4 border-b border-[#edf1ef] p-5"><div><p className="text-[11px] font-bold uppercase tracking-[0.1em] text-[#07845f]">Booking activity</p><h2 className="mt-1 font-brand text-xl font-bold text-[#17201c]">Conversation and action sequence</h2><p className="mt-1 text-sm text-[#68716d]">Saved notes and follow-ups, newest first.</p></div><button type="button" onClick={() => setActivityOpen(false)} className="text-sm font-bold text-[#68716d] hover:text-[#17201c]">Close</button></div>
            <div className="max-h-[60vh] space-y-3 overflow-y-auto p-5">{activity.map((note, index) => renderActivityRow(note, index))}</div>
          </div>
        </div>
      )}

      {activeTab === "payments" && (
        <PaymentsTab data={payments} loading={paymentsLoading} />
      )}

      {activeTab === "documents" && (
        <section className="rounded-2xl border border-[#dbe2de] bg-white p-5 shadow-sm">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <h2 className="font-brand text-lg font-bold text-[#17201c]">Document checklist</h2>
              <p className="mt-1 text-sm text-[#68716d]">
                Documents are stored in each traveller&apos;s secure Travel Docs vault and reused on future trips. Uploads here go straight into the vault as verified. Open the Travelers tab to view files.
              </p>
            </div>
            {checklist && (
              <span className="inline-flex shrink-0 rounded-full border border-[#dbe2de] bg-[#f7faf9] px-3 py-1 text-xs font-bold text-[#36413d]">
                {checklist.ready} of {checklist.total} ready
              </span>
            )}
          </div>

          <h3 className="mt-6 text-sm font-bold text-[#17201c]">What this trip needs</h3>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            {documentRequirements.map((req) => {
              const flag = review[req.key]?.status || ""
              const value = ["not_applicable", "to_be_issued"].includes(flag) ? flag : req.alwaysRequired || flag ? "required" : "not_applicable"
              return (
                <div key={req.key} className="rounded-xl border border-[#dbe2de] p-3">
                  <p className="text-sm font-bold text-[#17201c]">{req.label}</p>
                  <p className="mt-0.5 text-xs text-[#7b8580]">{req.hint}</p>
                  <AppSelect
                    value={value}
                    onValueChange={(next) => void saveDocumentReview(req.key, next)}
                    disabled={docSaving === req.key}
                    className="mt-2 h-10"
                    options={requirementOptions(req.alwaysRequired)}
                  />
                </div>
              )
            })}
          </div>

          <h3 className="mt-6 text-sm font-bold text-[#17201c]">Status per traveller</h3>
          {checklistLoading && !checklist ? (
            <div className="mt-4"><Loader2 className="size-5 animate-spin text-[#0d7d5f]" /></div>
          ) : !checklist ? (
            <p className="mt-3 text-sm text-[#a43229]">Could not load the checklist.</p>
          ) : (
            <div className="mt-3 space-y-4">
              {checklist.travelersNotAddedYet > 0 && (
                <p className="rounded-lg border border-[#f1e0a9] bg-[#fff6dc] px-3 py-2 text-xs font-semibold text-[#7a5400]">
                  {checklist.travelersNotAddedYet} traveller{checklist.travelersNotAddedYet === 1 ? "" : "s"} on this booking not added yet. Add them in the Travelers tab to track their documents.
                </p>
              )}
              {checklist.travelers.map((traveler) => (
                <div key={traveler.travelerId} className="rounded-xl border border-[#dbe2de]">
                  <div className="border-b border-[#edf1ef] px-4 py-3">
                    <p className="font-bold text-[#17201c]">{traveler.fullName}</p>
                    <p className="text-xs text-[#7b8580]">{traveler.isAccountHolder ? "Account holder" : traveler.relationship || "Companion"}</p>
                  </div>
                  <div className="divide-y divide-[#edf1ef]">
                    {traveler.items.map((item) => {
                      const view = checklistStatusView[item.status]
                      const savingKey = `${item.key}:${traveler.isAccountHolder ? "self" : traveler.travelerId}`
                      const busy = docSaving === savingKey || (item.documentId !== null && docSaving === item.documentId)
                      return (
                        <div key={item.key} className="flex flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
                          <div>
                            <p className="text-sm font-semibold text-[#17201c]">{item.label}</p>
                            <span className={`mt-1 inline-flex rounded-full border px-2.5 py-0.5 text-xs font-bold ${view.tone}`}>{view.label}</span>
                            {item.note && <p className="mt-1 text-xs text-[#a43229]">{item.note}</p>}
                            {item.expiryDate && <p className="mt-1 text-xs text-[#7b8580]">Expires {item.expiryDate}</p>}
                            {item.fromVault && <p className="mt-1 text-xs font-semibold text-[#0d7d5f]">Reused from the traveller&apos;s vault</p>}
                          </div>
                          <div className="flex flex-wrap items-center gap-2">
                            {item.status === "pending_review" && item.documentId && (
                              <>
                                <button type="button" disabled={busy} onClick={() => void reviewTravelDocument(item.documentId!, "verify")} className="inline-flex h-9 items-center rounded-lg bg-[#0d7d5f] px-3 text-xs font-bold text-white hover:bg-[#0b6b51] disabled:opacity-50">Verify</button>
                                <button type="button" disabled={busy} onClick={() => void reviewTravelDocument(item.documentId!, "reject")} className="inline-flex h-9 items-center rounded-lg border border-[#f4d0ca] bg-white px-3 text-xs font-bold text-[#a43229] hover:bg-[#fff0ee] disabled:opacity-50">Needs new copy</button>
                              </>
                            )}
                            {item.status !== "to_be_issued" && (
                              <label className={`inline-flex h-9 cursor-pointer items-center gap-2 rounded-lg border border-[#d3dad7] bg-[#f8faf9] px-3 text-xs font-bold text-[#35443e] hover:bg-[#edf3f0] ${busy ? "pointer-events-none opacity-60" : ""}`}>
                                {busy ? <Loader2 className="size-4 animate-spin" /> : <Upload className="size-4" />}
                                {item.documentId ? "Replace in vault" : "Upload to vault"}
                                <input
                                  type="file"
                                  accept="image/jpeg,image/png,.pdf"
                                  className="sr-only"
                                  disabled={busy}
                                  onChange={(event) => {
                                    const file = event.target.files?.[0]
                                    event.target.value = ""
                                    if (!file) return
                                    const target = traveler.isAccountHolder ? undefined : traveler.travelerId
                                    if (item.key === "passport") askPassportDetails(file, (details) => uploadDocument(item.key, file, target, details))
                                    else void uploadDocument(item.key, file, target)
                                  }}
                                />
                              </label>
                            )}
                          </div>
                        </div>
                      )
                    })}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {activeTab === "visa" && (
        <section className="rounded-2xl border border-[#dbe2de] bg-white p-5 shadow-sm">
          <TitleWithHelp guide={visaHelp}>Visa progress</TitleWithHelp>
          {!visaFeatureEnabled ? (
            <p className="mt-3 text-sm text-[#7b8580]">Visa progress tracking is currently disabled platform-wide.</p>
          ) : (
            <>
              <p className="mt-1 text-sm text-[#68716d]">Visas are tracked per traveller. Tick the travellers in this batch, choose the status, and save. The account holder gets one notification.</p>
              {travelersLoading && travelers.length === 0 ? (
                <div className="mt-4"><Loader2 className="size-5 animate-spin text-[#0d7d5f]" /></div>
              ) : (
                <div className="mt-4 overflow-hidden rounded-xl border border-[#dbe2de]">
                  {(() => {
                    const travellingList = travelers.filter((traveler) => traveler.travelling !== false)
                    const allSelected = travellingList.length > 0 && travellingList.every((traveler) => visaSelection.includes(traveler.id))
                    return (
                      <>
                        <label className="flex items-center gap-3 border-b border-[#edf1ef] bg-[#f8faf9] px-4 py-2.5 text-xs font-bold uppercase tracking-[0.06em] text-[#78817d]">
                          <input type="checkbox" checked={allSelected} onChange={() => setVisaSelection(allSelected ? [] : travellingList.map((traveler) => traveler.id))} />
                          Select all travellers
                        </label>
                        {travellingList.length === 0 && <p className="px-4 py-3 text-sm text-[#68716d]">No travellers yet. Add them on the Travelers tab.</p>}
                        {travellingList.map((traveler) => {
                          const visa = traveler.visaProgress
                          const status = visa?.status || "NOT_STARTED"
                          const tone = status === "APPROVED" ? "border-[#bfe5d4] bg-[#eef8f3] text-[#0d7d5f]" : status === "REJECTED_OR_DELAYED" || status === "ADDITIONAL_INFORMATION_REQUIRED" ? "border-[#f4d0ca] bg-[#fdf1ef] text-[#a43229]" : "border-[#dbe2de] bg-[#f8faf9] text-[#4b5551]"
                          return (
                            <label key={traveler.id} className="flex items-center gap-3 border-b border-[#edf1ef] px-4 py-3 last:border-b-0">
                              <input
                                type="checkbox"
                                checked={visaSelection.includes(traveler.id)}
                                onChange={() => setVisaSelection((current) => current.includes(traveler.id) ? current.filter((value) => value !== traveler.id) : [...current, traveler.id])}
                              />
                              <div className="min-w-0 flex-1">
                                <p className="text-sm font-bold text-[#17201c]">{traveler.fullName}{traveler.isMainApplicant && <span className="ml-2 text-xs font-semibold text-[#0d7d5f]">Main applicant</span>}</p>
                                <p className="text-xs text-[#7b8580]">{[visa?.applicationNumber ? `App. no. ${visa.applicationNumber}` : null, visa?.updatedAt ? `Updated ${formatDateTime(visa.updatedAt)}` : null].filter(Boolean).join(" · ") || "No update yet"}</p>
                              </div>
                              <span className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${tone}`}>{status.replaceAll("_", " ")}</span>
                            </label>
                          )
                        })}
                      </>
                    )
                  })()}
                </div>
              )}
              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-bold uppercase tracking-[0.06em] text-[#78817d]">New status</label>
                  <AppSelect
                    value={travelerVisaForm.status}
                    onValueChange={(next) => setTravelerVisaForm((current) => ({ ...current, status: next }))}
                    options={visaStatusOptions.map((option) => ({ value: option, label: option.replaceAll("_", " ") }))}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold uppercase tracking-[0.06em] text-[#78817d]">Application number {visaSelection.length > 1 && <span className="normal-case tracking-normal">(one traveller at a time)</span>}</label>
                  <input disabled={visaSelection.length !== 1} value={travelerVisaForm.applicationNumber} onChange={(event) => setTravelerVisaForm((current) => ({ ...current, applicationNumber: event.target.value }))} className="h-11 w-full rounded-lg border border-[#d3dad7] bg-[#f8faf9] px-3 text-sm outline-none focus:border-[#0d7d5f] disabled:opacity-50" />
                </div>
              </div>
              <div className="mt-3">
                <label className="mb-1 block text-xs font-bold uppercase tracking-[0.06em] text-[#78817d]">Customer-visible update</label>
                <textarea value={travelerVisaForm.note} onChange={(event) => setTravelerVisaForm((current) => ({ ...current, note: event.target.value }))} placeholder="What was confirmed and what happens next?" className="h-20 w-full resize-none rounded-lg border border-[#d3dad7] bg-[#f8faf9] px-3 py-2 text-sm outline-none focus:border-[#0d7d5f]" />
              </div>
              <button type="button" onClick={() => void saveTravelerVisa()} disabled={savingVisa || visaSelection.length === 0} className="mt-3 inline-flex h-11 items-center justify-center gap-2 rounded-lg bg-[#0d7d5f] px-5 text-sm font-bold text-white hover:bg-[#0b6b51] disabled:opacity-50">
                {savingVisa ? <Loader2 className="size-4 animate-spin" /> : <Save className="size-4" />}
                {visaSelection.length > 0 ? `Update ${visaSelection.length} traveller${visaSelection.length > 1 ? "s" : ""} & notify` : "Select travellers to update"}
              </button>

              {(booking.visaProgress?.history?.length ?? 0) > 0 && (
                <div className="mt-6 space-y-3 border-t border-[#edf1ef] pt-4">
                  <h3 className="text-sm font-bold text-[#17201c]">Update history</h3>
                  {[...(booking.visaProgress?.history || [])].reverse().map((entry, index) => (
                    <div key={index} className="border-l-2 border-[#0d7d5f] pl-3 text-sm">
                      <p className="font-bold text-[#17201c]">{entry.status.replaceAll("_", " ")}</p>
                      {entry.note && <p className="mt-0.5 text-[#68716d]">{entry.note}</p>}
                      <p className="mt-0.5 text-xs text-[#9aa39e]">{formatDateTime(entry.updatedAt)} · {entry.updatedBy || "UfitGo Operations"}</p>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}
        </section>
      )}

      {activeTab === "operator" && id && <OperatorReleasePanel bookingId={String(id)} onToast={showToast} />}
      {activeTab === "operator" && id && (
        <RiskScreeningReleasePanel bookingId={String(id)} featureEnabled={riskScreeningEnabled} onToast={showToast} />
      )}

      {activeTab === "travelers" && (
        <section className="rounded-2xl border border-[#dbe2de] bg-white p-5 shadow-sm">
          <TitleWithHelp guide={travelersHelp}>Travelers & travel documents</TitleWithHelp>
          <p className="mt-1 text-sm text-[#68716d]">Fill each traveller from their passport data page. Only the main applicant&apos;s documents go to their personal Travel Docs vault; everyone else&apos;s stay on this booking. When you&apos;re satisfied with what you&apos;ve collected, release them on the <button type="button" onClick={() => setActiveTab("operator")} className="font-bold text-[#0d7d5f] hover:underline">Share with operator</button> tab.</p>
          {travelersMeta && (
            <div className="mt-4 flex flex-wrap items-center gap-3">
              <label className="inline-flex items-center gap-2 rounded-lg border border-[#dbe2de] px-3 py-2 text-sm text-[#17201c]">
                <input type="checkbox" checked={travelersMeta.accountHolderTravelling} onChange={(event) => void setAccountHolderTravelling(event.target.checked)} />
                Account holder is travelling on this trip
              </label>
              {travelersMeta.travellingCount !== travelersMeta.expectedTravelers && (
                <span className="rounded-lg border border-[#f3dfb0] bg-[#fff8e6] px-3 py-2 text-xs font-semibold text-[#8a5a00]">
                  Booked for {travelersMeta.expectedTravelers} traveller{travelersMeta.expectedTravelers === 1 ? "" : "s"}, {travelersMeta.travellingCount} added. This won&apos;t block anything.
                </span>
              )}
            </div>
          )}

          {travelersLoading ? (
            <div className="mt-6"><Loader2 className="size-6 animate-spin text-[#0d7d5f]" /></div>
          ) : (
            <div className="mt-5 space-y-4">
              {travelers.map((traveler) => {
                const docs = travelerDocs[traveler.id] || []
                return (
                  <div key={traveler.id} className={`rounded-xl border border-[#dbe2de] p-4 ${traveler.travelling === false ? "opacity-60" : ""}`}>
                    <div className="flex items-start justify-between gap-4">
                      <div>
                        <h3 className="font-bold text-[#17201c]">
                          {traveler.fullName}
                          {traveler.isMainApplicant || traveler.linkedUserId ? (
                            <span className="ml-2 rounded-full bg-[#eef8f3] px-2 py-0.5 text-[11px] font-bold text-[#0d7d5f]">Main applicant · syncs to their vault</span>
                          ) : (
                            <span className="ml-2 rounded-full bg-[#f1f3f2] px-2 py-0.5 text-[11px] font-bold text-[#4b5551]">Co-traveller · this booking only</span>
                          )}
                          {traveler.travelling === false && <span className="ml-2 text-xs font-semibold text-[#8a5a00]">Not travelling</span>}
                        </h3>
                        <p className="mt-0.5 text-sm text-[#68716d]">
                          {[traveler.relationship, traveler.gender ? (traveler.gender === "MALE" ? "Male" : "Female") : null, traveler.dateOfBirth ? `Born ${String(traveler.dateOfBirth).slice(0, 10)}` : null, traveler.nationality].filter(Boolean).join(" · ") || "Passport details not entered yet"}
                        </p>
                      </div>
                      {!traveler.linkedUserId && (
                        <button type="button" onClick={() => void removeTraveler(traveler.id)} className="inline-flex items-center gap-1 text-xs font-bold text-[#a43229]">
                          <Trash2 className="size-3.5" /> Remove
                        </button>
                      )}
                    </div>

                    <div className="mt-3">
                      {editingTravelerId === traveler.id ? (
                        <div className="rounded-lg border border-[#dbe2de] bg-[#fbfcfb] p-3">
                          <TravelerDetailsForm
                            mode="edit"
                            initial={detailsFromTraveler(traveler)}
                            showRelationship={!traveler.linkedUserId}
                            onSubmit={(details) => saveTravelerDetails(traveler.id, details)}
                          />
                          <button type="button" onClick={() => setEditingTravelerId(null)} className="mt-2 text-xs font-bold text-[#68716d]">Cancel</button>
                        </div>
                      ) : (
                        <button type="button" onClick={() => setEditingTravelerId(traveler.id)} className="text-xs font-bold text-[#0d7d5f] hover:underline">
                          {traveler.firstName || traveler.lastName ? "Edit passport details" : "Enter passport details"}
                        </button>
                      )}
                    </div>

                    <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
                      {travelerDocTypes.map(({ type, label }) => {
                        const doc = docs.find((d) => d.type === type)
                        return (
                          <div key={type} className="rounded-lg border border-[#dbe2de] p-3 text-sm">
                            <p className="mb-2 font-semibold text-[#17201c]">{label}</p>
                            {doc ? (
                              <div className="space-y-2">
                                <span className={`inline-flex rounded-full border px-2 py-0.5 text-[11px] font-bold ${doc.status === "VERIFIED" ? checklistStatusView.verified.tone : doc.status === "REJECTED" ? checklistStatusView.needs_new_copy.tone : doc.status === "EXPIRED" ? checklistStatusView.expired.tone : checklistStatusView.pending_review.tone}`}>
                                  {doc.status === "VERIFIED" ? "Verified" : doc.status === "REJECTED" ? "New copy requested" : doc.status === "EXPIRED" ? "Expired" : "Needs review"}
                                </span>
                                {doc.status === "REJECTED" && doc.reviewNote && <p className="text-xs text-[#a43229]">{doc.reviewNote}</p>}
                                {(doc.documentNumber || doc.expiryDate) && <p className="text-xs text-[#68716d]">{doc.documentNumber && <>No. {doc.documentNumber}</>}{doc.documentNumber && doc.expiryDate && " · "}{doc.expiryDate && <>Expires {doc.expiryDate}</>}</p>}
                                <div className="flex items-center justify-between gap-2">
                                  <a href={doc.viewUrl} target="_blank" rel="noreferrer" className="text-xs font-bold text-[#0d7d5f] hover:underline">View file</a>
                                  <button type="button" onClick={() => void removeTravelerDocument(traveler.id, doc.id)} className="text-[#a43229]"><Trash2 className="size-4" /></button>
                                </div>
                                {doc.status === "PENDING_REVIEW" && (
                                  <div className="flex gap-2">
                                    <button type="button" disabled={docSaving === doc.id} onClick={() => void reviewTravelDocument(doc.id, "verify")} className="rounded-md bg-[#0d7d5f] px-2 py-1 text-[11px] font-bold text-white disabled:opacity-50">Verify</button>
                                    <button type="button" disabled={docSaving === doc.id} onClick={() => void reviewTravelDocument(doc.id, "reject")} className="rounded-md border border-[#f4d0ca] px-2 py-1 text-[11px] font-bold text-[#a43229] disabled:opacity-50">Needs new copy</button>
                                  </div>
                                )}
                              </div>
                            ) : (
                              <label className="inline-flex cursor-pointer items-center gap-1 text-xs font-bold text-[#0d7d5f]">
                                Upload
                                <input
                                  type="file"
                                  className="hidden"
                                  accept="image/*,.pdf"
                                  onChange={(event) => {
                                    const file = event.target.files?.[0]
                                    if (!file) return
                                    if (type === "PASSPORT") askPassportDetails(file, (details) => uploadTravelerDocument(traveler.id, type, file, details))
                                    else void uploadTravelerDocument(traveler.id, type, file)
                                  }}
                                />
                              </label>
                            )}
                          </div>
                        )
                      })}
                    </div>
                  </div>
                )
              })}
            </div>
          )}

          <div className="mt-4 rounded-xl border border-dashed border-[#d9dfdc] p-4">
            <div className="mb-1 flex items-center gap-1 text-sm font-bold text-[#17201c]"><UserPlus className="size-4" /> <span className="ml-1">Add a co-traveller</span><HelpButton guide={travelersHelp} label="What each field means" /></div>
            <TravelerDetailsForm mode="add" initial={emptyTravelerDetails} onSubmit={addTraveler} />
          </div>
        </section>
      )}
    </main>
  )
}
