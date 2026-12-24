"use client"

import { useState } from "react"
import { Loader2 } from "lucide-react"
import { BANKS, bankName, isPaused, pauseBank, pauseProblem, resumeBank, type BankId, type RoutingState } from "@/lib/bank-routing"
import { buttonClass, Modal, ProblemMessage } from "./modal"

// One confirmation for taking a bank offline during an outage, or putting it back online.
export function PauseResumeDialog({ mode, state, bank: initialBank, onClose, onDone }: {
  mode: "pause" | "resume"
  state: RoutingState
  bank?: BankId
  onClose: () => void
  onDone: (message: string) => void
}) {
  const candidates = BANKS.map((item) => item.id).filter((id) => (mode === "pause" ? !isPaused(state, id) : isPaused(state, id)))
  const [bank, setBank] = useState<BankId | "">(initialBank ?? candidates[0] ?? "")
  const [reason, setReason] = useState("")
  const [password, setPassword] = useState("")
  const [saving, setSaving] = useState(false)
  const [problem, setProblem] = useState("")
  const blocked = !bank ? "Choose a bank." : pauseProblem(reason, password, mode)
  const willMove = mode === "pause" && bank !== "" && bank === state.activeBank

  async function confirm() {
    if (blocked || saving || !bank) return
    setSaving(true)
    setProblem("")
    try {
      const result = await (mode === "pause" ? pauseBank(bank, reason, password) : resumeBank(bank, reason, password))
      onDone(`${bankName(bank)} is now ${mode === "pause" ? "paused" : "online"}. ${result.summary}`)
    } catch (error) {
      setProblem(error instanceof Error ? error.message : "The change could not be saved.")
      setSaving(false)
    }
  }

  return (
    <Modal title={mode === "pause" ? "Pause a bank" : "Resume a bank"} busy={saving} onClose={onClose}
      subtitle={mode === "pause" ? "Use this when a bank has an outage. No new accounts will open there until you resume it." : "Put this bank back online so it can open new accounts again."}
      footer={<>
        <button type="button" disabled={saving} onClick={onClose} className={buttonClass.secondary}>Cancel</button>
        <button type="button" disabled={Boolean(blocked) || saving} onClick={() => void confirm()} className={mode === "pause" ? buttonClass.danger : buttonClass.primary}>
          {saving && <Loader2 className="size-4 animate-spin" />} {mode === "pause" ? "Pause bank" : "Resume bank"}
        </button>
      </>}>
      {candidates.length === 0 ? (
        <p className="text-sm text-[#52605a]">{mode === "pause" ? "Every bank is already paused." : "No bank is paused."}</p>
      ) : (
        <>
          <label className="block text-sm font-semibold text-[#32443d]">Bank
            <select value={bank} onChange={(event) => { setBank(event.target.value as BankId); setProblem("") }} className="mt-1 h-10 w-full rounded-lg border border-[#d3dad7] bg-[#f8faf9] px-3 text-sm font-normal">
              {candidates.map((id) => <option key={id} value={id}>{bankName(id)}</option>)}
            </select>
          </label>
          {willMove && <p className="rounded-lg bg-[#fff4d6] px-3 py-2 text-sm text-[#7a5200]">{bankName(bank)} is the bank opening accounts now. New accounts will go to {bankName(state.fallbackProvider)} instead.</p>}
          <label className="block text-sm font-semibold text-[#32443d]">Reason{mode === "pause" ? "" : " (optional)"}
            <input value={reason} maxLength={300} onChange={(event) => { setReason(event.target.value); setProblem("") }} placeholder={mode === "pause" ? "For example: Providus API is down" : "For example: Providus is back"} className="mt-1 h-10 w-full rounded-lg border border-[#d3dad7] bg-[#f8faf9] px-3 text-sm font-normal outline-none focus:border-[#0d7d5f]" />
          </label>
          <label className="block text-sm font-semibold text-[#32443d]">Your password
            <input type="password" autoComplete="current-password" value={password} onChange={(event) => { setPassword(event.target.value); setProblem("") }} className="mt-1 h-10 w-full rounded-lg border border-[#d3dad7] bg-[#f8faf9] px-3 text-sm font-normal outline-none focus:border-[#0d7d5f]" />
          </label>
        </>
      )}
      <ProblemMessage text={problem} />
    </Modal>
  )
}
