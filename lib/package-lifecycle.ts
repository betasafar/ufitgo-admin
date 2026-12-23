export type Lifecycle = { status?: string; reviewStatus?: string; salesStatus?: string }

export type LifecycleAction = {
  key: "deactivate" | "activate" | "pause" | "resume" | "close" | "reopen"
  label: string
  kind: "status" | "sales"
  value: string
  // Actions that stop customers booking ask for confirmation first.
  confirm?: string
  disabledReason?: string
}

// What an admin can do to a package's visibility, in the order shown in menus.
export function lifecycleActions(l: Lifecycle): LifecycleAction[] {
  const pending = l.reviewStatus === "pending"
  const awaiting = pending ? "Awaiting review" : undefined
  const live = l.status === "active"
  const actions: LifecycleAction[] = []

  if (live) {
    actions.push({ key: "deactivate", label: "Deactivate", kind: "status", value: "inactive", disabledReason: awaiting,
      confirm: "Deactivate this package? It disappears from the app straight away. Bookings already made are not affected." })
    const sales = l.salesStatus || "open"
    if (sales === "open") {
      actions.push({ key: "pause", label: "Pause sales", kind: "sales", value: "paused", disabledReason: awaiting })
      actions.push({ key: "close", label: "Close sales", kind: "sales", value: "closed", disabledReason: awaiting,
        confirm: "Close sales? No new bookings will be accepted until you reopen it." })
    } else if (sales === "paused") {
      actions.push({ key: "resume", label: "Resume sales", kind: "sales", value: "open", disabledReason: awaiting })
      actions.push({ key: "close", label: "Close sales", kind: "sales", value: "closed", disabledReason: awaiting,
        confirm: "Close sales? No new bookings will be accepted until you reopen it." })
    } else {
      actions.push({ key: "reopen", label: "Reopen sales", kind: "sales", value: "open", disabledReason: awaiting })
    }
  } else {
    const approved = ["approved", "legacy"].includes(l.reviewStatus || "")
    actions.push({ key: "activate", label: "Activate", kind: "status", value: "active",
      disabledReason: awaiting ?? (approved ? undefined : "Needs review approval first") })
  }
  return actions
}

export type BulkTarget = Lifecycle & { id: string | number; title?: string }

export const BULK_ACTIONS: Array<{ key: LifecycleAction["key"]; label: string }> = [
  { key: "activate", label: "Activate" },
  { key: "deactivate", label: "Deactivate" },
  { key: "pause", label: "Pause sales" },
  { key: "resume", label: "Resume sales" },
  { key: "close", label: "Close sales" },
  { key: "reopen", label: "Reopen sales" },
]

// Splits a selection into the packages an action applies to and the ones it must skip, with the reason.
export function planBulkAction(targets: BulkTarget[], key: LifecycleAction["key"]) {
  const run: Array<{ target: BulkTarget; action: LifecycleAction }> = []
  const skipped: Array<{ target: BulkTarget; reason: string }> = []
  for (const target of targets) {
    const action = lifecycleActions(target).find((candidate) => candidate.key === key)
    if (!action) skipped.push({ target, reason: "not applicable to its current state" })
    else if (action.disabledReason) skipped.push({ target, reason: action.disabledReason.toLowerCase() })
    else run.push({ target, action })
  }
  return { run, skipped }
}

async function patch(url: string, body: Record<string, string>, fallback: string) {
  const response = await fetch(url, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) })
  if (response.ok) return
  const payload = await response.json().catch(() => null)
  throw new Error(payload?.details?.message || payload?.message || fallback)
}

// Returns the fields that changed so callers can update what they show without reloading.
export async function runLifecycleAction(packageId: string | number, action: LifecycleAction): Promise<Lifecycle> {
  if (action.kind === "status") {
    await patch(`/api/admin/operator-auth/packages/${packageId}/status`, { status: action.value }, "Unable to update the package status.")
    return { status: action.value }
  }
  await patch(`/api/admin/operator-auth/packages/${packageId}/sales-status`, { salesStatus: action.value }, "Unable to update sales.")
  return { salesStatus: action.value }
}
