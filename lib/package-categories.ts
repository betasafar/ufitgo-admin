// An operator's own categories for its packages (for Faz: Itikaf, Basic, Executive, VIP). Travellers see them as
// chips when they browse that operator.

export const MAX_CATEGORIES = 8

export const CATEGORY_SUGGESTIONS: Array<{ group: string; hint: string; names: string[] }> = [
  { group: "By level", hint: "How premium the package is", names: ["Economy", "Standard", "Premium", "Executive", "VIP", "Platinum"] },
  { group: "By what's included", hint: "What the package is built around", names: ["Itikaf", "Basic", "Family", "Group"] },
  { group: "By timing", hint: "When it runs", names: ["Ramadan", "December", "Early booking"] },
]

export const ROOM_TYPES = ["Quad", "Triple", "Double", "Single"]

export function remainingSuggestions(existing: string[]) {
  const used = new Set(existing.map((name) => name.trim().toLowerCase()))
  return CATEGORY_SUGGESTIONS
    .map((group) => ({ ...group, names: group.names.filter((name) => !used.has(name.toLowerCase())) }))
    .filter((group) => group.names.length > 0)
}

export type TitleSuggestion = {
  id: number
  title: string
  currentCategoryId: number | null
  currentOptionName: string | null
  suggestedCategory: string | null
  suggestedRoomType: string | null
}

export type PlanRow = { packageId: number; title: string; category: string; roomType: string }

// Starts from what a package already has, then fills the gaps from the title.
export function planFromSuggestions(suggestions: TitleSuggestion[], categories: Array<{ id: number; name: string }>): PlanRow[] {
  const nameById = new Map(categories.map((category) => [category.id, category.name]))
  return suggestions.map((item) => ({
    packageId: item.id,
    title: item.title,
    category: (item.currentCategoryId != null ? nameById.get(item.currentCategoryId) : undefined) ?? item.suggestedCategory ?? "",
    roomType: item.currentOptionName || item.suggestedRoomType || "",
  }))
}

export function toOrganizeItems(rows: PlanRow[]) {
  return rows.map((row) => ({ packageId: row.packageId, category: row.category.trim() || null, roomType: row.roomType.trim() || null }))
}

// Returns a message when the plan would give the operator too many categories.
export function categoryLimitProblem(existingNames: string[], rows: PlanRow[], max = MAX_CATEGORIES): string | null {
  const known = new Set(existingNames.map((name) => name.trim().toLowerCase()))
  const added = new Set(rows.map((row) => row.category.trim().toLowerCase()).filter((name) => name && !known.has(name)))
  return known.size + added.size > max ? `An operator can have up to ${max} categories. This would make ${known.size + added.size}.` : null
}
