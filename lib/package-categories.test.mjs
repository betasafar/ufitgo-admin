import assert from "node:assert/strict"
import { test } from "node:test"
import { categoryLimitProblem, planFromSuggestions, remainingSuggestions, toOrganizeItems } from "./package-categories.ts"

test("suggestions hide categories the operator already has", () => {
  const groups = remainingSuggestions(["VIP", "basic"])
  const names = groups.flatMap((group) => group.names)
  assert.ok(!names.includes("VIP") && !names.includes("Basic"))
  assert.ok(names.includes("Executive"))
})

test("the plan keeps what a package already has and fills the rest from its title", () => {
  const rows = planFromSuggestions(
    [
      { id: 1, title: "VIP Single", currentCategoryId: null, currentOptionName: null, suggestedCategory: "VIP", suggestedRoomType: "Single" },
      { id: 2, title: "Executive Quad", currentCategoryId: 7, currentOptionName: "Four in a room", suggestedCategory: "Executive", suggestedRoomType: "Quad" },
      { id: 3, title: "Hajj 2027", currentCategoryId: null, currentOptionName: null, suggestedCategory: null, suggestedRoomType: null },
    ],
    [{ id: 7, name: "Premium" }],
  )
  assert.deepEqual(rows.map((row) => [row.category, row.roomType]), [["VIP", "Single"], ["Premium", "Four in a room"], ["", ""]])
  assert.deepEqual(toOrganizeItems(rows)[2], { packageId: 3, category: null, roomType: null })
})

test("a plan that would exceed the category limit is flagged", () => {
  const rows = (names) => names.map((category, index) => ({ packageId: index, title: "", category, roomType: "" }))
  assert.equal(categoryLimitProblem(["A", "B"], rows(["a", "C"])), null)
  assert.match(categoryLimitProblem(["A", "B", "C", "D", "E", "F", "G"], rows(["X", "Y"])), /up to 8/)
})
