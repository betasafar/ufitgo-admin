export interface AssistedDraftFields {
  firstName: string
  lastName: string
  email: string
  phone: string
  location: string
}
export interface AssistedDraft {
  id: string
  sessionId: string
  version: number
  status: "draft" | "cancelled"
  fields: AssistedDraftFields
  expiresAt: string
  updatedAt: string
  needsPairing: boolean
  duplicateReview: { email: boolean; phone: boolean; otherDraft: boolean }
  registrationStatus: "draft" | "registered"
  activation?: { accountCreated: boolean; bankStatus: string; completed: boolean; available?: boolean; environment?: 'live' | 'sandbox' | null }
  kycStatus: "not_started" | "awaiting_confirmation" | "pending_review" | "confirmed"
  identityReview?: {
    consentAccepted: boolean; ninVerified: boolean; bvnVerified: boolean; confirmed: boolean;
    mismatches: string[]; selectedServices: string[]; canWithdraw: boolean;
    details: { firstName: string; lastName: string; dateOfBirth: string } | null;
  }
  accountStatus: "not_started" | "active"
  securityStatus: "customer_action_required" | "configured"
  phoneVerified: false
  customerAccountCreated: boolean
  financialAccessGranted: false
}
export function object(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value)
}
export function isAssistedDraft(value: unknown): value is AssistedDraft {
  if (!object(value) || !object(value.fields) || !object(value.duplicateReview)) return false
  const fields = value.fields, duplicate = value.duplicateReview
  const identity = value.identityReview
  if (identity !== undefined && !isIdentityReview(identity)) return false
  const registered = value.registrationStatus === "registered"
  if (value.activation !== undefined && (!object(value.activation) || typeof value.activation.accountCreated !== "boolean" ||
    (value.activation.environment !== undefined && value.activation.environment !== null && !["live","sandbox"].includes(String(value.activation.environment))) ||
    (value.activation.available !== undefined && typeof value.activation.available !== "boolean") ||
    typeof value.activation.completed !== "boolean" || !["not_started","not_required","processing","pending","active"].includes(String(value.activation.bankStatus)) ||
    value.activation.accountCreated !== registered)) return false
  if (object(value.activation) && ((!registered && value.activation.bankStatus !== "not_started") ||
    value.activation.completed !== (registered && ["active","not_required"].includes(String(value.activation.bankStatus))))) return false
  if (registered && (!object(value.activation) || !identity?.confirmed)) return false
  return typeof value.id === "string" && /^[a-f0-9-]{36}$/.test(value.id) &&
    typeof value.sessionId === "string" && /^[a-f0-9-]{36}$/.test(value.sessionId) &&
    typeof value.version === "number" && Number.isInteger(value.version) && value.version > 0 &&
    (value.status === "draft" || value.status === "cancelled") &&
    ["firstName", "lastName", "email", "phone", "location"].every((key) => typeof fields[key] === "string") &&
    typeof value.expiresAt === "string" && Number.isFinite(Date.parse(value.expiresAt)) &&
    typeof value.updatedAt === "string" && Number.isFinite(Date.parse(value.updatedAt)) &&
    typeof value.needsPairing === "boolean" &&
    ["email", "phone", "otherDraft"].every((key) => typeof duplicate[key] === "boolean") &&
    ["draft","registered"].includes(String(value.registrationStatus)) && ["not_started","awaiting_confirmation","pending_review","confirmed"].includes(String(value.kycStatus)) &&
    value.kycStatus === (identity?.mismatches.length ? "pending_review" :
      identity?.confirmed ? "confirmed" : identity?.ninVerified ? "awaiting_confirmation" : "not_started") &&
    value.accountStatus === (object(value.activation) && value.activation.bankStatus === "active" ? "active" : "not_started") &&
    value.securityStatus === (registered ? "configured" : "customer_action_required") &&
    value.phoneVerified === false && value.customerAccountCreated === registered && value.financialAccessGranted === false
}
function isIdentityReview(value: unknown): value is NonNullable<AssistedDraft["identityReview"]> {
  return object(value) && ["consentAccepted","ninVerified","bvnVerified","confirmed","canWithdraw"].every((key) => typeof value[key] === "boolean") &&
    Array.isArray(value.mismatches) && value.mismatches.every((item) => typeof item === "string") &&
    Array.isArray(value.selectedServices) && value.selectedServices.every((item) => typeof item === "string") &&
    (value.details === null || (object(value.details) && typeof value.details.firstName === "string" &&
      typeof value.details.lastName === "string" && typeof value.details.dateOfBirth === "string")) &&
    (!value.bvnVerified || value.ninVerified === true) &&
    (value.ninVerified === true ? value.details !== null && value.consentAccepted === true : value.details === null) &&
    (!value.confirmed || (value.ninVerified === true && value.mismatches.length === 0 && value.selectedServices.length > 0))
}
export class DraftRequestError extends Error {
  constructor(message: string, readonly status: number) { super(message) }
}
export async function draftRequest(path: string, body?: unknown): Promise<unknown> {
  const response = await fetch(`/api/admin/onboarding/assisted/${path}`, {
    method: body === undefined ? "GET" : "POST",
    headers: body === undefined ? undefined : { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body), cache: "no-store",
    signal: AbortSignal.timeout(20000),
  })
  const payload: unknown = await response.json()
  if (!response.ok) throw new DraftRequestError(object(payload) && typeof payload.message === "string" ? payload.message : "Draft request failed. Reload the latest draft before retrying.", response.status)
  return payload
}
export async function fetchAssistedDraft(id: string) {
  const value = await draftRequest(`drafts/${id}`)
  if (!isAssistedDraft(value) || value.id !== id) throw new Error("Invalid draft response. Do not proceed.")
  return value
}
