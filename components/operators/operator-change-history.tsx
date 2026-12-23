"use client"

import { useEffect, useState } from "react"
import { History, Loader2 } from "lucide-react"
import { fieldLabel, formatChangeValue } from "@/lib/operators/change-labels"

type Change = { from: unknown; to: unknown }
type Entry = { id: string; actor: string; changes: Record<string, Change>; createdAt: string }

function formatWhen(value: string) {
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? "" : date.toLocaleString("en-NG", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" })
}

export function OperatorChangeHistory({ operatorId }: { operatorId: string }) {
  const [entries, setEntries] = useState<Entry[] | null>(null)
  const [error, setError] = useState("")

  useEffect(() => {
    let active = true
    fetch(`/api/admin/operator-auth/users/${operatorId}/changes`, { cache: "no-store" })
      .then(async (response) => {
        const payload = await response.json().catch(() => null)
        if (!response.ok) throw new Error(payload?.message || "Unable to load the change history.")
        const rows = payload?.data ?? payload
        if (active) setEntries(Array.isArray(rows) ? rows : [])
      })
      .catch((reason: unknown) => { if (active) setError(reason instanceof Error ? reason.message : "Unable to load the change history.") })
    return () => { active = false }
  }, [operatorId])

  return (
    <section className="rounded-2xl border border-[#dbe2de] bg-white p-6">
      <h3 className="flex items-center gap-2 font-brand text-xl font-bold text-[#17201c]"><History className="size-5 text-[#07845f]" /> Change history</h3>
      <p className="mt-1 text-sm text-[#68716d]">Every edit an admin makes to this partner&apos;s details, with who made it and what changed. Sensitive values such as a NIN are masked.</p>
      {error && <p role="alert" className="mt-4 text-sm font-semibold text-[#a43229]">{error}</p>}
      {!entries && !error && <p className="mt-4 inline-flex items-center gap-2 text-sm text-[#68716d]"><Loader2 className="size-4 animate-spin" /> Loading…</p>}
      {entries && entries.length === 0 && <p className="mt-4 rounded-xl border border-dashed border-[#d9dfdc] bg-[#f9fbfa] p-6 text-center text-sm text-[#7b8580]">No edits have been recorded yet. Edits made from now on appear here.</p>}
      {entries && entries.length > 0 && (
        <ol className="mt-5 space-y-4">
          {entries.map((entry) => (
            <li key={entry.id} className="rounded-xl border border-[#edf1ef] bg-[#f9fbfa] p-4">
              <p className="text-xs font-semibold text-[#68716d]">{formatWhen(entry.createdAt)} · by <span className="font-bold text-[#17201c]">{entry.actor}</span></p>
              <dl className="mt-2 divide-y divide-[#edf1ef] text-sm">
                {Object.entries(entry.changes).map(([field, change]) => (
                  <div key={field} className="grid gap-1 py-2 sm:grid-cols-[180px_1fr]">
                    <dt className="font-bold text-[#32443d]">{fieldLabel(field)}</dt>
                    <dd className="text-[#49615b]"><span className="line-through decoration-[#c9d1cd]">{formatChangeValue(change.from)}</span> <span aria-hidden>→</span> <span className="font-semibold text-[#17201c]">{formatChangeValue(change.to)}</span></dd>
                  </div>
                ))}
              </dl>
            </li>
          ))}
        </ol>
      )}
    </section>
  )
}
