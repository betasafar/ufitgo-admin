// The platform only supports these installment splits (initial deposit as a share of the price).
export const ALLOWED_SPLITS = [30, 50, 60, 70] as const

export type DepositPlan =
  | { kind: "none" }
  | { kind: "prebooking"; amount: number }
  | { kind: "installment"; splitPercent: number; initialDeposit: number; finalBalance: number }
  | { kind: "note"; reason: string }

const kobo = (amount: number) => Math.round(amount * 100)

// Turns a stated deposit into installment settings when it matches a supported split. Anything
// else is kept as a payment note so the figure is never silently lost or turned into a wrong plan.
export function planDeposit(price: number | null, deposit: number | null): DepositPlan {
  if (!deposit || deposit <= 0) return { kind: "none" }
  // No total yet: the deposit becomes a pre-booking amount and the final price is announced later.
  if (!price || price <= 0) return { kind: "prebooking", amount: deposit }
  if (deposit >= price) return { kind: "note", reason: "The deposit is not less than the price." }
  const split = ALLOWED_SPLITS.find((percent) => kobo(price * percent / 100) === kobo(deposit))
  if (split) return { kind: "installment", splitPercent: split, initialDeposit: deposit, finalBalance: Math.round((price - deposit) * 100) / 100 }
  const share = Math.round((deposit / price) * 1000) / 10
  return { kind: "note", reason: `The deposit is ${share}% of the price. Installments support only 30%, 50%, 60% or 70%.` }
}

export function depositNoteText(deposit: number, closeDate?: string): string {
  const closes = closeDate ? ` Registration closes ${closeDate}.` : ""
  return `Deposit to reserve: ₦${deposit.toLocaleString("en-NG")}.${closes}`
}

// Mirrors the server rule so the admin sees the problem before submitting.
export function finalPriceProblem(finalPrice: number, prebookingAmount: number): string {
  if (!Number.isFinite(finalPrice) || finalPrice <= 0) return "Enter a positive final price."
  if (Math.abs(finalPrice * 100 - Math.round(finalPrice * 100)) > 0.00001) return "Use at most two decimal places."
  if (finalPrice <= prebookingAmount) return "The final price must be higher than the pre-booking amount."
  return ""
}
