import type {
  AdminProfile,
  LoginCredentials,
  LoginResponse,
  MfaSetupStart,
} from "@/lib/auth/types"

export class AuthRequestError extends Error {
  constructor(message: string) {
    super(message)
    this.name = "AuthRequestError"
  }
}

async function postJson<T>(url: string, body: unknown): Promise<T> {
  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  })
  const payload = await response.json().catch(() => null)
  if (!response.ok) {
    throw new AuthRequestError(payload?.message || "Unable to complete this request.")
  }
  return payload as T
}

export function loginAdmin(credentials: LoginCredentials): Promise<LoginResponse> {
  return postJson<LoginResponse>("/api/auth/login", credentials)
}

export function verifyMfaLogin(mfaToken: string, code: string, rememberMe?: boolean): Promise<{ admin: AdminProfile }> {
  return postJson("/api/auth/mfa/verify", { mfaToken, code, rememberMe })
}

export function startMfaSetupDuringLogin(mfaToken: string): Promise<MfaSetupStart> {
  return postJson("/api/auth/mfa/setup/start", { mfaToken })
}

export function confirmMfaSetupDuringLogin(
  mfaToken: string,
  code: string,
  rememberMe?: boolean,
): Promise<{ admin: AdminProfile; backupCodes: string[] }> {
  return postJson("/api/auth/mfa/setup/confirm", { mfaToken, code, rememberMe })
}

async function authRequest(url: string, body: Record<string, string>) {
  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  })
  const payload = await response.json().catch(() => null)
  if (!response.ok) throw new AuthRequestError(payload?.message || "Unable to complete this request.")
  return payload as { success: boolean; message: string }
}

export function requestPasswordReset(email: string) {
  return authRequest("/api/auth/forgot-password", { email })
}

export function resetAdminPassword(token: string, password: string) {
  return authRequest("/api/auth/reset-password", { token, password })
}
