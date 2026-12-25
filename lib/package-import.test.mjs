import assert from "node:assert/strict"
import test from "node:test"
import { finalPriceProblem, planDeposit } from "./package-import.ts"

test("a deposit matching a supported split becomes an installment plan", () => {
  assert.deepEqual(planDeposit(9500000, 2850000), { kind: "installment", splitPercent: 30, initialDeposit: 2850000, finalBalance: 6650000 })
})

test("an unsupported deposit is kept as a note, not turned into a wrong plan", () => {
  const plan = planDeposit(5000000, 2850000)
  assert.equal(plan.kind, "note")
  assert.match(plan.reason, /57%/)
})

test("missing price or deposit is handled", () => {
  assert.deepEqual(planDeposit(null, 2850000), { kind: "prebooking", amount: 2850000 })
  assert.equal(planDeposit(9500000, null).kind, "none")
  assert.equal(planDeposit(1000000, 1000000).kind, "note")
})

test("the final price must be a valid amount above the pre-booking amount", () => {
  assert.equal(finalPriceProblem(5000000, 2850000), "")
  assert.match(finalPriceProblem(2850000, 2850000), /higher/)
  assert.match(finalPriceProblem(0, 2850000), /positive/)
  assert.match(finalPriceProblem(5000000.555, 2850000), /decimal/)
})
