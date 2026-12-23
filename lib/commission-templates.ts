import type { TargetLevel } from "./commissions"

export type CommissionType = "PERCENTAGE" | "FIXED_AMOUNT"
export type CollectionStage = "SPLIT_ACROSS_STAGES" | "INITIAL_PAYMENT" | "FINAL_PAYMENT" | "REGISTRATION"

// A template is only a starting point: it pre-fills the form and decides which fields the admin sees.
// Add a new commission type by adding an entry here; the form needs no other change.
export type CommissionTemplate = {
  key: string
  name: string
  summary: string
  // Shown under the form once the template is picked.
  guide: string
  levels: TargetLevel[]
  defaults: { type: CommissionType; value: string; collectionStage: CollectionStage }
  // "required": start and end dates must be set (a temporary rate). "optional": admin may schedule it. "none": always on.
  schedule: "none" | "optional" | "required"
  pspFeeBearer: "PLATFORM" | "OPERATOR"
}

const STANDARD = { collectionStage: "SPLIT_ACROSS_STAGES" } as const

export const COMMISSION_TEMPLATES: CommissionTemplate[] = [
  {
    key: "standard", name: "Standard platform rate", summary: "Default for every partner",
    guide: "Applies to every package that has no partner or package rule. Only one open-ended platform rate is active at a time; saving this switches the previous one off.",
    levels: ["PLATFORM"], defaults: { type: "PERCENTAGE", value: "4", ...STANDARD }, schedule: "none", pspFeeBearer: "PLATFORM",
  },
  {
    key: "umrah-flat", name: "Umrah flat fee", summary: "Fixed ₦ per traveller",
    guide: "UfitGo earns the same fixed amount per traveller whatever the package price. A booking for 4 travellers pays 4 times this amount.",
    levels: ["OPERATOR", "PACKAGE"], defaults: { type: "FIXED_AMOUNT", value: "75000", ...STANDARD }, schedule: "optional", pspFeeBearer: "PLATFORM",
  },
  {
    key: "hajj-flat", name: "Hajj flat fee", summary: "Fixed ₦ per traveller",
    guide: "Same as the Umrah flat fee, with the Hajj amount. A booking for 4 travellers pays 4 times this amount.",
    levels: ["OPERATOR", "PACKAGE"], defaults: { type: "FIXED_AMOUNT", value: "100000", ...STANDARD }, schedule: "optional", pspFeeBearer: "PLATFORM",
  },
  {
    key: "partner-rate", name: "Partner negotiated rate", summary: "A partner's own percentage",
    guide: "Overrides the standard rate for all of this partner's packages. A package rule can still override it for one package.",
    levels: ["OPERATOR"], defaults: { type: "PERCENTAGE", value: "3", ...STANDARD }, schedule: "optional", pspFeeBearer: "PLATFORM",
  },
  {
    key: "promo", name: "Promo / launch rate", summary: "Temporary reduced rate",
    guide: "Applies only between the two dates, then the partner's normal rate (or the standard rate) takes over automatically. The end date is included.",
    levels: ["OPERATOR", "PACKAGE"], defaults: { type: "PERCENTAGE", value: "1", ...STANDARD }, schedule: "required", pspFeeBearer: "PLATFORM",
  },
  {
    key: "upfront", name: "Upfront commission", summary: "All taken on the first payment",
    guide: "UfitGo takes the whole commission from the first payment, before the final balance is paid. Use it for partners where cancellations or non-payment are a risk.",
    levels: ["PLATFORM", "OPERATOR", "PACKAGE"], defaults: { type: "PERCENTAGE", value: "4", collectionStage: "INITIAL_PAYMENT" }, schedule: "optional", pspFeeBearer: "PLATFORM",
  },
  {
    key: "on-completion", name: "Commission on completion", summary: "All taken on the final payment",
    guide: "UfitGo takes the whole commission from the final payment, so nothing is collected until the traveller has paid in full.",
    levels: ["PLATFORM", "OPERATOR", "PACKAGE"], defaults: { type: "PERCENTAGE", value: "4", collectionStage: "FINAL_PAYMENT" }, schedule: "optional", pspFeeBearer: "PLATFORM",
  },
  {
    key: "addon", name: "Add-on commission", summary: "Optional extras such as ziyarah",
    guide: "Applies to one add-on from the catalogue whenever a traveller selects it. Add-ons with no rule use the built-in default.",
    levels: ["ADDON"], defaults: { type: "PERCENTAGE", value: "10", collectionStage: "INITIAL_PAYMENT" }, schedule: "optional", pspFeeBearer: "PLATFORM",
  },
  {
    key: "zero", name: "No commission", summary: "Partnership with 0%",
    guide: "UfitGo earns nothing on bookings covered by this rule. Use it only for an agreed arrangement; the package review will flag it.",
    levels: ["OPERATOR", "PACKAGE"], defaults: { type: "PERCENTAGE", value: "0", ...STANDARD }, schedule: "optional", pspFeeBearer: "PLATFORM",
  },
]

export const CUSTOM_TEMPLATE_KEY = "custom"

export function findTemplate(key: string) {
  return COMMISSION_TEMPLATES.find((template) => template.key === key)
}

// Dates come from <input type="date">. The end date covers its whole day.
export function toStartOfDay(date: string) {
  return date ? `${date}T00:00:00` : null
}
export function toEndOfDay(date: string) {
  return date ? `${date}T23:59:59` : null
}
export function toDateInput(value?: string | null) {
  return value ? String(value).slice(0, 10) : ""
}

export function scheduleProblem(template: CommissionTemplate | undefined, startDate: string, endDate: string): string | null {
  if (template?.schedule === "required" && (!startDate || !endDate)) return "Set both a start date and an end date for this rate."
  if (startDate && endDate && endDate < startDate) return "The end date must be on or after the start date."
  return null
}
