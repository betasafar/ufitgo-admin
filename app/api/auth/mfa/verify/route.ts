import { NextResponse } from "next/server"
import { getAdminApiUrl } from "@/lib/auth/config"
import type { AdminLoginResponse } from "@/lib/auth/types"
import { refreshTokenFromHeader, setAuthCookies } from "@/lib/auth/cookies"

function errorMessage(payload: unknown): string {
  if (!payload || typeof payload !== "object") return "Invalid verification code."
  const value = payload as { message?: unknown }
  if (typeof value.message === "string") return value.message
  return "Invalid verification code."
}

export async function POST(request: Request) {
  let body: { mfaToken?: string; code?: string; rememberMe?: boolean }
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ message: "Invalid request." }, { status: 400 })
  }
  if (!body.mfaToken || !body.code) {
    return NextResponse.json({ message: "A verification code is required." }, { status: 400 })
  }

  try {
    const upstream = await fetch(getAdminApiUrl("/admin/auth/mfa/login/verify"), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ mfaToken: body.mfaToken, code: body.code, rememberMe: !!body.rememberMe }),
      cache: "no-store",
    })
    const payload = await upstream.json().catch(() => null)
    if (!upstream.ok) {
      return NextResponse.json({ message: errorMessage(payload) }, { status: upstream.status })
    }
    const result = payload as AdminLoginResponse
    if (!result.access_token || !result.admin) {
      return NextResponse.json({ message: "The authentication service returned an invalid response." }, { status: 502 })
    }
    const response = NextResponse.json({ admin: result.admin })
    const refreshToken = refreshTokenFromHeader(upstream.headers.get("set-cookie"))
    setAuthCookies(response, result, refreshToken)
    return response
  } catch (error) {
    console.error("Admin MFA verify gateway error", error)
    return NextResponse.json({ message: "Authentication service is unavailable. Please try again." }, { status: 503 })
  }
}
