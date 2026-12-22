export interface WakeService {
  name: string
  url: string
}

// NEXT_PUBLIC_WAKE_SERVICES="Operator|https://…/api/health,User|https://…/api/health"
// Only set on dev/staging, where free-tier services sleep when idle.
export function parseWakeServices(raw: string | undefined): WakeService[] {
  if (!raw) return []
  return raw
    .split(",")
    .map((entry) => {
      const separator = entry.indexOf("|")
      if (separator < 1) return null
      const name = entry.slice(0, separator).trim()
      const url = entry.slice(separator + 1).trim()
      return name && /^https?:\/\//i.test(url) ? { name, url } : null
    })
    .filter((service): service is WakeService => service !== null)
}
