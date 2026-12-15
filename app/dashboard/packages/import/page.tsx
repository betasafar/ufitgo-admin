"use client"

import Link from "next/link"
import { useEffect, useMemo, useState } from "react"
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Loader2,
  Plus,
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
  missingFields: string[]
  possibleDuplicateOf: { id: number; title: string } | null
}

type CardState = ExtractedPackageCard & {
  duplicateAcknowledged: boolean
  saving: "draft" | "publish" | null
  saved: { id: number; published: boolean } | null
  saveError: string | null
}

type Operator = { id: string | number; companyName?: string; tradingName?: string; email?: string }

function toCardState(item: ExtractedPackageCard): CardState {
  return { ...item, duplicateAcknowledged: false, saving: null, saved: null, saveError: null }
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
  const inclusionsText = composeLines(INCLUSION_PRESETS, template.inclusionIds, template.inclusionsNote)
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
  body.append("exclusions", template.exclusions)
  body.append("requiredDocuments", requiredDocuments)
  body.append("childPolicy", template.childPolicy)
  body.append("type", type)
  if (card.season) body.append("season", card.season)
  if (card.seasonYear) body.append("seasonYear", String(card.seasonYear))
  body.append("serviceLevel", card.serviceLevel || "standard")
  if (card.price) {
    body.append("price", String(card.price))
    body.append("priceOnRequest", "false")
  } else {
    body.append("priceOnRequest", "true")
  }
  body.append("duration", String(journeyDefaults.duration))
  body.append("capacity", String(journeyDefaults.capacity))
  body.append("departingFrom", journeyDefaults.departingFrom)
  body.append("goingTo", journeyDefaults.goingTo)
  body.append("inclusions", JSON.stringify(inclusionsText.split("\n").map((line) => line.trim()).filter(Boolean)))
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
  const { templates, loading: templatesLoading } = useSavedTemplates()

  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    const linkedOperatorId = params.get("operatorId")
    if (linkedOperatorId) setOperatorId(linkedOperatorId)
    fetch("/api/admin/operator-auth/operators?limit=100", { cache: "no-store" })
      .then(async (response) => {
        const payload = await response.json()
        const list = Array.isArray(payload?.data) ? payload.data : Array.isArray(payload) ? payload : []
        setOperators(list)
      })
      .catch(() => setExtractError("Unable to load operators"))
  }, [])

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
      setCards(items.map(toCardState))
    } catch (error) {
      setExtractError(error instanceof Error ? error.message : "Unable to extract packages from that text")
    } finally {
      setExtracting(false)
    }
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

      <section className="rounded-2xl border border-[#dbe2de] bg-white p-5 shadow-sm sm:p-6">
        <div className="grid gap-4">
          <div>
            <label className="block text-sm font-bold text-[#35443e]">Operator
              <input
                value={selectedOperator ? (selectedOperator.companyName || selectedOperator.tradingName || `Operator ${selectedOperator.id}`) : operatorQuery}
                onChange={(event) => { setOperatorId(""); setOperatorQuery(event.target.value) }}
                placeholder="Search company, trading name, or email"
                className="mt-1.5 h-11 w-full rounded-lg border border-[#d3dad7] bg-[#f8faf9] px-3 font-normal outline-none focus:border-[#0d7d5f]"
              />
            </label>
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
          <label className="block text-sm font-bold text-[#35443e]">Operator&apos;s package text
            <textarea
              value={text}
              onChange={(event) => setText(event.target.value)}
              placeholder={"Paste the operator's message here, e.g.\n\nDecember Umrah 2026\nStandard Package - N5,250,000\nExecutive Package A - N6,950,000 (4 in a room) 3 star Madinah, 5 star Makkah"}
              className="mt-1.5 min-h-48 w-full rounded-lg border border-[#d3dad7] bg-[#f8faf9] p-3 font-normal leading-6 outline-none focus:border-[#0d7d5f]"
            />
          </label>
          {extractError && <p className="rounded-lg bg-[#fff0ee] p-3 text-sm font-semibold text-[#a43229]">{extractError}</p>}
          <button type="button" disabled={extracting} onClick={() => void extract()} className="inline-flex h-11 w-fit items-center gap-2 rounded-lg bg-[#0d7d5f] px-5 text-sm font-bold text-white hover:bg-[#0b6b51] disabled:opacity-50">
            {extracting ? <Loader2 className="size-4 animate-spin" /> : <Sparkles className="size-4" />}
            {extracting ? "Extracting..." : "Extract packages"}
          </button>
        </div>
      </section>

      {cards.length > 0 && (
        <div className="rounded-lg border border-[#e4c96b] bg-[#fffdf3] px-4 py-3 text-sm leading-6 text-[#5f4100]">
          <strong>Not in the message:</strong> departure/return dates and seat counts. Duration, capacity and route use standard defaults — every card can be saved as a draft now, and these filled in on the package&apos;s edit page before publishing.
        </div>
      )}

      {batches.map(([batchLabel, batchCards]) => (
        <section key={batchLabel} className="space-y-4">
          <h2 className="font-brand text-xl font-bold text-[#17201c]">{batchLabel} <span className="text-sm font-normal text-[#68716d]">· {batchCards.length} package{batchCards.length === 1 ? "" : "s"}</span></h2>
          {batchCards.map((card) => {
            const canSave = Boolean(card.type && card.serviceLevel && card.title.trim() && (!card.possibleDuplicateOf || card.duplicateAcknowledged))
            return (
              <article key={card.tempId} className="rounded-2xl border border-[#dbe2de] bg-white p-5 shadow-sm sm:p-6">
                {card.saved ? (
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2 text-sm font-semibold text-[#0c6b50]">
                      <CheckCircle2 className="size-5" />
                      {card.title} — {card.saved.published ? "submitted for review" : "saved as draft"}.
                    </div>
                    <Link href={`/dashboard/packages/${card.saved.id}/edit`} className="text-sm font-bold text-[#0d7d5f] hover:underline">Edit full details →</Link>
                  </div>
                ) : (
                  <>
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="flex-1">
                        <p className="text-xs text-[#68716d]">Operator wrote &quot;{card.operatorPackageLabel}&quot;</p>
                        <input
                          value={card.title}
                          onChange={(event) => updateCard(card.tempId, { title: event.target.value })}
                          className="mt-1 w-full rounded-lg border border-[#d3dad7] bg-[#f8faf9] px-3 py-2 text-base font-bold text-[#17201c] outline-none focus:border-[#0d7d5f]"
                        />
                      </div>
                      <label className="text-sm font-bold text-[#35443e]">Price (₦)
                        <input
                          type="number"
                          value={card.price ?? ""}
                          onChange={(event) => updateCard(card.tempId, { price: event.target.value ? Number(event.target.value) : null })}
                          className="mt-1.5 h-11 w-40 rounded-lg border border-[#d3dad7] bg-[#f8faf9] px-3 font-normal outline-none focus:border-[#0d7d5f]"
                        />
                      </label>
                    </div>

                    <div className="mt-4 grid gap-4 sm:grid-cols-2">
                      <div>
                        <p className="text-sm font-bold text-[#35443e]">Package type</p>
                        <div className="mt-1.5 grid grid-cols-3 gap-2">
                          {(["hajj", "umrah", "tour"] as PackageKind[]).map((kind) => (
                            <button key={kind} type="button" onClick={() => updateCard(card.tempId, { type: kind })} className={`h-10 rounded-lg border text-sm font-bold capitalize ${card.type === kind ? "border-[#0d7d5f] bg-[#eaf9f3] text-[#0d7d5f]" : "border-[#d3dad7] text-[#52605a]"}`}>{kind}</button>
                          ))}
                        </div>
                      </div>
                      <div>
                        <p className="text-sm font-bold text-[#35443e]">Tier</p>
                        <div className="mt-1.5 grid grid-cols-3 gap-2">
                          {(["standard", "premium", "luxury"] as ServiceLevel[]).map((level) => (
                            <button key={level} type="button" onClick={() => updateCard(card.tempId, { serviceLevel: level })} className={`h-10 rounded-lg border text-sm font-bold ${card.serviceLevel === level ? "border-[#0d7d5f] bg-[#eaf9f3] text-[#0d7d5f]" : "border-[#d3dad7] text-[#52605a]"}`}>{tierLabel(level === "premium" ? "premium" : level === "luxury" ? "luxury" : "standard")}</button>
                          ))}
                        </div>
                      </div>
                    </div>

                    <label className="mt-4 block text-sm font-bold text-[#35443e]">Room occupancy
                      <input
                        value={card.roomSharing ?? ""}
                        onChange={(event) => updateCard(card.tempId, { roomSharing: event.target.value })}
                        placeholder="e.g. 4 in a room"
                        className="mt-1.5 h-11 w-full max-w-xs rounded-lg border border-[#d3dad7] bg-[#f8faf9] px-3 font-normal outline-none focus:border-[#0d7d5f]"
                      />
                    </label>

                    <div className="mt-4">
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

                    {card.tierMismatchNote && (
                      <div className="mt-4 flex items-start gap-2 rounded-lg border-l-4 border-[#b06a00] bg-[#fff7df] px-3 py-2 text-sm leading-6 text-[#5f4100]">
                        <AlertCircle className="mt-0.5 size-4 shrink-0" /> {card.tierMismatchNote}
                      </div>
                    )}
                    {card.missingFields.length > 0 && (
                      <div className="mt-3 flex items-start gap-2 rounded-lg border-l-4 border-[#d3dad7] bg-[#f8faf9] px-3 py-2 text-sm leading-6 text-[#52605a]">
                        <AlertCircle className="mt-0.5 size-4 shrink-0" /> {card.missingFields.join(", ")}
                      </div>
                    )}
                    {card.possibleDuplicateOf && (
                      <div className="mt-3 rounded-lg border-l-4 border-[#b2382f] bg-[#fff0ee] px-3 py-2 text-sm leading-6 text-[#a43229]">
                        <p>Possible duplicate of <Link href={`/dashboard/packages/${card.possibleDuplicateOf.id}`} target="_blank" className="font-bold underline">{card.possibleDuplicateOf.title}</Link> — same type, season and tier already exists for this operator.</p>
                        <label className="mt-2 flex items-center gap-2 font-semibold">
                          <input type="checkbox" checked={card.duplicateAcknowledged} onChange={(event) => updateCard(card.tempId, { duplicateAcknowledged: event.target.checked })} />
                          I&apos;ve reviewed this — it&apos;s not a duplicate, proceed anyway.
                        </label>
                      </div>
                    )}
                    {card.saveError && <p className="mt-3 rounded-lg bg-[#fff0ee] p-3 text-sm font-semibold text-[#a43229]">{card.saveError}</p>}

                    <div className="mt-4 flex flex-wrap items-center gap-3">
                      <button type="button" disabled={!canSave || Boolean(card.saving) || templatesLoading} onClick={() => void saveCard(card.tempId, false)} className="inline-flex h-11 items-center gap-2 rounded-lg border border-[#0d7d5f] px-4 text-sm font-bold text-[#0d7d5f] disabled:opacity-50">
                        {card.saving === "draft" ? <Loader2 className="size-4 animate-spin" /> : null} Save as draft
                      </button>
                      <button type="button" disabled={!canSave || Boolean(card.saving) || templatesLoading} onClick={() => void saveCard(card.tempId, true)} className="inline-flex h-11 items-center gap-2 rounded-lg bg-[#0d7d5f] px-4 text-sm font-bold text-white hover:bg-[#0b6b51] disabled:opacity-50">
                        {card.saving === "publish" ? <Loader2 className="size-4 animate-spin" /> : null} Publish
                      </button>
                      {!card.type || !card.serviceLevel ? <p className="text-xs text-[#68716d]">Select a package type and tier to enable saving.</p> : null}
                    </div>
                  </>
                )}
              </article>
            )
          })}
        </section>
      ))}
    </main>
  )
}
