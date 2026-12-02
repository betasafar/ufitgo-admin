const assert = require("node:assert/strict")
const fs = require("node:fs")
const path = require("node:path")
const { test } = require("node:test")
const ts = require("typescript")
const React = require("react")
const { webcrypto, randomUUID } = require("node:crypto")

function nodes(node) {
  if (!React.isValidElement(node)) return []
  return [node, ...React.Children.toArray(node.props.children).flatMap(nodes)]
}
function text(node) {
  if (typeof node === "string" || typeof node === "number") return String(node)
  return React.isValidElement(node) ? React.Children.toArray(node.props.children).map(text).join(" ").replace(/\s+/g, " ") : ""
}
const settle = () => new Promise((resolve) => setImmediate(resolve))

function harness(fetcher, canManage = true) {
  let index = 0
  let effect
  const slots = []
  const calls = []
  const react = {
    ...React,
    useState(initial) {
      const current = index++
      if (!(current in slots)) slots[current] = initial
      return [slots[current], (value) => { slots[current] = typeof value === "function" ? value(slots[current]) : value }]
    },
    useRef(initial) {
      const current = index++
      return slots[current] ||= { current: initial }
    },
    useEffect(next) {
      const current = index++
      if (!(current in slots)) { slots[current] = true; effect = next }
    },
  }
  const file = path.join(__dirname, "../components/treasury/treasury-opening-review.tsx")
  const code = ts.transpileModule(fs.readFileSync(file, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.React },
  }).outputText
  const module = { exports: {} }
  const customRequire = (id) => {
    if (id === "react") return react
    if (id === "./treasury-subnav") return { TreasurySubnav: () => null }
    if (id === "@/components/auth/permission-gate") return { useCan: () => () => canManage }
    return require(id)
  }
  new Function("module", "exports", "require", "fetch", "crypto", "React", code)(
    module, module.exports, customRequire,
    async (url, options) => { calls.push({ url, options }); return fetcher(url, options) },
    { subtle: webcrypto.subtle, randomUUID }, React,
  )
  return {
    calls,
    render() {
      index = 0; effect = null
      const tree = module.exports.TreasuryOpeningReview()
      effect?.()
      return tree
    },
  }
}
const response = (value, ok = true) => ({ ok, json: async () => value })
const button = (tree, label) => nodes(tree).find((node) => node.type === "button" && text(node) === label)
const detail = (issues = []) => ({
  id: "case-1", status: "submitted", submitted_by: 1, reviewed_by: null,
  statement_sha256: "b".repeat(64), payload_hash: "c".repeat(64),
  payload: { evidenceReference: "private-vault", proposedAllocations: { customersKobo: "10000" } },
  findings: { issues, cashDifferenceKobo: "0", allocationDifferenceKobo: "0", manuallyClassifiedMovements: 0, matches: [] },
})

test("imports with a stable retry key and does not manufacture an actor or withdrawal approval", async () => {
  let attempts = 0
  const h = harness(async (_url, options) => {
    if (!options.body) return response({ items: [] })
    attempts++
    return attempts === 1 ? response({ message: "Response uncertain; check case history" }, false) : response({ case: detail() })
  })
  let tree = h.render()
  await settle()
  tree = h.render()
  assert.match(text(tree), /No payout authorization/)
  nodes(tree).find((node) => node.type === "textarea" && node.props["aria-label"] === "Statement JSON")
    .props.onChange({ target: { value: '{"provider":"providus"}' } })
  button(h.render(), "Import for reconciliation").props.onClick()
  await settle()
  assert.match(text(h.render()), /Response uncertain/)
  button(h.render(), "Import for reconciliation").props.onClick()
  await settle()
  const imports = h.calls.filter((call) => call.options.body).map((call) => JSON.parse(call.options.body))
  assert.equal(imports.length, 2)
  assert.equal(imports[0].requestKey, imports[1].requestKey)
  assert.equal(imports[0].actorId, undefined)
  assert.match(text(h.render()), /No balances were changed/)
})

test("discrepancies disable acceptance but permit an authenticated rejection", async () => {
  const h = harness(async (url, options) => {
    if (options.body) return response({ case: { ...detail(), status: "rejected" } })
    return url.endsWith("/case-1") ? response({ case: detail(["Unallocated cash still requires investigation"]) }) :
      response({ items: [{ id: "case-1", provider: "providus", environment: "live", status: "submitted", submitted_by: 1, issue_count: 1 }] })
  })
  h.render(); await settle()
  nodes(h.render()).find((node) => node.type === "button" && text(node).includes("providus / live")).props.onClick()
  await settle()
  let tree = h.render()
  const reason = nodes(tree).find((node) => node.type === "textarea" && node.props.maxLength === 500)
  reason.props.onChange({ target: { value: "Statement does not reconcile with the bank records" } })
  nodes(tree).find((node) => node.type === "input" && node.props.type === "password").props.onChange({ target: { value: "admin-password" } })
  tree = h.render()
  assert.equal(button(tree, "Record independent review").props.disabled, true)
  assert.equal(button(tree, "Reject evidence").props.disabled, false)
  button(tree, "Reject evidence").props.onClick()
  await settle()
  const sent = JSON.parse(h.calls.find((call) => call.url.endsWith("/review")).options.body)
  assert.equal(sent.decision, "rejected")
  assert.equal(sent.actorId, undefined)
  assert.match(text(h.render()), /Rejection recorded/)
})

test("read-only finance viewers cannot import or review, and errors remain explicit", async () => {
  const h = harness(async () => response({ message: "Treasury access denied" }, false), false)
  h.render(); await settle()
  const tree = h.render()
  assert.equal(button(tree, "Import for reconciliation"), undefined)
  assert.equal(button(tree, "Record independent review"), undefined)
  assert.match(text(tree), /Treasury access denied/)
})

test("invalid statement JSON never reaches the service", async () => {
  const h = harness(async () => response({ items: [] }))
  h.render(); await settle()
  nodes(h.render()).find((node) => node.type === "textarea").props.onChange({ target: { value: "invalid" } })
  button(h.render(), "Import for reconciliation").props.onClick()
  await settle()
  assert.equal(h.calls.filter((call) => call.options.body).length, 0)
  assert.ok(nodes(h.render()).some((node) => node.props.role === "alert"))
})

test("acceptance requires every explicit confirmation and clears the review password", async () => {
  const h = harness(async (url, options) => {
    if (options.body) return response({ case: { ...detail(), status: "reviewed" } })
    return url.endsWith("/case-1") ? response({ case: detail() }) : response({
      items: [{ id: "case-1", provider: "providus", environment: "live", status: "submitted", submitted_by: 1, issue_count: 0 }],
    })
  })
  h.render(); await settle()
  nodes(h.render()).find((node) => node.type === "button" && text(node).includes("providus / live")).props.onClick()
  await settle()
  let tree = h.render()
  nodes(tree).find((node) => node.type === "textarea" && node.props.maxLength === 500)
    .props.onChange({ target: { value: "Original statement and opening liabilities independently confirmed" } })
  nodes(tree).find((node) => node.type === "input" && node.props.type === "password").props.onChange({ target: { value: "review-password" } })
  assert.equal(button(h.render(), "Record independent review").props.disabled, true)
  for (const checkbox of nodes(h.render()).filter((node) => node.type === "input" && node.props.type === "checkbox")) {
    checkbox.props.onChange({ target: { checked: true } })
  }
  tree = h.render()
  assert.equal(button(tree, "Record independent review").props.disabled, false)
  button(tree, "Record independent review").props.onClick()
  await settle()
  const sent = JSON.parse(h.calls.find((call) => call.url.endsWith("/review")).options.body)
  assert.deepEqual(sent.attestations, {
    originalStatement: true, poolAndUnits: true, outstandingLiabilities: true, pendingAndCrossProviderMovements: true,
  })
  assert.match(text(h.render()), /withdrawals are still disabled/)
  nodes(h.render()).find((node) => node.type === "button" && text(node).includes("providus / live")).props.onClick()
  await settle()
  assert.equal(nodes(h.render()).find((node) => node.type === "input" && node.props.type === "password").props.value, "")
})
