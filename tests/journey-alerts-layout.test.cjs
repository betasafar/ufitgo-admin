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

function renderPage(alerts) {
  const source = fs.readFileSync(path.join(__dirname, "../app/dashboard/journey-alerts/page.tsx"), "utf8")
  const code = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.React } }).outputText
  const states = []
  let index = 0
  const queryKeys = []
  const mocks = {
    react: { ...React, useState(value) {
      const slot = index++
      if (!(slot in states)) states[slot] = value
      return [states[slot], (next) => { states[slot] = typeof next === "function" ? next(states[slot]) : next }]
    } },
    "@tanstack/react-query": {
      useQuery({ queryKey }) {
        queryKeys.push(queryKey)
        return queryKey[0] === "journey-alerts" ? alerts : { data: [], isPending: false, isError: false }
      },
      useQueryClient: () => ({ invalidateQueries: () => Promise.resolve() }),
      useMutation: () => ({}),
    },
    "lucide-react": new Proxy({}, { get: (_target, name) => String(name) }),
    "@/components/auth/permission-gate": { useCan: () => () => true },
    "@/components/ui/app-select": { AppSelect: "app-select" },
    "@/components/ui/button": { Button: "button" },
    "@/components/ui/input": { Input: "input" },
    "@/components/ui/pagination-bar": { PaginationBar: "pagination" },
  }
  const module = { exports: {} }
  new Function("module", "exports", "require", "React", code)(module, module.exports, (name) => mocks[name], React)
  return {
    queryKeys,
    render() { index = 0; return module.exports.default() },
  }
}

test("provides responsive page and filter layout while keeping search and filters functional", () => {
  const h = renderPage({ data: { entries: [], total: 0, totalPages: 0 }, isPending: false, isError: false })
  let tree = h.render()
  assert.equal(tree.type, "main")
  assert.match(tree.props.className, /p-4 sm:p-6 lg:p-8/)
  assert.ok(nodes(tree).some((node) => node.props.className?.includes("xl:grid-cols-")))
  const search = nodes(tree).find((node) => node.type === "input" && node.props.id === "journey-alert-search")
  search.props.onChange({ target: { value: "  Amina  " } })
  tree = h.render()
  nodes(tree).find((node) => node.type === "form").props.onSubmit({ preventDefault() {} })
  tree = h.render()
  nodes(tree).find((node) => node.type === "app-select" && node.props["aria-label"] === "Filter by alert").props.onValueChange("HAJJ_OPENING")
  tree = h.render()
  const status = nodes(tree).find((node) => node.type === "app-select" && node.props["aria-label"] === "Filter by status")
  status.props.onValueChange("active")
  tree = h.render()
  assert.deepEqual(h.queryKeys.filter((key) => key[0] === "journey-alerts").at(-1), ["journey-alerts", 1, "Amina", "active", "HAJJ_OPENING"])
  assert.ok(nodes(tree).filter((node) => node.type === "app-select").every((node) => node.props.showOptionLabel))
})

test("keeps the subscriber error and retry visible", () => {
  let retried = false
  const h = renderPage({ isError: true, isPending: false, error: new Error("Internal server error"), refetch: () => { retried = true } })
  const tree = h.render()
  const alert = nodes(tree).find((node) => node.props.role === "alert")
  assert.ok(alert)
  nodes(alert).find((node) => node.type === "button").props.onClick()
  assert.equal(retried, true)
})
