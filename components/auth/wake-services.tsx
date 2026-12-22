"use client"

import { useEffect, useState } from "react"
import { Activity, LoaderCircle } from "lucide-react"
import { parseWakeServices } from "@/lib/wake/services"

type ServiceState = "awake" | "waking"
interface WakeResponse {
  skipped: boolean
  wokeMinutesAgo?: number
  results: { name: string; state: ServiceState }[]
}

const SERVICES = parseWakeServices(process.env.NEXT_PUBLIC_WAKE_SERVICES)
const AUTO_WAKE = process.env.NEXT_PUBLIC_WAKE_SERVICES_AUTO === "true"

// A wake keeps every service up for ~15 min on Render's free plan, so cap how often one can
// happen from a single browser to protect the shared monthly instance-hour allowance.
const AUTO_WAKE_COOLDOWN_MS = 30 * 60 * 1000
const AUTO_WAKE_STORAGE_KEY = "ufitgo-admin-last-auto-wake"

// The server keeps the shared "already woken recently" record and does the pinging.
async function requestWake(manual: boolean): Promise<WakeResponse | null> {
  try {
    const response = await fetch("/api/wake", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ manual }),
      cache: "no-store",
    })
    return response.ok ? ((await response.json()) as WakeResponse) : null
  } catch {
    return null
  }
}

function autoWakeIsDue(): boolean {
  try {
    const last = Number(window.localStorage.getItem(AUTO_WAKE_STORAGE_KEY) || 0)
    return Date.now() - last >= AUTO_WAKE_COOLDOWN_MS
  } catch {
    return false
  }
}

export function WakeServices() {
  const [response, setResponse] = useState<WakeResponse | null>(null)
  const [failed, setFailed] = useState(false)
  const [isPinging, setIsPinging] = useState(false)

  async function wake(manual: boolean) {
    setIsPinging(true)
    setFailed(false)
    const result = await requestWake(manual)
    setIsPinging(false)
    if (result) setResponse(result)
    else setFailed(true)
  }

  useEffect(() => {
    if (!AUTO_WAKE || SERVICES.length === 0) return

    // Wait for a person to interact with the form, so bots and idle visits never wake anything.
    function onFirstInteraction() {
      if (document.visibilityState !== "visible" || !autoWakeIsDue()) return
      try {
        window.localStorage.setItem(AUTO_WAKE_STORAGE_KEY, String(Date.now()))
      } catch {
        return
      }
      document.removeEventListener("focusin", onFirstInteraction)
      void wake(false)
    }

    document.addEventListener("focusin", onFirstInteraction)
    return () => document.removeEventListener("focusin", onFirstInteraction)
  }, [])

  if (SERVICES.length === 0) return null

  const stateByName = new Map(response?.results.map((result) => [result.name, result.state]))
  const anyWaking = response?.results.some((result) => result.state === "waking") ?? false

  return (
    <div className="mt-6 rounded-lg border border-[#dfe5e2] bg-[#f7f9f8] p-4">
      <div className="flex items-center justify-between gap-3">
        <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-[#68716d]">
          <Activity className="size-4" /> Service health
        </p>
        <button
          type="button"
          onClick={() => void wake(true)}
          disabled={isPinging}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#08785a] underline-offset-4 hover:underline disabled:opacity-60"
        >
          {isPinging ? <LoaderCircle className="size-3.5 animate-spin" /> : null}
          Wake all
        </button>
      </div>
      <ul className="mt-3 flex flex-wrap gap-2">
        {SERVICES.map((service) => {
          const state = stateByName.get(service.name)
          return (
            <li key={service.name}>
              <a
                href={service.url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-full border border-[#cfd8d4] bg-white px-3 py-1 text-xs font-semibold text-[#2f3a36] hover:border-[#08ad80] hover:text-[#08785a]"
              >
                {state ? (
                  <span
                    aria-label={state === "awake" ? "Awake" : "Waking up"}
                    className={`size-2 rounded-full ${state === "awake" ? "bg-[#08ad80]" : "bg-[#e0a526]"}`}
                  />
                ) : null}
                {service.name}
              </a>
            </li>
          )
        })}
      </ul>
      {response ? (
        <p className="mt-3 text-xs text-[#68716d]">
          {response.skipped
            ? `Already woken ${response.wokeMinutesAgo ? `${response.wokeMinutesAgo} min ago` : "moments ago"}, so nothing was sent again. `
            : "Wake requests sent. "}
          {anyWaking
            ? "Services marked amber are still starting and can take up to a minute."
            : "All services responded."}
        </p>
      ) : null}
      {failed ? (
        <p className="mt-3 text-xs text-[#b42318]">Could not reach the wake check. Use the links above instead.</p>
      ) : null}
    </div>
  )
}
