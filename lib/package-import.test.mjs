import assert from "node:assert/strict"
import test from "node:test"
import { planDeposit } from "./package-import.ts"

test("a deposit matching a supported split becomes an installment plan", () => {
  assert.deepEqual(planDeposit(9500000, 2850000), { kind: "installment", splitPercent: 30, initialDeposit: 2850000, finalBalance: 6650000 })
})

test("an unsupported deposit is kept as a note, not turned into a wrong plan", () => {
  const plan = planDeposit(5000000, 2850000)
  assert.equal(plan.kind, "note")
  assert.match(plan.reason, /57%/)
})

test("missing price or deposit is handled", () => {
  assert.equal(planDeposit(null, 2850000).kind, "note")
  assert.equal(planDeposit(9500000, null).kind, "none")
  assert.equal(planDeposit(1000000, 1000000).kind, "note")
})
