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
function harness(success) {
  const source = fs.readFileSync(path.join(__dirname, "../components/admin/customer-invitation-form.tsx"), "utf8")
  const code = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.React } }).outputText
  const state = []
  let index = 0
  const calls = []
  const react = { ...React, useState(value) {
    const slot = index++
    if (!(slot in state)) state[slot] = value
    return [state[slot], (next) => { state[slot] = next }]
  } }
  const module = { exports: {} }
  new Function("module", "exports", "require", "fetch", "React", code)(module, module.exports, () => react, async (url, options) => {
    calls.push({ url, body: JSON.parse(options.body) })
    return { ok: success, json: async () => success ? { sent: true } : { message: "Email could not be sent." } }
  }, React)
  return { calls, render() { index = 0; return module.exports.CustomerInvitationForm() } }
}

for (const success of [true, false]) {
  test(`customer invitation ${success ? "success" : "failure"} is displayed`, async () => {
    const h = harness(success)
    let tree = h.render()
    const fields = nodes(tree).filter((node) => node.type === "input")
    for (const [index, value] of ["Ada", "Musa", "ada@example.com", "08012345678"].entries())
      fields[index].props.onChange({ target: { value } })
    fields[4].props.onChange({ target: { checked: true } })
    tree = h.render()
    await nodes(tree).find((node) => node.type === "form").props.onSubmit({ preventDefault() {} })
    assert.deepEqual(h.calls[0], {
      url: "/api/admin/onboarding/assisted/invitations",
      body: { firstName: "Ada", lastName: "Musa", email: "ada@example.com", phone: "08012345678", consentConfirmed: true },
    })
    assert.match(text(h.render()), success ? /Invitation sent/ : /Email could not be sent/)
  })
}

test("customer onboarding page uses invitations, not QR pairing", () => {
  const page = fs.readFileSync(path.join(__dirname, "../app/dashboard/onboarding/page.tsx"), "utf8")
  const settings = fs.readFileSync(path.join(__dirname, "../app/dashboard/settings/page.tsx"), "utf8")
  assert.match(page, /CustomerInvitationForm/)
  assert.match(page, /users\.onboard/)
  assert.doesNotMatch(settings, /enableAssistedOnboarding/)
})
