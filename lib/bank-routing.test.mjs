import assert from "node:assert/strict"
import { test } from "node:test"
import { backupChoices, bankName, changeProblem, pauseProblem, primaryChoices, reviewSentence } from "./bank-routing.ts"

const state = (paused = []) => ({
  strategy: "primary_fallback", primaryProvider: "PROVIDUS", fallbackProvider: "PAYSTACK", activeBank: "PROVIDUS", summary: "", updatedAt: null,
  providerStates: { PROVIDUS: "HEALTHY", PAYSTACK: "HEALTHY", FCMB: "HEALTHY", ...Object.fromEntries(paused.map((bank) => [bank, "UNAVAILABLE"])) },
})
const draft = (patch = {}) => ({ primary: "", backup: "", shareAcrossBanks: false, reason: "", password: "", ...patch })

test("a paused bank cannot be chosen as primary, and the backup is any other bank", () => {
  assert.deepEqual(primaryChoices(state()), ["PROVIDUS", "PAYSTACK", "FCMB"])
  assert.deepEqual(primaryChoices(state(["FCMB"])), ["PROVIDUS", "PAYSTACK"])
  assert.deepEqual(backupChoices("PAYSTACK"), ["PROVIDUS", "FCMB"])
  assert.deepEqual(backupChoices(""), ["PROVIDUS", "PAYSTACK", "FCMB"])
})

test("each step asks only for what it needs before it can move on", () => {
  assert.match(changeProblem(1, draft()), /primary/)
  assert.equal(changeProblem(1, draft({ primary: "PAYSTACK" })), null)
  assert.match(changeProblem(2, draft({ primary: "PAYSTACK" })), /backup/)
  assert.match(changeProblem(2, draft({ primary: "PAYSTACK", backup: "PAYSTACK" })), /different/)
  assert.equal(changeProblem(2, draft({ primary: "PAYSTACK", backup: "PROVIDUS" })), null)
  assert.match(changeProblem(3, draft({ primary: "PAYSTACK", backup: "PROVIDUS" })), /password/)
  assert.equal(changeProblem(3, draft({ primary: "PAYSTACK", backup: "PROVIDUS", password: "x" })), null)
})

test("the review sentence says what will happen, in words an admin can check", () => {
  assert.equal(reviewSentence(draft({ primary: "PAYSTACK", backup: "PROVIDUS" })),
    "New accounts will open at Paystack-Titan. If it is unavailable, Providus Bank will be used. Existing accounts are not affected.")
  assert.match(reviewSentence(draft({ primary: "PAYSTACK", backup: "PROVIDUS", shareAcrossBanks: true })), /shared across all online banks/)
  assert.equal(reviewSentence(draft()), "")
  assert.equal(bankName("fcmb"), "FCMB MFB")
})

test("pausing needs a reason; resuming only needs the password", () => {
  assert.match(pauseProblem("", "pw", "pause"), /why/)
  assert.match(pauseProblem("Outage", "", "pause"), /password/)
  assert.equal(pauseProblem("Provider outage", "pw", "pause"), null)
  assert.equal(pauseProblem("", "pw", "resume"), null)
})
