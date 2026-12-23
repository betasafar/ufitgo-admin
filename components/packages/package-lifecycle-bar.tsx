"use client"

import { useState } from "react"
import { Loader2 } from "lucide-react"
import { lifecycleActions, runLifecycleAction, type Lifecycle, type LifecycleAction } from "@/lib/package-lifecycle"

// Visibility controls for the edit screen, so a live package can be taken offline without leaving the page.
export function PackageLifecycleBar({ packageId, lifecycle, onChanged }: {
  packageId: string | number
  lifecycle: Lifecycle
  onChanged: (changes: Lifecycle) => void
}) {
  const [busy, setBusy] = useState<string | null>(null)
  const [message, setMessage] = useState<{ tone: "ok" | "error"; text: string } | null>(null)
  const live = lifecycle.status === "active"
  const approvedLive = live && lifecycle.reviewStatus === "approved"

  async function run(action: LifecycleAction) {
    if (action.confirm && !window.confirm(action.confirm)) return
    setBusy(action.key)
    setMessage(null)
    try {
      const changes = await runLifecycleAction(packageId, action)
      onChanged(changes)
      setMessage({ tone: "ok", text: action.key === "deactivate" ? "Package deactivated. You can edit it now; resubmit it for review when you are done." : `${action.label}: done.` })
    } catch (error) {
      setMessage({ tone: "error", text: error instanceof Error ? error.message : "Unable to update the package." })
    } finally {
      setBusy(null)
    }
  }

  return (
    <section className="rounded-xl border border-[#dbe2de] bg-white p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-[#36413d]">
          {live ? <>This package is <strong>live</strong>{lifecycle.salesStatus && lifecycle.salesStatus !== "open" ? <>, sales <strong>{lifecycle.salesStatus}</strong></> : null}.</> : <>This package is <strong>not live</strong>.</>}
          {approvedLive && " Deactivate it to change its details."}
        </p>
        <div className="flex flex-wrap gap-2">
          {lifecycleActions(lifecycle).map((action) => (
            <button key={action.key} type="button" disabled={Boolean(busy) || Boolean(action.disabledReason)} title={action.disabledReason}
              onClick={() => void run(action)}
              className="inline-flex items-center gap-2 rounded-lg border border-[#d9dfdc] bg-white px-3 py-1.5 text-xs font-bold text-[#32443d] hover:bg-[#edf3f0] disabled:opacity-50">
              {busy === action.key && <Loader2 className="size-3.5 animate-spin" />}{action.label}
            </button>
          ))}
        </div>
      </div>
      {message && <p role={message.tone === "error" ? "alert" : "status"} className={`mt-3 text-sm font-semibold ${message.tone === "error" ? "text-[#a43229]" : "text-[#0c6b50]"}`}>{message.text}</p>}
    </section>
  )
}
