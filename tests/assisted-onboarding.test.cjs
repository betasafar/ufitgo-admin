const assert = require("node:assert/strict")
const fs = require("node:fs")
const path = require("node:path")
const { test } = require("node:test")
const ts = require("typescript")
const React = require("react")
const jsQR = require("jsqr")
const QRCode = require("../../mobile/node_modules/qrcode")
const code = "ab12".repeat(8)
const id = "12345678-1234-1234-1234-123456789abc"
const session = (status) => ({
  id, status, version: 2, agent: { id: 17, name: "Approved Agent" }, expiresAt: new Date(Date.now() + 1800000).toISOString(),
  phoneVerified: false, customerAccountCreated: false, financialAccessGranted: false,
})
function nodes(node) {
  if (!React.isValidElement(node)) return []
  return [node, ...React.Children.toArray(node.props.children).flatMap(nodes)]
}
function text(node) {
  if (typeof node === "string" || typeof node === "number") return String(node)
  return React.isValidElement(node) ? React.Children.toArray(node.props.children).map(text).join(" ") : ""
}
function harness() {
  const states = [], refs = [], effects = []
  let index = 0, refIndex = 0, effectIndex = 0
  let response = session("awaiting_consent"), ok = true
  let camera, deferred
  const calls = []
  const compiled = ts.transpileModule(fs.readFileSync(path.join(__dirname, "../components/admin/assisted-onboarding-panel.tsx"), "utf8"),
    { compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.React } }).outputText
  const mocks = {
    react: { ...React, useState(value) {
      const slot = index++
      if (!(slot in states)) states[slot] = value
      return [states[slot], (next) => { states[slot] = typeof next === "function" ? next(states[slot]) : next }]
    }, useRef(value) { const slot = refIndex++; return refs[slot] ||= { current: value } },
    useCallback: (callback) => callback, useEffect: (effect) => { const slot = effectIndex++; if (!effects[slot]) effects[slot] = effect() || (() => {}) } },
    jsqr: { default: jsQR, __esModule: true },
    "@/components/ui/button": { Button: "button" },
    "./assisted-draft-workspace": { AssistedDraftWorkspace: "DraftWorkspace" },
  }
  const module = { exports: {} }
  new Function("module", "exports", "require", "fetch", "React", "navigator", "document", "setInterval", "clearInterval", compiled)(
    module, module.exports, (name) => mocks[name], async (url, options) => {
      calls.push({ url, body: options.body && JSON.parse(options.body) })
      if (deferred) return deferred
      return { ok, json: async () => response }
    }, React, { mediaDevices: { getUserMedia: () => camera } },
    { visibilityState: "visible", addEventListener() {}, removeEventListener() {} },
    () => 1, () => {})
  return {
    calls, module: module.exports,
    render() { index = 0; refIndex = 0; effectIndex = 0; return module.exports.AssistedOnboardingPanel() },
    respond(value, success = true) { response = value; ok = success },
    defer(value) { deferred = value }, camera(value) { camera = value },
    async flush() { for (let i = 0; i < 12; i++) await Promise.resolve() },
    unmount() { effects.forEach((cleanup) => cleanup()) },
  }
}
test("QR from the mobile generator decodes to the exact claim code, without a customer token", () => {
  const matrix = QRCode.create(code, { errorCorrectionLevel: "M" }).modules
  const scale = 8, margin = 4, width = (matrix.size + 2 * margin) * scale
  const pixels = new Uint8ClampedArray(width * width * 4).fill(255)
  for (let y = 0; y < matrix.size; y++) for (let x = 0; x < matrix.size; x++) {
    if (!matrix.get(y, x)) continue
    for (let yy = 0; yy < scale; yy++) for (let xx = 0; xx < scale; xx++) {
      const offset = (((y + margin) * scale + yy) * width + (x + margin) * scale + xx) * 4
      pixels[offset] = pixels[offset + 1] = pixels[offset + 2] = 0
    }
  }
  assert.equal(jsQR(pixels, width, width).data, code)
})
test("connection view prioritizes QR scanning and keeps longer safety guidance expandable", () => {
  const h = harness()
  const tree = h.render()
  const buttons = nodes(tree).filter((node) => node.type === "button")
  assert.equal(text(buttons[0]), "Scan customer QR")
  const steps = nodes(tree).find((node) => node.props["aria-label"] === "Onboarding steps")
  assert.deepEqual(nodes(steps).filter((node) => node.type === "li").map(text), ["1 Connect", "2 Details", "3 Verify & confirm"])
  const guidance = nodes(tree).find((node) => node.type === "details")
  assert.equal(guidance.props.open, undefined)
  assert.match(text(guidance), /Never request NIN\/BVN/)
  h.unmount()
})
test("manual claim never implies approval; waiting, paired and revoked statuses come from server", async () => {
  const h = harness()
  let tree = h.render()
  nodes(tree).find((node) => node.type === "input").props.onChange({ target: { value: code } })
  tree = h.render()
  nodes(tree).find((node) => node.type === "form").props.onSubmit({ preventDefault() {} })
  await h.flush()
  assert.deepEqual(h.calls[0].body, { pairingCode: code })
  assert.match(text(h.render()), /Waiting for customer approval/)
  h.respond(session("paired"))
  nodes(h.render()).find((node) => text(node) === "Refresh status").props.onClick()
  await h.flush()
  assert.match(text(h.render()), /Customer approved assistance/)
  assert.match(text(h.render()), /Customers verify, activate and set private security/)
  h.respond(session("revoked"))
  nodes(h.render()).find((node) => text(node) === "Refresh status").props.onClick()
  await h.flush()
  assert.match(text(h.render()), /Assistance is no longer active/)
  h.unmount()
})
test("invalid manual codes and malformed API responses surface errors", async () => {
  const h = harness()
  nodes(h.render()).find((node) => node.type === "form").props.onSubmit({ preventDefault() {} })
  await h.flush()
  assert.equal(h.calls.length, 0)
  assert.match(text(h.render()), /32-character pairing code/)
  nodes(h.render()).find((node) => node.type === "input").props.onChange({ target: { value: code } })
  h.respond({ ...session("paired"), financialAccessGranted: true })
  nodes(h.render()).find((node) => node.type === "form").props.onSubmit({ preventDefault() {} })
  await h.flush()
  assert.match(text(h.render()), /Invalid pairing response/)
  h.unmount()
})
test("stopping a pending camera request closes late-arriving camera tracks", async () => {
  const h = harness()
  let resolve, stopped = 0
  h.camera(new Promise((done) => { resolve = done }))
  nodes(h.render()).find((node) => text(node) === "Scan customer QR").props.onClick()
  await h.flush()
  nodes(h.render()).find((node) => text(node) === "Stop camera").props.onClick()
  resolve({ getTracks: () => [{ stop() { stopped++ } }] })
  await h.flush()
  assert.equal(stopped, 1)
  assert.equal(nodes(h.render()).some((node) => text(node) === "Stop camera"), false)
  h.unmount()
})
test("a stale refresh cannot restore a customer after Pair another customer", async () => {
  const h = harness()
  nodes(h.render()).find((node) => node.type === "input").props.onChange({ target: { value: code } })
  nodes(h.render()).find((node) => node.type === "form").props.onSubmit({ preventDefault() {} })
  await h.flush()
  let resolve
  h.defer(new Promise((done) => { resolve = done }))
  nodes(h.render()).find((node) => text(node) === "Refresh status").props.onClick()
  nodes(h.render()).find((node) => text(node) === "Pair another customer").props.onClick()
  resolve({ ok: true, json: async () => session("paired") })
  await h.flush()
  assert.ok(nodes(h.render()).some((node) => node.type === "input"))
  assert.doesNotMatch(text(h.render()), /Customer approved assistance/)
  h.unmount()
})
test("staff page and navigation require the dedicated onboarding permission", () => {
  const page = fs.readFileSync(path.join(__dirname, "../app/dashboard/onboarding/page.tsx"), "utf8")
  assert.match(page, /requirePermissions\(\["users.onboard"\]\)/)
  const nav = fs.readFileSync(path.join(__dirname, "../lib/rbac/navigation.ts"), "utf8")
  assert.match(nav, /href: "\/dashboard\/onboarding",[^}]*permissions: \["users.onboard"\]/)
})
