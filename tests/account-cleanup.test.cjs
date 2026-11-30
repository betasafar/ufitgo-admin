const assert = require("node:assert/strict")
const fs = require("node:fs")
const path = require("node:path")
const { test } = require("node:test")
const ts = require("typescript")
const React = require("react")

function nodes(node) {
  if (!React.isValidElement(node)) return []
  return [node, ...React.Children.toArray(node.props.children).flatMap(nodes)]
}
function text(node) {
  if (typeof node === "string" || typeof node === "number") return String(node)
  if (!React.isValidElement(node)) return ""
  return React.Children.toArray(node.props.children).map(text).join(" ").replace(/\s+/g, " ")
}
function harness(blockers = [], respond = (_url, payload) => ({ ok: true, json: async () => payload })) {
  const source = fs.readFileSync(path.join(__dirname, "../components/admin/account-cleanup-panel.tsx"), "utf8")
  const code = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.React } }).outputText
  const state = []
  let index = 0
  const calls = []
  const customer = { id: "user-id", email: "test@example.invalid", firstName: "Test" }
  const mocks = {
    react: {
      ...React,
      useState(value) {
        const slot = index++
        if (!(slot in state)) state[slot] = value
        return [state[slot], (next) => { state[slot] = typeof next === "function" ? next(state[slot]) : next }]
      },
    },
    "@/components/ui/button": { Button: "button" },
  }
  const module = { exports: {} }
  new Function("module", "exports", "require", "fetch", "React", code)(module, module.exports, (name) => mocks[name], async (url, options) => {
    calls.push({ url, body: options.body && JSON.parse(options.body) })
    const payload = url.includes("/preview")
      ? { user: { ...customer, name: "Test" }, counts: [{ table: "users", count: 1 }], blockers, reviewedBlockers: [], previewToken: "signed-preview",
        financialReview: { alreadyExcluded: false, hasFinancialHistory: false, revenueToExclude: 0, bookingCollectionsToExclude: 0 } }
      : url.includes("/execute") ? { success: true, auditId: "audit-id", action: options.body ? JSON.parse(options.body).action : "delete" }
        : url.includes("/history") ? []
        : { data: [customer], totalPages: 1 }
    return respond(url, payload)
  }, React)
  return {
    calls,
    render() { index = 0; return module.exports.AccountCleanupPanel() },
    async flush() { for (let i = 0; i < 10; i++) await Promise.resolve() },
  }
}

test("launch inventory is read-only and shows unreviewed tables", async () => {
  const h = harness([], (_url, _payload) => ({
    ok: true,
    json: async () => ({
      database: "app", schema: "public", scope: "Current User API database schema only.",
      warning: "No deletion plan is approved.",
      tables: [
        { table: "users", count: "3", note: "Not yet classified for reset." },
        { table: "protected", count: null, note: "Row-level security: count requires review." },
      ],
    }),
  }))
  nodes(h.render()).find((node) => node.type === "button" && text(node) === "Review database inventory").props.onClick()
  await h.flush()
  const tree = h.render()
  assert.match(text(tree), /No deletion plan is approved/)
  assert.match(text(tree), /users 3 Not yet classified/)
  assert.match(text(tree), /protected Unavailable Row-level security/)
  assert.match(text(tree), /reset button and force-delete option are not available/)
  assert.equal(h.calls[0].url, "/api/admin/account-cleanup/launch-inventory")
  assert.deepEqual(h.calls[0].body, {})
})

test("selects existing untagged accounts, previews, then requires confirmation and reauthentication", async () => {
  const h = harness()
  let tree = h.render()
  assert.equal(nodes(tree).find((node) => node.type === "button" && text(node) === "Search").props.type, "submit")
  nodes(tree).find((node) => node.type === "form").props.onSubmit({ preventDefault() {} })
  await h.flush()
  tree = h.render()
  nodes(tree).find((node) => node.type === "button" && text(node) === "Preview cleanup").props.onClick()
  await h.flush()
  tree = h.render()
  assert.match(text(tree), /test@example.invalid/)
  let deleteButton = nodes(tree).find((node) => node.type === "button" && text(node) === "Permanently delete selected account")
  assert.equal(deleteButton.props.disabled, true)
  assert.equal(deleteButton.props.type, "submit")
  nodes(tree).find((node) => node.type === "textarea").props.onChange({ target: { value: "Verified launch test account" } })
  nodes(tree).find((node) => node.type === "input" && node.props.autoComplete === "off").props.onChange({ target: { value: "DELETE test@example.invalid" } })
  nodes(tree).find((node) => node.type === "input" && node.props.type === "password").props.onChange({ target: { value: "admin-password" } })
  nodes(tree).find((node) => node.type === "input" && node.props.type === "checkbox").props.onChange({ target: { checked: true } })
  tree = h.render()
  deleteButton = nodes(tree).find((node) => node.type === "button" && text(node) === "Permanently delete selected account")
  assert.equal(deleteButton.props.disabled, false)
  nodes(tree).filter((node) => node.type === "form")[1].props.onSubmit({ preventDefault() {} })
  await h.flush()
  assert.deepEqual(h.calls.at(-1).body, {
    previewToken: "signed-preview", reason: "Verified launch test account",
    confirmation: "DELETE test@example.invalid", password: "admin-password", action: "delete",
  })
  assert.match(text(h.render()), /Cleanup completed.*audit-id/)
})

test("blocked accounts have no delete form", async () => {
  const h = harness(["payments: financial history requires review"])
  nodes(h.render()).find((node) => node.type === "form").props.onSubmit({ preventDefault() {} })
  await h.flush()
  nodes(h.render()).find((node) => node.type === "button" && text(node) === "Preview cleanup").props.onClick()
  await h.flush()
  const tree = h.render()
  assert.match(text(tree), /Account deletion blocked/)
  assert.match(text(tree), /financial history/)
  assert.equal(nodes(tree).filter((node) => node.type === "input" && node.props.type === "password").length, 0)
})

test("reviewed traveler deletion requires an explicit checkbox", async () => {
  const h = harness([], (url, payload) => ({
    ok: true, json: async () => url.includes("/preview") ? { ...payload, reviewedBlockers: ["travelers: unlinked traveler records require explicit reviewed deletion."] } : payload,
  }))
  nodes(h.render()).find((node) => node.type === "form").props.onSubmit({ preventDefault() {} })
  await h.flush()
  nodes(h.render()).find((node) => node.type === "button" && text(node) === "Preview cleanup").props.onClick()
  await h.flush()
  let tree = h.render()
  assert.match(text(tree), /Super Admin only/)
  nodes(tree).find((node) => node.type === "textarea").props.onChange({ target: { value: "Verified launch test account" } })
  nodes(tree).find((node) => node.type === "input" && node.props.autoComplete === "off").props.onChange({ target: { value: "DELETE test@example.invalid" } })
  nodes(tree).find((node) => node.type === "input" && node.props.type === "password").props.onChange({ target: { value: "admin-password" } })
  nodes(tree).filter((node) => node.type === "input" && node.props.type === "checkbox")[1].props.onChange({ target: { checked: true } })
  tree = h.render()
  assert.equal(nodes(tree).find((node) => node.type === "button" && text(node) === "Permanently delete selected account").props.disabled, true)
  nodes(tree).filter((node) => node.type === "input" && node.props.type === "checkbox")[0].props.onChange({ target: { checked: true } })
  tree = h.render()
  assert.equal(nodes(tree).find((node) => node.type === "button" && text(node) === "Permanently delete selected account").props.disabled, false)
  nodes(tree).filter((node) => node.type === "form")[1].props.onSubmit({ preventDefault() {} })
  await h.flush()
  assert.equal(h.calls.at(-1).body.includeReviewedTravelers, true)
})

test("form submission cannot bypass the required confirmations", async () => {
  const h = harness()
  nodes(h.render()).find((node) => node.type === "form").props.onSubmit({ preventDefault() {} })
  await h.flush()
  nodes(h.render()).find((node) => node.type === "button" && text(node) === "Preview cleanup").props.onClick()
  await h.flush()
  nodes(h.render()).filter((node) => node.type === "form")[1].props.onSubmit({ preventDefault() {} })
  await h.flush()
  assert.equal(h.calls.some((call) => call.url.includes("/execute")), false)
  assert.match(text(h.render()), /Complete the required confirmation/)
})

test("search is encoded, pagination works, and nullable customer names are supported", async () => {
  const h = harness([], (_url, payload) => ({
    ok: true,
    json: async () => ({ ...payload, data: [{ id: "user-id", email: "test@example.invalid", firstName: null, lastName: null }], totalPages: 2 }),
  }))
  let tree = h.render()
  nodes(tree).find((node) => node.type === "input").props.onChange({ target: { value: "test+account@example.invalid" } })
  nodes(h.render()).find((node) => node.type === "form").props.onSubmit({ preventDefault() {} })
  await h.flush()
  assert.match(h.calls[0].url, /search=test%2Baccount%40example.invalid&page=1&limit=10/)
  tree = h.render()
  nodes(tree).find((node) => node.type === "button" && text(node) === "Next").props.onClick()
  await h.flush()
  assert.match(h.calls.at(-1).url, /page=2&limit=10/)
  assert.match(text(h.render()), /Page 2 of 2/)
})

test("malformed successful responses and backend errors are surfaced without enabling deletion", async () => {
  for (const response of [
    { ok: true, json: async () => null },
    { ok: false, json: async () => ({ message: "Service temporarily unavailable" }) },
  ]) {
    const h = harness([], () => response)
    nodes(h.render()).find((node) => node.type === "form").props.onSubmit({ preventDefault() {} })
    await h.flush()
    const tree = h.render()
    assert.ok(nodes(tree).some((node) => node.props.role === "alert"))
    assert.equal(nodes(tree).some((node) => text(node) === "Preview cleanup"), false)
  }
})

test("cleanup history shows successful audit references", async () => {
  const h = harness([], (_url, _payload) => ({
    ok: true, json: async () => [{ id: "saved-audit", actorId: 17, targetUserId: "deleted-user", reason: "Launch test", createdAt: "2026-11-28", action: "delete" }],
  }))
  nodes(h.render()).find((node) => node.type === "button" && text(node) === "Load cleanup history").props.onClick()
  await h.flush()
  assert.match(text(h.render()), /saved-audit/)
  assert.match(text(h.render()), /Admin 17/)
})

test("cleanup permission and navigation work for Super Admin and explicitly approved staff", () => {
  function load(file) {
    const code = ts.transpileModule(fs.readFileSync(path.join(__dirname, file), "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText
    const module = { exports: {} }
    new Function("module", "exports", "require", code)(module, module.exports, () => ({}))
    return module.exports
  }
  const permissions = load("../lib/rbac/permissions.ts")
  const navigation = load("../lib/rbac/navigation.ts")
  const item = navigation.findNavigationItem("/dashboard/account-cleanup")
  assert.deepEqual(item.permissions, ["users.cleanup"])
  assert.ok(permissions.PERMISSION_GROUPS.Operations.includes("users.cleanup"))
  assert.equal(permissions.hasAllPermissions({ role: "SUPER_ADMIN", permissions: [] }, item.permissions), true)
  assert.equal(permissions.hasAllPermissions({ role: "SUPPORT", permissions: ["users.cleanup"] }, item.permissions), true)
  assert.equal(permissions.hasAllPermissions({ role: "SUPPORT", permissions: ["users.manage"] }, item.permissions), false)
  const group = navigation.ADMIN_NAVIGATION.find((group) => group.items.includes(item))
  assert.equal(permissions.hasAnyPermission({ role: "SUPPORT", permissions: ["users.cleanup"] }, group.permissions), true)
})

for (const restoring of [false, true]) {
  test(restoring ? "offers audited reporting restoration for an excluded account" : "offers one financial exclusion flow without deleting the account or ledger", async () => {
    const h = harness(["payment_transactions: financial history"], (url, payload) => ({
      ok: true,
      json: async () => url.includes("/preview") ? {
        ...payload,
        financialReview: { alreadyExcluded: restoring, hasFinancialHistory: true, revenueToExclude: restoring ? 0 : 455, bookingCollectionsToExclude: restoring ? 0 : 1000 },
      } : payload,
    }))
    nodes(h.render()).find((node) => node.type === "form").props.onSubmit({ preventDefault() {} })
    await h.flush()
    nodes(h.render()).find((node) => node.type === "button" && text(node) === "Preview cleanup").props.onClick()
    await h.flush()
    let tree = h.render()
    assert.match(text(tree), /No refund, provider transfer, ledger deletion or account closure/)
    assert.equal(nodes(tree).some((node) => node.type === "button" && text(node) === "Permanently delete selected account"), false)
    const buttonText = restoring ? "Restore production reporting" : "Exclude test activity from reports"
    assert.equal(nodes(tree).find((node) => node.type === "button" && text(node) === buttonText).props.disabled, true)
    nodes(tree).find((node) => node.type === "textarea").props.onChange({ target: { value: "Reviewed test financial activity" } })
    nodes(tree).find((node) => node.type === "input" && node.props.autoComplete === "off").props.onChange({ target: { value: "DELETE test@example.invalid" } })
    nodes(tree).find((node) => node.type === "input" && node.props.type === "password").props.onChange({ target: { value: "admin-password" } })
    nodes(tree).find((node) => node.type === "input" && node.props.type === "checkbox").props.onChange({ target: { checked: true } })
    tree = h.render()
    assert.equal(nodes(tree).find((node) => node.type === "button" && text(node) === buttonText).props.disabled, true)
    nodes(tree).find((node) => node.type === "input" && node.props.autoComplete === "off").props.onChange({ target: { value: `${restoring ? "RESTORE" : "EXCLUDE TEST"} test@example.invalid` } })
    tree = h.render()
    assert.equal(nodes(tree).find((node) => node.type === "button" && text(node) === buttonText).props.disabled, false)
    nodes(tree).filter((node) => node.type === "form")[1].props.onSubmit({ preventDefault() {} })
    await h.flush()
    assert.equal(h.calls.at(-1).body.action, restoring ? "restore_financials" : "exclude_test_financials")
    assert.match(text(h.render()), restoring ? /Production reporting restored/ : /Ledger, customer balances, provider cash and operator payables were retained/)
    assert.ok(nodes(h.render()).some((node) => node.type === "button" && text(node) === "Preview cleanup"))
  })
}

test("unknown financial preview shapes fail closed", async () => {
  const h = harness([], (url, payload) => ({
    ok: true, json: async () => url.includes("/preview") ? { ...payload, financialReview: { hasFinancialHistory: true } } : payload,
  }))
  nodes(h.render()).find((node) => node.type === "form").props.onSubmit({ preventDefault() {} })
  await h.flush()
  nodes(h.render()).find((node) => node.type === "button" && text(node) === "Preview cleanup").props.onClick()
  await h.flush()
  assert.match(text(h.render()), /Invalid service response/)
  assert.equal(nodes(h.render()).some((node) => node.type === "input" && node.props.type === "password"), false)
})
