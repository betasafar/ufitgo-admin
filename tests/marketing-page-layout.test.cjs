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
  return React.Children.toArray(node.props.children).map(text).join(" ")
}

function harness(page, result) {
  const source = fs.readFileSync(path.join(__dirname, `../app/dashboard/${page}/page.tsx`), "utf8")
  const code = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.React } }).outputText
  const states = []
  const queryKeys = []
  let index = 0
  const mocks = {
    react: {
      ...React,
      useMemo: (fn) => fn(),
      useState(value) {
        const slot = index++
        if (!(slot in states)) states[slot] = value
        return [states[slot], (next) => { states[slot] = typeof next === "function" ? next(states[slot]) : next }]
      },
    },
    "@tanstack/react-query": {
      useQuery({ queryKey }) { queryKeys.push(queryKey); return result },
      useQueryClient: () => ({ invalidateQueries: () => Promise.resolve() }),
      useMutation: () => ({ mutate() {} }),
    },
    "lucide-react": new Proxy({}, { get: (_target, name) => String(name) }),
    "@/components/auth/permission-gate": { useCan: () => () => true, PermissionGate: "permission-gate" },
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

test("app waitlist search and status retain their behavior with responsive controls", () => {
  const h = harness("app-waitlist", { data: { entries: [], total: 0, totalPages: 0 }, isPending: false, isError: false })
  let tree = h.render()
  assert.equal(tree.type, "main")
  assert.match(tree.props.className, /p-4 sm:p-6 lg:p-8/)
  nodes(tree).find((node) => node.props.id === "app-waitlist-search").props.onChange({ target: { value: "  user@example.com " } })
  tree = h.render()
  nodes(tree).find((node) => node.type === "form").props.onSubmit({ preventDefault() {} })
  tree = h.render()
  const filter = nodes(tree).find((node) => node.type === "app-select")
  assert.equal(filter.props["aria-label"], "Filter by status")
  assert.equal(filter.props.showOptionLabel, true)
  filter.props.onValueChange("active")
  h.render()
  assert.deepEqual(h.queryKeys.at(-1), ["app-launch-waitlist", 1, "user@example.com", "active"])
})

test("email templates filters and editor remain usable with responsive layout", () => {
  const h = harness("notification-templates", {
    data: [
      { slug: "welcome", subject: "Welcome", htmlBody: "<p>Hello</p>" },
      { slug: "feature_news", subject: "News", htmlBody: "<p>News</p>" },
    ],
    isLoading: false, isError: false,
  })
  let tree = h.render()
  const main = nodes(tree).find((node) => node.type === "main")
  assert.match(main.props.className, /p-4 sm:p-6 lg:p-8/)
  nodes(tree).find((node) => node.type === "button" && text(node).includes("System default (")).props.onClick()
  tree = h.render()
  assert.ok(text(tree).includes("Welcome"))
  assert.ok(!text(tree).includes("feature_news"))
  nodes(tree).find((node) => node.props.id === "template-search").props.onChange({ target: { value: "missing" } })
  tree = h.render()
  assert.ok(text(tree).includes("No templates found"))
  nodes(tree).find((node) => node.type === "button" && text(node).includes("Create new template")).props.onClick()
  tree = h.render()
  assert.ok(nodes(tree).some((node) => node.type === "form"))
  assert.ok(nodes(tree).some((node) => node.props.className?.includes("max-h-[calc(100dvh-2rem)]")))
  nodes(tree).find((node) => node.type === "button" && node.props["aria-label"] === "Close").props.onClick()
  assert.ok(!nodes(h.render()).some((node) => node.type === "form"))
})

test("template loading errors offer retry instead of an empty state", () => {
  let retried = false
  const h = harness("notification-templates", { isLoading: false, isError: true, error: new Error("Cannot load templates"), refetch: () => { retried = true } })
  const tree = h.render()
  const alert = nodes(tree).find((node) => node.props.role === "alert")
  assert.match(text(alert), /Cannot load templates/)
  assert.ok(!text(tree).includes("No templates found"))
  nodes(alert).find((node) => node.type === "button").props.onClick()
  assert.equal(retried, true)
})
