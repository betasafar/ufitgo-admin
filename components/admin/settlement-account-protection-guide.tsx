"use client"

import { useEffect, useState } from "react"
import { Info, ShieldCheck, X } from "lucide-react"

const STEPS: { title: string; body: string }[] = [
  {
    title: "One verified business name, set once",
    body: "The legal business name recorded when an operator is first approved (from their CAC certificate) is permanent. Every settlement account must be in that name. Operators cannot change their business name from their profile.",
  },
  {
    title: "Approving a settlement account",
    body: "The bank's name for the account must match the CAC certificate and the verified business name. Type the legal name exactly as it is written on the CAC certificate. Never copy it from the bank result: that defeats the check.",
  },
  {
    title: "One account, one business",
    body: "A bank account that is already the approved account of another operator is refused. This stops one business's money being routed to another business's account.",
  },
  {
    title: "Changed accounts wait 24 hours",
    body: "When an operator's settlement account is replaced, withdrawals and payouts to the new account wait 24 hours, so the real owner has time to notice and object.",
  },
  {
    title: "Money moves from one approved phone only",
    body: "Withdrawals and payout-account changes only work from the UfitGo Partners mobile app on the one phone the owner approved with an email code. Approving a new phone revokes the old one, and the new phone waits 24 hours before it can move money. Every money action is recorded with the phone, IP address and app details.",
  },
  {
    title: "The bank is asked again before every withdrawal",
    body: "Right before money is sent, UfitGo asks the bank whose account it is. If the name no longer matches the verified business, nothing is sent: the withdrawal is held and all that operator's withdrawals are frozen until finance acts.",
  },
]

const HELD_STEPS = [
  "Contact the operator using the phone or email from their original onboarding, not details supplied in the request.",
  "Treat it as a possible attack until proven otherwise. A legitimate business's account always carries its own verified name.",
  "Release the held withdrawal. The money returns to the operator's balance and the suspect account is retired.",
  "Ask the operator to add an account in their verified business name. It goes through review and the 24-hour wait.",
  "If the business has genuinely changed its legal name, it needs a new CAC certificate and an engineering-assisted name change. Do not approve accounts in the new name before then.",
]

const RED_FLAGS = [
  "A request to pay into a personal account or another company's account",
  "A settlement account change shortly before a large withdrawal",
  "A new phone approved shortly before a withdrawal or account change",
  "Pressure to approve quickly, or contact details that differ from onboarding",
]

/** Staff guide for the settlement account protection rules. */
export function SettlementAccountProtectionGuide({ label }: { label?: string }) {
  const [open, setOpen] = useState(false)
  useEffect(() => {
    if (!open) return
    const onKeyDown = (event: KeyboardEvent) => { if (event.key === "Escape") setOpen(false) }
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [open])
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="How settlement account protection works"
        className="inline-flex items-center gap-1.5 rounded-full px-1.5 py-1 text-xs font-bold text-[#68716d] hover:bg-[#eef3f1] hover:text-[#0d7d5f]"
      >
        <Info className="size-4" />
        {label ? <span>{label}</span> : null}
      </button>
      {open && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-[#17201c]/35 p-5" role="dialog" aria-modal="true" aria-label="Settlement account protection" onClick={() => setOpen(false)}>
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-[#dbe2de] bg-white p-6 text-left shadow-xl" onClick={(event) => event.stopPropagation()}>
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-[0.1em] text-[#07845f]">Staff guide</p>
                <h2 className="mt-1 flex items-center gap-2 font-brand text-xl font-bold text-[#17201c]">
                  <ShieldCheck className="size-5 text-[#07845f]" /> Settlement account protection
                </h2>
                <p className="mt-1 text-sm text-[#68716d]">How UfitGo makes sure an operator&apos;s money only ever goes to that business&apos;s own bank account.</p>
              </div>
              <button type="button" aria-label="Close" onClick={() => setOpen(false)} className="-m-2 shrink-0 rounded-full p-2 text-[#68716d] hover:bg-[#eef3f1] hover:text-[#0d7d5f]"><X className="size-5" /></button>
            </div>

            <ol className="mt-5 space-y-3">
              {STEPS.map((step, index) => (
                <li key={step.title} className="flex gap-3">
                  <span className="grid size-6 shrink-0 place-items-center rounded-full bg-[#eaf7f1] text-xs font-bold text-[#08734f]">{index + 1}</span>
                  <div>
                    <p className="text-sm font-bold text-[#17201c]">{step.title}</p>
                    <p className="mt-0.5 text-sm leading-6 text-[#4b5551]">{step.body}</p>
                  </div>
                </li>
              ))}
            </ol>

            <h3 className="mt-6 text-sm font-bold text-[#17201c]">When a withdrawal is held by the security check</h3>
            <ol className="mt-2 list-decimal space-y-1.5 pl-5 text-sm leading-6 text-[#4b5551]">
              {HELD_STEPS.map((step) => <li key={step}>{step}</li>)}
            </ol>

            <h3 className="mt-6 text-sm font-bold text-[#a43229]">Red flags</h3>
            <ul className="mt-2 list-disc space-y-1.5 pl-5 text-sm leading-6 text-[#4b5551]">
              {RED_FLAGS.map((flag) => <li key={flag}>{flag}</li>)}
            </ul>
          </div>
        </div>
      )}
    </>
  )
}
