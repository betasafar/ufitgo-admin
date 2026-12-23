export type DateChanges = { departureDate?: string; returnDate?: string; registrationCloseDate?: string }

export function dateChangeProblem(changes: DateChanges): string | null {
  const { departureDate, returnDate, registrationCloseDate } = changes
  if (!departureDate && !returnDate && !registrationCloseDate) return "Choose at least one date to change."
  if (departureDate && returnDate && returnDate < departureDate) return "The return date cannot be before the departure date."
  if (departureDate && registrationCloseDate && registrationCloseDate > departureDate) return "Registration must close on or before the departure date."
  return null
}

export function describeFailures(failures: Array<{ title: string; error: string }>, limit = 4) {
  const shown = failures.slice(0, limit).map((failure) => `${failure.title}: ${failure.error}`)
  const more = failures.length - shown.length
  return more > 0 ? `${shown.join("; ")}; and ${more} more` : shown.join("; ")
}
