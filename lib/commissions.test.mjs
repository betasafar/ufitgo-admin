import assert from "node:assert/strict"
import { test } from "node:test"
import { resolveEffectiveCommission } from "./commissions.ts"

const platform = { id: 1, targetLevel: "PLATFORM", type: "PERCENTAGE", value: 4, isActive: true }
const operator = { id: 2, targetLevel: "OPERATOR", targetId: "7", type: "PERCENTAGE", value: 2, isActive: true }
const pkg = { id: 3, targetLevel: "PACKAGE", targetId: "abc", type: "FIXED_AMOUNT", value: 75000, isActive: true }

test("package rule beats operator and platform", () => {
  const r = resolveEffectiveCommission([platform, operator, pkg], "abc", 7)
  assert.equal(r.source, "package")
  assert.equal(r.warning, undefined)
})

test("operator rule beats platform, other operators are ignored", () => {
  assert.equal(resolveEffectiveCommission([platform, operator], "x", 7).source, "operator")
  assert.equal(resolveEffectiveCommission([platform, operator], "x", 8).source, "platform")
})

test("inactive and future rules are skipped", () => {
  const future = { ...platform, effectiveDate: new Date(Date.now() + 86_400_000).toISOString() }
  assert.equal(resolveEffectiveCommission([{ ...platform, isActive: false }, future], "x", 7).source, "default")
})

test("no rule falls back to the default with a warning", () => {
  const r = resolveEffectiveCommission([], "x", 7)
  assert.equal(r.source, "default")
  assert.match(r.label, /3%/)
  assert.ok(r.warning)
})

test("zero and very high rates warn", () => {
  assert.ok(resolveEffectiveCommission([{ ...platform, value: 0 }], "x", 7).warning)
  assert.ok(resolveEffectiveCommission([{ ...platform, value: 25 }], "x", 7).warning)
})

import { toTargetOptions } from "./commissions.ts"

test("partner, package and add-on rows become labelled options", () => {
  assert.deepEqual(toTargetOptions("OPERATOR", { data: [{ id: 7, companyName: "Hajj-Mabrur", email: "a@b.ng" }] }), [{ value: "7", label: "Hajj-Mabrur · a@b.ng" }])
  assert.deepEqual(toTargetOptions("PACKAGE", { data: [{ id: "p1", title: "Umrah", operator: { companyName: "Hajj-Mabrur" } }] }), [{ value: "p1", label: "Umrah — Hajj-Mabrur" }])
  assert.deepEqual(toTargetOptions("ADDON", { success: true, data: [{ id: 3, title: "Madinah Ziyarah" }, { id: 3, title: "dup" }] }), [{ value: "3", label: "Madinah Ziyarah" }])
  assert.deepEqual(toTargetOptions("ADDON", { data: null }), [])
})
