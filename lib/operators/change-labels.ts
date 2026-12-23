const LABELS: Record<string, string> = {
  companyName: "Company name",
  tradingName: "Trading name",
  phone: "Account phone",
  whatsappNumber: "WhatsApp number",
  directorTitle: "Director title",
  directorName: "Director name",
  directorPhone: "Director phone",
  directorWhatsApp: "Contact WhatsApp",
  directorNin: "Director NIN",
  nahconLicense: "NAHCON licence",
  nahconLicenceExpiry: "Licence expiry",
}

/** Readable name for an edited field, falling back to the camelCase name split into words. */
export function fieldLabel(field: string): string {
  if (LABELS[field]) return LABELS[field]
  const words = field.replace(/([a-z0-9])([A-Z])/g, "$1 $2").replaceAll("_", " ").toLowerCase()
  return words.charAt(0).toUpperCase() + words.slice(1)
}

export function formatChangeValue(value: unknown): string {
  if (value === null || value === undefined || value === "") return "—"
  if (typeof value === "boolean") return value ? "Yes" : "No"
  return String(value)
}
