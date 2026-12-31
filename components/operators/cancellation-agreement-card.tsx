"use client"

import { useCallback, useEffect, useState } from "react"

type AgreementStatus = {
  policy: { version: number }
  agreedVersion: number | null
  agreedAt: string | null
  agreedToCurrent: boolean
}

export function CancellationAgreementCard({ operatorId }: { operatorId: string | number }) {
  const [status, setStatus] = useState<AgreementStatus | null>(null)
  const [error, setError] = useState("")
  const [reason, setReason] = useState("")
  const [saving, setSaving] = useState(false)

  const load = useCallback(async () => {
    try {
      const res = await fetch(`/api/admin/operator-cancellation-policy/${operatorId}`, { cache: "no-store" })
      const payload = await res.json().catch(() => null)
      if (!res.ok) throw new Error(payload?.message || "Unable to load agreement status")
      setStatus(payload)
      setError("")
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load agreement status")
    }
  }, [operatorId])

  useEffect(() => {
    void load()
  }, [load])

  const record = async () => {
    if (!status) return
    setSaving(true)
    setError("")
    try {
      const res = await fetch(`/api/admin/operator-cancellation-policy/${operatorId}/agree`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ version: status.policy.version, reason: reason.trim() }),
      })
      const payload = await res.json().catch(() => null)
      if (!res.ok) throw new Error(payload?.message || "Unable to record agreement")
      setStatus(payload)
      setReason("")
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to record agreement")
    } finally {
      setSaving(false)
    }
  }

  return (
    <section className="rounded-2xl border border-[#dbe2de] bg-white p-5">
      <div className="flex items-center justify-between gap-2">
        <h3 className="font-brand text-lg font-bold text-[#17201c]">UfitGo cancellation policy</h3>
        {status && (
          <span
            className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${
              status.agreedToCurrent ? "bg-[#dcfce7] text-[#15803d]" : "bg-[#fef3c7] text-[#b45309]"
            }`}
          >
            {status.agreedToCurrent ? "Agreed" : "Not agreed"}
          </span>
        )}
      </div>
      {status ? (
        <div className="mt-2 space-y-3 text-xs text-[#68716d]">
          <p>
            Current version <strong>v{status.policy.version}</strong>. Operator agreed to{" "}
            <strong>{status.agreedVersion ? `v${status.agreedVersion}` : "no version"}</strong>
            {status.agreedAt ? ` on ${new Date(status.agreedAt).toLocaleDateString()}` : ""}.
          </p>
          {!status.agreedToCurrent && (
            <>
              <p>
                Once the grace period ends, customers cannot pay this operator until it agrees. Record agreement here only
                if the operator has confirmed it to you (for example in writing).
              </p>
              <textarea
                value={reason}
                onChange={(event) => setReason(event.target.value)}
                rows={3}
                maxLength={400}
                placeholder="Where did the operator confirm? (min 10 characters)"
                className="w-full rounded-lg border border-[#dbe2de] p-2 text-xs text-[#17201c]"
              />
              <button
                type="button"
                disabled={saving || reason.trim().length < 10}
                onClick={() => {
                  if (window.confirm(`Record agreement to v${status.policy.version} on this operator's behalf? This cannot be undone.`)) void record()
                }}
                className="w-full rounded-lg border border-[#07845f] bg-white px-3 py-2 text-xs font-bold text-[#07845f] transition hover:bg-[#edf5f0] disabled:opacity-50"
              >
                {saving ? "Recording..." : "Record agreement on operator's behalf"}
              </button>
            </>
          )}
        </div>
      ) : (
        !error && <p className="mt-2 text-xs text-[#68716d]">Loading…</p>
      )}
      {error && <p className="mt-2 text-xs text-red-600">{error}</p>}
    </section>
  )
}
