"use client"

import { useEffect, useState } from "react"
import { Loader2 } from "lucide-react"
import { fetchHistory, type RoutingChange } from "@/lib/bank-routing"
import { buttonClass, Modal, ProblemMessage } from "./modal"

const ACTION_LABEL = { routing_changed: "Routing changed", bank_paused: "Bank paused", bank_resumed: "Bank resumed" } as const

// Opened on request only: who changed the bank routing, when, and why.
export function HistoryDialog({ onClose }: { onClose: () => void }) {
  const [items, setItems] = useState<RoutingChange[] | null>(null)
  const [problem, setProblem] = useState("")

  useEffect(() => {
    let active = true
    fetchHistory().then((rows) => { if (active) setItems(rows) }).catch((error) => { if (active) setProblem(error instanceof Error ? error.message : "Unable to load the history.") })
    return () => { active = false }
  }, [])

  return (
    <Modal title="Change history" subtitle="The most recent changes to which bank opens customer accounts." onClose={onClose}
      footer={<button type="button" onClick={onClose} className={buttonClass.secondary}>Close</button>}>
      {!items && !problem && <div className="flex justify-center py-6 text-[#68716d]"><Loader2 className="size-5 animate-spin" /></div>}
      <ProblemMessage text={problem} />
      {items && items.length === 0 && <p className="text-sm text-[#52605a]">No changes have been made since history was introduced.</p>}
      {items && items.length > 0 && (
        <ol className="space-y-3">
          {items.map((item) => (
            <li key={item.id} className="rounded-xl border border-[#e3e9e6] p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold uppercase tracking-wide text-[#0c6b50]">{ACTION_LABEL[item.action]}</span>
                <time className="text-xs text-[#7b8580]">{new Date(item.createdAt).toLocaleString("en-NG", { dateStyle: "medium", timeStyle: "short" })}</time>
              </div>
              <p className="mt-1.5 text-sm font-semibold text-[#17201c]">{item.summary}</p>
              {item.reason && <p className="mt-1 text-sm text-[#52605a]">Reason: {item.reason}</p>}
              <p className="mt-1 text-xs text-[#7b8580]">By {item.adminEmail}</p>
            </li>
          ))}
        </ol>
      )}
    </Modal>
  )
}
