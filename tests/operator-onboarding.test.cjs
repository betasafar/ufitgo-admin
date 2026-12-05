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
const settle = () => new Promise((resolve) => setImmediate(resolve))

function harness(file, name, props = {}, fetcher = async () => ({ ok: true, json: async () => ({}) })) {
  const slots = []
  let index = 0
  let effects = []
  const calls = []
  const redirects = []
  const react = { ...React,
    useState(initial) {
      const slot = index++
      if (!(slot in slots)) slots[slot] = typeof initial === "function" ? initial() : initial
      return [slots[slot], (next) => { slots[slot] = typeof next === "function" ? next(slots[slot]) : next }]
    },
    useRef(initial) { const slot = index++; return slots[slot] ||= { current: initial } },
    useId() { return `test-${index++}` },
    useEffect(effect, deps) {
      const slot = index++
      const previous = slots[slot]
      if (!previous || deps.some((value, i) => value !== previous.deps[i])) {
        previous?.cleanup?.()
        const entry = { deps }
        slots[slot] = entry
        effects.push(() => { entry.cleanup = effect() })
      }
    },
  }
  const modules = new Map()
  function load(relative) {
    if (modules.has(relative)) return modules.get(relative)
    const source = fs.readFileSync(path.join(__dirname, "..", relative), "utf8")
    const code = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.React } }).outputText
    const module = { exports: {} }
    const customRequire = (id) => {
      if (id === "react") return react
      if (id === "next/navigation") return { useRouter: () => ({ push: (url) => redirects.push(url), refresh() {} }) }
      if (id.startsWith("@/components/admin/onboarding-")) return load(id.replace("@/", "") + (id.endsWith("options") ? ".ts" : ".tsx"))
      if (id === "./draft-documents" || id === "./draft-settlement") return {}
      return require(id)
    }
    new Function("module", "exports", "require", "fetch", "React", code)(module, module.exports, customRequire,
      async (url, options) => { calls.push({ url, options }); return fetcher(url, options) }, React)
    modules.set(relative, module.exports)
    return module.exports
  }
  const component = load(file)[name]
  return {
    calls, redirects,
    render() {
      index = 0
      effects = []
      const tree = component(props)
      effects.forEach((effect) => effect())
      return tree
    },
    dispose() { slots.forEach((entry) => entry?.cleanup?.()) },
  }
}
const formFile = "app/dashboard/operators/_components/partner-form.tsx"
const controlsFile = "components/admin/onboarding-controls.tsx"
const reviewFile = "app/dashboard/operators/_components/review-onboarding-evidence.tsx"

test("owner review requires explicit evidence and settlement confirmations and submits the reviewed snapshot", async () => {
  const snapshot = { version: 8, evidenceRevision: "4", draft: { companyName: "Example Ltd", cacNumber: "123" },
    documents: [{ id: "cac-1", type: "cac", uploadedAt: "2026-01-01" }],
    candidate: { id: "bank-1", bankCode: "044", accountNumber: "1234567890", accountName: "EXAMPLE LTD" } }
  const h = harness(reviewFile, "ReviewOnboardingEvidence", { operatorId: "7" }, async (_, options) =>
    options?.method ? { ok: false, status: 409, json: async () => ({ message: "Changed" }) } : { ok: true, json: async () => snapshot })
  h.render(); await settle()
  let tree = h.render()
  assert.match(text(tree), /EXAMPLE LTD/)
  const button = (label) => nodes(tree).find((node) => node.type === "button" && text(node) === label)
  button("Approve application").props.onClick(); await settle()
  assert.equal(h.calls.length, 1)
  tree = h.render()
  nodes(tree).find((node) => node.type === "select").props.onChange({ target: { value: "cac-1" } })
  nodes(tree).find((node) => node.type === "input" && node.props.type !== "checkbox").props.onChange({ target: { value: "Example Ltd" } })
  nodes(tree).find((node) => node.type === "textarea").props.onChange({ target: { value: "Reviewed certificate and bank" } })
  nodes(tree).filter((node) => node.type === "input" && node.props.type === "checkbox")
    .forEach((node) => node.props.onChange({ target: { checked: true } }))
  tree = h.render()
  button("Approve application").props.onClick(); await settle()
  assert.deepEqual(JSON.parse(h.calls[1].options.body), { version: 8, evidenceRevision: "4", cacEvidenceId: "cac-1",
    candidateId: "bank-1", legalBusinessName: "Example Ltd", reason: "Reviewed certificate and bank" })
  tree = h.render()
  assert.match(text(tree), /Changed/)
  assert.equal(button("Approve application").props.disabled, true)
  assert.ok(button("Reload review"))
  h.dispose()
})

test("committed approval with failed email dispatch warns the reviewer and prevents reapproval", async () => {
  const h = harness(reviewFile, "ReviewOnboardingEvidence", { operatorId: "7" }, async (_, options) =>
    options?.method ? { ok: true, json: async () => ({ status: "approved", approvalEmailSent: false }) } : {
      ok: true, json: async () => ({ version: 2, evidenceRevision: "0", draft: {},
        documents: [{ id: "cac-1", type: "cac" }], candidate: { id: "bank-1" } }),
    })
  try {
    h.render(); await settle()
    let tree = h.render()
    nodes(tree).find((node) => node.type === "select").props.onChange({ target: { value: "cac-1" } })
    nodes(tree).find((node) => node.type === "input" && node.props.type !== "checkbox").props.onChange({ target: { value: "Example Ltd" } })
    nodes(tree).find((node) => node.type === "textarea").props.onChange({ target: { value: "Reviewed certificate and bank" } })
    nodes(tree).filter((node) => node.type === "input" && node.props.type === "checkbox")
      .forEach((node) => node.props.onChange({ target: { checked: true } }))
    tree = h.render()
    nodes(tree).find((node) => node.type === "button" && text(node) === "Approve application").props.onClick()
    await settle()
    tree = h.render()
    assert.match(text(tree), /Organisation approved, but the approval email could not be dispatched/)
    assert.equal(nodes(tree).find((node) => node.type === "button" && text(node) === "Approve application").props.disabled, true)
  } finally { h.dispose() }
})

test("owner rejection requires a reason and sends the current application version", async () => {
  const h = harness(reviewFile, "ReviewOnboardingEvidence", { operatorId: "7" }, async (_, options) =>
    options?.method ? { ok: false, status: 400, json: async () => ({ message: "Test response" }) } : {
      ok: true, json: async () => ({ version: 2, evidenceRevision: "0", draft: {}, documents: [], candidate: null }),
    })
  h.render(); await settle()
  let tree = h.render()
  const reject = () => nodes(tree).find((node) => node.type === "button" && text(node) === "Reject application")
  reject().props.onClick(); await settle()
  assert.equal(h.calls.length, 1)
  tree = h.render()
  nodes(tree).find((node) => node.type === "textarea").props.onChange({ target: { value: "Correct details" } })
  tree = h.render()
  reject().props.onClick(); await settle()
  assert.deepEqual(JSON.parse(h.calls[1].options.body), { version: 2, reason: "Correct details" })
  h.dispose()
})

test("successful review refreshes the dossier", async () => {
  let reloads = 0
  const previousWindow = global.window
  global.window = { location: { reload: () => { reloads++ } } }
  const h = harness(reviewFile, "ReviewOnboardingEvidence", { operatorId: "7" }, async (_, options) =>
    options?.method ? { ok: true, json: async () => ({ status: "rejected" }) } : {
      ok: true, json: async () => ({ version: 2, evidenceRevision: "0", draft: {}, documents: [], candidate: null }),
    })
  try {
    h.render(); await settle()
    let tree = h.render()
    nodes(tree).find((node) => node.type === "textarea").props.onChange({ target: { value: "Please correct" } })
    tree = h.render()
    nodes(tree).find((node) => node.type === "button" && text(node) === "Reject application").props.onClick()
    await settle()
    assert.equal(reloads, 1)
  } finally { h.dispose(); global.window = previousWindow }
})

function field(tree, label) {
  const result = nodes(tree).find((node) => node.props.label === label)
  assert.ok(result, `Missing ${label}`)
  return result
}

test("admin draft fields serialize and preserve hidden direct/affiliate values", async () => {
  const h = harness(formFile, "PartnerForm")
  let tree = h.render()
  field(tree, "Business Type *").props.onChange("limited-liability-company")
  field(tree, "Registration Number *").props.onChange({ target: { value: "RC00123" } })
  field(tree, "Year Established").props.onChange({ target: { value: "20a26" } })
  field(tree, "Director First Name *").props.onChange({ target: { value: "Amina" } })
  field(tree, "Director Last Name *").props.onChange({ target: { value: "Musa" } })
  field(tree, "Contact Person Name").props.onChange({ target: { value: "Travel Desk" } })
  field(tree, "How does your business operate? *").props.onChange("direct")
  nodes(tree).find((node) => node.type === "input" && node.props.type === "checkbox").props.onChange({ target: { checked: true } })
  tree = h.render()
  field(tree, "Your NAHCON Licence Number *").props.onChange({ target: { value: "DIRECT-1" } })
  field(tree, "Your Licence Expiry Date *").props.onChange({ target: { value: "2030-01-01" } })
  field(tree, "How does your business operate? *").props.onChange("affiliate")
  tree = h.render()
  field(tree, "Licensed Partner's Company Name *").props.onChange({ target: { value: "Licensed Partner" } })
  field(tree, "Partner's NAHCON Licence Number *").props.onChange({ target: { value: "PARTNER-2" } })
  field(tree, "Partner's Licence Expiry Date *").props.onChange({ target: { value: "2020-12-31" } })
  tree = h.render()
  assert.match(text(tree), /expiry date is in the past/)
  assert.equal(nodes(tree).find((node) => node.type === "form").props.noValidate, true)
  await nodes(tree).find((node) => node.type === "form").props.onSubmit({ preventDefault() {} })
  const { draft } = JSON.parse(h.calls[0].options.body)
  assert.equal(draft.cacNumber, "00123")
  assert.equal(draft.foundedAt, "2026")
  assert.deepEqual(draft.serviceTypes, ["hajj"])
  assert.equal(draft.directorFirstName, "Amina")
  assert.equal(draft.contactPersonName, "Travel Desk")
  assert.equal(draft.nahconLicense, "DIRECT-1")
  assert.equal(draft.nahconLicenceExpiry, "2030-01-01")
  assert.equal(draft.principalLicence, "PARTNER-2")
  assert.equal(draft.principalLicenceExpiry, "2020-12-31")
  assert.equal(draft.licenceRelationship, "affiliate")
  assert.equal("directorNin" in draft, false)
  assert.deepEqual(h.redirects, ["/dashboard/operators/drafts"])
})

test("legacy admin drafts restore without guessing names or dropping data", async () => {
  const saved = { country: "Nigeria", directorName: "Legacy Full Name", description: "Retained description",
    cacNumber: "RC123", nahconLicense: "Old licence", phone: "080", guideExpertise: "Custom expertise" }
  const h = harness(formFile, "PartnerForm", { draftId: "draft-1" }, async (_, options) => ({
    ok: true, json: async () => options?.method ? {} : { version: 7, draft: saved },
  }))
  h.render(); await settle()
  const tree = h.render()
  assert.equal(field(tree, "Director First Name *").props.value, "")
  assert.match(text(tree), /Legacy Full Name/)
  await nodes(tree).find((node) => node.type === "form").props.onSubmit({ preventDefault() {} })
  const payload = JSON.parse(h.calls[1].options.body)
  assert.equal(payload.version, 7)
  for (const [key, value] of Object.entries(saved)) assert.equal(payload.draft[key], value)
  assert.deepEqual(payload.draft.serviceTypes, [])
})

test("existing partner editing retains its payload contract and FX controls", async () => {
  const h = harness(formFile, "PartnerForm", { operatorId: "42" }, async (_, options) => ({
    ok: true, json: async () => options?.method ? {} : { data: { partnerType: "exchange-agent", companyName: "FX",
      email: "fx@example.com", phone: "08012345678", businessOwner: { firstName: "Ada", lastName: "Musa" },
      supported_currencies: ["USD", "SAR"], cbn_license_verified: false } },
  }))
  h.render(); await settle()
  const tree = h.render()
  field(tree, "Location tier")
  field(tree, "Departure airport proximity")
  await nodes(tree).find((node) => node.type === "form").props.onSubmit({ preventDefault() {} })
  const payload = JSON.parse(h.calls[1].options.body)
  assert.equal(h.calls[1].options.method, "PUT")
  assert.equal(payload.directorName, "Ada Musa")
  assert.deepEqual(payload.supported_currencies, ["USD", "SAR"])
  assert.equal(payload.cbn_license_verified, false)
  for (const key of ["serviceTypes", "businessType", "directorFirstName", "principalLicence", "nahconLicenceExpiry"]) assert.equal(key in payload, false)
})

test("country changes reset region, and guide expertise remains a draft string", async () => {
  const h = harness(formFile, "PartnerForm")
  let tree = h.render()
  field(tree, "State / Region").props.onChange("Lagos")
  field(tree, "Country of Operation *").props.onChange("Saudi Arabia")
  field(tree, "Partner type *").props.onChange("tour-guide")
  tree = h.render()
  assert.equal(field(tree, "State / Region").props.value, "")
  assert.ok(field(tree, "State / Region").props.options.some((option) => option.value === "Makkah"))
  assert.equal(nodes(tree).some((node) => node.props.label === "Director First Name *"), false)
  nodes(tree).find((node) => node.type === "button" && text(node) === "Mutawwif (Religious Guide)").props.onClick()
  tree = h.render()
  await nodes(tree).find((node) => node.type === "form").props.onSubmit({ preventDefault() {} })
  assert.equal(JSON.parse(h.calls[0].options.body).draft.guideExpertise, "Mutawwif (Religious Guide)")
})

test("searchable controls filter, select by keyboard and retain stored labels on focus", () => {
  const chosen = []
  const h = harness(controlsFile, "SearchableSelect", { label: "Bank", value: "044",
    options: [{ value: "044", label: "Access Bank" }, { value: "058", label: "GTBank" }], onChange: (value) => chosen.push(value) })
  let tree = h.render()
  nodes(tree).find((node) => node.type === "input").props.onFocus()
  tree = h.render()
  assert.equal(nodes(tree).find((node) => node.type === "input").props.value, "Access Bank")
  nodes(tree).find((node) => node.type === "input").props.onChange({ target: { value: "gtb" } })
  tree = h.render()
  assert.equal(nodes(tree).filter((node) => node.props.role === "option").length, 1)
  nodes(tree).find((node) => node.type === "input").props.onKeyDown({ key: "Enter", preventDefault() {} })
  assert.deepEqual(chosen, ["058"])
})

test("phone controls enforce Nigerian, Saudi and international limits without truncation", () => {
  for (const [country, accepted, oversized] of [
    ["Nigeria", "08012345678", "080123456789"], ["Nigeria", "+2348012345678", "+23480123456789"],
    ["Saudi Arabia", "0501234567", "05012345678"], ["Saudi Arabia", "+966501234567", "+9665012345678"],
    ["Other", "+441234567890123", "+4412345678901234"],
  ]) {
    const values = []
    const h = harness(controlsFile, "OnboardingPhone", { label: "Phone", country, value: "", onChange: (value) => values.push(value) })
    let tree = h.render()
    field(tree, "Phone").props.onChange({ target: { value: accepted } })
    field(tree, "Phone").props.onChange({ target: { value: oversized } })
    tree = h.render()
    assert.deepEqual(values, [accepted])
    assert.match(text(tree), /no more than/)
  }
})

test("custom picker keeps selected files when replacement is cancelled", () => {
  const selected = []
  const file = { name: "certificate.pdf" }
  const h = harness(controlsFile, "FilePicker", { file, onChange: (value) => selected.push(value), disabled: true })
  const tree = h.render()
  const input = nodes(tree).find((node) => node.type === "input")
  assert.equal(input.props.disabled, true)
  assert.equal(input.props.className, "sr-only")
  assert.match(text(tree), /certificate.pdf/)
  assert.match(text(tree), /Change file/)
  input.props.onChange({ target: { files: [] } })
  assert.deepEqual(selected, [])
})

test("document panel explains optional affiliate evidence and blocks empty uploads", () => {
  const h = harness("app/dashboard/operators/_components/draft-documents.tsx", "DraftDocuments",
    { draftId: "draft-1", licenceRelationship: "affiliate", principalName: "Licensed Partner" },
    async () => ({ ok: true, json: async () => [] }))
  const tree = h.render()
  assert.match(text(tree), /does not need to obtain the principal's certificate/)
  assert.match(text(tree), /Licensed Partner/)
  assert.equal(nodes(tree).find((node) => node.type === "button" && text(node) === "Upload document").props.disabled, true)
  h.dispose()
})

test("document upload freezes controls, retains failed selection and resets only after success", async () => {
  let finish
  const h = harness("app/dashboard/operators/_components/draft-documents.tsx", "DraftDocuments",
    { draftId: "draft-1" }, async (_, options) => options?.method === "POST" ?
      new Promise((resolve) => { finish = resolve }) : { ok: true, json: async () => [] })
  h.render(); await settle()
  let tree = h.render()
  const picker = () => nodes(tree).find((node) => node.props.onChange && "file" in node.props)
  const file = new File(["%PDF-test"], "certificate.pdf", { type: "application/pdf" })
  picker().props.onChange(file)
  tree = h.render()
  const originalKey = picker().key
  nodes(tree).find((node) => node.type === "button" && text(node) === "Upload document").props.onClick()
  tree = h.render()
  assert.equal(picker().props.disabled, true)
  assert.equal(field(tree, "Document type").props.disabled, true)
  finish({ ok: false, json: async () => ({ message: "Upload rejected" }) })
  await settle(); tree = h.render()
  assert.equal(picker().props.file, file)
  assert.equal(picker().key, originalKey)
  assert.match(text(tree), /Upload rejected/)
  nodes(tree).find((node) => node.type === "button" && text(node) === "Upload document").props.onClick()
  finish({ ok: true, json: async () => ({ id: "doc-1", type: "cac", uploadedAt: "2026-01-01" }) })
  await settle(); tree = h.render()
  assert.equal(picker().props.file, null)
  assert.notEqual(picker().key, originalKey)
  assert.match(text(tree), /Business registration \(CAC \/ CR\)/)
  assert.equal(nodes(tree).find((node) => node.type === "a").props.href, "/api/admin/operator-onboarding-drafts/draft-1/documents/doc-1/download")
  h.dispose()
})

test("address lookup keeps state separate from the query and exposes manual entry on failure", async () => {
  const h = harness(controlsFile, "OnboardingAddress", { country: "Nigeria", region: "Lagos", value: "12 Allen Avenue", onChange() {} },
    async () => ({ ok: false, json: async () => ({ message: "Unavailable" }) }))
  let tree = h.render()
  field(tree, "Office Address *").props.onFocus()
  h.render()
  await new Promise((resolve) => setTimeout(resolve, 550))
  tree = h.render()
  const url = new URL(h.calls[0].url, "http://localhost")
  assert.equal(url.searchParams.get("input"), "12 Allen Avenue")
  assert.equal(url.searchParams.get("region"), "Lagos")
  assert.equal(url.searchParams.get("country"), "ng")
  assert.match(text(tree), /enter the address manually/)
  h.dispose()
})
