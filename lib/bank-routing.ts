// Which partner bank opens new customer virtual accounts. The server holds the rules and the history; this file
// is the client for it plus the small pure helpers the dialogs use.

export type BankId = "PROVIDUS" | "PAYSTACK" | "FCMB"
export type Strategy = "primary_fallback" | "round_robin"

export const BANKS: { id: BankId; name: string; description: string }[] = [
  { id: "PROVIDUS", name: "Providus Bank", description: "Direct Providus virtual accounts (account numbers start with 96)." },
  { id: "PAYSTACK", name: "Paystack-Titan", description: "Paystack Dedicated Virtual Accounts at Titan Trust Bank (start with 98)." },
  { id: "FCMB", name: "FCMB MFB", description: "FCMB Microfinance Bank tiered wallet accounts (start with 99)." },
]

export const bankName = (id: string) => BANKS.find((bank) => bank.id === id.toUpperCase())?.name ?? id

export type RoutingState = {
  strategy: Strategy
  primaryProvider: BankId
  fallbackProvider: BankId
  providerStates: Record<BankId, "HEALTHY" | "UNAVAILABLE">
  activeBank: BankId | null
  summary: string
  updatedAt: string | null
}

export type RoutingChange = {
  id: number
  adminEmail: string
  action: "routing_changed" | "bank_paused" | "bank_resumed"
  summary: string
  reason: string | null
  createdAt: string
}

export type ChangeDraft = { primary: BankId | ""; backup: BankId | ""; shareAcrossBanks: boolean; reason: string; password: string }

export const isPaused = (state: RoutingState, bank: BankId) => state.providerStates[bank] === "UNAVAILABLE"

/** The banks that can be picked as primary: every bank that is not paused. */
export function primaryChoices(state: RoutingState): BankId[] {
  return BANKS.map((bank) => bank.id).filter((id) => !isPaused(state, id))
}

/** The banks that can back up the primary: every other bank. */
export function backupChoices(primary: BankId | ""): BankId[] {
  return BANKS.map((bank) => bank.id).filter((id) => id !== primary)
}

/** Why the Next / Save button should be off on this step, or null when it can go on. Steps are 1 primary, 2 backup, 3 review. */
export function changeProblem(step: 1 | 2 | 3, draft: ChangeDraft): string | null {
  if (step >= 1 && !draft.primary) return "Choose the primary bank."
  if (step >= 2 && (!draft.backup || draft.backup === draft.primary)) return "Choose a backup bank that is different from the primary."
  if (step === 3 && !draft.password) return "Enter your password to confirm."
  return null
}

/** One sentence on what will happen, shown on the review step. */
export function reviewSentence(draft: ChangeDraft): string {
  if (!draft.primary || !draft.backup) return ""
  if (draft.shareAcrossBanks) return `New accounts will be shared across all online banks. ${bankName(draft.primary)} stays the named primary and ${bankName(draft.backup)} the backup.`
  return `New accounts will open at ${bankName(draft.primary)}. If it is unavailable, ${bankName(draft.backup)} will be used. Existing accounts are not affected.`
}

export function pauseProblem(reason: string, password: string, mode: "pause" | "resume"): string | null {
  if (mode === "pause" && reason.trim().length < 5) return "Say why you are pausing this bank (at least 5 characters)."
  if (!password) return "Enter your password to confirm."
  return null
}

const BASE = "/api/admin/treasury/bank-routing"

async function parse<T>(response: Response, fallback: string): Promise<T> {
  const payload = await response.json().catch(() => null)
  if (!response.ok) {
    const message = payload?.message
    throw new Error(Array.isArray(message) ? message.join(" ") : message || fallback)
  }
  return payload as T
}

export async function fetchRouting(): Promise<RoutingState> {
  return parse(await fetch(BASE, { cache: "no-store" }), "Unable to load the bank settings.")
}

export async function fetchHistory(): Promise<RoutingChange[]> {
  return parse(await fetch(`${BASE}/history`, { cache: "no-store" }), "Unable to load the change history.")
}

const post = (path: string, body: unknown, fallback: string) =>
  fetch(`${BASE}/${path}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).then((response) => parse<RoutingState>(response, fallback))

export const saveRoutingChange = (draft: ChangeDraft) =>
  post("change", {
    primaryProvider: draft.primary,
    fallbackProvider: draft.backup,
    strategy: draft.shareAcrossBanks ? "round_robin" : "primary_fallback",
    ...(draft.reason.trim() ? { reason: draft.reason.trim() } : {}),
    password: draft.password,
  }, "The change could not be saved.")

export const pauseBank = (provider: BankId, reason: string, password: string) =>
  post("pause", { provider, reason: reason.trim(), password }, "The bank could not be paused.")

export const resumeBank = (provider: BankId, reason: string, password: string) =>
  post("resume", { provider, ...(reason.trim() ? { reason: reason.trim() } : {}), password }, "The bank could not be resumed.")
