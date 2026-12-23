import assert from "node:assert/strict"
import { test } from "node:test"
import { fieldLabel, formatChangeValue } from "./change-labels.ts"

test("known fields get a readable label and unknown ones are split into words", () => {
  assert.equal(fieldLabel("directorName"), "Director name")
  assert.equal(fieldLabel("fleetSize"), "Fleet size")
  assert.equal(fieldLabel("airport_proximity"), "Airport proximity")
})

test("empty values show a dash", () => {
  assert.equal(formatChangeValue(null), "—")
  assert.equal(formatChangeValue(""), "—")
  assert.equal(formatChangeValue(false), "No")
  assert.equal(formatChangeValue("Alhaji"), "Alhaji")
})
