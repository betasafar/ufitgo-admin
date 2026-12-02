const assert = require("node:assert/strict")
const fs = require("node:fs")
const path = require("node:path")
const { test } = require("node:test")
const ts = require("typescript")
const React = require("react")
const { renderToStaticMarkup } = require("react-dom/server")

function render(poolBacking, loading = false) {
  let slot = 0
  const react = {
    ...React,
    useEffect() {},
    useState(initial) {
      const current = slot++
      const value = current === 0 ? { poolBacking } : current === 6 ? loading : initial
      return [value, () => {}]
    },
  }
  const file = path.join(__dirname, "../app/dashboard/treasury/float/page.tsx")
  const code = ts.transpileModule(fs.readFileSync(file, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX },
  }).outputText
  const module = { exports: {} }
  const customRequire = (id) => {
    if (id === "react") return react
    if (id === "next/link") return { __esModule: true, default: ({ children }) => children }
    if (id === "@/components/treasury/treasury-subnav") return { TreasurySubnav: () => null }
    return require(id)
  }
  new Function("module", "exports", "require", code)(module, module.exports, customRequire)
  return renderToStaticMarkup(module.exports.default())
}

function pool(provider, environment = "live", availableKobo = "10001") {
  return {
    provider, status: environment === "live" ? "observed" : "sandbox_only",
    evidence: { environment, availableKobo, observedAt: "2026-12-02T00:00:00.000Z" },
  }
}
const report = (pools) => ({
  status: "verification_incomplete", withdrawalsEnabled: false, pools,
  blockers: ["Reconcile provider-specific liabilities. Do not combine pools."],
})

test("treasury shows separate cash observations without claiming spendable or reconciled funds", () => {
  const html = render(report([pool("providus"), pool("paystack")]))
  assert.match(html, /Providus merchant wallet/)
  assert.match(html, /Paystack transfer balance/)
  assert.match(html, /₦100\.01/)
  assert.match(html, /verification incomplete/)
  assert.match(html, /Operator withdrawals remain disabled/)
  assert.match(html, /not reconciled/)
  assert.match(html, /2026-12-02T00:00:00.000Z/)
  assert.doesNotMatch(html, /T\+1|Live Paystack Transfer Balance/)
})

test("unknown provider cash is unavailable, not a zero cash snapshot", () => {
  const html = render(report([{ provider: "providus", status: "unavailable", evidence: null }]))
  assert.match(html, /Balance unavailable/)
  assert.doesNotMatch(html, /Reported available cash/)
})

test("sandbox cash and precise integer kobo remain visibly distinct", () => {
  const html = render(report([pool("paystack", "sandbox", "9007199254740993")]))
  assert.match(html, /Sandbox only - not real funds/)
  assert.match(html, /₦90,071,992,547,409\.93/)
})

test("old backend or missing evidence does not imply backing succeeded", () => {
  assert.match(render(undefined), /Provider evidence is unavailable/)
  assert.match(render(undefined, true), /Checking provider cash/)
})
