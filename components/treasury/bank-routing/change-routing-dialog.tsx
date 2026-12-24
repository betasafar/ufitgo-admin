"use client"

import { useState } from "react"
import { Loader2 } from "lucide-react"
import {
  BANKS, backupChoices, bankName, changeProblem, isPaused, primaryChoices, reviewSentence, saveRoutingChange,
  type BankId, type ChangeDraft, type RoutingState,
} from "@/lib/bank-routing"
import { buttonClass, Modal, ProblemMessage } from "./modal"

const STEP_TITLES = { 1: "Choose the primary bank", 2: "Choose a backup bank", 3: "Review and confirm" } as const

// Three short steps, one question each: primary bank, backup bank, then review with the password.
export function ChangeRoutingDialog({ state, onClose, onDone }: {
  state: RoutingState
  onClose: () => void
  onDone: (message: string) => void
}) {
  const [step, setStep] = useState<1 | 2 | 3>(1)
  const [draft, setDraft] = useState<ChangeDraft>({
    primary: state.primaryProvider,
    backup: state.fallbackProvider,
    shareAcrossBanks: state.strategy === "round_robin",
    reason: "",
    password: "",
  })
  const [saving, setSaving] = useState(false)
  const [problem, setProblem] = useState("")
  const update = (patch: Partial<ChangeDraft>) => { setDraft((current) => ({ ...current, ...patch })); setProblem("") }
  const blocked = changeProblem(step, draft)

  const choosePrimary = (id: BankId) => {
    // If the old backup is now the primary, the backup has to move to another bank.
    const backup = draft.backup === id || !draft.backup ? backupChoices(id)[0] : draft.backup
    update({ primary: id, backup })
  }

  async function save() {
    if (blocked || saving) return
    setSaving(true)
    setProblem("")
    try {
      const result = await saveRoutingChange(draft)
      onDone(`Saved. ${result.summary}`)
    } catch (error) {
      setProblem(error instanceof Error ? error.message : "The change could not be saved.")
      setSaving(false)
    }
  }

  const choices = step === 1 ? primaryChoices(state) : backupChoices(draft.primary)
  const radio = (id: BankId, selected: boolean, onPick: () => void) => {
    const bank = BANKS.find((item) => item.id === id)!
    return (
      <button key={id} type="button" role="radio" aria-checked={selected} onClick={onPick}
        className={`flex w-full items-start gap-3 rounded-xl border-2 p-4 text-left transition-colors ${selected ? "border-[#0d7d5f] bg-[#f2fbf7]" : "border-[#dbe2de] hover:bg-[#f7faf9]"}`}>
        <span className={`mt-0.5 grid size-5 shrink-0 place-items-center rounded-full border-2 ${selected ? "border-[#0d7d5f]" : "border-[#b9c7c1]"}`}>
          {selected && <span className="size-2.5 rounded-full bg-[#0d7d5f]" />}
        </span>
        <span className="min-w-0">
          <span className="block text-sm font-bold text-[#17201c]">{bank.name}{isPaused(state, id) && <span className="ml-2 rounded bg-[#fdecea] px-1.5 py-0.5 text-[10px] font-bold uppercase text-[#a43229]">Paused</span>}</span>
          <span className="mt-0.5 block text-xs text-[#63736b]">{bank.description}</span>
        </span>
      </button>
    )
  }

  return (
    <Modal title="Change routing" subtitle={`Step ${step} of 3: ${STEP_TITLES[step]}`} onClose={onClose} busy={saving}
      footer={<>
        {step > 1 && <button type="button" disabled={saving} onClick={() => setStep((step - 1) as 1 | 2)} className={buttonClass.secondary}>Back</button>}
        <button type="button" disabled={saving} onClick={onClose} className={buttonClass.secondary}>Cancel</button>
        {step < 3
          ? <button type="button" disabled={Boolean(blocked)} onClick={() => setStep((step + 1) as 2 | 3)} className={buttonClass.primary}>Next</button>
          : <button type="button" disabled={Boolean(blocked) || saving} onClick={() => void save()} className={buttonClass.primary}>{saving && <Loader2 className="size-4 animate-spin" />} Save change</button>}
      </>}>
      {step < 3 && (
        <div role="radiogroup" aria-label={STEP_TITLES[step]} className="space-y-2.5">
          <p className="text-sm text-[#52605a]">{step === 1 ? "New customer accounts will be opened at this bank." : "Used when the primary bank is paused or unavailable."}</p>
          {choices.map((id) => radio(id, (step === 1 ? draft.primary : draft.backup) === id, () => (step === 1 ? choosePrimary(id) : update({ backup: id }))))}
          {step === 1 && primaryChoices(state).length < BANKS.length && <p className="text-xs text-[#63736b]">A paused bank can&apos;t be the primary. Resume it first.</p>}
        </div>
      )}
      {step === 3 && (
        <>
          <div className="rounded-xl bg-[#f2fbf7] p-4 text-sm font-semibold leading-6 text-[#0c6b50]">{reviewSentence(draft)}</div>
          <dl className="grid grid-cols-2 gap-3 text-sm">
            <div><dt className="text-xs font-bold uppercase text-[#7b8580]">Now</dt><dd className="mt-0.5 font-semibold text-[#17201c]">{bankName(state.primaryProvider)}, then {bankName(state.fallbackProvider)}</dd></div>
            <div><dt className="text-xs font-bold uppercase text-[#7b8580]">After saving</dt><dd className="mt-0.5 font-semibold text-[#17201c]">{bankName(draft.primary)}, then {bankName(draft.backup)}</dd></div>
          </dl>
          <details className="rounded-xl border border-[#dbe2de] p-3">
            <summary className="cursor-pointer text-sm font-bold text-[#32443d]">Advanced</summary>
            <label className="mt-3 flex items-start gap-2 text-sm text-[#32443d]">
              <input type="checkbox" checked={draft.shareAcrossBanks} onChange={(event) => update({ shareAcrossBanks: event.target.checked })} className="mt-1 size-4 accent-[#0d7d5f]" />
              <span>Share new accounts across all online banks instead of using one primary bank. Most teams leave this off.</span>
            </label>
          </details>
          <label className="block text-sm font-semibold text-[#32443d]">Reason (optional)
            <input value={draft.reason} maxLength={300} onChange={(event) => update({ reason: event.target.value })} placeholder="For example: Paystack live accounts approved" className="mt-1 h-10 w-full rounded-lg border border-[#d3dad7] bg-[#f8faf9] px-3 text-sm font-normal outline-none focus:border-[#0d7d5f]" />
          </label>
          <label className="block text-sm font-semibold text-[#32443d]">Your password
            <input type="password" autoComplete="current-password" value={draft.password} onChange={(event) => update({ password: event.target.value })} className="mt-1 h-10 w-full rounded-lg border border-[#d3dad7] bg-[#f8faf9] px-3 text-sm font-normal outline-none focus:border-[#0d7d5f]" />
            <span className="mt-1 block text-xs font-normal text-[#63736b]">We ask again because this changes where every new customer account is opened.</span>
          </label>
        </>
      )}
      <ProblemMessage text={problem} />
    </Modal>
  )
}
