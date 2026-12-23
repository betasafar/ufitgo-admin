import assert from "node:assert/strict"
import { test } from "node:test"
import { registeredOwnerName, signatoryMatches } from "./signatory.ts"

test("the registered name is first name plus last name, without a title", () => {
  assert.equal(registeredOwnerName({ firstName: "Abdulhameed", lastName: "Solate" }), "Abdulhameed Solate")
  assert.equal(registeredOwnerName({ firstName: "Abdulhameed", lastName: null }), "Abdulhameed")
  assert.equal(registeredOwnerName(null), "")
})

test("matching ignores case and outer spaces but not other differences", () => {
  assert.equal(signatoryMatches("  abdulhameed SOLATE ", "Abdulhameed Solate"), true)
  assert.equal(signatoryMatches("Abdulhameed  Solate", "Abdulhameed Solate"), false)
  assert.equal(signatoryMatches("HAJJ-MABRUR VENTURES LIMITED", "Abdulhameed Solate"), false)
  assert.equal(signatoryMatches("anything", ""), false)
})
