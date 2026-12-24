"use client"

import { useEffect, type ReactNode } from "react"
import { X } from "lucide-react"

// The one dialog frame every bank-routing step uses, so they all look and close the same way.
export function Modal({ title, subtitle, onClose, busy, children, footer }: {
  title: string
  subtitle?: string
  onClose: () => void
  busy?: boolean
  children: ReactNode
  footer: ReactNode
}) {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape" && !busy) onClose() }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [busy, onClose])

  return (
    <div role="dialog" aria-modal="true" aria-label={title} className="fixed inset-0 z-50 flex items-center justify-center bg-[#17201c]/50 p-3">
      <div className="flex max-h-[92vh] w-full max-w-xl flex-col rounded-2xl bg-white shadow-2xl">
        <div className="flex items-start justify-between gap-4 border-b border-[#e5ede8] px-6 py-5">
          <div>
            <h2 className="font-brand text-xl font-bold text-[#17201c]">{title}</h2>
            {subtitle && <p className="mt-1 text-sm text-[#63736b]">{subtitle}</p>}
          </div>
          <button type="button" aria-label="Close" disabled={busy} onClick={onClose} className="rounded-lg p-1.5 text-[#52605a] hover:bg-[#edf3f0] disabled:opacity-50"><X className="size-5" /></button>
        </div>
        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-6 py-5">{children}</div>
        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-[#e5ede8] px-6 py-4">{footer}</div>
      </div>
    </div>
  )
}

export const buttonClass = {
  primary: "inline-flex h-10 items-center gap-2 rounded-lg bg-[#0d7d5f] px-4 text-sm font-bold text-white hover:bg-[#0b6b51] disabled:opacity-50",
  secondary: "inline-flex h-10 items-center gap-2 rounded-lg border border-[#cbd5d0] bg-white px-4 text-sm font-bold text-[#32443d] hover:bg-[#edf3f0] disabled:opacity-50",
  danger: "inline-flex h-10 items-center gap-2 rounded-lg bg-[#b2382f] px-4 text-sm font-bold text-white hover:bg-[#962f27] disabled:opacity-50",
}

export function ProblemMessage({ text }: { text: string }) {
  return text ? <p role="alert" className="rounded-lg bg-[#fdecea] px-3 py-2 text-sm font-semibold text-[#a43229]">{text}</p> : null
}
