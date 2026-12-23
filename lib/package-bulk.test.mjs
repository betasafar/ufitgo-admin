import assert from "node:assert/strict"
import { test } from "node:test"
import { dateChangeProblem, describeFailures } from "./package-bulk.ts"
import { planBulkAction } from "./package-lifecycle.ts"

const live = { id: 1, title: "A", status: "active", reviewStatus: "approved", salesStatus: "open" }
const paused = { id: 2, title: "B", status: "active", reviewStatus: "approved", salesStatus: "paused" }
const draft = { id: 3, title: "C", status: "draft", reviewStatus: "draft" }
const pending = { id: 4, title: "D", status: "draft", reviewStatus: "pending" }

test("pause applies only to live packages that are open", () => {
  const plan = planBulkAction([live, paused, draft], "pause")
  assert.deepEqual(plan.run.map((r) => r.target.id), [1])
  assert.deepEqual(plan.skipped.map((s) => s.target.id), [2, 3])
})

test("activate skips packages that are unapproved or awaiting review, with the reason", () => {
  const plan = planBulkAction([draft, pending, { id: 5, title: "E", status: "inactive", reviewStatus: "approved" }], "activate")
  assert.deepEqual(plan.run.map((r) => r.target.id), [5])
  assert.match(plan.skipped.find((s) => s.target.id === 3).reason, /approval/)
  assert.match(plan.skipped.find((s) => s.target.id === 4).reason, /awaiting review/)
})

test("date changes are checked for order before anything is sent", () => {
  assert.ok(dateChangeProblem({}))
  assert.ok(dateChangeProblem({ departureDate: "2027-03-01", returnDate: "2027-02-01" }))
  assert.ok(dateChangeProblem({ departureDate: "2027-03-01", registrationCloseDate: "2027-03-02" }))
  assert.equal(dateChangeProblem({ registrationCloseDate: "2027-02-01" }), null)
})

test("long failure lists are shortened", () => {
  const failures = Array.from({ length: 6 }, (_, i) => ({ title: `P${i}`, error: "x" }))
  assert.match(describeFailures(failures), /and 2 more$/)
})
