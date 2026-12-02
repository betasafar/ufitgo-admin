const assert = require("node:assert/strict")
const fs = require("node:fs")
const path = require("node:path")
const { test } = require("node:test")
const ts = require("typescript")
const React = require("react")
const { renderToStaticMarkup } = require("react-dom/server")

function render(poolBacking, loading = false, data = {}, state = {}) {
  let slot = 0
  const react = {
    ...React,
    useEffect() {},
    useState(initial) {
      const current = slot++
      const value = current === 0 ? { poolBacking, ...data } : current === 6 ? loading : (state[current] ?? initial)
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
  assert.match(html, /Withdrawals disabled/)
  assert.match(html, /not reconciled/)
  assert.match(html, /2026-12-02T00:00:00.000Z/)
  assert.doesNotMatch(html, /T\+1|Live Paystack Transfer Balance/)
  assert.doesNotMatch(html, /Safe to Sweep|Unlocked UfitGo revenue|funds sitting in your/)
  assert.match(html, /Not cleared to sweep/)
  assert.match(html, /recorded internally/)
})

test("unknown provider cash is unavailable, not a zero cash snapshot", () => {
  const html = render(report([{ provider: "providus", status: "unavailable", evidence: null,
    diagnostic: { code: "provider_authentication_failed", message: "Provider rejected authentication (HTTP 401)." },
  }]))
  assert.match(html, /Balance unavailable/)
  assert.doesNotMatch(html, /Available ·/)
  assert.match(html, /provider_authentication_failed/)
  assert.match(html, /HTTP 401/)
})

test("sandbox cash and precise integer kobo remain visibly distinct", () => {
  const html = render(report([pool("paystack", "sandbox", "9007199254740993")]))
  assert.match(html, /Sandbox · test funds/)
  assert.match(html, /₦90,071,992,547,409\.93/)
})

test("old backend or missing evidence does not imply backing succeeded", () => {
  assert.match(render(undefined), /Provider evidence is unavailable/)
  assert.match(render(undefined, true), /Checking provider cash/)
})

test("technical details, breakdowns, settings and savings are collapsed by default", () => {
  const html = render(report([{ ...pool("providus", "sandbox"), evidence: {
    ...pool("providus", "sandbox").evidence, bookedKobo: "20000",
  } }]))
  assert.equal((html.match(/<details(?: |>)/g) || []).length, 5)
  assert.doesNotMatch(html, /<details[^>]*\bopen(?:=|\s|>)/)
  assert.match(html, /<summary[^>]*>Balance details &amp; verification<\/summary>/)
  assert.match(html, /Booked: ₦200\.00/)
  assert.match(html, /<summary[^>]*>Settlement &amp; revenue settings<\/summary>/)
  assert.match(html, /<summary[^>]*>Savings records/)
  assert.match(html, /Create Subaccount/)
  assert.doesNotMatch(html, /Bucket A|Bucket B|Custodial Float vs/)
})

test("all three ledger totals stay visible and missing totals are not presented as zero", () => {
  const html = render(report([]), false, {
    customerLiability: { totalCustomerLiability: 5967000 },
    ufitgoRevenue: { totalUfitgoEarnedRevenue: 3368500 },
    operatorEscrow: { totalOperatorPayable: 30316500 },
  })
  assert.match(html, /Owed to customers/)
  assert.match(html, /₦5,967,000\.00/)
  assert.match(html, /₦3,368,500\.00/)
  assert.match(html, /Owed to operators/)
  assert.match(html, /₦30,316,500\.00/)
  assert.match(render(undefined), /class="mt-3 text-2xl[^"]*">—<\/div>/)
})

test("mixed environments remain labelled independently", () => {
  const html = render(report([pool("providus", "sandbox"), pool("paystack", "live")]))
  assert.match(html, /Sandbox · test funds/)
  assert.match(html, /Live · unreconciled/)
  assert.match(html, /Withdrawals disabled/)
})

test("savings records and member/transaction drilldown remain available", () => {
  const data = {
    wefitSaveRecords: { groups: [{
      id: "group-1", title: "Family savings", inviteCode: "INVITE-1", status: "ACTIVE",
      pendingMembersCount: 0, activeMembersCount: 1, adminName: "Test admin",
      contributionFrequency: "MONTHLY", currentAmount: 100, targetAmount: 1000,
      members: [{ id: "member-1", userId: "user-1", name: "Test member", role: "Admin", status: "ACTIVE", netContributed: 100 }],
      transactions: [{ id: "tx-1", memberName: "Test member", reference: "ref-1", type: "CONTRIBUTION", status: "SUCCESS", amount: 100 }],
    }] },
    ufitSaveRecords: [{ id: "goal-1", title: "Personal savings", userName: "Test customer", currentAmount: 50, targetAmount: 500, status: "ACTIVE" }],
  }
  const groups = render(report([]), false, data, { 10: "group-1" })
  assert.match(groups, /Family savings/)
  assert.match(groups, /Test member/)
  assert.match(groups, /ref-1/)
  const personal = render(report([]), false, data, { 9: "ufitsave" })
  assert.match(personal, /Personal savings/)
  assert.match(personal, /Test customer/)
})
