"use client"

import { useState } from "react"
import { Loader2 } from "lucide-react"
import { dateChangeProblem, type DateChanges } from "@/lib/package-bulk"

const inputClass = "h-11 w-full rounded-lg border border-[#d3dad7] bg-[#f8faf9] px-3 text-sm outline-none focus:border-[#0d7d5f]"
const labelClass = "mb-1 block text-xs font-bold uppercase tracking-[0.06em] text-[#78817d]"

export function BulkDatesDialog({ count, onCancel, onApply }: {
  count: number
  onCancel: () => void
  onApply: (changes: DateChanges) => Promise<void>
}) {
  const [changes, setChanges] = useState({ departureDate: "", returnDate: "", registrationCloseDate: "" })
  const [problem, setProblem] = useState("")
  const [saving, setSaving] = useState(false)

  async function submit(event: React.FormEvent) {
    event.preventDefault()
    const next = Object.fromEntries(Object.entries(changes).filter(([, value]) => value)) as DateChanges
    const issue = dateChangeProblem(next)
    if (issue) { setProblem(issue); return }
    setSaving(true)
    try { await onApply(next) } finally { setSaving(false) }
  }

  const set = (key: keyof typeof changes) => (event: React.ChangeEvent<HTMLInputElement>) => {
    setProblem("")
    setChanges((current) => ({ ...current, [key]: event.target.value }))
  }

  return (
    <div role="dialog" aria-modal="true" aria-label="Change dates" className="fixed inset-0 z-50 flex items-center justify-center bg-[#17201c]/45 p-3">
      <form onSubmit={submit} className="w-full max-w-lg rounded-xl bg-white p-6 shadow-2xl">
        <h2 className="font-brand text-lg font-bold text-[#17201c]">Change dates for {count} package{count === 1 ? "" : "s"}</h2>
        <p className="mt-2 text-sm leading-6 text-[#52605a]">
          Fill only the dates you want to change. Blank fields keep each package&apos;s current date. Setting a departure date replaces any &quot;expected between&quot; range.
        </p>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <div>
            <label className={labelClass} htmlFor="bulk-departure">Departure date</label>
            <input id="bulk-departure" type="date" value={changes.departureDate} onChange={set("departureDate")} className={inputClass} />
          </div>
          <div>
            <label className={labelClass} htmlFor="bulk-return">Return date</label>
            <input id="bulk-return" type="date" value={changes.returnDate} min={changes.departureDate || undefined} onChange={set("returnDate")} className={inputClass} />
          </div>
          <div className="sm:col-span-2">
            <label className={labelClass} htmlFor="bulk-registration">Registration closes</label>
            <input id="bulk-registration" type="date" value={changes.registrationCloseDate} max={changes.departureDate || undefined} onChange={set("registrationCloseDate")} className={inputClass} />
          </div>
        </div>
        <p className="mt-3 text-xs text-[#68716d]">
          A package that already has bookings on a confirmed departure or return date is skipped, so travellers are not caught out. Change those from the package page.
        </p>
        {problem && <p role="alert" className="mt-3 text-sm font-semibold text-[#a43229]">{problem}</p>}
        <div className="mt-6 flex justify-end gap-3">
          <button type="button" disabled={saving} onClick={onCancel} className="h-11 px-4 text-sm font-bold text-[#52605a] disabled:opacity-50">Cancel</button>
          <button type="submit" disabled={saving} className="inline-flex h-11 items-center gap-2 rounded-lg bg-[#0d7d5f] px-5 text-sm font-bold text-white hover:bg-[#0b6b51] disabled:opacity-50">
            {saving && <Loader2 className="size-4 animate-spin" />} Apply to {count}
          </button>
        </div>
      </form>
    </div>
  )
}
