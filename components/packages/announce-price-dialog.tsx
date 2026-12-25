"use client"

import { useState } from "react"
import { Loader2 } from "lucide-react"
import { Modal, ProblemMessage, buttonClass } from "@/components/treasury/bank-routing/modal"
import { finalPriceProblem } from "@/lib/package-import"

const naira = (value: number) => `₦${value.toLocaleString("en-NG")}`

export function AnnouncePriceDialog({ packageId, title, prebookingAmount, onClose, onDone }: {
  packageId: number | string
  title: string
  prebookingAmount: number
  onClose: () => void
  onDone: (message: string) => void
}) {
  const [price, setPrice] = useState("")
  const [confirmed, setConfirmed] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  const amount = Number(price)
  const problem = price ? finalPriceProblem(amount, prebookingAmount) : ""

  async function submit() {
    setBusy(true)
    setError("")
    try {
      const response = await fetch(`/api/admin/operator-auth/packages/${packageId}/prebooking/announce-price`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ price: amount }),
      })
      const payload = await response.json().catch(() => null)
      if (!response.ok) throw new Error(payload?.details?.message || payload?.message || "Unable to announce the final price")
      const count = Number(payload?.data?.updatedBookings ?? 0)
      onDone(`Final price ${naira(amount)} is live. ${count} pre-booked traveller${count === 1 ? "" : "s"} now ha${count === 1 ? "s" : "ve"} a balance to pay.`)
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Unable to announce the final price")
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal
      title="Announce the final price"
      subtitle={title}
      onClose={onClose}
      busy={busy}
      footer={<>
        <button type="button" className={buttonClass.secondary} disabled={busy} onClick={onClose}>Cancel</button>
        <button type="button" className={buttonClass.primary} disabled={busy || !price || Boolean(problem) || !confirmed} onClick={() => void submit()}>
          {busy && <Loader2 className="size-4 animate-spin" />} Announce price
        </button>
      </>}
    >
      <p className="text-sm leading-6 text-[#52605a]">
        Travellers pre-booked at {naira(prebookingAmount)} each. Enter the confirmed price per traveller. Each pre-booked traveller is then charged the difference and notified.
      </p>
      <label className="block text-sm font-bold text-[#35443e]">Final price per traveller (₦)
        <input type="number" step="0.01" value={price} onChange={(event) => setPrice(event.target.value)} className="mt-1.5 h-11 w-full rounded-lg border border-[#d3dad7] bg-[#f8faf9] px-3 font-normal outline-none focus:border-[#0d7d5f]" />
      </label>
      {price && !problem && <p className="rounded-lg bg-[#eaf9f3] px-3 py-2 text-sm text-[#0c6b50]">Each traveller pays a further {naira(amount - prebookingAmount)}.</p>}
      <ProblemMessage text={problem || error} />
      <label className="flex items-start gap-2 text-sm font-semibold text-[#35443e]">
        <input type="checkbox" checked={confirmed} onChange={(event) => setConfirmed(event.target.checked)} className="mt-1 size-4 accent-[#0d7d5f]" />
        This is the price the operator confirmed. It cannot be changed here afterwards.
      </label>
    </Modal>
  )
}
