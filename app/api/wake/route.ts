import { NextResponse } from "next/server"
import { parseWakeServices } from "@/lib/wake/services"

export const dynamic = "force-dynamic"

// Render's free plan sleeps a service after ~15 min idle, and every request restarts that
// timer. Waking again inside this window would only burn shared instance hours.
const AUTO_COOLDOWN_MS = 10 * 60 * 1000
const MANUAL_COOLDOWN_MS = 60 * 1000
const PROBE_TIMEOUT_MS = 8000

type ServiceState = "awake" | "waking"
interface WakeResult {
  name: string
  state: ServiceState
}

// Shared by everyone hitting this server instance. On serverless hosting each instance has its
// own copy, so the cooldown is best-effort there; the browser keeps its own limit as well.
let lastWakeAt = 0
let lastResults: WakeResult[] = []
let inFlight: Promise<WakeResult[]> | null = null

async function probe(name: string, url: string): Promise<WakeResult> {
  try {
    const response = await fetch(url, {
      cache: "no-store",
      signal: AbortSignal.timeout(PROBE_TIMEOUT_MS),
    })
    return { name, state: response.status < 500 ? "awake" : "waking" }
  } catch {
    // Timed out or refused: the request still reached Render, which is what starts the service.
    return { name, state: "waking" }
  }
}

export async function POST(request: Request) {
  const services = parseWakeServices(process.env.NEXT_PUBLIC_WAKE_SERVICES)
  if (services.length === 0) {
    return NextResponse.json({ message: "No services configured." }, { status: 404 })
  }

  const body = await request.json().catch(() => null)
  const cooldown = body?.manual === true ? MANUAL_COOLDOWN_MS : AUTO_COOLDOWN_MS
  const sinceLastWake = Date.now() - lastWakeAt

  if (inFlight) {
    return NextResponse.json({ skipped: false, results: await inFlight })
  }

  if (lastWakeAt > 0 && sinceLastWake < cooldown) {
    return NextResponse.json({
      skipped: true,
      wokeMinutesAgo: Math.floor(sinceLastWake / 60000),
      results: lastResults,
    })
  }

  lastWakeAt = Date.now()
  inFlight = Promise.all(services.map((service) => probe(service.name, service.url)))
  try {
    lastResults = await inFlight
  } finally {
    inFlight = null
  }
  return NextResponse.json({ skipped: false, results: lastResults })
}
