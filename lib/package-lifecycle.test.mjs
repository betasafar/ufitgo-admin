import assert from "node:assert/strict"
import { test } from "node:test"
import { lifecycleActions } from "./package-lifecycle.ts"

const keys = (l) => lifecycleActions(l).map((a) => a.key)

test("a live package can be deactivated, paused or closed", () => {
  assert.deepEqual(keys({ status: "active", reviewStatus: "approved", salesStatus: "open" }), ["deactivate", "pause", "close"])
  assert.deepEqual(keys({ status: "active", reviewStatus: "approved", salesStatus: "paused" }), ["deactivate", "resume", "close"])
  assert.deepEqual(keys({ status: "active", reviewStatus: "approved", salesStatus: "closed" }), ["deactivate", "reopen"])
})

test("closing and deactivating ask for confirmation, pausing does not", () => {
  const [deactivate, pause, close] = lifecycleActions({ status: "active", reviewStatus: "approved" })
  assert.ok(deactivate.confirm && close.confirm)
  assert.equal(pause.confirm, undefined)
})

test("a package that is not live can only be activated, and only once approved", () => {
  const [draft] = lifecycleActions({ status: "draft", reviewStatus: "draft" })
  assert.equal(draft.key, "activate")
  assert.ok(draft.disabledReason)
  assert.equal(lifecycleActions({ status: "inactive", reviewStatus: "approved" })[0].disabledReason, undefined)
})

test("everything is disabled while the package awaits review", () => {
  assert.ok(lifecycleActions({ status: "active", reviewStatus: "pending" }).every((a) => a.disabledReason))
})
