"use client"

import { useState } from "react"
import { Loader2 } from "lucide-react"

const inputClass = "h-11 w-full rounded-lg border border-[#d3dad7] bg-[#f8faf9] px-3 text-sm outline-none focus:border-[#0d7d5f]"

function Shell({ title, onSubmit, onCancel, busy, submitLabel, children }: {
  title: string
  onSubmit: () => void
  onCancel: () => void
  busy: boolean
  submitLabel: string
  children: React.ReactNode
}) {
  return (
    <div role="dialog" aria-modal="true" aria-label={title} className="fixed inset-0 z-50 flex items-center justify-center bg-[#17201c]/45 p-3">
      <form onSubmit={(event) => { event.preventDefault(); onSubmit() }} className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-xl bg-white p-6 shadow-2xl">
        <h2 className="font-brand text-lg font-bold text-[#17201c]">{title}</h2>
        {children}
        <div className="mt-6 flex justify-end gap-3">
          <button type="button" disabled={busy} onClick={onCancel} className="h-11 px-4 text-sm font-bold text-[#52605a] disabled:opacity-50">Cancel</button>
          <button type="submit" disabled={busy} className="inline-flex h-11 items-center gap-2 rounded-lg bg-[#0d7d5f] px-5 text-sm font-bold text-white hover:bg-[#0b6b51] disabled:opacity-50">
            {busy && <Loader2 className="size-4 animate-spin" />} {submitLabel}
          </button>
        </div>
      </form>
    </div>
  )
}

// Names each selected package's option and puts them into one trip, so travellers see them together.
export function GroupTripDialog({ packages, onCancel, onApply }: {
  packages: Array<{ id: string; title: string; variantLabel?: string }>
  onCancel: () => void
  onApply: (labels: Record<string, string>) => Promise<void>
}) {
  const [labels, setLabels] = useState<Record<string, string>>(() => Object.fromEntries(packages.map((pkg) => [pkg.id, pkg.variantLabel ?? ""])))
  const [problem, setProblem] = useState("")
  const [busy, setBusy] = useState(false)

  async function submit() {
    const cleaned = Object.fromEntries(Object.entries(labels).map(([id, label]) => [id, label.trim()]))
    const values = Object.values(cleaned)
    if (values.some((label) => !label)) { setProblem("Give every package an option name, so travellers can tell them apart."); return }
    if (new Set(values.map((label) => label.toLowerCase())).size !== values.length) { setProblem("Option names must be different from each other."); return }
    setBusy(true)
    try { await onApply(cleaned) } finally { setBusy(false) }
  }

  return (
    <Shell title={`Group ${packages.length} packages as one trip`} onSubmit={() => void submit()} onCancel={onCancel} busy={busy} submitLabel="Group as one trip">
      <p className="mt-2 text-sm leading-6 text-[#52605a]">
        These are the same departure sold in different options. Travellers will see them together and pick by option name, such as &quot;VIP Single&quot; or &quot;Gold&quot;.
      </p>
      <div className="mt-4 space-y-3">
        {packages.map((pkg) => (
          <label key={pkg.id} className="block">
            <span className="block truncate text-xs font-bold uppercase tracking-[0.06em] text-[#78817d]">{pkg.title}</span>
            <input value={labels[pkg.id] ?? ""} maxLength={60} onChange={(event) => { setProblem(""); setLabels((current) => ({ ...current, [pkg.id]: event.target.value })) }} placeholder="Option name" className={`mt-1 ${inputClass}`} />
          </label>
        ))}
      </div>
      {problem && <p role="alert" className="mt-3 text-sm font-semibold text-[#a43229]">{problem}</p>}
    </Shell>
  )
}

export function AddVariantDialog({ title, onCancel, onApply }: {
  title: string
  onCancel: () => void
  onApply: (label: string) => Promise<void>
}) {
  const [label, setLabel] = useState("")
  const [problem, setProblem] = useState("")
  const [busy, setBusy] = useState(false)

  async function submit() {
    if (!label.trim()) { setProblem("Name the new option, for example \"Gold\"."); return }
    setBusy(true)
    try { await onApply(label.trim()) } catch (error) { setProblem(error instanceof Error ? error.message : "Could not create the option.") } finally { setBusy(false) }
  }

  return (
    <Shell title="Add another option" onSubmit={() => void submit()} onCancel={onCancel} busy={busy} submitLabel="Create option">
      <p className="mt-2 text-sm leading-6 text-[#52605a]">
        Copies <strong>{title}</strong> as a new draft in the same trip. Bookings are not copied, and the new option must be reviewed and published on its own. You will go to its edit page to change the price and details.
      </p>
      <label className="mt-4 block text-xs font-bold uppercase tracking-[0.06em] text-[#78817d]">Option name
        <input value={label} maxLength={60} autoFocus onChange={(event) => { setProblem(""); setLabel(event.target.value) }} placeholder="e.g. Gold, or VIP Double" className={`mt-1 ${inputClass}`} />
      </label>
      {problem && <p role="alert" className="mt-3 text-sm font-semibold text-[#a43229]">{problem}</p>}
    </Shell>
  )
}
