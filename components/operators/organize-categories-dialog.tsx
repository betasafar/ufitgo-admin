"use client"

import { useEffect, useState } from "react"
import { Loader2, Wand2 } from "lucide-react"
import { categoryLimitProblem, planFromSuggestions, ROOM_TYPES, toOrganizeItems, type PlanRow, type TitleSuggestion } from "@/lib/package-categories"

type Category = { id: number; name: string }

// Gives each selected package a category and room type in one go. It starts from what the title says ("VIP SINGLE"),
// and everything stays editable before anything is saved.
export function OrganizeCategoriesDialog({ operatorId, operatorName, packageIds, onCancel, onDone }: {
  operatorId: string | number
  operatorName: string
  packageIds: number[]
  onCancel: () => void
  onDone: (message: string) => void
}) {
  const base = `/api/admin/operator-auth/package-categories/operators/${operatorId}`
  const idsKey = packageIds.join(",")
  const [categories, setCategories] = useState<Category[]>([])
  const [rows, setRows] = useState<PlanRow[] | null>(null)
  const [setAll, setSetAll] = useState("")
  const [problem, setProblem] = useState("")
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    let active = true
    Promise.all([
      fetch(base, { cache: "no-store" }).then((response) => response.json()),
      fetch(`${base}/suggestions?ids=${idsKey}`, { cache: "no-store" }).then((response) => response.json()),
    ]).then(([categoryPayload, suggestionPayload]) => {
      if (!active) return
      const loadedCategories: Category[] = Array.isArray(categoryPayload?.data) ? categoryPayload.data : []
      const suggestions: TitleSuggestion[] = Array.isArray(suggestionPayload?.data) ? suggestionPayload.data : []
      setCategories(loadedCategories)
      setRows(planFromSuggestions(suggestions, loadedCategories))
    }).catch(() => { if (active) { setRows([]); setProblem("Unable to load this partner's packages.") } })
    return () => { active = false }
  }, [base, idsKey])

  const update = (packageId: number, patch: Partial<PlanRow>) => {
    setProblem("")
    setRows((current) => current?.map((row) => (row.packageId === packageId ? { ...row, ...patch } : row)) ?? current)
  }

  async function apply() {
    if (!rows) return
    const issue = categoryLimitProblem(categories.map((category) => category.name), rows)
    if (issue) { setProblem(issue); return }
    setSaving(true)
    try {
      const response = await fetch(`${base}/organize`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ items: toOrganizeItems(rows) }) })
      const payload = await response.json().catch(() => null)
      if (!response.ok) throw new Error(payload?.details?.message || payload?.message || "Unable to save.")
      const created: string[] = payload?.data?.createdCategories ?? []
      onDone(`Updated ${rows.length} package${rows.length === 1 ? "" : "s"}.${created.length ? ` New categories: ${created.join(", ")}.` : ""}`)
    } catch (error) {
      setProblem(error instanceof Error ? error.message : "Unable to save.")
    } finally {
      setSaving(false)
    }
  }

  const listId = `categories-${operatorId}`
  return (
    <div role="dialog" aria-modal="true" aria-label="Organise packages into categories" className="fixed inset-0 z-50 flex items-center justify-center bg-[#17201c]/45 p-3">
      <div className="max-h-[92vh] w-full max-w-3xl overflow-y-auto rounded-xl bg-white p-6 shadow-2xl">
        <h2 className="font-brand text-lg font-bold text-[#17201c]">Categories for {operatorName}</h2>
        <p className="mt-2 text-sm leading-6 text-[#52605a]">
          Pick a category and a room type for each package. We filled them in from the titles where we could. Type a new category name to create it. Nothing is saved until you press Apply.
        </p>
        <datalist id={listId}>{categories.map((category) => <option key={category.id} value={category.name} />)}</datalist>
        <datalist id={`${listId}-rooms`}>{ROOM_TYPES.map((room) => <option key={room} value={room} />)}</datalist>

        {rows === null ? (
          <p className="mt-6 text-sm text-[#7b8580]"><Loader2 className="mr-2 inline size-4 animate-spin" />Reading the titles…</p>
        ) : (
          <>
            <div className="mt-4 flex flex-wrap items-end gap-3 rounded-lg bg-[#f7f9f8] p-3">
              <label className="flex-1 text-xs font-bold uppercase tracking-[0.06em] text-[#78817d]" style={{ minWidth: 200 }}>Set one category for all
                <input list={listId} value={setAll} maxLength={40} onChange={(event) => setSetAll(event.target.value)} placeholder="e.g. Executive" className="mt-1 h-10 w-full rounded-lg border border-[#d3dad7] bg-white px-3 text-sm normal-case outline-none focus:border-[#0d7d5f]" />
              </label>
              <button type="button" onClick={() => setRows((current) => current?.map((row) => ({ ...row, category: setAll })) ?? current)} className="inline-flex h-10 items-center gap-2 rounded-lg border border-[#0d7d5f] bg-white px-3 text-sm font-bold text-[#0d7d5f] hover:bg-[#f2fbf7]">Apply to all</button>
            </div>
            <div className="mt-4 overflow-hidden rounded-lg border border-[#edf1ef]">
              <div className="grid grid-cols-[1fr_150px_120px] gap-3 bg-[#f7f9f8] px-3 py-2 text-[10px] font-bold uppercase tracking-[0.1em] text-[#7b8580]">
                <span>Package</span><span>Category</span><span>Room type</span>
              </div>
              <ul className="divide-y divide-[#edf1ef]">
                {rows.map((row) => (
                  <li key={row.packageId} className="grid grid-cols-[1fr_150px_120px] items-center gap-3 px-3 py-2">
                    <span className="truncate text-sm font-semibold text-[#17201c]" title={row.title}>{row.title}</span>
                    <input list={listId} value={row.category} maxLength={40} onChange={(event) => update(row.packageId, { category: event.target.value })} placeholder="None" aria-label={`Category for ${row.title}`} className="h-9 rounded-lg border border-[#d3dad7] bg-[#f8faf9] px-2 text-sm outline-none focus:border-[#0d7d5f]" />
                    <input list={`${listId}-rooms`} value={row.roomType} maxLength={60} onChange={(event) => update(row.packageId, { roomType: event.target.value })} placeholder="—" aria-label={`Room type for ${row.title}`} className="h-9 rounded-lg border border-[#d3dad7] bg-[#f8faf9] px-2 text-sm outline-none focus:border-[#0d7d5f]" />
                  </li>
                ))}
              </ul>
            </div>
            <p className="mt-2 text-xs text-[#68716d]"><Wand2 className="mr-1 inline size-3.5" />Room type becomes the package&apos;s option name. Leave it blank to keep what is there.</p>
          </>
        )}

        {problem && <p role="alert" className="mt-3 text-sm font-semibold text-[#a43229]">{problem}</p>}
        <div className="mt-6 flex justify-end gap-3">
          <button type="button" disabled={saving} onClick={onCancel} className="h-11 px-4 text-sm font-bold text-[#52605a] disabled:opacity-50">Cancel</button>
          <button type="button" disabled={saving || !rows?.length} onClick={() => void apply()} className="inline-flex h-11 items-center gap-2 rounded-lg bg-[#0d7d5f] px-5 text-sm font-bold text-white hover:bg-[#0b6b51] disabled:opacity-50">
            {saving && <Loader2 className="size-4 animate-spin" />} Apply
          </button>
        </div>
      </div>
    </div>
  )
}
