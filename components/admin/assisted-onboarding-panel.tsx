"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import jsQR from "jsqr"
import { Button } from "@/components/ui/button"
import { AssistedDraftWorkspace } from "./assisted-draft-workspace"

interface Session {
  id: string
  status: "awaiting_agent" | "awaiting_consent" | "paired" | "revoked" | "expired"
  version: number
  agent: { id: number; name: string } | null
  expiresAt: string
  phoneVerified: false
  customerAccountCreated: false
  financialAccessGranted: false
}
function object(value: unknown): value is Record<string, unknown> { return value !== null && typeof value === "object" }
export function isAgentPairingSession(value: unknown): value is Session {
  return object(value) && typeof value.id === "string" && /^[a-f0-9-]{36}$/.test(value.id) &&
    typeof value.status === "string" && ["awaiting_agent", "awaiting_consent", "paired", "revoked", "expired"].includes(value.status) &&
    typeof value.version === "number" && Number.isInteger(value.version) && value.version > 0 &&
    typeof value.expiresAt === "string" && Number.isFinite(Date.parse(value.expiresAt)) &&
    (value.agent === null || (object(value.agent) && typeof value.agent.id === "number" && typeof value.agent.name === "string")) &&
    value.phoneVerified === false && value.customerAccountCreated === false && value.financialAccessGranted === false
}
async function request(path: string, body?: unknown): Promise<Session> {
  const response = await fetch(`/api/admin/onboarding/assisted/${path}`, {
    method: body === undefined ? "GET" : "POST",
    headers: body === undefined ? undefined : { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
    cache: "no-store",
    signal: AbortSignal.timeout(20000),
  })
  const payload: unknown = await response.json()
  if (!response.ok) throw new Error(object(payload) && typeof payload.message === "string" ? payload.message : "Pairing unavailable. Ask the customer to refresh their app before retrying.")
  if (!isAgentPairingSession(payload)) throw new Error("Invalid pairing response. Do not proceed with onboarding.")
  return payload
}

export function AssistedOnboardingPanel() {
  const [code, setCode] = useState("")
  const [session, setSession] = useState<Session | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  const [scanning, setScanning] = useState(false)
  const [draftUnsaved, setDraftUnsaved] = useState(false)
  const video = useRef<HTMLVideoElement>(null)
  const stream = useRef<MediaStream | null>(null)
  const scanTimer = useRef<ReturnType<typeof setInterval> | null>(null)
  const running = useRef(false)
  const alive = useRef(true)
  const cameraVersion = useRef(0)
  const sessionId = session?.id
  const sessionStatus = session?.status
  const activeSession = useRef<string | null>(null)
  const stopCamera = useCallback(() => {
    cameraVersion.current += 1
    if (scanTimer.current) clearInterval(scanTimer.current)
    scanTimer.current = null
    stream.current?.getTracks().forEach((track) => track.stop())
    stream.current = null
    if (alive.current) setScanning(false)
  }, [])
  useEffect(() => { alive.current = true; return () => { alive.current = false; stopCamera() } }, [stopCamera])
  const claim = useCallback(async (pairingCode: string) => {
    if (running.current || draftUnsaved) return
    if (!/^[a-f0-9]{32}$/.test(pairingCode)) { setError("Enter the 32-character pairing code from the customer's app."); return }
    running.current = true; setBusy(true); setError(""); stopCamera()
    try {
      const result = await request("claim", { pairingCode })
      if (alive.current) { activeSession.current = result.id; setSession(result); setCode("") }
    } catch (failure) { if (alive.current) setError(failure instanceof Error ? failure.message : "Unable to request assistance.") }
    finally { running.current = false; if (alive.current) setBusy(false) }
  }, [stopCamera, draftUnsaved])
  const refresh = useCallback(async () => {
    if (!sessionId || running.current) return
    running.current = true
    try {
      const current = await request(`sessions/${sessionId}`)
      if (current.id !== sessionId) throw new Error("Session mismatch. Ask the customer to start a new pairing.")
      if (alive.current && activeSession.current === sessionId) { setSession(current); setError("") }
    } catch (failure) { if (alive.current && activeSession.current === sessionId) setError(failure instanceof Error ? failure.message : "Unable to refresh. Do not assume customer approval.") }
    finally { running.current = false }
  }, [sessionId])
  useEffect(() => {
    if (!sessionId || ["expired", "revoked"].includes(sessionStatus || "")) return
    const timer = setInterval(() => { if (document.visibilityState === "visible") void refresh() }, 5000)
    return () => clearInterval(timer)
  }, [sessionId, sessionStatus, refresh])
  useEffect(() => {
    const handler = () => { if (document.visibilityState !== "visible") stopCamera() }
    document.addEventListener("visibilitychange", handler)
    return () => document.removeEventListener("visibilitychange", handler)
  }, [stopCamera])
  const scan = async () => {
    const version = ++cameraVersion.current
    setError(""); setScanning(true)
    try {
      if (!navigator.mediaDevices?.getUserMedia) throw new Error("Camera requires HTTPS and browser camera support. Enter the pairing code instead.")
      const camera = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" } }, audio: false })
      if (!alive.current || version !== cameraVersion.current || document.visibilityState !== "visible") { camera.getTracks().forEach((track) => track.stop()); return }
      stream.current = camera
      camera.getTracks().forEach((track) => track.addEventListener("ended", () => {
        if (alive.current && version === cameraVersion.current) {
          stopCamera()
          setError("Camera stopped. Restart it or enter the pairing code instead.")
        }
      }, { once: true }))
      if (!video.current) throw new Error("Camera preview unavailable. Enter the pairing code instead.")
      video.current.srcObject = camera
      await video.current.play()
      if (!alive.current || version !== cameraVersion.current) return
      const canvas = document.createElement("canvas")
      const context = canvas.getContext("2d", { willReadFrequently: true })
      if (!context) throw new Error("QR scanning is unavailable. Enter the code instead.")
      scanTimer.current = setInterval(() => {
        try {
        const current = video.current
        if (!current || !current.videoWidth) return
        canvas.width = Math.min(current.videoWidth, 640)
        canvas.height = Math.round(current.videoHeight * canvas.width / current.videoWidth)
        context.drawImage(current, 0, 0, canvas.width, canvas.height)
        const image = context.getImageData(0, 0, canvas.width, canvas.height)
        const result = jsQR(image.data, image.width, image.height)
        if (result) {
          stopCamera()
          if (!/^[a-f0-9]{32}$/.test(result.data)) setError("This is not a UfitGo pairing code. Scan the QR on Register with an agent.")
          else void claim(result.data)
        }
        } catch (failure) {
          stopCamera()
          if (alive.current) setError(failure instanceof Error ? failure.message : "QR scanning failed. Enter the pairing code instead.")
        }
      }, 250)
    } catch (failure) {
      if (alive.current && version === cameraVersion.current) {
        stopCamera()
        setError(failure instanceof Error ? failure.message : "Camera unavailable. Enter the pairing code instead.")
      }
    }
  }
  return <div className="space-y-6">
    <header className="space-y-2">
      <p className="text-xs font-semibold uppercase tracking-widest text-emerald-700">Customer onboarding</p>
      <h1 className="text-3xl font-semibold tracking-tight">Help a customer get started</h1>
      <p className="text-sm text-gray-600">Connect their app. Save their details. Let them verify privately.</p>
    </header>
    <ol aria-label="Onboarding steps" className="grid grid-cols-3 gap-2 text-sm">
      {["Connect", "Details", "Verify & confirm"].map((label, index) => <li key={label}
        className="flex flex-col gap-2 rounded-xl border bg-white p-3 sm:flex-row sm:items-center">
        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-emerald-50 font-semibold text-emerald-800">{index + 1}</span>
        <span className="font-medium">{label}</span>
      </li>)}
    </ol>
    {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-red-800">{error}</p>}
    {!session && <section className="space-y-4 rounded-2xl border bg-white p-5 sm:p-6">
      <div>
        <h2 className="text-lg font-semibold">Connect the customer&apos;s app</h2>
        <p className="mt-1 text-sm text-gray-600">Ask them to open <strong>Register with an agent</strong>.</p>
      </div>
      <Button className="w-full sm:w-auto" disabled={busy || draftUnsaved || scanning} onClick={() => void scan()}>Scan customer QR</Button>
      <video ref={video} muted playsInline className={scanning ? "w-full max-w-md rounded-xl" : "hidden"} />
      {scanning && <Button variant="outline" onClick={stopCamera}>Stop camera</Button>}
      <p className="text-xs font-medium uppercase tracking-wide text-gray-500">Or enter their pairing code</p>
      <form onSubmit={(event) => { event.preventDefault(); void claim(code.trim().toLowerCase()) }} className="flex flex-wrap gap-3">
        <input aria-label="Customer pairing code" autoComplete="off" spellCheck={false} maxLength={32} value={code} onChange={(event) => setCode(event.target.value)} className="min-w-0 flex-1 rounded-lg border p-3" placeholder="32-character pairing code" />
        <Button variant="outline" type="submit" disabled={busy || draftUnsaved || !/^[a-f0-9]{32}$/i.test(code.trim())}>Request assistance</Button>
      </form>
      <p className="text-xs text-gray-500">Customer approval is required before you can access their draft.</p>
    </section>}
    {session && <section className="space-y-4 rounded-2xl border bg-white p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p role="status" className={`rounded-full px-3 py-1 text-sm font-medium ${session.status === "paired" ? "bg-emerald-50 text-emerald-800" : "bg-amber-50 text-amber-900"}`}>Status: {session.status.replaceAll("_", " ")}</p>
        <p className="text-xs text-gray-500">{session.agent?.name} · Staff ID {session.agent?.id}</p>
      </div>
      {session.status === "awaiting_consent" && <div><h2 className="font-semibold">Waiting for customer approval</h2><p className="mt-1 text-sm text-gray-600">Ask them to approve your name in their app.</p></div>}
      {session.status === "paired" && <div><h2 className="font-semibold">Customer approved assistance</h2><p className="mt-1 text-sm text-gray-600">Ask them to start or resume their draft. It will appear below.</p></div>}
      {["revoked", "expired"].includes(session.status) && <div><h2 className="font-semibold">Assistance is no longer active</h2><p className="mt-1 text-sm text-gray-600">Ask the customer to pair again.</p></div>}
      <div className="flex flex-wrap gap-2">
      <Button variant="outline" disabled={busy} onClick={() => void refresh()}>Refresh status</Button>
      <Button variant="outline" disabled={draftUnsaved} onClick={() => { activeSession.current = null; setSession(null); setCode(""); setError("") }}>Pair another customer</Button>
      </div>
      {draftUnsaved && <p className="text-sm text-amber-800">Save or close the draft before pairing another customer.</p>}
    </section>}
    <AssistedDraftWorkspace key={`${sessionId || "saved-drafts"}-${sessionStatus || ""}`} sessionId={sessionStatus === "paired" ? sessionId : undefined} onUnsavedChange={setDraftUnsaved} />
    <details className="rounded-xl border p-4 text-sm text-gray-600">
      <summary className="cursor-pointer font-medium text-gray-800">Privacy &amp; pilot limits</summary>
      <div className="mt-3 space-y-2">
        <p>Never request NIN/BVN, face images, passwords, PINs or customer-session tokens.</p>
        <p>Staff save details. Customers verify, activate and set private security in their own app. Never ask for passwords, PINs or recovery answers.</p>
        <p>Camera frames stay in this browser. Pairing codes are not saved. If a request is interrupted, ask the customer to refresh or generate a new QR.</p>
        <p>Leaving this page does not revoke assistance. The customer can revoke it in their app.</p>
      </div>
    </details>
  </div>
}
