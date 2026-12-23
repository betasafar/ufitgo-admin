"use client"

import { useCallback, useEffect, useState } from "react"
import { ArrowDown, ArrowUp, Loader2, Pencil, Plus, Trash2 } from "lucide-react"
import { MAX_CATEGORIES, remainingSuggestions } from "@/lib/package-categories"

type Category = { id: number; name: string; sortOrder: number; packageCount: number }

async function call(url: string, init?: RequestInit) {
  const response = await fetch(url, { cache: "no-store", ...init, headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) } })
  const payload = await response.json().catch(() => null)
  if (!response.ok) throw new Error(payload?.details?.message || payload?.message || "Something went wrong.")
  return payload?.data ?? payload
}

// An operator's own categories (Itikaf, Basic, Executive, VIP...). Travellers see them as chips when browsing that operator.
export function OperatorPackageCategories({ operatorId, embedded = false, onChanged }: { operatorId: string; embedded?: boolean; onChanged?: () => void }) {
  const base = `/api/admin/operator-auth/package-categories`
  const [categories, setCategories] = useState<Category[] | null>(null)
  const [name, setName] = useState("")
  const [editingId, setEditingId] = useState<number | null>(null)
  const [editName, setEditName] = useState("")
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<{ tone: "ok" | "error"; text: string } | null>(null)

  const load = useCallback(async () => {
    try { setCategories(await call(`${base}/operators/${operatorId}`)) } catch (error) {
      setCategories([])
      setMessage({ tone: "error", text: error instanceof Error ? error.message : "Unable to load categories." })
    }
  }, [base, operatorId])

  useEffect(() => { void load() }, [load])

  async function run(action: () => Promise<unknown>, success?: string) {
    setBusy(true)
    setMessage(null)
    try {
      await action()
      onChanged?.()
      if (success) setMessage({ tone: "ok", text: success })
      await load()
    } catch (error) {
      setMessage({ tone: "error", text: error instanceof Error ? error.message : "Something went wrong." })
    } finally {
      setBusy(false)
    }
  }

  const add = (value: string) => run(async () => { await call(`${base}/operators/${operatorId}`, { method: "POST", body: JSON.stringify({ name: value }) }); setName("") })
  const move = (index: number, delta: number) => {
    if (!categories) return
    const ids = categories.map((category) => category.id)
    ;[ids[index], ids[index + delta]] = [ids[index + delta], ids[index]]
    return run(() => call(`${base}/operators/${operatorId}/order`, { method: "PUT", body: JSON.stringify({ ids }) }))
  }
  const rename = (id: number) => run(async () => { await call(`${base}/${id}`, { method: "PATCH", body: JSON.stringify({ name: editName }) }); setEditingId(null) })
  const remove = (category: Category) => {
    const note = category.packageCount ? ` Its ${category.packageCount} package${category.packageCount === 1 ? "" : "s"} will stay, just without a category.` : ""
    if (!window.confirm(`Delete "${category.name}"?${note}`)) return
    return run(() => call(`${base}/${category.id}`, { method: "DELETE" }), "Category deleted.")
  }

  const names = (categories ?? []).map((category) => category.name)
  const suggestions = remainingSuggestions(names)
  const full = (categories?.length ?? 0) >= MAX_CATEGORIES

  return (
    <section className={embedded ? "" : "rounded-2xl border border-[#dbe2de] bg-white p-6"}>
      {!embedded && <h3 className="font-brand text-xl font-bold text-[#17201c]">Package categories</h3>}
      <p className={`max-w-2xl text-sm leading-6 text-[#52605a] ${embedded ? "" : "mt-2"}`}>
        Categories help travellers find their way around a partner with many packages, for example Itikaf, Basic, Executive and VIP. Each package can sit in one category.
        When someone browses this partner in the app, the categories appear as filters in the order you set here. Add packages to a category from the Packages list: select them and choose <strong>Add to category</strong>.
      </p>

      {message && <p role={message.tone === "error" ? "alert" : "status"} className={`mt-4 text-sm font-semibold ${message.tone === "error" ? "text-[#a43229]" : "text-[#0c6b50]"}`}>{message.text}</p>}

      <div className="mt-5">
        {categories === null ? (
          <p className="text-sm text-[#7b8580]"><Loader2 className="mr-2 inline size-4 animate-spin" />Loading…</p>
        ) : categories.length === 0 ? (
          <p className="rounded-lg bg-[#f7f9f8] p-4 text-sm text-[#68716d]">No categories yet. This partner&apos;s packages are listed together. Add a few below if they need organising.</p>
        ) : (
          <ul className="divide-y divide-[#edf1ef] overflow-hidden rounded-xl border border-[#edf1ef]">
            {categories.map((category, index) => (
              <li key={category.id} className="flex items-center gap-3 px-4 py-3">
                <span className="w-6 text-center text-xs font-bold text-[#9aa39e]">{index + 1}</span>
                {editingId === category.id ? (
                  <form className="flex flex-1 items-center gap-2" onSubmit={(event) => { event.preventDefault(); void rename(category.id) }}>
                    <input autoFocus value={editName} maxLength={40} onChange={(event) => setEditName(event.target.value)} className="h-9 flex-1 rounded-lg border border-[#d3dad7] bg-[#f8faf9] px-3 text-sm outline-none focus:border-[#0d7d5f]" />
                    <button type="submit" disabled={busy} className="rounded-lg bg-[#0d7d5f] px-3 py-1.5 text-xs font-bold text-white disabled:opacity-50">Save</button>
                    <button type="button" onClick={() => setEditingId(null)} className="px-2 text-xs font-bold text-[#52605a]">Cancel</button>
                  </form>
                ) : (
                  <>
                    <span className="flex-1 text-sm font-bold text-[#17201c]">{category.name}</span>
                    <span className="text-xs text-[#68716d]">{category.packageCount} package{category.packageCount === 1 ? "" : "s"}</span>
                    <button type="button" aria-label={`Move ${category.name} up`} disabled={busy || index === 0} onClick={() => void move(index, -1)} className="rounded-md border border-[#d9dfdc] p-1.5 text-[#36413d] hover:bg-[#f7f9f8] disabled:opacity-40"><ArrowUp className="size-3.5" /></button>
                    <button type="button" aria-label={`Move ${category.name} down`} disabled={busy || index === categories.length - 1} onClick={() => void move(index, 1)} className="rounded-md border border-[#d9dfdc] p-1.5 text-[#36413d] hover:bg-[#f7f9f8] disabled:opacity-40"><ArrowDown className="size-3.5" /></button>
                    <button type="button" aria-label={`Rename ${category.name}`} onClick={() => { setEditingId(category.id); setEditName(category.name) }} className="rounded-md border border-[#d9dfdc] p-1.5 text-[#36413d] hover:bg-[#f7f9f8]"><Pencil className="size-3.5" /></button>
                    <button type="button" aria-label={`Delete ${category.name}`} disabled={busy} onClick={() => void remove(category)} className="rounded-md border border-[#f4d0ca] p-1.5 text-[#a43229] hover:bg-[#fff0ee] disabled:opacity-40"><Trash2 className="size-3.5" /></button>
                  </>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>

      <form className="mt-5 flex flex-wrap items-end gap-3" onSubmit={(event) => { event.preventDefault(); if (name.trim()) void add(name) }}>
        <label className="block flex-1 text-xs font-bold uppercase tracking-[0.06em] text-[#78817d]" style={{ minWidth: 220 }}>
          New category
          <input value={name} maxLength={40} disabled={full || busy} onChange={(event) => setName(event.target.value)} placeholder={full ? `Limit of ${MAX_CATEGORIES} reached` : "e.g. Executive"} className="mt-1 h-11 w-full rounded-lg border border-[#d3dad7] bg-[#f8faf9] px-3 text-sm normal-case outline-none focus:border-[#0d7d5f] disabled:opacity-60" />
        </label>
        <button type="submit" disabled={full || busy || !name.trim()} className="inline-flex h-11 items-center gap-2 rounded-lg bg-[#0d7d5f] px-4 text-sm font-bold text-white hover:bg-[#0b6b51] disabled:opacity-50">
          {busy ? <Loader2 className="size-4 animate-spin" /> : <Plus className="size-4" />} Add
        </button>
      </form>

      {!full && suggestions.length > 0 && (
        <div className="mt-5 space-y-3">
          <p className="text-xs font-bold uppercase tracking-[0.06em] text-[#78817d]">Suggestions: tap to add</p>
          {suggestions.map((group) => (
            <div key={group.group}>
              <p className="text-xs text-[#68716d]"><strong className="text-[#36413d]">{group.group}</strong> · {group.hint}</p>
              <div className="mt-2 flex flex-wrap gap-2">
                {group.names.map((suggestion) => (
                  <button key={suggestion} type="button" disabled={busy} onClick={() => void add(suggestion)} className="rounded-full border border-[#cfe4d9] bg-[#f2fbf7] px-3 py-1 text-xs font-bold text-[#0c6b50] hover:bg-[#e3f6ec] disabled:opacity-50">+ {suggestion}</button>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  )
}
