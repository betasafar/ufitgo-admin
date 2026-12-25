"use client"

import Link from "next/link"
import { useEffect, useMemo, useState } from "react"
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  ChevronDown,
  Copy,
  ExternalLink,
  Inbox,
  Loader2,
  Plus,
  Send,
  Sparkles,
  Trash2,
} from "lucide-react"
import {
  DOCUMENT_CHECKLIST,
  INCLUSION_PRESETS,
  JOURNEY_DEFAULTS,
  composeChecklistText,
  composeLines,
  itineraryStagesForType,
  tierLabel,
  type PackageWizardType,
} from "../create/wizard/wizard-content"
import { useSavedTemplates, type Template } from "../create/package-template-data"
import { depositNoteText, planDeposit } from "@/lib/package-import"

type ServiceLevel = "standard" | "premium" | "luxury"
type PackageKind = "hajj" | "umrah" | "tour"

type AccommodationRow = { city: string; expectedStandard: string }

type ExtractedPackageCard = {
  tempId: string
  batchLabel: string
  operatorPackageLabel: string
  title: string
  type: PackageKind | null
  season: "ramadan" | null
  seasonYear: number | null
  price: number | null
  serviceLevel: ServiceLevel | null
  tierMismatchNote: string | null
  roomSharing: string | null
  accommodation: AccommodationRow[]
  description: string | null
  departureDate?: string | null
  returnDate?: string | null
  durationDays?: number | null
  seats?: number | null
  depositAmount?: number | null
  registrationCloseDate?: string | null
  finalPaymentDueDate?: string | null
  inclusions?: string[]
  exclusions?: string[]
  missingFields: string[]
  possibleDuplicateOf: { id: number; title: string } | null
}

type CardState = ExtractedPackageCard & {
  duplicateAcknowledged: boolean
  departureDate: string
  returnDate: string
  capacity: string
  registrationCloseDate: string
  finalPaymentDueDate: string
  depositText: string
  saving: "draft" | "publish" | null
  saved: { id: number; published: boolean } | null
  saveError: string | null
}

type Operator = { id: string | number; companyName?: string; tradingName?: string; email?: string }

// Persists the in-progress draft (operator, pasted text, and every card's current edits) across
// an accidental refresh. Scoped to sessionStorage (per-tab, cleared once the tab closes) rather
// than localStorage, since this is scratch work-in-progress, not something meant to persist
// indefinitely across unrelated sessions.
const DRAFT_STORAGE_KEY = "ufitgo-package-import-draft-v1"

type StoredDraft = { operatorId: string; text: string; cards: CardState[] }

function loadStoredDraft(): StoredDraft | null {
  try {
    const raw = sessionStorage.getItem(DRAFT_STORAGE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw);
    if (!parsed || !Array.isArray(parsed.cards)) return null
    return parsed as StoredDraft
  } catch {
    return null
  }
}

function toCardState(item: ExtractedPackageCard): CardState {
  return {
    ...item,
    duplicateAcknowledged: false,
    departureDate: item.departureDate ?? "",
    returnDate: item.returnDate ?? "",
    capacity: item.seats ? String(item.seats) : "",
    registrationCloseDate: item.registrationCloseDate ?? "",
    finalPaymentDueDate: item.finalPaymentDueDate ?? "",
    depositText: item.depositAmount ? String(item.depositAmount) : "",
    saving: null,
    saved: null,
    saveError: null,
  }
}

function cloneCardState(item: CardState): CardState {
  return { ...item, tempId: crypto.randomUUID(), saving: null, saved: null, saveError: null }
}

// How the matched tier was arrived at, purely for the admin's own confidence — not a number
// the model self-reported, since that would be unreliable. Mirrors the backend's own matching
// logic closely enough to explain its result.
function tierSource(card: Pick<CardState, "operatorPackageLabel" | "serviceLevel">): string {
  const label = card.operatorPackageLabel.toLowerCase()
  if (/standard|executive|gold|premium|platinum/.test(label)) return "Matched from your wording"
  if (card.serviceLevel) return "Inferred from hotel star ratings"
  return "Not stated — select a tier"
}

function isSavable(card: CardState): boolean {
  return Boolean(card.type && card.serviceLevel && (!card.possibleDuplicateOf || card.duplicateAcknowledged))
}

function isReady(card: CardState): boolean {
  return isSavable(card) && Boolean(card.roomSharing?.trim()) && card.accommodation.length > 0 && (card.price != null || Number(card.depositText) > 0)
}

function tierBadgeClass(level: ServiceLevel | null): string {
  if (level === "standard") return "bg-[#eef1ef] text-[#52605a]"
  if (level === "premium") return "bg-[#fdf1d6] text-[#8a6500]"
  if (level === "luxury") return "bg-[#efe9fb] text-[#5b3aa8]"
  return "bg-[#fff0ee] text-[#a43229]"
}


// Combines the operator's own stated per-city standards with their room-sharing text into the
// single free-text "accommodation" summary the backend requires before a package can publish.
function composeAccommodationSummary(accommodation: AccommodationRow[], roomSharing: string | null): string {
  const parts = accommodation
    .filter((row) => row.city.trim())
    .map((row) => `${row.city.trim()}: ${row.expectedStandard.trim() || "Standard not yet confirmed"} (not yet confirmed)`)
  if (roomSharing?.trim()) parts.push(`Room sharing: ${roomSharing.trim()}`)
  return parts.join(". ") || "Accommodation details to be confirmed."
}

function buildCreateFormData(card: CardState, template: Template): FormData {
  const type = (card.type ?? "umrah") as PackageWizardType
  const journeyDefaults = JOURNEY_DEFAULTS[type] ?? JOURNEY_DEFAULTS.tour
  const itineraryStageIds = type === "hajj" ? template.itineraryStageIds.hajj : type === "umrah" ? template.itineraryStageIds.umrah : []
  const itinerary = composeChecklistText(itineraryStagesForType(type), itineraryStageIds, template.itineraryNote)
  const requiredDocuments = composeChecklistText(DOCUMENT_CHECKLIST, template.documentIds, template.documentsNote)
  const statedInclusions = card.inclusions ?? []
  const inclusionsText = statedInclusions.length ? statedInclusions.join("\n") : composeLines(INCLUSION_PRESETS, template.inclusionIds, template.inclusionsNote)
  const statedExclusions = card.exclusions ?? []
  const exclusionsText = statedExclusions.length ? `${statedExclusions.map((line) => line.replace(/[.\s]+$/, "")).join(". ")}.` : template.exclusions
  const deposit = Number(card.depositText) || null
  const depositPlan = planDeposit(card.price, deposit)
  const accommodationSummary = composeAccommodationSummary(card.accommodation, card.roomSharing)
  const accommodationDetails = card.accommodation
    .filter((row) => row.city.trim())
    .map((row) => ({
      city: row.city.trim(),
      status: "unconfirmed" as const,
      ...(row.expectedStandard.trim() ? { expectedStandard: row.expectedStandard.trim() } : {}),
      ...(card.roomSharing?.trim() ? { roomSharing: card.roomSharing.trim() } : {}),
    }))

  const body = new FormData()
  body.append("title", card.title)
  body.append("description", card.description?.trim() || template.description)
  body.append("itinerary", itinerary)
  body.append("accommodation", accommodationSummary)
  body.append("accommodationDetails", JSON.stringify(accommodationDetails))
  body.append("servicesDisclosure", template.servicesNote || "Service details to be confirmed.")
  body.append("priceBasis", template.priceBasis)
  body.append("exclusions", exclusionsText)
  body.append("requiredDocuments", requiredDocuments)
  body.append("childPolicy", template.childPolicy)
  body.append("type", type)
  if (card.season) body.append("season", card.season)
  if (card.seasonYear && (type === "hajj" || card.season === "ramadan")) body.append("seasonYear", String(card.seasonYear))
  body.append("serviceLevel", card.serviceLevel || "standard")
  if (card.price) {
    body.append("price", String(card.price))
    body.append("priceOnRequest", "false")
  } else {
    body.append("priceOnRequest", "true")
    if (depositPlan.kind === "prebooking") body.append("prebookingAmount", String(depositPlan.amount))
  }
  body.append("duration", String(card.durationDays || journeyDefaults.duration))
  body.append("capacity", card.capacity.trim() ? String(Number(card.capacity)) : String(journeyDefaults.capacity))
  if (card.departureDate) body.append("departureDate", card.departureDate)
  if (card.returnDate) body.append("returnDate", card.returnDate)
  body.append("departingFrom", journeyDefaults.departingFrom)
  body.append("goingTo", journeyDefaults.goingTo)
  body.append("inclusions", JSON.stringify(inclusionsText.split("\n").map((line) => line.trim()).filter(Boolean)))
  if (card.registrationCloseDate) body.append("registrationCloseDate", card.registrationCloseDate)
  if (depositPlan.kind === "installment") {
    body.append("installmentEligible", "true")
    body.append("installmentSplitPercent", String(depositPlan.splitPercent))
    body.append("initialDeposit", String(depositPlan.initialDeposit))
    body.append("finalBalance", String(depositPlan.finalBalance))
    if (card.finalPaymentDueDate) body.append("finalPaymentDueDate", card.finalPaymentDueDate)
  } else if (deposit && depositPlan.kind === "note") {
    body.append("paymentNote", depositNoteText(deposit, card.registrationCloseDate))
  }
  body.append("status", "draft")
  body.append("salesStatus", "open")
  return body
}

export default function ImportPackagesWithAiPage() {
  const [operators, setOperators] = useState<Operator[]>([])
  const [operatorId, setOperatorId] = useState("")
  const [operatorQuery, setOperatorQuery] = useState("")
  const [text, setText] = useState("")
  const [extracting, setExtracting] = useState(false)
  const [extractError, setExtractError] = useState("")
  const [cards, setCards] = useState<CardState[]>([])
  const [expandedId, setExpandedId] = useState<string | null>(null)
  const [bulkRunning, setBulkRunning] = useState<"draft" | "publish" | null>(null)
  const [hydrated, setHydrated] = useState(false)
  const { templates, loading: templatesLoading } = useSavedTemplates()

  useEffect(() => {
    const stored = loadStoredDraft()
    const params = new URLSearchParams(window.location.search)
    const linkedOperatorId = params.get("operatorId")
    if (stored && (stored.cards.length || stored.text.trim())) {
      setCards(stored.cards)
      setText(stored.text || "")
      setOperatorId(stored.operatorId || linkedOperatorId || "")
    } else if (linkedOperatorId) {
      setOperatorId(linkedOperatorId)
    }
    setHydrated(true)
    fetch("/api/admin/operator-auth/operators?limit=100", { cache: "no-store" })
      .then(async (response) => {
        const payload = await response.json()
        const list = Array.isArray(payload?.data) ? payload.data : Array.isArray(payload) ? payload : []
        setOperators(list)
      })
      .catch(() => setExtractError("Unable to load operators"))
  }, [])

  // Keeps the draft in sync with sessionStorage so a refresh never loses extracted cards or the
  // pasted text; cleared entirely once there is nothing left worth restoring.
  useEffect(() => {
    if (!hydrated) return
    if (!cards.length && !text.trim()) {
      sessionStorage.removeItem(DRAFT_STORAGE_KEY)
      return
    }
    const draft: StoredDraft = { operatorId, text, cards }
    sessionStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(draft))
  }, [hydrated, operatorId, text, cards])

  const selectedOperator = operators.find((operator) => String(operator.id) === operatorId)
  const matchedOperators = useMemo(() => {
    const query = operatorQuery.trim().toLowerCase()
    return operators
      .filter((operator) => !query || [operator.companyName, operator.tradingName, operator.email].some((value) => value?.toLowerCase().includes(query)))
      .slice(0, 8)
  }, [operators, operatorQuery])

  const batches = useMemo(() => {
    const grouped = new Map<string, CardState[]>()
    for (const card of cards) {
      const list = grouped.get(card.batchLabel) || []
      list.push(card)
      grouped.set(card.batchLabel, list)
    }
    return Array.from(grouped.entries())
  }, [cards])

  const stats = useMemo(() => {
    const unsaved = cards.filter((card) => !card.saved)
    const readyCount = unsaved.filter(isReady).length
    return {
      total: cards.length,
      batches: batches.length,
      readyCount,
      savableCount: unsaved.filter(isSavable).length,
      toCheckCount: unsaved.length - readyCount,
    }
  }, [cards, batches])

  const tierCounts = useMemo(() => {
    const counts = { standard: 0, premium: 0, luxury: 0, unmatched: 0 }
    for (const card of cards) {
      if (card.serviceLevel) counts[card.serviceLevel] += 1
      else counts.unmatched += 1
    }
    return counts
  }, [cards])

  const duplicateFlags = useMemo(() => cards.filter((card) => card.possibleDuplicateOf && !card.duplicateAcknowledged && !card.saved), [cards])

  // A stable, visible "card #" matching each package's position among everything extracted so
  // far, independent of which batch it is grouped under.
  const cardIndex = useMemo(() => new Map(cards.map((card, index) => [card.tempId, index + 1])), [cards])

  async function extract() {
    if (!operatorId) { setExtractError("Choose an operator first."); return }
    if (!text.trim()) { setExtractError("Paste the operator's package text first."); return }
    setExtracting(true)
    setExtractError("")
    try {
      const response = await fetch("/api/admin/operator-auth/packages/extract-batch", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ operatorId: Number(operatorId), text }),
      })
      const payload = await response.json()
      if (!response.ok) throw new Error(payload?.details?.message || payload?.message || "Unable to extract packages from that text")
      const items: ExtractedPackageCard[] = Array.isArray(payload?.data) ? payload.data : []
      setCards((current) => [...current, ...items.map(toCardState)])
      setText("")
    } catch (error) {
      setExtractError(error instanceof Error ? error.message : "Unable to extract packages from that text")
    } finally {
      setExtracting(false)
    }
  }

  function startOver() {
    setCards([])
    setText("")
    setExtractError("")
    setExpandedId(null)
    sessionStorage.removeItem(DRAFT_STORAGE_KEY)
  }

  function updateCard(tempId: string, patch: Partial<CardState>) {
    setCards((current) => current.map((card) => (card.tempId === tempId ? { ...card, ...patch } : card)))
  }

  function updateAccommodationRow(tempId: string, index: number, patch: Partial<AccommodationRow>) {
    setCards((current) => current.map((card) => {
      if (card.tempId !== tempId) return card
      const accommodation = card.accommodation.map((row, rowIndex) => (rowIndex === index ? { ...row, ...patch } : row))
      return { ...card, accommodation }
    }))
  }

  function addAccommodationRow(tempId: string) {
    setCards((current) => current.map((card) => (card.tempId === tempId ? { ...card, accommodation: [...card.accommodation, { city: "", expectedStandard: "" }] } : card)))
  }

  function removeAccommodationRow(tempId: string, index: number) {
    setCards((current) => current.map((card) => (card.tempId !== tempId ? card : { ...card, accommodation: card.accommodation.filter((_, rowIndex) => rowIndex !== index) })))
  }

  function duplicateCard(tempId: string) {
    setCards((current) => {
      const index = current.findIndex((card) => card.tempId === tempId)
      if (index === -1) return current
      const next = [...current]
      next.splice(index + 1, 0, cloneCardState(current[index]))
      return next
    })
  }

  function removeCard(tempId: string) {
    setCards((current) => current.filter((card) => card.tempId !== tempId))
    setExpandedId((current) => (current === tempId ? null : current))
  }

  function openInFullWizard(card: CardState) {
    const key = crypto.randomUUID()
    const payload = {
      operatorId: Number(operatorId),
      title: card.title,
      type: card.type,
      serviceLevel: card.serviceLevel,
      price: card.price,
      season: card.season,
      seasonYear: card.type === "hajj" || card.season === "ramadan" ? card.seasonYear : null,
      roomSharing: card.roomSharing,
      accommodation: card.accommodation.filter((row) => row.city.trim()),
    }
    sessionStorage.setItem(`ufitgo-package-import-prefill:${key}`, JSON.stringify(payload))
    window.open(`/dashboard/packages/create?prefillKey=${key}`, "_blank")
  }

  async function saveCard(tempId: string, publish: boolean) {
    const card = cards.find((item) => item.tempId === tempId)
    if (!card || !card.serviceLevel || !card.type) return
    const template = templates[card.serviceLevel]
    updateCard(tempId, { saving: publish ? "publish" : "draft", saveError: null })
    try {
      const response = await fetch(`/api/admin/operator-auth/packages/for-operator/${operatorId}`, {
        method: "POST",
        body: buildCreateFormData(card, template),
      })
      const payload = await response.json()
      if (!response.ok) throw new Error(payload?.details?.message || payload?.message || "Unable to save this package")
      const createdId = payload?.data?.id
      if (publish && createdId) {
        const submitResponse = await fetch(`/api/admin/operator-auth/packages/${createdId}/submit-review`, { method: "POST" })
        if (!submitResponse.ok) {
          const submitPayload = await submitResponse.json().catch(() => null)
          updateCard(tempId, {
            saving: null,
            saved: { id: createdId, published: false },
            saveError: `Saved as draft, but could not submit for review: ${submitPayload?.details?.message || submitPayload?.message || "Unknown error"}`,
          })
          return
        }
      }
      updateCard(tempId, { saving: null, saved: { id: createdId, published: publish }, saveError: null })
    } catch (error) {
      updateCard(tempId, { saving: null, saveError: error instanceof Error ? error.message : "Unable to save this package" })
    }
  }

  async function saveAll(publish: boolean) {
    const targets = cards.filter((card) => !card.saved && (publish ? isReady(card) : isSavable(card)))
    if (!targets.length) return
    setBulkRunning(publish ? "publish" : "draft")
    for (const card of targets) {
      // eslint-disable-next-line no-await-in-loop
      await saveCard(card.tempId, publish)
    }
    setBulkRunning(null)
  }

  const operatorPicker = (
    <div>
      <label className="block text-sm font-bold text-[#35443e]">Operator</label>
      {selectedOperator ? (
        <p className="mt-1.5 flex items-center justify-between gap-3 rounded-lg bg-[#eaf9f3] px-3 py-2.5 text-sm">
          <span className="font-bold text-[#17201c]">{selectedOperator.companyName || selectedOperator.tradingName || `Operator ${selectedOperator.id}`}</span>
          <button type="button" onClick={() => setOperatorId("")} className="shrink-0 font-bold text-[#0d7d5f] underline">Change</button>
        </p>
      ) : (
        <input
          value={operatorQuery}
          onChange={(event) => setOperatorQuery(event.target.value)}
          placeholder="Search company, trading name, or email"
          className="mt-1.5 h-11 w-full rounded-lg border border-[#d3dad7] bg-[#f8faf9] px-3 font-normal outline-none focus:border-[#0d7d5f]"
        />
      )}
      {!selectedOperator && operatorQuery && (
        <div className="mt-2 max-h-52 overflow-y-auto rounded-lg border border-[#dbe2de] bg-white">
          {matchedOperators.map((operator) => (
            <button key={operator.id} type="button" onClick={() => { setOperatorId(String(operator.id)); setOperatorQuery("") }} className="block w-full border-b border-[#eef2f0] px-3 py-2.5 text-left text-sm hover:bg-[#eaf9f3]">
              <span className="block font-bold text-[#17201c]">{operator.companyName || operator.tradingName || `Operator ${operator.id}`}</span>
              <span className="text-xs text-[#68716d]">{operator.email || `ID ${operator.id}`}</span>
            </button>
          ))}
          {!matchedOperators.length && <p className="p-3 text-sm text-[#68716d]">No operator found.</p>}
        </div>
      )}
    </div>
  )

  return (
    <main className="space-y-6 p-5 sm:p-8">
      <div>
        <Link href="/dashboard/packages" className="inline-flex items-center gap-2 text-sm font-bold text-[#0d7d5f] hover:underline"><ArrowLeft className="size-4" /> Back to packages</Link>
      </div>
      <header>
        <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#07845f]">Packages / AI import</p>
        <h1 className="mt-2 font-brand text-3xl font-bold text-[#17201c]">Import packages with AI</h1>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-[#68716d]">Paste an operator&apos;s price-list text. We detect every package, match it to Silver, Gold, or Platinum, and build a draft-ready card for each one to review, edit and save.</p>
      </header>

      <div className="grid gap-6 lg:grid-cols-[1fr_380px] lg:items-start">
        <aside className="order-1 space-y-4 rounded-2xl border border-[#dbe2de] bg-white p-5 shadow-sm lg:sticky lg:top-6 lg:order-2">
          <div className="flex items-center justify-between">
            <p className="flex items-center gap-2 font-brand text-base font-bold text-[#17201c]"><Sparkles className="size-4 text-[#0d7d5f]" /> Package assistant</p>
            {cards.length > 0 && <button type="button" onClick={startOver} className="text-xs font-bold text-[#0d7d5f] hover:underline">Start over</button>}
          </div>

          {operatorPicker}

          {cards.length > 0 && (
            <div className="rounded-lg bg-[#eef5fb] p-3 text-sm leading-6 text-[#215b87]">
              <p>Found <strong>{stats.total}</strong> package{stats.total === 1 ? "" : "s"} across <strong>{stats.batches}</strong> batch{stats.batches === 1 ? "" : "es"}.</p>
              <p className="mt-1">
                {tierCounts.standard > 0 && `${tierCounts.standard} Silver`}{tierCounts.standard > 0 && (tierCounts.premium > 0 || tierCounts.luxury > 0) && ", "}
                {tierCounts.premium > 0 && `${tierCounts.premium} Gold`}{tierCounts.premium > 0 && tierCounts.luxury > 0 && ", "}
                {tierCounts.luxury > 0 && `${tierCounts.luxury} Platinum`}
                {tierCounts.unmatched > 0 && ` · ${tierCounts.unmatched} need a tier selected`}
              </p>
              {duplicateFlags.length > 0 && <p className="mt-1 font-semibold text-[#9f3434]">{duplicateFlags.length} may already exist as a draft — check before saving.</p>}
            </div>
          )}

          <div>
            <label className="block text-sm font-bold text-[#35443e]">{cards.length ? "Paste another message" : "Operator's package text"}
              <textarea
                value={text}
                onChange={(event) => setText(event.target.value)}
                placeholder={cards.length ? "Paste another trip's price list to add more packages..." : "Paste the operator's message here, e.g.\n\nDecember Umrah 2026\nStandard Package - N5,250,000\nExecutive Package A - N6,950,000 (4 in a room) 3 star Madinah, 5 star Makkah"}
                className="mt-1.5 min-h-40 w-full rounded-lg border border-[#d3dad7] bg-[#f8faf9] p-3 font-normal leading-6 outline-none focus:border-[#0d7d5f]"
              />
            </label>
            {extractError && <p className="mt-2 rounded-lg bg-[#fff0ee] p-3 text-sm font-semibold text-[#a43229]">{extractError}</p>}
            <button type="button" disabled={extracting} onClick={() => void extract()} className="mt-2 inline-flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-[#0d7d5f] px-5 text-sm font-bold text-white hover:bg-[#0b6b51] disabled:opacity-50">
              {extracting ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />}
              {extracting ? "Extracting..." : cards.length ? "Extract more" : "Extract packages"}
            </button>
          </div>
        </aside>

        <div className="order-2 space-y-6 lg:order-1">
          {cards.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-[#d3dad7] bg-white px-6 py-20 text-center">
              <Inbox className="size-10 text-[#9aa8a2]" />
              <h2 className="mt-4 font-brand text-xl font-bold text-[#17201c]">Nothing extracted yet</h2>
              <p className="mt-2 max-w-sm text-sm leading-6 text-[#68716d]">Choose an operator and paste their price-list text in the panel on the right. Each package tier they list will appear here as its own card to review, edit and save.</p>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                {[
                  { label: "Packages found", value: stats.total },
                  { label: "Batches", value: stats.batches },
                  { label: "Ready", value: stats.readyCount, accent: "text-[#0c6b50]" },
                  { label: "To check", value: stats.toCheckCount, accent: "text-[#8a6500]" },
                ].map((tile) => (
                  <div key={tile.label} className="rounded-xl border border-[#dbe2de] bg-white p-4">
                    <p className={`text-2xl font-bold ${tile.accent || "text-[#17201c]"}`}>{tile.value}</p>
                    <p className="mt-1 text-xs font-bold uppercase tracking-wide text-[#68716d]">{tile.label}</p>
                  </div>
                ))}
              </div>

              <div className="rounded-lg border border-[#e4c96b] bg-[#fffdf3] px-4 py-3 text-sm leading-6 text-[#5f4100]">
                <strong>Filled only when the message states them:</strong> dates, seats, deposit, inclusions and exclusions. Anything missing falls back to the tier template, or you can set it per package below.
              </div>

              {batches.map(([batchLabel, batchCards]) => (
                <section key={batchLabel} className="space-y-3">
                  <h2 className="font-brand text-lg font-bold text-[#17201c]">{batchLabel} <span className="text-sm font-normal text-[#68716d]">· {batchCards.length} package{batchCards.length === 1 ? "" : "s"}</span></h2>
                  <div className="space-y-2">
                    {batchCards.map((card) => (
                      <div key={card.tempId} className="relative">
                        <span className="absolute -left-2 -top-2 z-10 grid size-6 place-items-center rounded-full bg-[#0d7d5f] text-xs font-bold text-white shadow">{cardIndex.get(card.tempId)}</span>
                        <article className="overflow-hidden rounded-xl border border-[#dbe2de] bg-white shadow-sm">
                        {card.saved ? (
                          <div className="flex flex-wrap items-center justify-between gap-3 p-4">
                            <div className="flex items-center gap-2 text-sm font-semibold text-[#0c6b50]">
                              <CheckCircle2 className="size-5" /> {card.title} — {card.saved.published ? "submitted for review" : "saved as draft"}.
                            </div>
                            <Link href={`/dashboard/packages/${card.saved.id}/edit`} className="text-sm font-bold text-[#0d7d5f] hover:underline">Edit full details →</Link>
                          </div>
                        ) : (
                          <>
                            <div className="flex w-full items-center gap-3 p-4">
                              <button type="button" onClick={() => setExpandedId((current) => (current === card.tempId ? null : card.tempId))} className="flex min-w-0 flex-1 items-center justify-between gap-3 text-left">
                                <div className="flex min-w-0 items-center gap-3">
                                  <span className={`shrink-0 rounded-md px-2 py-1 text-[11px] font-bold uppercase ${tierBadgeClass(card.serviceLevel)}`}>{card.serviceLevel ? tierLabel(card.serviceLevel) : "No tier"}</span>
                                  <div className="min-w-0">
                                    <p className="truncate font-bold text-[#17201c]">{card.title}</p>
                                    <p className="truncate text-xs text-[#68716d]">Operator wrote &quot;{card.operatorPackageLabel}&quot;{!card.roomSharing?.trim() && " · Room occupancy not stated"}</p>
                                  </div>
                                </div>
                                <div className="flex shrink-0 items-center gap-3">
                                  <span className="font-bold text-[#17201c]">{card.price ? `₦${card.price.toLocaleString()}` : "No price"}</span>
                                  <span className={`rounded-full px-2.5 py-1 text-[11px] font-bold uppercase ${isReady(card) ? "bg-[#eaf9f3] text-[#0c6b50]" : "bg-[#fff7df] text-[#8a6500]"}`}>{isReady(card) ? "Ready" : "Check"}</span>
                                  <ChevronDown className={`size-4 text-[#68716d] transition-transform ${expandedId === card.tempId ? "rotate-180" : ""}`} />
                                </div>
                              </button>
                              <button type="button" onClick={(event) => { event.stopPropagation(); removeCard(card.tempId) }} aria-label="Remove this package" title="Remove this package" className="shrink-0 rounded-lg p-1.5 text-[#9f3434] hover:bg-[#fff0ee]"><Trash2 className="size-4" /></button>
                            </div>

                            {expandedId === card.tempId && (
                              <div className="space-y-4 border-t border-[#eef1ef] p-4">
                                <div>
                                  <p className="text-xs font-bold uppercase tracking-wide text-[#68716d]">Matched tier · {tierSource(card)}</p>
                                  <div className="mt-1.5 grid max-w-sm grid-cols-3 gap-2">
                                    {(["standard", "premium", "luxury"] as ServiceLevel[]).map((level) => (
                                      <button key={level} type="button" onClick={() => updateCard(card.tempId, { serviceLevel: level })} className={`h-10 rounded-lg border text-sm font-bold ${card.serviceLevel === level ? "border-[#0d7d5f] bg-[#eaf9f3] text-[#0d7d5f]" : "border-[#d3dad7] text-[#52605a]"}`}>{tierLabel(level)}</button>
                                    ))}
                                  </div>
                                </div>

                                <div className="grid gap-3 sm:grid-cols-2">
                                  <label className="block text-sm font-bold text-[#35443e]">Package title
                                    <input value={card.title} onChange={(event) => updateCard(card.tempId, { title: event.target.value })} className="mt-1.5 h-11 w-full rounded-lg border border-[#d3dad7] bg-[#f8faf9] px-3 font-normal outline-none focus:border-[#0d7d5f]" />
                                  </label>
                                  <label className="block text-sm font-bold text-[#35443e]">Price (₦)
                                    <input type="number" value={card.price ?? ""} onChange={(event) => updateCard(card.tempId, { price: event.target.value ? Number(event.target.value) : null })} className="mt-1.5 h-11 w-full rounded-lg border border-[#d3dad7] bg-[#f8faf9] px-3 font-normal outline-none focus:border-[#0d7d5f]" />
                                  </label>
                                </div>

                                <div>
                                  <p className="text-sm font-bold text-[#35443e]">Package type</p>
                                  <div className="mt-1.5 grid max-w-sm grid-cols-3 gap-2">
                                    {(["hajj", "umrah", "tour"] as PackageKind[]).map((kind) => (
                                      <button key={kind} type="button" onClick={() => updateCard(card.tempId, { type: kind })} className={`h-10 rounded-lg border text-sm font-bold capitalize ${card.type === kind ? "border-[#0d7d5f] bg-[#eaf9f3] text-[#0d7d5f]" : "border-[#d3dad7] text-[#52605a]"}`}>{kind}</button>
                                    ))}
                                  </div>
                                </div>

                                <label className="block text-sm font-bold text-[#35443e]">Room occupancy
                                  <input value={card.roomSharing ?? ""} onChange={(event) => updateCard(card.tempId, { roomSharing: event.target.value })} placeholder="e.g. 4 in a room" className="mt-1.5 h-11 w-full max-w-xs rounded-lg border border-[#d3dad7] bg-[#f8faf9] px-3 font-normal outline-none focus:border-[#0d7d5f]" />
                                </label>

                                <div>
                                  <p className="text-sm font-bold text-[#35443e]">Accommodation</p>
                                  <div className="mt-1.5 space-y-2">
                                    {card.accommodation.map((row, index) => (
                                      <div key={index} className="flex flex-wrap items-center gap-2">
                                        <input value={row.city} onChange={(event) => updateAccommodationRow(card.tempId, index, { city: event.target.value })} placeholder="City" className="h-10 w-40 rounded-lg border border-[#d3dad7] bg-[#f8faf9] px-3 text-sm outline-none focus:border-[#0d7d5f]" />
                                        <input value={row.expectedStandard} onChange={(event) => updateAccommodationRow(card.tempId, index, { expectedStandard: event.target.value })} placeholder="e.g. 5-star" className="h-10 w-48 rounded-lg border border-[#d3dad7] bg-[#f8faf9] px-3 text-sm outline-none focus:border-[#0d7d5f]" />
                                        <button type="button" onClick={() => removeAccommodationRow(card.tempId, index)} aria-label="Remove city" className="grid size-10 place-items-center text-[#9f3434]"><Trash2 className="size-4" /></button>
                                      </div>
                                    ))}
                                    <button type="button" onClick={() => addAccommodationRow(card.tempId)} className="inline-flex h-9 items-center gap-1.5 text-sm font-bold text-[#0d7d5f]"><Plus className="size-4" /> Add city</button>
                                  </div>
                                </div>

                                <div className="grid gap-3 sm:grid-cols-3">
                                  <label className="block text-sm font-bold text-[#35443e]">Departure date
                                    <input type="date" value={card.departureDate} onChange={(event) => updateCard(card.tempId, { departureDate: event.target.value })} placeholder="Not in message" className="mt-1.5 h-11 w-full rounded-lg border border-[#d3dad7] bg-[#f8faf9] px-3 font-normal outline-none focus:border-[#0d7d5f]" />
                                  </label>
                                  <label className="block text-sm font-bold text-[#35443e]">Return date
                                    <input type="date" value={card.returnDate} onChange={(event) => updateCard(card.tempId, { returnDate: event.target.value })} placeholder="Not in message" className="mt-1.5 h-11 w-full rounded-lg border border-[#d3dad7] bg-[#f8faf9] px-3 font-normal outline-none focus:border-[#0d7d5f]" />
                                  </label>
                                  <label className="block text-sm font-bold text-[#35443e]">Seats
                                    <input type="number" value={card.capacity} onChange={(event) => updateCard(card.tempId, { capacity: event.target.value })} placeholder={card.type ? String((JOURNEY_DEFAULTS[card.type] ?? JOURNEY_DEFAULTS.tour).capacity) : "Default applied"} className="mt-1.5 h-11 w-full rounded-lg border border-[#d3dad7] bg-[#f8faf9] px-3 font-normal outline-none focus:border-[#0d7d5f]" />
                                  </label>
                                </div>

                                <div className="grid gap-3 sm:grid-cols-3">
                                  <label className="block text-sm font-bold text-[#35443e]">Deposit to reserve (₦)
                                    <input type="number" value={card.depositText} onChange={(event) => updateCard(card.tempId, { depositText: event.target.value })} placeholder="Not in message" className="mt-1.5 h-11 w-full rounded-lg border border-[#d3dad7] bg-[#f8faf9] px-3 font-normal outline-none focus:border-[#0d7d5f]" />
                                  </label>
                                  <label className="block text-sm font-bold text-[#35443e]">Registration closes
                                    <input type="date" value={card.registrationCloseDate} onChange={(event) => updateCard(card.tempId, { registrationCloseDate: event.target.value })} className="mt-1.5 h-11 w-full rounded-lg border border-[#d3dad7] bg-[#f8faf9] px-3 font-normal outline-none focus:border-[#0d7d5f]" />
                                  </label>
                                  <label className="block text-sm font-bold text-[#35443e]">Final payment due
                                    <input type="date" value={card.finalPaymentDueDate} onChange={(event) => updateCard(card.tempId, { finalPaymentDueDate: event.target.value })} className="mt-1.5 h-11 w-full rounded-lg border border-[#d3dad7] bg-[#f8faf9] px-3 font-normal outline-none focus:border-[#0d7d5f]" />
                                  </label>
                                </div>
                                {(() => {
                                  const plan = planDeposit(card.price, Number(card.depositText) || null)
                                  if (plan.kind === "installment") return <p className="rounded-lg bg-[#eaf9f3] px-3 py-2 text-sm text-[#0c6b50]">Deposit saved as a {plan.splitPercent}/{100 - plan.splitPercent} installment plan: ₦{plan.initialDeposit.toLocaleString()} now, ₦{plan.finalBalance.toLocaleString()} balance.</p>
                                  if (plan.kind === "prebooking") return <p className="rounded-lg bg-[#eaf9f3] px-3 py-2 text-sm text-[#0c6b50]">No total price, so this is saved as a pre-booking: pilgrims reserve with ₦{plan.amount.toLocaleString()} each and the app shows it is not the final price. Announce the final price from the package page later.</p>
                                  if (plan.kind === "note") return <p className="rounded-lg border-l-4 border-[#b06a00] bg-[#fff7df] px-3 py-2 text-sm text-[#5f4100]">{plan.reason} The deposit will be written into the payment note instead.</p>
                                  return null
                                })()}
                                {((card.inclusions?.length ?? 0) > 0 || (card.exclusions?.length ?? 0) > 0) && (
                                  <div className="rounded-lg bg-[#f8faf9] px-3 py-2 text-sm leading-6 text-[#35443e]">
                                    {(card.inclusions?.length ?? 0) > 0 && <p><strong>Includes (from the message):</strong> {card.inclusions?.join(", ")}</p>}
                                    {(card.exclusions?.length ?? 0) > 0 && <p><strong>Not included:</strong> {card.exclusions?.join(", ")}</p>}
                                  </div>
                                )}

                                <p className="text-xs leading-5 text-[#68716d]">
                                  {card.serviceLevel
                                    ? `Prefilled from the ${tierLabel(card.serviceLevel)} template: ${templates[card.serviceLevel].inclusionIds.length} inclusions, ${card.type === "hajj" ? templates[card.serviceLevel].itineraryStageIds.hajj.length : card.type === "umrah" ? templates[card.serviceLevel].itineraryStageIds.umrah.length : 0} itinerary stages, ${templates[card.serviceLevel].documentIds.length} required documents.`
                                    : "Select a tier to see what gets prefilled from its template."}
                                </p>

                                {card.tierMismatchNote && (
                                  <div className="flex items-start gap-2 rounded-lg border-l-4 border-[#b06a00] bg-[#fff7df] px-3 py-2 text-sm leading-6 text-[#5f4100]">
                                    <AlertCircle className="mt-0.5 size-4 shrink-0" /> {card.tierMismatchNote}
                                  </div>
                                )}
                                {card.missingFields.length > 0 && (
                                  <div className="flex items-start gap-2 rounded-lg border-l-4 border-[#d3dad7] bg-[#f8faf9] px-3 py-2 text-sm leading-6 text-[#52605a]">
                                    <AlertCircle className="mt-0.5 size-4 shrink-0" /> {card.missingFields.join(", ")}
                                  </div>
                                )}
                                {card.possibleDuplicateOf && (
                                  <div className="rounded-lg border-l-4 border-[#b2382f] bg-[#fff0ee] px-3 py-2 text-sm leading-6 text-[#a43229]">
                                    <p>Possible duplicate of <Link href={`/dashboard/packages/${card.possibleDuplicateOf.id}`} target="_blank" className="font-bold underline">{card.possibleDuplicateOf.title}</Link> — same type, season and tier already exists for this operator.</p>
                                    <label className="mt-2 flex items-center gap-2 font-semibold">
                                      <input type="checkbox" checked={card.duplicateAcknowledged} onChange={(event) => updateCard(card.tempId, { duplicateAcknowledged: event.target.checked })} />
                                      I&apos;ve reviewed this — it&apos;s not a duplicate, proceed anyway.
                                    </label>
                                  </div>
                                )}
                                {card.saveError && <p className="rounded-lg bg-[#fff0ee] p-3 text-sm font-semibold text-[#a43229]">{card.saveError}</p>}

                                <div className="flex flex-wrap items-center gap-2 border-t border-[#eef1ef] pt-4">
                                  <button type="button" onClick={() => openInFullWizard(card)} className="inline-flex h-10 items-center gap-2 rounded-lg border border-[#d3dad7] px-3 text-sm font-bold text-[#35443e] hover:bg-[#edf3f0]"><ExternalLink className="size-4" /> Open in full wizard</button>
                                  <button type="button" onClick={() => duplicateCard(card.tempId)} className="inline-flex h-10 items-center gap-2 rounded-lg border border-[#d3dad7] px-3 text-sm font-bold text-[#35443e] hover:bg-[#edf3f0]"><Copy className="size-4" /> Duplicate</button>
                                  <button type="button" onClick={() => removeCard(card.tempId)} className="inline-flex h-10 items-center gap-2 rounded-lg border border-[#f4d0ca] px-3 text-sm font-bold text-[#a43229] hover:bg-[#fff0ee]"><Trash2 className="size-4" /> Remove</button>
                                  {card.saving && <span className="inline-flex items-center gap-2 text-sm font-semibold text-[#68716d]"><Loader2 className="size-4 animate-spin" /> {card.saving === "publish" ? "Publishing..." : "Saving..."}</span>}
                                </div>
                              </div>
                            )}
                          </>
                        )}
                        </article>
                      </div>
                    ))}
                  </div>
                </section>
              ))}

              <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#dbe2de] bg-white p-5 shadow-sm">
                <p className="text-sm text-[#52605a]">{stats.total} package{stats.total === 1 ? "" : "s"} extracted. {stats.savableCount} can be saved as a draft now; {stats.readyCount} {stats.readyCount === 1 ? "is" : "are"} ready to publish.</p>
                <div className="flex flex-wrap gap-3">
                  <button type="button" disabled={!stats.savableCount || Boolean(bulkRunning) || templatesLoading} onClick={() => void saveAll(false)} className="inline-flex h-11 items-center gap-2 rounded-lg border border-[#0d7d5f] px-4 text-sm font-bold text-[#0d7d5f] disabled:opacity-50">
                    {bulkRunning === "draft" ? <Loader2 className="size-4 animate-spin" /> : null} Save all as draft ({stats.savableCount})
                  </button>
                  <button type="button" disabled={!stats.readyCount || Boolean(bulkRunning) || templatesLoading} onClick={() => void saveAll(true)} className="inline-flex h-11 items-center gap-2 rounded-lg bg-[#0d7d5f] px-4 text-sm font-bold text-white hover:bg-[#0b6b51] disabled:opacity-50">
                    {bulkRunning === "publish" ? <Loader2 className="size-4 animate-spin" /> : null} Publish all ({stats.readyCount})
                  </button>
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </main>
  )
}

