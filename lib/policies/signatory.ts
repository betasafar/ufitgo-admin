export interface BusinessOwnerName {
  firstName?: string | null
  lastName?: string | null
}

/**
 * The name the operator API requires for approvals: the registered business owner's first and last
 * name joined by a space. Titles such as "Alhaji" are not part of it.
 */
export function registeredOwnerName(owner: BusinessOwnerName | null | undefined): string {
  return [owner?.firstName, owner?.lastName].filter(Boolean).join(" ").trim()
}

/** Mirrors the server comparison: ignores case, not accents, and trims the ends. */
export function signatoryMatches(typed: string, registered: string): boolean {
  const name = typed.trim()
  return Boolean(name && registered) && name.localeCompare(registered, undefined, { sensitivity: "accent" }) === 0
}
