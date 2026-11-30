"use client"

import { FormEvent, useState } from "react"

export function CustomerInvitationForm() {
  const [firstName, setFirstName] = useState("")
  const [lastName, setLastName] = useState("")
  const [email, setEmail] = useState("")
  const [phone, setPhone] = useState("")
  const [consent, setConsent] = useState(false)
  const [busy, setBusy] = useState(false)
  const [sent, setSent] = useState(false)
  const [error, setError] = useState("")

  async function submit(event?: FormEvent) {
    event?.preventDefault()
    setBusy(true)
    setError("")
    try {
      const response = await fetch("/api/admin/onboarding/assisted/invitations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ firstName: firstName.trim(), lastName: lastName.trim(), email: email.trim(), phone: phone.trim(), consentConfirmed: consent }),
        signal: AbortSignal.timeout(20000),
      })
      const result: unknown = await response.json()
      if (!response.ok) {
        const message = result && typeof result === "object" && "message" in result ? result.message : null
        throw new Error(typeof message === "string" ? message : "Unable to send the invitation. Please check the details and try again.")
      }
      if (!result || typeof result !== "object" || !("sent" in result) || result.sent !== true)
        throw new Error("Unable to confirm that the email was sent. Please try again.")
      setSent(true)
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Unable to send the invitation.")
    } finally {
      setBusy(false)
    }
  }

  function reset() {
    setFirstName(""); setLastName(""); setEmail(""); setPhone(""); setConsent(false); setSent(false); setError("")
  }

  const inputStyle = "mt-1 block w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-gray-900"
  return (
    <section>
      <h1 className="text-3xl font-semibold">Register a customer</h1>
      <p className="mt-2 text-gray-600">Enter the customer&apos;s details. We&apos;ll email them a link to create their password.</p>
      {sent ? (
        <div className="mt-6 rounded-xl border border-emerald-200 bg-emerald-50 p-5" role="status">
          <h2 className="font-semibold">Invitation sent</h2>
          <p className="mt-2">Ask the customer to open the email sent to {email.trim()} and set up their account. The link expires in 48 hours.</p>
          <div className="mt-4 flex flex-wrap gap-3">
            <button type="button" onClick={() => void submit()} disabled={busy} className="rounded-lg border border-emerald-700 px-4 py-2 text-emerald-900 disabled:opacity-50">{busy ? "Sending…" : "Resend email"}</button>
            <button type="button" onClick={reset} className="rounded-lg bg-emerald-800 px-4 py-2 text-white">Register another customer</button>
          </div>
        </div>
      ) : (
        <form onSubmit={submit} className="mt-6 space-y-4">
          <label className="block font-medium">First name<input className={inputStyle} value={firstName} onChange={(event) => setFirstName(event.target.value)} minLength={2} maxLength={100} required /></label>
          <label className="block font-medium">Last name<input className={inputStyle} value={lastName} onChange={(event) => setLastName(event.target.value)} minLength={2} maxLength={100} required /></label>
          <label className="block font-medium">Email address<input className={inputStyle} type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} maxLength={254} required /></label>
          <label className="block font-medium">Phone number<input className={inputStyle} type="tel" value={phone} onChange={(event) => setPhone(event.target.value)} minLength={5} maxLength={40} required /></label>
          <label className="flex items-start gap-3"><input type="checkbox" checked={consent} onChange={(event) => setConsent(event.target.checked)} required className="mt-1" /><span>The customer has agreed to registration and confirmed they can access this email.</span></label>
          <button type="submit" disabled={busy} className="rounded-lg bg-emerald-800 px-5 py-3 font-semibold text-white disabled:opacity-50">{busy ? "Sending…" : "Send invitation"}</button>
        </form>
      )}
      {error && <p role="alert" className="mt-4 text-red-700">{error}</p>}
    </section>
  )
}
