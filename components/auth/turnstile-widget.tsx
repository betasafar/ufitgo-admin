"use client"

import { useEffect, useId, useRef } from "react"

declare global {
  interface Window {
    turnstile?: {
      render: (container: HTMLElement, options: Record<string, unknown>) => string
      remove: (widgetId: string) => void
      reset: (widgetId: string) => void
    }
  }
}

const SCRIPT_SRC = "https://challenges.cloudflare.com/turnstile/v0/api.js"
let scriptLoadingPromise: Promise<void> | null = null

function loadTurnstileScript(): Promise<void> {
  if (typeof window !== "undefined" && window.turnstile) return Promise.resolve()
  if (scriptLoadingPromise) return scriptLoadingPromise
  scriptLoadingPromise = new Promise((resolve, reject) => {
    const existing = document.querySelector(`script[src="${SCRIPT_SRC}"]`)
    if (existing) {
      existing.addEventListener("load", () => resolve())
      existing.addEventListener("error", () => reject(new Error("Failed to load Turnstile")))
      return
    }
    const script = document.createElement("script")
    script.src = SCRIPT_SRC
    script.async = true
    script.defer = true
    script.onload = () => resolve()
    script.onerror = () => reject(new Error("Failed to load Turnstile"))
    document.head.appendChild(script)
  })
  return scriptLoadingPromise
}

/**
 * Cloudflare Turnstile widget. Renders nothing if no site key is configured, so this component
 * is safe to drop onto a form before Cloudflare is fully set up — it becomes active the moment
 * NEXT_PUBLIC_TURNSTILE_SITE_KEY is set, with no other code changes needed.
 */
export function TurnstileWidget({
  siteKey,
  onVerify,
  onExpire,
}: {
  readonly siteKey?: string
  readonly onVerify: (token: string) => void
  readonly onExpire?: () => void
}) {
  const containerId = useId()
  const widgetIdRef = useRef<string | null>(null)

  useEffect(() => {
    if (!siteKey) return
    let cancelled = false

    loadTurnstileScript()
      .then(() => {
        if (cancelled) return
        const container = document.getElementById(containerId)
        if (!container || !window.turnstile) return
        widgetIdRef.current = window.turnstile.render(container, {
          sitekey: siteKey,
          callback: onVerify,
          "expired-callback": onExpire,
        })
      })
      .catch(() => {
        // Turnstile failing to load should never block the rest of the form from rendering;
        // the backend fails closed on a missing token once TURNSTILE_SECRET_KEY is configured.
      })

    return () => {
      cancelled = true
      if (widgetIdRef.current && window.turnstile) {
        window.turnstile.remove(widgetIdRef.current)
        widgetIdRef.current = null
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [siteKey, containerId])

  if (!siteKey) return null
  return <div id={containerId} />
}
