import { NextResponse } from "next/server"
import { getAdminApiUrl } from "@/lib/auth/config"

export async function POST(request: Request) {
  let body: { mfaToken?: string }
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ message: "Invalid request." }, { status: 400 })
  }
  if (!body.mfaToken) {
    return NextResponse.json({ message: "A sign-in session is required." }, { status: 400 })
  }

  try {
    const upstream = await fetch(getAdminApiUrl("/admin/auth/mfa/login/setup/start"), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ mfaToken: body.mfaToken }),
      cache: "no-store",
    })
    const payload = await upstream.json().catch(() => null)
    if (!upstream.ok) {
      return NextResponse.json({ message: payload?.message || "Unable to start MFA setup." }, { status: upstream.status })
    }
    return NextResponse.json(payload)
  } catch (error) {
    console.error("Admin MFA setup-start gateway error", error)
    return NextResponse.json({ message: "Authentication service is unavailable. Please try again." }, { status: 503 })
  }
}
