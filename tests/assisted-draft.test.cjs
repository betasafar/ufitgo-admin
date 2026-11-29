const assert = require("node:assert/strict")
const fs = require("node:fs")
const path = require("node:path")
const { test } = require("node:test")
const ts = require("typescript")
const React = require("react")
const id = "87654321-1234-1234-1234-123456789abc"
const initial = () => ({
  id, sessionId: "12345678-1234-1234-1234-123456789abc", version: 1, status: "draft",
  fields: { firstName: "", lastName: "", email: "", phone: "", location: "" },
  expiresAt: new Date(Date.now() + 7 * 86400000).toISOString(), updatedAt: new Date().toISOString(),
  needsPairing: false, duplicateReview: { email: false, phone: false, otherDraft: false },
  registrationStatus: "draft", kycStatus: "not_started", accountStatus: "not_started", securityStatus: "customer_action_required",
  phoneVerified: false, customerAccountCreated: false, financialAccessGranted: false,
})
function load(file, mocks, globals = {}) {
  globals = { React, ...globals }
  const compiled = ts.transpileModule(fs.readFileSync(path.join(__dirname, "..", file), "utf8"),
    { compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.React, target: ts.ScriptTarget.ES2022 } }).outputText
  const module = { exports: {} }
  new Function("module", "exports", "require", ...Object.keys(globals), compiled)(module, module.exports,
    (name) => { assert.ok(name in mocks, name); return mocks[name] }, ...Object.values(globals))
  return module.exports
}
function nodes(node) {
  if (!React.isValidElement(node)) return []
  return [node, ...React.Children.toArray(node.props.children).flatMap(nodes)]
}
function text(node) {
  if (typeof node === "string" || typeof node === "number") return String(node)
  return React.isValidElement(node) ? React.Children.toArray(node.props.children).map(text).join(" ") : ""
}
function harness(start = initial()) {
  const states = [], refs = [], effects = [], timers = new Map(), intervals = new Map(), calls = [], dirtyStates = []
  let index = 0, refIndex = 0, effectIndex = 0, timerId = 0
  let current = start, status = 200, malformed = false, deferred = null, closed = false
  const data = load("lib/assisted-draft.ts", {}, { fetch: async (url, options) => {
    calls.push({ url, body: options.body && JSON.parse(options.body) })
    if (deferred && options.method === "POST") return deferred
    if (status !== 200) return { ok: false, status, json: async () => ({ message: status === 409 ? "Draft changed in another window" : "Save unavailable" }) }
    if (options.method === "POST") {
      const input = JSON.parse(options.body)
      const { version, ...fields } = input
      current = { ...current, version: version + 1, fields }
    }
    return { ok: true, status: 200, json: async () => malformed ? { ...current, customerAccountCreated: true } : current }
  } })
  const timersGlobal = {
    setTimeout: (callback) => { timers.set(++timerId, callback); return timerId },
    clearTimeout: (timer) => timers.delete(timer),
    setInterval: (callback) => { intervals.set(++timerId, callback); return timerId },
    clearInterval: (timer) => intervals.delete(timer),
    window: { addEventListener() {}, removeEventListener() {}, confirm: () => true },
    document: { visibilityState: "visible", addEventListener() {}, removeEventListener() {} },
  }
  const component = load("components/admin/assisted-draft-workspace.tsx", {
    react: { ...React, useState(value) {
      const slot = index++
      if (!(slot in states)) states[slot] = value
      return [states[slot], (next) => { states[slot] = typeof next === "function" ? next(states[slot]) : next }]
    }, useRef(value) { const slot = refIndex++; return refs[slot] ||= { current: value } },
    useCallback: (callback) => callback,
    useEffect(effect, dependencies) {
      const slot = effectIndex++, previous = effects[slot]
      if (previous && dependencies.every((value, i) => Object.is(value, previous.dependencies[i]))) return
      previous?.cleanup?.()
      effects[slot] = { dependencies, cleanup: effect() }
    } },
    "@/components/ui/button": { Button: "button" },
    "@/lib/assisted-draft": data,
  }, timersGlobal)
  const onUnsavedChange = (value) => dirtyStates.push(value)
  return {
    calls, data, dirtyStates,
    render() { index = 0; refIndex = 0; effectIndex = 0; return component.AssistedDraftEditor({ initial: start, onClose: () => { closed = true }, onUnsavedChange }) },
    advance() { const entries = [...timers.values()]; timers.clear(); entries.forEach((callback) => callback()) },
    poll() { [...intervals.values()].forEach((callback) => callback()) },
    async flush() { for (let i = 0; i < 16; i++) await Promise.resolve() },
    current: () => current, closed: () => closed,
    response(nextStatus, nextMalformed = false) { status = nextStatus; malformed = nextMalformed },
    defer(value) { deferred = value },
    unmount() { effects.forEach((effect) => effect.cleanup?.()) },
  }
}
function input(tree, label) {
  return nodes(nodes(tree).find((node) => node.type === "label" && text(node).includes(label))).find((node) => node.type === "input")
}
function button(tree, label) { return nodes(tree).find((node) => node.type === "button" && text(node) === label) }

test("basic edits autosave once after debounce with current version and reload from server", async () => {
  const h = harness()
  input(h.render(), "First name").props.onChange({ target: { value: "Ada" } })
  input(h.render(), "Last name").props.onChange({ target: { value: "Test" } })
  h.render()
  assert.equal(h.calls.length, 0)
  h.advance(); await h.flush()
  assert.equal(h.calls.length, 1)
  assert.deepEqual(h.calls[0].body, { version: 1, firstName: "Ada", lastName: "Test", email: "", phone: "", location: "" })
  assert.match(text(h.render()), /Saved · Version 2/)
  assert.equal(button(h.render(), "Save details now").props.disabled, true)
  button(h.render(), "Reload saved draft").props.onClick()
  await h.flush()
  assert.equal(input(h.render(), "First name").props.value, "Ada")
  assert.equal(h.dirtyStates.at(-1), false)
  h.unmount()
})
test("activated customers remain read-only with safe concise bank/security progress", () => {
  for (const bankStatus of ["not_started","pending","active","not_required"]) {
    const complete = ["active","not_required"].includes(bankStatus)
    const start = {...initial(),registrationStatus:"registered",customerAccountCreated:true,securityStatus:"configured",
      accountStatus:bankStatus==="active"?"active":"not_started",kycStatus:"confirmed",
      activation:{accountCreated:true,bankStatus,completed:complete},
      identityReview:{consentAccepted:true,ninVerified:true,bvnVerified:true,confirmed:true,mismatches:[],selectedServices:["ufitflex"],canWithdraw:false,
        details:{firstName:"Ada",lastName:"Test",dateOfBirth:"1990-01-12"}}}
    const h = harness(start)
    assert.equal(h.data.isAssistedDraft(start),true)
    const tree = h.render()
    assert.equal(input(tree,"Email").props.disabled,true)
    assert.equal(button(tree,"Save details now"),undefined)
    assert.match(text(tree),/Private security.*Configured/)
    if (bankStatus==="pending") assert.match(text(tree),/do not open another account/)
    assert.doesNotMatch(text(tree),/Draft only|activation is not available/)
    h.unmount()
  }
})
test("confirmed draft guidance respects the activation feature flag", () => {
  for (const available of [true,false,undefined]) {
    const start = {...initial(),kycStatus:"confirmed",
      fields:{...initial().fields,firstName:"Ada",lastName:"Test"},
      activation:{available,accountCreated:false,bankStatus:"not_started",completed:false},
      identityReview:{consentAccepted:true,ninVerified:true,bvnVerified:false,confirmed:true,mismatches:[],selectedServices:["marketplace"],canWithdraw:true,
        details:{firstName:"Ada",lastName:"Test",dateOfBirth:"1990-01-12"}}}
    const h = harness(start)
    assert.equal(h.data.isAssistedDraft(start),true)
    assert.equal(h.data.isAssistedDraft({...start,activation:{...start.activation,available:"true"}}),false)
    if (available) assert.match(text(h.render()),/tap Activate my account/)
    else {
      assert.match(text(h.render()),/activation is not enabled/)
      assert.doesNotMatch(text(h.render()),/tap Activate my account/)
    }
    h.unmount()
  }
})
test("verified identity is read-only to staff and mismatches cannot appear as confirmed", async () => {
  const identityReview = {
    consentAccepted: true, ninVerified: true, bvnVerified: true, confirmed: false, mismatches: ["dateOfBirth"],
    selectedServices: [], canWithdraw: false, details: { firstName: "Ada", lastName: "Test", dateOfBirth: "1990-01-12" },
  }
  const start = { ...initial(), fields: { ...initial().fields, firstName: "Ada", lastName: "Test" }, kycStatus: "pending_review", identityReview }
  const h = harness(start)
  const tree = h.render()
  assert.equal(input(tree, "First name").props.disabled, true)
  assert.equal(input(tree, "Last name").props.disabled, true)
  assert.equal(input(tree, "Email").props.disabled, false)
  assert.match(text(tree), /Identity mismatch:/)
  assert.match(text(tree), /cannot override/)
  assert.match(text(tree), /DOB.*1990-01-12/)
  assert.equal(h.data.isAssistedDraft({ ...start, kycStatus: "confirmed" }), false)
  assert.equal(h.data.isAssistedDraft({ ...start, identityReview: { ...identityReview, confirmed: true } }), false)
  h.response(403); h.poll(); await h.flush()
  assert.ok(!text(h.render()).includes("1990-01-12"))
  h.unmount()
})
test("typing during an in-flight save retains newer edits and saves them against the next version", async () => {
  const h = harness()
  let resolve
  h.defer(new Promise((done) => { resolve = done }))
  input(h.render(), "First name").props.onChange({ target: { value: "Ada" } })
  h.render(); h.advance(); await h.flush()
  input(h.render(), "First name").props.onChange({ target: { value: "Ada Updated" } })
  h.render()
  resolve({ ok: true, status: 200, json: async () => ({ ...initial(), version: 2, fields: { ...initial().fields, firstName: "Ada" } }) })
  await h.flush()
  assert.equal(input(h.render(), "First name").props.value, "Ada Updated")
  assert.match(text(h.render()), /Unsaved changes/)
  h.defer(null)
  h.render(); h.advance(); await h.flush()
  assert.equal(h.calls.at(-1).body.version, 2)
  assert.equal(h.calls.at(-1).body.firstName, "Ada Updated")
  assert.match(text(h.render()), /Saved · Version 3/)
  h.unmount()
})
test("conflicts stop autosave and preserve edits until explicit reload; no blind overwrite occurs", async () => {
  const h = harness()
  input(h.render(), "First name").props.onChange({ target: { value: "Unsaved" } })
  h.response(409)
  h.render(); h.advance(); await h.flush()
  assert.match(text(h.render()), /Draft changed in another window/)
  assert.equal(input(h.render(), "First name").props.value, "Unsaved")
  assert.equal(button(h.render(), "Save details now").props.disabled, true)
  h.render(); h.advance(); await h.flush()
  assert.equal(h.calls.length, 1)
  h.response(200)
  button(h.render(), "Reload saved draft").props.onClick()
  await h.flush()
  assert.equal(input(h.render(), "First name").props.value, "")
  assert.doesNotMatch(text(h.render()), /Draft changed/)
  h.unmount()
})
test("failed and malformed saves never show success and keep the entered basic details", async () => {
  for (const [status, malformed] of [[503, false], [200, true]]) {
    const h = harness()
    input(h.render(), "First name").props.onChange({ target: { value: "Keep me" } })
    h.response(status, malformed)
    h.render(); h.advance(); await h.flush()
    assert.match(text(h.render()), /Not confirmed saved/)
    assert.equal(input(h.render(), "First name").props.value, "Keep me")
    h.render(); h.advance(); await h.flush()
    assert.equal(h.calls.length, 1)
    h.unmount()
  }
})
test("draft response validation rejects fabricated readiness and missing fields", () => {
  const h = harness()
  assert.equal(h.data.isAssistedDraft(initial()), true)
  for (const value of [{ ...initial(), phoneVerified: true }, { ...initial(), kycStatus: "verified" },
    { ...initial(), accountStatus: "ready" }, { ...initial(), version: 0 }, { ...initial(), fields: {} }])
    assert.equal(h.data.isAssistedDraft(value), false)
})
test("one short next step guides basic details, customer verification, confirmation and blocked access", async () => {
  const review = {
    consentAccepted: true, ninVerified: true, bvnVerified: true, confirmed: false, mismatches: [],
    selectedServices: [], canWithdraw: false, details: { firstName: "Ada", lastName: "Test", dateOfBirth: "1990-01-12" },
  }
  const details = { ...initial(), fields: { ...initial().fields, firstName: "Ada", lastName: "Test" } }
  for (const [start, instruction] of [
    [initial(), /Enter the customer's basic details/],
    [details, /open Verify and confirm in their app/],
    [{ ...details, kycStatus: "awaiting_confirmation", identityReview: review }, /select services and confirm in their app/],
    [{ ...details, activation:{available:true,accountCreated:false,bankStatus:"not_started",completed:false}, kycStatus: "confirmed", identityReview: { ...review, confirmed: true, selectedServices: ["ufitflex"] } }, /Activate my account.*privacy/],
    [{ ...details, kycStatus: "pending_review", identityReview: { ...review, mismatches: ["dateOfBirth"] } }, /Confirmation is blocked/],
  ]) {
    const h = harness(start)
    const tree = h.render()
    const next = nodes(tree).find((node) => node.props["aria-live"] === "polite")
    assert.match(text(next), instruction)
    assert.ok(text(next).split(/\s+/).length <= 30, "next action stays concise")
    assert.equal(nodes(tree).filter((node) => node.props["aria-live"] === "polite").length, 1)
    if (start.identityReview?.confirmed) assert.match(text(tree), /UfitFlex/)
    h.unmount()
  }
  const h = harness(details)
  h.render(); h.response(403); h.poll(); await h.flush()
  assert.match(text(h.render()), /Ask the customer to pair again/)
  assert.doesNotMatch(text(h.render()), /open Verify and confirm/)
  h.unmount()
})
test("duplicate warning is visible and the editor never requests identity or credentials", async () => {
  const h = harness()
  input(h.render(), "Email").props.onChange({ target: { value: "ada@example.invalid" } })
  h.render(); h.advance(); await h.flush()
  h.current().duplicateReview.email = true
  assert.match(text(h.render()), /Possible existing account or another draft/)
  assert.equal(nodes(h.render()).filter((node) => node.type === "input").length, 5)
  assert.match(text(h.render()), /Draft only until the customer activates/)
  button(h.render(), "Close draft").props.onClick()
  assert.equal(h.closed(), true)
  h.unmount()
})
test("revoked or expired access hides basic details and stops saving until access is confirmed again", async () => {
  const h = harness()
  h.render()
  h.response(404)
  h.poll(); await h.flush()
  assert.match(text(h.render()), /Details hidden/)
  assert.equal(nodes(h.render()).filter((node) => node.type === "input").length, 0)
  assert.equal(button(h.render(), "Save details now"), undefined)
  h.response(200)
  button(h.render(), "Reload saved draft").props.onClick()
  await h.flush()
  assert.equal(nodes(h.render()).filter((node) => node.type === "input").length, 5)
  h.unmount()
})
