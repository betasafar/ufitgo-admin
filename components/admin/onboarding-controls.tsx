"use client"

import { useEffect, useId, useRef, useState, type InputHTMLAttributes } from "react"
import { Check, ChevronDown, FileText, Upload } from "lucide-react"

export const onboardingInputClass = "mt-1.5 h-11 w-full rounded-lg border border-[#d3dad7] bg-white px-3 text-sm text-[#17201c] outline-none transition focus:border-[#07845f] focus:ring-2 focus:ring-[#07845f]/15 disabled:opacity-50"
export const onboardingLabelClass = "block text-sm font-bold text-[#32443d]"

export function FieldLabel({ label }: { label: string }) {
  return label.endsWith("*") ? <>{label.slice(0, -1)}<span className="text-red-500">*</span></> : <>{label}</>
}

export function OnboardingInput({ label, ...props }: InputHTMLAttributes<HTMLInputElement> & { label: string }) {
  const generated = useId()
  const id = props.id || generated
  return <div className="min-w-0"><label htmlFor={id} className={onboardingLabelClass}><FieldLabel label={label} /></label>
    <input {...props} id={id} className={onboardingInputClass} /></div>
}

type Option = { value: string; label: string }
// With onSearch the parent supplies already-filtered options (for long lists searched on the server).
export function SearchableSelect({ label, value, options, onChange, disabled = false, onSearch, placeholder, emptyText, labelClassName, inputClassName }: {
  label: string; value: string; options: readonly Option[]; onChange: (value: string) => void; disabled?: boolean;
  onSearch?: (query: string) => void; placeholder?: string; emptyText?: string; labelClassName?: string; inputClassName?: string;
}) {
  const id = useId()
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState("")
  const [searching, setSearching] = useState(false)
  const [active, setActive] = useState(0)
  const list = useRef<HTMLUListElement>(null)
  const filtered = onSearch ? [...options] : options.filter((option) => option.label.toLowerCase().includes(query.trim().toLowerCase()))
  const expanded = open && !disabled
  const selected = options.find((option) => option.value === value)
  const show = () => {
    setOpen(true); setQuery(""); setSearching(false); onSearch?.("")
    setActive(Math.max(0, options.findIndex((option) => option.value === value)))
  }
  const choose = (option: Option) => { onChange(option.value); setOpen(false); setQuery("") }
  useEffect(() => { setActive((index) => Math.max(0, Math.min(index, filtered.length - 1))) }, [filtered.length])
  useEffect(() => { if (expanded) list.current?.children[active]?.scrollIntoView?.({ block: "nearest" }) }, [active, expanded])
  useEffect(() => { if (disabled) { setOpen(false); setQuery("") } }, [disabled])
  return <div className="relative min-w-0">
    <label htmlFor={id} className={labelClassName ?? onboardingLabelClass}><FieldLabel label={label} /></label>
    <div className="relative">
      <input id={id} role="combobox" aria-autocomplete="list" aria-expanded={expanded}
        aria-controls={`${id}-options`} aria-activedescendant={expanded && filtered[active] ? `${id}-${active}` : undefined}
        autoComplete="off" disabled={disabled} placeholder={expanded ? "Type to search..." : placeholder ?? "Select an option"}
        className={`${inputClassName ?? onboardingInputClass} pr-10`}
        value={expanded && searching ? query : selected?.label ?? value}
        onFocus={show} onFocusCapture={(event) => event.currentTarget.select()}
        onClick={() => { if (!open) show() }} onBlur={() => { setOpen(false); setQuery("") }}
        onChange={(event) => { setQuery(event.target.value); setSearching(true); setActive(0); setOpen(true); onSearch?.(event.target.value) }}
        onKeyDown={(event) => {
          if (event.key === "ArrowDown" || event.key === "ArrowUp") {
            event.preventDefault()
            if (!expanded) show()
            else setActive((index) => Math.max(0, Math.min(filtered.length - 1, index + (event.key === "ArrowDown" ? 1 : -1))))
          } else if (event.key === "Enter" && expanded) {
            event.preventDefault(); if (filtered[active]) choose(filtered[active])
          } else if (event.key === "Escape") { setOpen(false); setQuery("") }
        }} />
      <ChevronDown aria-hidden="true" className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2" />
    </div>
    {expanded && <div className="absolute z-30 mt-1 w-full rounded-lg border border-[#d3dad7] bg-white p-1 shadow-lg">
      <ul ref={list} id={`${id}-options`} role="listbox" aria-label={label} className="max-h-60 overflow-y-auto">
        {filtered.map((option, index) => <li id={`${id}-${index}`} key={option.value} role="option" aria-selected={value === option.value}
          className={`flex cursor-pointer items-center justify-between gap-2 rounded-md p-2 text-sm ${index === active ? "bg-[#07845f] text-white" : "text-[#17201c]"}`}
          onMouseDown={(event) => event.preventDefault()} onMouseEnter={() => setActive(index)} onClick={() => choose(option)}>
          {option.label}{value === option.value && <Check aria-hidden="true" className="size-4 shrink-0" />}
        </li>)}
      </ul>
      {!filtered.length && <p role="status" className="p-2 text-sm text-gray-600">{emptyText ?? "No options found."}</p>}
    </div>}
  </div>
}

function phoneLimit(number: string, country: string) {
  if (number.startsWith("+234") || number.startsWith("234")) return 13
  if (number.startsWith("+966") || number.startsWith("966")) return 12
  return number.startsWith("+") ? 15 : country === "Nigeria" ? 11 : country === "Saudi Arabia" ? 10 : 15
}

export function OnboardingPhone({ label, value, country, onChange }: {
  label: string; value: string; country: string; onChange: (value: string) => void;
}) {
  const [attemptedLimit, setAttemptedLimit] = useState(0)
  const limit = phoneLimit(value.replace(/[\s().-]/g, ""), country)
  const errorLimit = value.replace(/\D/g, "").length > limit ? limit : attemptedLimit
  const id = useId()
  return <div>
    <OnboardingInput label={label} value={value} type="tel" inputMode="tel" autoComplete="tel"
      placeholder={country === "Saudi Arabia" ? "e.g. 0501234567" : country === "Nigeria" ? "e.g. 08012345678" : "e.g. +441234567890"}
      aria-invalid={!!errorLimit} aria-describedby={errorLimit ? id : undefined}
      onChange={(event) => {
        const raw = event.target.value
        const next = (raw.trimStart().startsWith("+") ? "+" : "") + raw.replace(/\D/g, "")
        const max = phoneLimit(next, country)
        if (next.replace(/\D/g, "").length > max) { setAttemptedLimit(max); return }
        setAttemptedLimit(0); onChange(next)
      }} />
    {!!errorLimit && <p id={id} role="alert" className="mt-1 text-sm text-red-700">Use no more than {errorLimit} digits for this number.</p>}
  </div>
}

export function FilePicker({ file, onChange, disabled }: { file: File | null; onChange: (file: File) => void; disabled?: boolean }) {
  const id = useId()
  return <div className="min-w-0 space-y-2">
    <span id={`${id}-label`} className={onboardingLabelClass}>Document file</span>
    <label htmlFor={id} className={`flex min-w-0 flex-col gap-3 rounded-xl border border-dashed border-[#d3dad7] p-4 focus-within:ring-2 focus-within:ring-[#07845f] sm:flex-row sm:items-center ${disabled ? "opacity-50" : "cursor-pointer hover:border-[#07845f]"}`}>
      <input id={id} type="file" className="sr-only" aria-labelledby={`${id}-label`} aria-describedby={`${id}-help`}
        accept=".pdf,image/jpeg,image/png" disabled={disabled}
        onChange={(event) => { if (event.target.files?.length) onChange(event.target.files[0]) }} />
      <FileText aria-hidden="true" className="size-6 shrink-0 text-[#07845f]" />
      <span role="status" className="min-w-0 flex-1 break-all text-sm">{file ? file.name : "No document selected"}</span>
      <span className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#07845f] px-4 py-2 text-sm font-semibold text-white">
        <Upload aria-hidden="true" className="size-4" />{file ? "Change file" : "Choose file"}
      </span>
    </label>
    <p id={`${id}-help`} className="text-xs text-gray-600">PDF, JPEG or PNG; maximum 5 MB</p>
  </div>
}

type Prediction = { place_id: string; description: string }
export function OnboardingAddress({ value, country, region, onChange }: {
  value: string; country: string; region: string; onChange: (value: string) => void;
}) {
  const id = useId()
  const [focused, setFocused] = useState(false)
  const [results, setResults] = useState<Prediction[]>([])
  const [status, setStatus] = useState("")
  const [activeIndex, setActiveIndex] = useState(-1)
  const selected = useRef("")
  const countryCode = country === "Nigeria" ? "ng" : country === "Saudi Arabia" ? "sa" : ""
  useEffect(() => {
    setResults([]); setStatus(""); setActiveIndex(-1)
    if (!focused || !countryCode || value.trim().length < 3 || value === selected.current) return
    let active = true
    const controller = new AbortController()
    setStatus("Searching addresses...")
    const timer = setTimeout(async () => {
      try {
        const params = new URLSearchParams({ input: value.trim().slice(0, 200), country: countryCode })
        if (region) params.set("region", region)
        const response = await fetch(`/api/admin/operator-onboarding-drafts/location/autocomplete?${params}`, {
          cache: "no-store", signal: controller.signal,
        })
        const result = await response.json()
        if (!response.ok || result?.status !== "OK" || !Array.isArray(result.predictions)) throw new Error("Address lookup unavailable")
        const predictions: Prediction[] = result.predictions.filter((item: Prediction) => typeof item?.description === "string" &&
          item.description.length <= 200 && typeof item?.place_id === "string").slice(0, 6)
        if (active) {
          setResults(predictions)
          setStatus(predictions.length ? "Check the house number and full address before saving." : "No close matches found. Try the street name or enter the full address manually.")
        }
      } catch {
        if (active) setStatus("Address suggestions are unavailable. You can enter the address manually.")
      }
    }, 500)
    return () => { active = false; clearTimeout(timer); controller.abort() }
  }, [value, countryCode, region, focused])
  const choose = (prediction: Prediction) => {
    selected.current = prediction.description; onChange(prediction.description); setResults([]); setStatus(""); setActiveIndex(-1)
  }
  return <div className="md:col-span-2">
    <OnboardingInput id={id} label="Office Address *" value={value} maxLength={200} autoComplete="off"
      role="combobox" aria-autocomplete="list" aria-expanded={!!results.length} aria-controls={`${id}-options`}
      aria-activedescendant={activeIndex >= 0 ? `${id}-${activeIndex}` : undefined}
      onFocus={() => setFocused(true)} onBlur={() => setFocused(false)}
      onChange={(event) => { selected.current = ""; onChange(event.target.value) }}
      onKeyDown={(event) => {
        if (event.key === "ArrowDown" && results.length) { event.preventDefault(); setActiveIndex((index) => Math.min(index + 1, results.length - 1)) }
        if (event.key === "ArrowUp" && results.length) { event.preventDefault(); setActiveIndex((index) => Math.max(0, index - 1)) }
        if (event.key === "Enter" && results[activeIndex]) { event.preventDefault(); choose(results[activeIndex]) }
        if (event.key === "Escape") { setResults([]); setActiveIndex(-1) }
      }} />
    {(status || !countryCode) && <p role="status" className="mt-2 text-sm text-gray-600">{countryCode ? status : "Enter your address manually for this country."}</p>}
    <ul id={`${id}-options`} role="listbox" className="mt-1 space-y-1">
      {results.map((prediction, index) => <li key={prediction.place_id} id={`${id}-${index}`} role="option" aria-selected={activeIndex === index}
        className={`cursor-pointer rounded-lg border p-3 text-sm ${activeIndex === index ? "bg-[#eaf9f3]" : "bg-white"}`}
        onMouseDown={(event) => event.preventDefault()} onClick={() => choose(prediction)}>{prediction.description}</li>)}
    </ul>
  </div>
}
