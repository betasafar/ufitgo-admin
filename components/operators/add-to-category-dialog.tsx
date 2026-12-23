"use client"

import { useEffect, useState } from "react"
import { Loader2 } from "lucide-react"
import { AppSelect } from "@/components/ui/app-select"

type Category = { id: number; name: string; packageCount: number }

const NEW = "__new__"
const NONE = "__none__"

// Adds the selected packages (all from one operator) to one of that operator's categories, or to a new one.
export function AddToCategoryDialog({ operatorId, operatorName, packageIds, onCancel, onDone }: {
  operatorId: string | number
  operatorName: string
  packageIds: number[]
  onCancel: () => void
  onDone: (message: string) => void
}) {
  const base = "/api/admin/operator-auth/package-categories"
  const [categories, setCategories] = useState<Category[] | null>(null)
  const [choice, setChoice] = useState("")
  const [newName, setNewName] = useState("")
  const [problem, setProblem] = useState("")
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    let active = true
    fetch(`${base}/operators/${operatorId}`, { cache: "no-store" })
      .then((response) => response.json())
      .then((payload) => { if (active) setCategories(Array.isArray(payload?.data) ? payload.data : []) })
      .catch(() => { if (active) { setCategories([]); setProblem("Unable to load this operator's categories.") } })
    return () => { active = false }
  }, [operatorId])

  async function apply() {
    if (!choice) { setProblem("Choose a category."); return }
    if (choice === NEW && !newName.trim()) { setProblem("Give the new category a name."); return }
    setSaving(true)
    setProblem("")
    try {
      let categoryId: number | null = choice === NONE ? null : Number(choice)
      let label = categories?.find((category) => category.id === categoryId)?.name ?? ""
      if (choice === NEW) {
        const created = await fetch(`${base}/operators/${operatorId}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name: newName.trim() }) })
        const createdPayload = await created.json().catch(() => null)
        if (!created.ok) throw new Error(createdPayload?.details?.message || createdPayload?.message || "Unable to create the category.")
        categoryId = createdPayload?.data?.id
        label = createdPayload?.data?.name ?? newName.trim()
      }
      const response = await fetch(`${base}/assign`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ids: packageIds, categoryId }) })
      const payload = await response.json().catch(() => null)
      if (!response.ok) throw new Error(payload?.details?.message || payload?.message || "Unable to update the packages.")
      const count = `${packageIds.length} package${packageIds.length === 1 ? "" : "s"}`
      onDone(categoryId === null ? `${count} taken out of their category.` : `${count} added to ${label}.`)
    } catch (error) {
      setProblem(error instanceof Error ? error.message : "Something went wrong.")
    } finally {
      setSaving(false)
    }
  }

  const options = [
    ...(categories ?? []).map((category) => ({ value: String(category.id), label: `${category.name} (${category.packageCount})` })),
    { value: NEW, label: "+ New category…" },
    { value: NONE, label: "No category (remove)" },
  ]

  return (
    <div role="dialog" aria-modal="true" aria-label="Add to category" className="fixed inset-0 z-50 flex items-center justify-center bg-[#17201c]/45 p-3">
      <div className="w-full max-w-md rounded-xl bg-white p-6 shadow-2xl">
        <h2 className="font-brand text-lg font-bold text-[#17201c]">Add {packageIds.length} package{packageIds.length === 1 ? "" : "s"} to a category</h2>
        <p className="mt-2 text-sm leading-6 text-[#52605a]">{operatorName}&apos;s categories. Travellers see them as filters when they browse this operator.</p>
        {categories === null ? (
          <p className="mt-5 text-sm text-[#7b8580]"><Loader2 className="mr-2 inline size-4 animate-spin" />Loading…</p>
        ) : (
          <div className="mt-5 space-y-3">
            <label className="block text-xs font-bold uppercase tracking-[0.06em] text-[#78817d]">Category
              <div className="mt-1 normal-case"><AppSelect value={choice} onValueChange={(value) => { setProblem(""); setChoice(value) }} options={options} placeholder="Choose a category" showOptionLabel /></div>
            </label>
            {choice === NEW && (
              <label className="block text-xs font-bold uppercase tracking-[0.06em] text-[#78817d]">New category name
                <input autoFocus value={newName} maxLength={40} onChange={(event) => { setProblem(""); setNewName(event.target.value) }} placeholder="e.g. Executive" className="mt-1 h-11 w-full rounded-lg border border-[#d3dad7] bg-[#f8faf9] px-3 text-sm normal-case outline-none focus:border-[#0d7d5f]" />
              </label>
            )}
          </div>
        )}
        {problem && <p role="alert" className="mt-3 text-sm font-semibold text-[#a43229]">{problem}</p>}
        <div className="mt-6 flex justify-end gap-3">
          <button type="button" disabled={saving} onClick={onCancel} className="h-11 px-4 text-sm font-bold text-[#52605a] disabled:opacity-50">Cancel</button>
          <button type="button" disabled={saving || categories === null} onClick={() => void apply()} className="inline-flex h-11 items-center gap-2 rounded-lg bg-[#0d7d5f] px-5 text-sm font-bold text-white hover:bg-[#0b6b51] disabled:opacity-50">
            {saving && <Loader2 className="size-4 animate-spin" />} Apply
          </button>
        </div>
      </div>
    </div>
  )
}
