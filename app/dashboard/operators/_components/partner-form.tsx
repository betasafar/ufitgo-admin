"use client"

import Link from "next/link"
import { useEffect, useState } from "react"
import { useRouter, useSearchParams } from "next/navigation"
import { ArrowLeft, ArrowRight, Check, Loader2, Save, UserPlus } from "lucide-react"
import { DraftDocuments } from "./draft-documents"
import { DraftSettlement } from "./draft-settlement"
import { OnboardingAddress, OnboardingInput, OnboardingPhone, SearchableSelect, onboardingInputClass, onboardingLabelClass } from "@/components/admin/onboarding-controls"
import { businessTypes, guideExpertiseOptions, nigerianStates, optionsFor, saudiRegions } from "@/components/admin/onboarding-options"

type PartnerFormProps = { operatorId?: string; draftId?: string }

type PartnerFormState = {
  partnerType: string
  country: string
  companyName: string
  tradingName: string
  cacNumber: string
  foundedAt: string
  officeAddress: string
  email: string
  phone: string
  directorTitle: string
  directorName: string
  directorPhone: string
  directorWhatsApp: string
  directorNin: string
  description: string
  nahconLicense: string
  capacity: string
  transportReg: string
  fleetSize: string
  telecomPermit: string
  supportedNetworks: string
  guideLanguages: string
  guideExperience: string
  guideExpertise: string
  bdcLicense: string
  dailyVolume: string
  state: string
  airport_proximity: string
  location_tier: string
  supported_currencies: string
  stock_status: string
  google_maps_url: string
  cbn_license_verified: boolean
  is_premium_partner: boolean
  businessType: string
  serviceTypes: string[]
  directorFirstName: string
  directorLastName: string
  contactPersonName: string
  contactPersonPhone: string
  licenceRelationship: string
  principalName: string
  principalLicence: string
  nahconLicenceExpiry: string
  principalLicenceExpiry: string
}

const initialForm: PartnerFormState = {
  partnerType: "tour-operator",
  country: "Nigeria",
  companyName: "",
  tradingName: "",
  cacNumber: "",
  foundedAt: "",
  officeAddress: "",
  email: "",
  phone: "",
  directorTitle: "Mr",
  directorName: "",
  directorPhone: "",
  directorWhatsApp: "",
  directorNin: "",
  description: "",
  nahconLicense: "",
  capacity: "",
  transportReg: "",
  fleetSize: "",
  telecomPermit: "",
  supportedNetworks: "",
  guideLanguages: "",
  guideExperience: "",
  guideExpertise: "",
  bdcLicense: "",
  dailyVolume: "",
  state: "",
  airport_proximity: "MMIA Lagos",
  location_tier: "A",
  supported_currencies: "USD, SAR",
  stock_status: "In Stock",
  google_maps_url: "",
  cbn_license_verified: false,
  is_premium_partner: false,
  businessType: "", serviceTypes: [], directorFirstName: "", directorLastName: "", contactPersonName: "", contactPersonPhone: "",
  licenceRelationship: "", principalName: "", principalLicence: "", nahconLicenceExpiry: "", principalLicenceExpiry: "",
}

const partnerTypes = [
  { value: "tour-operator", label: "Tour operator" },
  { value: "exchange-agent", label: "FX agent" },
  { value: "transport", label: "Transport provider" },
  { value: "sim-seller", label: "SIM seller" },
  { value: "tour-guide", label: "Tour guide" },
]

function textValue(value: unknown) {
  return value === undefined || value === null ? "" : String(value)
}

export function PartnerForm({ operatorId, draftId }: PartnerFormProps) {
  const router = useRouter()
  const searchParams = useSearchParams()
  const isEdit = Boolean(operatorId)
  // Draft mode gets its own Bank account / Documents steps (they only work once a draft exists);
  // edit mode keeps its existing 3-field-group shape and single final save, just reorganised into
  // tabs for the same "avoid scrolling through everything at once" reason.
  const steps = isEdit
    ? ["Business profile", "Contact details", "Partner details"]
    : ["Business profile", "Contact details", "Partner details", "Bank account", "Documents"]
  const lastStep = steps.length - 1

  const [form, setForm] = useState<PartnerFormState>(initialForm)
  const [loading, setLoading] = useState(isEdit || Boolean(draftId))
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState("")
  const [version, setVersion] = useState<number | null>(null)
  // Tracks the draft once one exists for this session — starts as the draftId prop (continuing an
  // existing draft) but is set the moment a brand-new draft is first saved, so every later step
  // (including Bank/Documents, which need a real draft id) keeps working without a page reload.
  const [activeDraftId, setActiveDraftId] = useState(draftId)
  const [step, setStep] = useState(() => {
    const requested = Number(searchParams.get("step"))
    return Number.isInteger(requested) && requested >= 0 && requested <= lastStep ? requested : 0
  })
  const [maxStepReached, setMaxStepReached] = useState(step)

  useEffect(() => {
    if (draftId) {
      fetch(`/api/admin/operator-onboarding-drafts/${encodeURIComponent(draftId)}`, { cache: "no-store" })
        .then(async (response) => {
          const result = await response.json()
          if (!response.ok) throw new Error(result?.message || "Unable to load draft")
          setForm({ ...initialForm, ...result.draft, directorNin: "" })
          setVersion(result.version)
        })
        .catch((requestError) => setError(requestError instanceof Error ? requestError.message : "Unable to load draft"))
        .finally(() => setLoading(false))
      return
    }
    if (!operatorId) return

    fetch(`/api/admin/operator-auth/operators/${operatorId}/dossier`, { cache: "no-store" })
      .then(async (response) => {
        const payload = await response.json().catch(() => null)
        if (!response.ok) throw new Error(payload?.message || "Unable to load partner")
        const operator = payload?.data || payload || {}
        const owner = operator.businessOwner || {}
        setForm({
          ...initialForm,
          partnerType: textValue(operator.partnerType || operator.partner_type || "tour-operator"),
          country: textValue(operator.country || "Nigeria"),
          companyName: textValue(operator.companyName || operator.company_name),
          tradingName: textValue(operator.tradingName || operator.trading_name),
          cacNumber: textValue(operator.cacNumber || operator.cac_number),
          foundedAt: textValue(operator.foundedAt || operator.founded_at),
          officeAddress: textValue(operator.address || operator.officeAddress || operator.physicalAddress),
          email: textValue(operator.email || operator.emailAddress),
          phone: textValue(operator.phone || operator.phoneNumber),
          directorTitle: textValue(owner.title || "Mr"),
          directorName: [owner.firstName, owner.lastName].filter(Boolean).join(" "),
          directorPhone: textValue(owner.phone),
          directorWhatsApp: textValue(operator.whatsappNumber || operator.whatsapp_number),
          directorNin: textValue(owner.nin),
          description: textValue(operator.description || operator.bio),
          nahconLicense: textValue(operator.nahconId || operator.nahconLicense || operator.nahcon_id),
          capacity: textValue(operator.capacity || operator.operatorCapacity),
          transportReg: textValue(operator.transportReg || operator.transport_reg),
          fleetSize: textValue(operator.fleetSize || operator.fleet_size),
          telecomPermit: textValue(operator.telecomPermit || operator.telecom_permit),
          supportedNetworks: textValue(operator.supportedNetworks || operator.supported_networks),
          guideLanguages: textValue(operator.guideLanguages || operator.guide_languages),
          guideExperience: textValue(operator.guideExperience || operator.guide_experience),
          guideExpertise: Array.isArray(operator.guideExpertise || operator.guide_expertise) ? (operator.guideExpertise || operator.guide_expertise).join(", ") : textValue(operator.guideExpertise || operator.guide_expertise),
          bdcLicense: textValue(operator.bdcLicense || operator.bdc_license),
          dailyVolume: textValue(operator.dailyVolume || operator.daily_volume),
          state: textValue(operator.state || operator.location || "Lagos"),
          airport_proximity: textValue(operator.airport_proximity || "MMIA Lagos"),
          location_tier: textValue(operator.location_tier || "A"),
          supported_currencies: Array.isArray(operator.supported_currencies) ? operator.supported_currencies.join(", ") : textValue(operator.supported_currencies || "USD, SAR"),
          stock_status: textValue(operator.stock_status || "In Stock"),
          google_maps_url: textValue(operator.google_maps_url),
          cbn_license_verified: operator.cbn_license_verified !== undefined ? Boolean(operator.cbn_license_verified) : true,
          is_premium_partner: Boolean(operator.is_premium_partner),
        })
      })
      .catch((requestError) => setError(requestError instanceof Error ? requestError.message : "Unable to load partner."))
      .finally(() => setLoading(false))
  }, [operatorId, draftId])

  const updateField = <K extends keyof PartnerFormState>(field: K, value: PartnerFormState[K]) => setForm((current) => ({ ...current, [field]: value }))
  const inputClass = onboardingInputClass
  const labelClass = onboardingLabelClass
  const isGuide = form.partnerType === "tour-guide"
  const isNigerianTour = !isEdit && form.country === "Nigeria" && form.partnerType === "tour-operator"
  const expiry = form.licenceRelationship === "direct" ? form.nahconLicenceExpiry : form.licenceRelationship === "affiliate" ? form.principalLicenceExpiry : ""
  const today = new Date()
  const todayDate = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`

  // Moves to a step that has already been reached without re-saving — lets an admin freely
  // review an earlier tab without re-triggering a draft save (each step already saved itself on
  // the way forward).
  const goToStep = (target: number) => {
    if (target > maxStepReached) return
    setStep(target)
    if (activeDraftId) router.replace(`/dashboard/operators/drafts/${activeDraftId}?step=${target}`, { scroll: false })
  }

  // Draft mode's "Save & Continue": persists the current step's fields, then advances. The very
  // first call (no draft yet) creates one and switches the URL from /create to /drafts/{id} so a
  // refresh resumes the same draft — the step is carried via ?step= since that navigation remounts
  // the page.
  const saveDraftAndAdvance = async (nextStep: number) => {
    setError("")
    setSaving(true)
    try {
      const { directorNin, ...draft } = form
      const response = await fetch(
        activeDraftId ? `/api/admin/operator-onboarding-drafts/${encodeURIComponent(activeDraftId)}` : "/api/admin/operator-onboarding-drafts",
        {
          method: activeDraftId ? "PUT" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(activeDraftId ? { version, draft } : { draft }),
        },
      )
      const result = await response.json()
      if (!response.ok) throw new Error(result?.message || "Unable to save draft")
      setVersion(typeof result.version === "number" ? result.version : version)
      setMaxStepReached((current) => Math.max(current, nextStep))
      if (!activeDraftId && result?.id) {
        setActiveDraftId(result.id)
        router.replace(`/dashboard/operators/drafts/${result.id}?step=${nextStep}`)
      } else if (activeDraftId) {
        router.replace(`/dashboard/operators/drafts/${activeDraftId}?step=${nextStep}`, { scroll: false })
      }
      setStep(nextStep)
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Unable to save draft.")
    } finally {
      setSaving(false)
    }
  }

  const finishDraft = async () => {
    if (!activeDraftId) return
    setError("")
    setSaving(true)
    try {
      const response = await fetch(`/api/admin/operator-onboarding-drafts/${encodeURIComponent(activeDraftId)}/finish`, {
        method: "POST",
      })
      const result = await response.json().catch(() => null)
      if (!response.ok) throw new Error(result?.message || "Unable to finish this draft")
      router.push(`/dashboard/operators/onboarding/${result.operatorId}`)
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Unable to finish this draft.")
    } finally {
      setSaving(false)
    }
  }

  const editSubmit = async () => {
    setError("")
    if (!form.companyName.trim() || !form.email.trim() || !form.phone.trim()) {
      setError("Company name, email, and phone are required.")
      return
    }

    const payload: Record<string, unknown> = {
      ...form,
      foundedAt: form.foundedAt ? Number(form.foundedAt) : undefined,
      yearsOfExperience: form.foundedAt ? Math.max(0, new Date().getFullYear() - Number(form.foundedAt)) : undefined,
      guideExpertise: form.guideExpertise.split(",").map((item) => item.trim()).filter(Boolean),
      supported_currencies: form.supported_currencies.split(",").map((item) => item.trim().toUpperCase()).filter(Boolean),
    }
    delete payload.officeAddress
    // Login email can only be changed by a Super Admin, via the dedicated "Change login email"
    // lifecycle action, which keeps sign-in and password-reset records in sync. Never sent here.
    delete payload.email
    for (const key of ["businessType", "serviceTypes", "directorFirstName", "directorLastName", "contactPersonName", "contactPersonPhone",
      "licenceRelationship", "principalName", "principalLicence", "nahconLicenceExpiry", "principalLicenceExpiry"]) delete payload[key]
    payload.address = form.officeAddress
    payload.nahconId = form.nahconLicense
    delete payload.nahconLicense

    setSaving(true)
    try {
      const response = await fetch(`/api/admin/operator-auth/users/${operatorId}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      })
      const result = await response.json().catch(() => null)
      if (!response.ok) throw new Error(result?.message || "Unable to update partner")
      const savedId = operatorId || result?.operator?.id || result?.data?.id
      router.push(savedId ? `/dashboard/operators/${savedId}` : "/dashboard/operators")
      router.refresh()
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Unable to save partner.")
    } finally {
      setSaving(false)
    }
  }

  const handlePrimaryAction = () => {
    if (isEdit) {
      if (step < lastStep) { setMaxStepReached((current) => Math.max(current, step + 1)); setStep(step + 1); return }
      void editSubmit()
      return
    }
    if (step <= 2) { void saveDraftAndAdvance(step + 1); return }
    if (step === 3) { setMaxStepReached((current) => Math.max(current, 4)); setStep(4); return }
    void finishDraft()
  }

  const primaryLabel = isEdit
    ? (step < lastStep ? "Continue" : (saving ? "Saving…" : "Save changes"))
    : (step <= 2 ? (saving ? "Saving…" : "Save & Continue") : step === 3 ? "Continue" : (saving ? "Finishing…" : "Finish"))
  const primaryDisabled = saving || (!isEdit && Boolean(activeDraftId) && version === null && step > 0)

  if (loading) {
    return <main className="p-5 sm:p-8"><div className="flex items-center justify-center gap-3 rounded-xl border border-[#dbe2de] bg-white p-10 text-sm text-[#68716d]"><Loader2 className="size-5 animate-spin text-[#07845f]" /> Loading partner information…</div></main>
  }

  return (
    <main className="mx-auto max-w-5xl space-y-6 p-5 sm:p-8">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex items-start gap-4">
          <Link href={isEdit ? `/dashboard/operators/${operatorId}` : "/dashboard/operators"} className="mt-1 inline-flex size-10 items-center justify-center rounded-lg border border-[#d9dfdc] bg-white text-[#35443e] hover:bg-[#edf3f0]"><ArrowLeft className="size-4" /></Link>
          <div><p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#07845f]">Partner management</p><h1 className="mt-2 font-brand text-3xl font-bold text-[#17201c]">{isEdit ? "Edit partner" : activeDraftId ? "Continue partner draft" : "New partner draft"}</h1><p className="mt-2 text-sm text-[#68716d]">{isEdit ? "Update the partner profile and owner contact details." : "Each step saves on its own — come back any time and pick up where you left off."}</p></div>
        </div>
      </header>

      <nav aria-label="Onboarding steps" className="flex flex-wrap gap-2">
        {steps.map((label, index) => {
          const reached = index <= maxStepReached
          const active = index === step
          return (
            <button key={label} type="button" disabled={!reached} onClick={() => goToStep(index)}
              className={`inline-flex items-center gap-2 rounded-full border px-4 py-2 text-sm font-bold transition ${
                active ? "border-[#07845f] bg-[#07845f] text-white"
                  : reached ? "border-[#07845f]/40 bg-white text-[#07845f] hover:bg-[#edf3f0]"
                    : "border-[#dbe2de] bg-[#f4f6f5] text-[#9aa39f] cursor-not-allowed"
              }`}>
              {index < maxStepReached ? <Check className="size-3.5" /> : <span className="flex size-4 items-center justify-center rounded-full border border-current text-[10px]">{index + 1}</span>}
              {label}
            </button>
          )
        })}
      </nav>

      <div className="space-y-6">
        {error && <div className="rounded-lg border border-[#f4d0ca] bg-[#fff0ee] px-4 py-3 text-sm text-[#a43229]">{error}</div>}

        {step === 0 && <section className="rounded-xl border border-[#dbe2de] bg-white p-5 sm:p-6"><h2 className="font-brand text-xl font-bold text-[#17201c]">Business profile</h2><div className="mt-5 grid gap-4 md:grid-cols-2">
          <div className="md:col-span-2"><SearchableSelect label="Partner type *" value={form.partnerType} onChange={(value) => updateField("partnerType", value)} options={partnerTypes} /></div>
          <SearchableSelect label="Country of Operation *" value={form.country}
            onChange={(country) => setForm((current) => ({ ...current, country, state: "" }))}
            options={optionsFor(["Nigeria", "Saudi Arabia", "Other"])} />
          {form.country === "Other" ? <OnboardingInput label="State / Region" value={form.state} maxLength={200} onChange={(event) => updateField("state", event.target.value)} /> :
            <SearchableSelect label="State / Region" value={form.state} onChange={(value) => updateField("state", value)}
              options={[{ value: "", label: "Select state or region" }, ...optionsFor(form.country === "Saudi Arabia" ? saudiRegions : nigerianStates)]} />}
          <OnboardingInput label={isGuide ? "Full Legal Name *" : "Company Name *"} value={form.companyName} onChange={(event) => updateField("companyName", event.target.value)} required={isEdit} />
          <label className={labelClass}>Trading name<input value={form.tradingName} onChange={(event) => updateField("tradingName", event.target.value)} className={inputClass} /></label>
          {!isGuide && <>
            {!isEdit && form.country === "Nigeria" && <SearchableSelect label="Business Type *" value={form.businessType}
              onChange={(value) => updateField("businessType", value)} options={[{ value: "", label: "Select business type" }, ...businessTypes]} />}
            <div><OnboardingInput label={form.country === "Saudi Arabia" ? "Commercial Registration (CR) Number *" : "Registration Number *"}
              value={form.cacNumber} inputMode={form.country === "Nigeria" ? "numeric" : undefined}
              onChange={(event) => updateField("cacNumber", form.country === "Nigeria" ? event.target.value.replace(/[^0-9]/g, "") : event.target.value)} />
              {form.country === "Nigeria" && <p className="mt-1 text-xs text-gray-600">Enter digits only, without RC, BN or another prefix. Unchanged legacy numbers are preserved in saved drafts.</p>}</div>
          </>}
          <OnboardingInput label="Year Established" type="text" inputMode="numeric" maxLength={4} value={form.foundedAt}
            onChange={(event) => updateField("foundedAt", event.target.value.replace(/[^0-9]/g, ""))} />
          {isGuide ? <OnboardingInput label="Base City / State *" value={form.officeAddress} maxLength={200} onChange={(event) => updateField("officeAddress", event.target.value)} /> :
            <OnboardingAddress value={form.officeAddress} country={form.country} region={form.state} onChange={(value) => updateField("officeAddress", value)} />}
          {isEdit && <label className={`${labelClass} md:col-span-2`}>Business description<textarea value={form.description} onChange={(event) => updateField("description", event.target.value)} className="mt-1.5 min-h-28 w-full rounded-lg border border-[#d3dad7] bg-white p-3 text-sm text-[#17201c] outline-none transition focus:border-[#07845f]" /></label>}
        </div></section>}

        {step === 1 && <section className="rounded-xl border border-[#dbe2de] bg-white p-5 sm:p-6"><h2 className="font-brand text-xl font-bold text-[#17201c]">Account and primary contact</h2><div className="mt-5 grid gap-4 md:grid-cols-2">
          <OnboardingInput label="Account email *" type="email" value={form.email} disabled={isEdit}
            onChange={(event) => updateField("email", event.target.value)} required={isEdit} />
          {isEdit && <p className="md:col-span-2 -mt-3 text-xs text-[#68716d]">Only a Super Admin can change an operator&apos;s login email, from the organisation lifecycle actions below.</p>}
          <OnboardingPhone label="Account phone *" country={form.country} value={form.phone} onChange={(value) => updateField("phone", value)} />
          {!isGuide && <>
            <SearchableSelect label="Director Title" value={form.directorTitle} onChange={(value) => updateField("directorTitle", value)}
              options={optionsFor(["Alhaji", "Hajia", "Mr", "Mrs", "Ms", "Dr"])} />
            <OnboardingPhone label="Director Phone *" country={form.country} value={form.directorPhone} onChange={(value) => updateField("directorPhone", value)} />
            {isEdit ? <OnboardingInput label="Director name" value={form.directorName} onChange={(event) => updateField("directorName", event.target.value)} /> : <>
              <OnboardingInput label="Director First Name *" value={form.directorFirstName} autoComplete="given-name" maxLength={200} onChange={(event) => updateField("directorFirstName", event.target.value)} />
              <OnboardingInput label="Director Last Name *" value={form.directorLastName} autoComplete="family-name" maxLength={200} onChange={(event) => updateField("directorLastName", event.target.value)} />
              {form.directorName && (!form.directorFirstName || !form.directorLastName) && <p className="text-sm text-gray-600 md:col-span-2">Previously saved name: {form.directorName}. Please confirm the first and last names above.</p>}
            </>}
          </>}
          {isGuide && <OnboardingPhone label="Phone Number *" country={form.country} value={form.directorPhone} onChange={(value) => updateField("directorPhone", value)} />}
          {!isEdit && <div className="grid gap-4 md:col-span-2 md:grid-cols-2">
            <OnboardingInput label="Contact Person Name" value={form.contactPersonName} maxLength={200} onChange={(event) => updateField("contactPersonName", event.target.value)} />
            <OnboardingPhone label="Contact Person Phone" country={form.country} value={form.contactPersonPhone} onChange={(value) => updateField("contactPersonPhone", value)} />
            <OnboardingPhone label="Contact Person WhatsApp" country={form.country} value={form.directorWhatsApp} onChange={(value) => updateField("directorWhatsApp", value)} />
          </div>}
          {isEdit && <OnboardingPhone label="Contact Person WhatsApp" country={form.country} value={form.directorWhatsApp} onChange={(value) => updateField("directorWhatsApp", value)} />}
          {isEdit && <label className={`${labelClass} md:col-span-2`}>Director NIN<input value={form.directorNin} onChange={(event) => updateField("directorNin", event.target.value)} className={inputClass} /></label>}
        </div></section>}

        {step === 2 && <section className="rounded-xl border border-[#dbe2de] bg-white p-5 sm:p-6"><h2 className="font-brand text-xl font-bold text-[#17201c]">Partner-specific details</h2><div className="mt-5 grid gap-4 md:grid-cols-2">
          {form.partnerType === "tour-operator" && <>
            {!isEdit && <fieldset className="md:col-span-2"><legend className={labelClass}>Service type (select all that apply)</legend>
              <div className="mt-2 flex gap-5">{["hajj", "umrah"].map((service) => <label key={service} className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={form.serviceTypes.includes(service)} onChange={(event) => updateField("serviceTypes",
                  event.target.checked ? [...form.serviceTypes, service] : form.serviceTypes.filter((value) => value !== service))} />
                {service === "hajj" ? "Hajj" : "Umrah"}</label>)}</div>
            </fieldset>}
            {isNigerianTour ? <div className="space-y-4 rounded-xl border border-[#dbe2de] p-4 md:col-span-2">
              <h3 className="font-semibold">Your licence or licensed partner</h3>
              <SearchableSelect label="How does your business operate? *" value={form.licenceRelationship}
                onChange={(value) => updateField("licenceRelationship", value)}
                options={[{ value: "", label: "Choose an option" }, { value: "direct", label: "We hold our own NAHCON licence" }, { value: "affiliate", label: "We work with a licensed operator" }, { value: "tbd", label: "To be determined (licence details not yet known)" }]} />
              {form.licenceRelationship === "direct" && <div className="grid gap-4 md:grid-cols-2">
                <OnboardingInput label="Your NAHCON Licence Number *" value={form.nahconLicense} maxLength={200} onChange={(event) => updateField("nahconLicense", event.target.value)} />
                <OnboardingInput label="Your Licence Expiry Date *" type="date" value={form.nahconLicenceExpiry} onChange={(event) => updateField("nahconLicenceExpiry", event.target.value)} />
              </div>}
              {form.licenceRelationship === "affiliate" && <div className="grid gap-4 md:grid-cols-2">
                <OnboardingInput label="Licensed Partner's Company Name *" value={form.principalName} maxLength={200} onChange={(event) => updateField("principalName", event.target.value)} />
                <OnboardingInput label="Partner's NAHCON Licence Number *" value={form.principalLicence} maxLength={200} onChange={(event) => updateField("principalLicence", event.target.value)} />
                <OnboardingInput label="Partner's Licence Expiry Date *" type="date" value={form.principalLicenceExpiry} onChange={(event) => updateField("principalLicenceExpiry", event.target.value)} />
              </div>}
              <p className="text-sm text-gray-600">Record the licence number and expiry date. Supporting licence or approval documents and partnership evidence are optional. Independently verify current licence scope, validity and any affiliation before approval. An affiliate is not a direct licence holder.</p>
              {form.licenceRelationship === "tbd" && <p role="status" className="text-sm text-amber-700">You can save and finish this draft without licence details. The partner will need an admin to confirm this by discretion, with every item still ticked, before final approval.</p>}
              {expiry && expiry < todayDate && <p role="status" className="text-sm text-amber-700">This expiry date is in the past. You can save the draft, but current authorisation must be confirmed before approval.</p>}
            </div> : (isEdit || form.country === "Other") && <OnboardingInput label="NAHCON licence" value={form.nahconLicense} onChange={(event) => updateField("nahconLicense", event.target.value)} />}
            <SearchableSelect label="Pilgrims Per Year (Capacity)" value={form.capacity} onChange={(value) => updateField("capacity", value)}
              options={[{ value: "", label: "Select range" }, ...optionsFor(["1-50", "50-200", "200+"])]} />
          </>}
          {form.partnerType === "transport" && <><label className={labelClass}>Transport registration<input value={form.transportReg} onChange={(event) => updateField("transportReg", event.target.value)} className={inputClass} /></label>
            <SearchableSelect label="Fleet Size" value={form.fleetSize} onChange={(value) => updateField("fleetSize", value)}
              options={[{ value: "", label: "Select size" }, ...optionsFor(["1-5", "6-20", "20+"])]} /></>}
          {form.partnerType === "sim-seller" && <><label className={labelClass}>Telecom permit<input value={form.telecomPermit} onChange={(event) => updateField("telecomPermit", event.target.value)} className={inputClass} /></label><label className={labelClass}>Supported networks<input value={form.supportedNetworks} onChange={(event) => updateField("supportedNetworks", event.target.value)} className={inputClass} /></label></>}
          {form.partnerType === "tour-guide" && <><label className={labelClass}>Languages<input value={form.guideLanguages} onChange={(event) => updateField("guideLanguages", event.target.value)} className={inputClass} /></label>
            <SearchableSelect label="Years of Experience" value={form.guideExperience} onChange={(value) => updateField("guideExperience", value)}
              options={[{ value: "", label: "Select range" }, ...optionsFor(["0-2", "3-5", "5+"])]} />
            {isEdit ? <label className={`${labelClass} md:col-span-2`}>Expertise<input value={form.guideExpertise} onChange={(event) => updateField("guideExpertise", event.target.value)} placeholder="Separate areas with commas" className={inputClass} /></label> :
              <fieldset className="md:col-span-2"><legend className={labelClass}>Areas of Expertise</legend>
                <div className="mt-2 flex flex-wrap gap-2">{Array.from(new Set([...guideExpertiseOptions, ...form.guideExpertise.split(",").map((item) => item.trim()).filter(Boolean)])).map((option) => {
                  const selected = form.guideExpertise.split(",").map((item) => item.trim()).filter(Boolean)
                  const checked = selected.includes(option)
                  return <button key={option} type="button" aria-pressed={checked}
                    className={`rounded-full border px-3 py-1.5 text-sm ${checked ? "border-[#07845f] bg-[#07845f] text-white" : "border-[#d3dad7] bg-white"}`}
                    onClick={() => updateField("guideExpertise", (checked ? selected.filter((item) => item !== option) : [...selected, option]).join(", "))}>{option}</button>
                })}</div>
              </fieldset>}</>}
          {form.partnerType === "exchange-agent" && (
            <>
              <label className={labelClass}>
                CBN BDC licence number <input value={form.bdcLicense} onChange={(event) => updateField("bdcLicense", event.target.value)} placeholder="e.g., CBN/BDC/2024/091" className={inputClass} />
              </label>
              <SearchableSelect label="Departure airport proximity" value={form.airport_proximity} onChange={(value) => updateField("airport_proximity", value)}
                options={optionsFor(["MMIA Lagos", "NAIA Abuja", "MAKIA Kano", "PHIA Port Harcourt"])} />
              <label className={labelClass}>
                Supported currencies (comma-separated) <input value={form.supported_currencies} onChange={(event) => updateField("supported_currencies", event.target.value)} placeholder="USD, SAR, GBP" className={inputClass} />
              </label>
              <SearchableSelect label="Stock availability status" value={form.stock_status} onChange={(value) => updateField("stock_status", value)}
                options={optionsFor(["In Stock", "Limited Stock", "Pre-Order Only"])} />
              <SearchableSelect label="Location tier" value={form.location_tier} onChange={(value) => updateField("location_tier", value)}
                options={[{ value: "A", label: "Tier A (Inside / Immediate Airport Corridor)" }, { value: "B", label: "Tier B (Major Commercial Hub)" }, { value: "C", label: "Tier C (City Branch)" }]} />
              <label className={`${labelClass} md:col-span-2`}>
                Google Maps directions URL <input value={form.google_maps_url} onChange={(event) => updateField("google_maps_url", event.target.value)} placeholder="https://maps.google.com/?q=..." className={inputClass} />
              </label>
              <label className="flex items-center gap-2.5 text-sm font-bold text-[#32443d]">
                <input type="checkbox" checked={form.cbn_license_verified} onChange={(event) => updateField("cbn_license_verified", event.target.checked)} className="size-4 accent-[#07845f]" />
                <span>CBN licence verified (show in Travel FX Directory)</span>
              </label>
              <label className="flex items-center gap-2.5 text-sm font-bold text-[#32443d]">
                <input type="checkbox" checked={form.is_premium_partner} onChange={(event) => updateField("is_premium_partner", event.target.checked)} className="size-4 accent-[#07845f]" />
                <span>Premium Partner placement (pinned at top of FX results)</span>
              </label>
            </>
          )}
        </div></section>}

        {!isEdit && step === 3 && activeDraftId && version !== null && <DraftSettlement draftId={activeDraftId} />}
        {!isEdit && step === 4 && activeDraftId && version !== null && (
          <DraftDocuments draftId={activeDraftId} licenceRelationship={isNigerianTour ? form.licenceRelationship : ""} principalName={form.principalName} />
        )}

        <div className="flex flex-wrap justify-between gap-3">
          <button type="button" disabled={step === 0 || saving} onClick={() => goToStep(step - 1)}
            className="inline-flex items-center gap-2 rounded-lg border border-[#cbd5d0] bg-white px-4 py-2.5 text-sm font-bold text-[#32443d] hover:bg-[#edf3f0] disabled:opacity-40">
            <ArrowLeft className="size-4" /> Back
          </button>
          <div className="flex flex-wrap gap-3">
            <Link href={isEdit ? `/dashboard/operators/${operatorId}` : "/dashboard/operators/drafts"} className="rounded-lg border border-[#cbd5d0] bg-white px-4 py-2.5 text-sm font-bold text-[#32443d] hover:bg-[#edf3f0]">Cancel</Link>
            <button disabled={primaryDisabled} type="button" onClick={handlePrimaryAction} className="inline-flex items-center gap-2 rounded-lg bg-[#07845f] px-4 py-2.5 text-sm font-bold text-white disabled:opacity-60">
              {saving ? <Loader2 className="size-4 animate-spin" /> : isEdit && step === lastStep ? <Save className="size-4" /> : !isEdit && step <= 2 ? <UserPlus className="size-4" /> : <ArrowRight className="size-4" />}
              {primaryLabel}
            </button>
          </div>
        </div>
      </div>
    </main>
  )
}