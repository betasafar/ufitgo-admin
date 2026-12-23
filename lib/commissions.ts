// Mirrors the user API's CommissionService: Package rule > Operator rule > Platform rule > built-in default.
export const DEFAULT_COMMISSION_PERCENT = 3

export type CommissionRule = {
  id: number
  name?: string
  type?: string
  value?: number | string
  targetLevel?: string
  targetId?: string | null
  isActive?: boolean
  effectiveDate?: string | null
  endDate?: string | null
}

export type EffectiveCommission = {
  source: "package" | "operator" | "platform" | "default"
  label: string
  warning?: string
}

function applies(rule: CommissionRule, level: string, targetId: string | undefined, now: number) {
  if (rule.targetLevel !== level || rule.isActive === false) return false
  if (rule.effectiveDate && new Date(rule.effectiveDate).getTime() > now) return false
  if (rule.endDate && new Date(rule.endDate).getTime() < now) return false
  return level === "PLATFORM" || (targetId !== undefined && String(rule.targetId ?? "") === targetId)
}

function describe(rule: CommissionRule) {
  const value = Number(rule.value ?? 0)
  return rule.type === "PERCENTAGE" ? `${value}%` : `₦${value.toLocaleString("en-NG")} per traveller`
}

export function resolveEffectiveCommission(
  rules: CommissionRule[],
  packageId: string | number | undefined,
  operatorId: string | number | undefined,
  now = Date.now(),
): EffectiveCommission {
  const pkgId = packageId === undefined ? undefined : String(packageId)
  const opId = operatorId === undefined ? undefined : String(operatorId)
  const picks: Array<[EffectiveCommission["source"], CommissionRule | undefined]> = [
    ["package", rules.find((r) => applies(r, "PACKAGE", pkgId, now))],
    ["operator", rules.find((r) => applies(r, "OPERATOR", opId, now))],
    ["platform", rules.find((r) => applies(r, "PLATFORM", undefined, now))],
  ]
  const hit = picks.find(([, rule]) => rule)
  if (!hit) {
    return {
      source: "default",
      label: `${DEFAULT_COMMISSION_PERCENT}% (built-in default)`,
      warning: `No commission rule applies to this package, so the built-in ${DEFAULT_COMMISSION_PERCENT}% default will be charged. Add a rule under Commissions if that is not the rate you agreed with this partner.`,
    }
  }
  const [source, rule] = hit as [EffectiveCommission["source"], CommissionRule]
  const value = Number(rule.value ?? 0)
  const name = rule.name ? ` “${rule.name}”` : ""
  const result: EffectiveCommission = { source, label: `${describe(rule)} (${source} rule${name})` }
  if (!(value > 0)) result.warning = "The commission rule that applies is 0, so UfitGo would earn nothing on this package."
  else if (rule.type === "PERCENTAGE" && value > 10) result.warning = `${value}% is unusually high. Check the rule before publishing.`
  return result
}

export type TargetLevel = "PLATFORM" | "OPERATOR" | "PACKAGE" | "ADDON"
export type TargetOption = { value: string; label: string }

export const TARGET_NOUN: Record<Exclude<TargetLevel, "PLATFORM">, string> = {
  OPERATOR: "partner",
  PACKAGE: "package",
  ADDON: "add-on",
}

function rows(payload: any): any[] {
  if (Array.isArray(payload)) return payload
  for (const key of ["data", "operators", "packages", "items"]) if (Array.isArray(payload?.[key])) return payload[key]
  return []
}

// Turns the admin list responses for partners, packages and add-ons into picker options.
export function toTargetOptions(level: Exclude<TargetLevel, "PLATFORM">, payload: unknown): TargetOption[] {
  const seen = new Set<string>()
  const options: TargetOption[] = []
  for (const row of rows(payload)) {
    const id = row?.id ?? row?.packageId ?? row?.operatorId
    if (id === undefined || id === null || seen.has(String(id))) continue
    let label: string | undefined
    if (level === "OPERATOR") {
      const name = row.companyName ?? row.name
      label = name && (row.email ? `${name} · ${row.email}` : String(name))
    } else if (level === "PACKAGE") {
      const title = row.title ?? row.name
      const owner = row.operator?.companyName ?? row.operatorName
      label = title && (owner ? `${title} — ${owner}` : String(title))
    } else {
      label = row.title ?? row.name
    }
    seen.add(String(id))
    options.push({ value: String(id), label: label || `Unnamed (ID ${id})` })
  }
  return options
}

export type RuleStatus = "active" | "scheduled" | "expired" | "inactive"

export function ruleStatus(rule: CommissionRule, now = Date.now()): RuleStatus {
  if (rule.isActive === false) return "inactive"
  if (rule.endDate && new Date(rule.endDate).getTime() < now) return "expired"
  if (rule.effectiveDate && new Date(rule.effectiveDate).getTime() > now) return "scheduled"
  return "active"
}
