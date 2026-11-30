"use client"

import { useMemo, useState } from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { Code, Eye, FileText, Loader2, Mail, Pencil, Plus, Search, Send, ShieldAlert, Sparkles, Trash2, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { AppSelect } from "@/components/ui/app-select"
import { PermissionGate } from "@/components/auth/permission-gate"

interface EmailTemplate {
  slug: string
  category?: string
  subject: string
  htmlBody: string
  textBody?: string
  headerTheme?: "default" | "ivory" | "ramadan" | "eid" | "hijrah"
  headerMessage?: string
}

type HeaderTheme = "default" | "ivory" | "ramadan" | "eid" | "hijrah"
type FormState = { slug: string; category: string; subject: string; htmlBody: string; textBody: string; headerTheme: HeaderTheme; headerMessage: string }

const SYSTEM_SLUGS = ["welcome", "forgot_password", "password_reset_success", "kyc_approved", "kyc_rejected", "savings_reminder"]

const EMPTY_FORM: FormState = {
  slug: "",
  category: "feature",
  subject: "",
  htmlBody: '<h2 style="color: #0F4C5C;">Hello {{userName}},</h2>\n<p style="color: #4A5568;">Type your email body here...</p>',
  textBody: "",
  headerTheme: "default",
  headerMessage: "",
}

const HEADER_THEME_OPTIONS: { value: HeaderTheme; label: string }[] = [
  { value: "default", label: "UfitGo Green" },
  { value: "ivory", label: "UfitGo Ivory" },
  { value: "ramadan", label: "Ramadan" },
  { value: "eid", label: "Eid Mubarak" },
  { value: "hijrah", label: "Hijrah New Year" },
]

function defaultHeaderMessage(theme: HeaderTheme) {
  switch (theme) {
    case "ramadan":
      return "Ramadan Kareem"
    case "eid":
      return "Eid Mubarak"
    case "hijrah":
      return "Happy Hijrah New Year"
    default:
      return "Your Platform for Hajj & Umrah Planning"
  }
}

function headerThemeClass(theme: HeaderTheme) {
  switch (theme) {
    case "ramadan":
      return "bg-[#064e3b]"
    case "eid":
      return "bg-[#075b36]"
    case "hijrah":
      return "bg-[#12345b]"
    case "ivory":
      return "bg-[#f8f3e7]"
    default:
      return "bg-[#046a38]"
  }
}

function headerLogoSrc(theme: HeaderTheme) {
  return theme === "ivory"
    ? "/branding/ufitgo-logo-colored.svg"
    : "/branding/ufitgo-logo-light.svg"
}

function isSystemTemplate(tmpl: EmailTemplate) {
  return tmpl.category === "system" || SYSTEM_SLUGS.includes(tmpl.slug)
}

async function apiRequest<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, { ...init, headers: { "Content-Type": "application/json", ...init?.headers } })
  const payload = await response.json().catch(() => null)
  if (!response.ok) throw new Error(payload?.error || payload?.message || "Template request failed.")
  return payload as T
}

export default function NotificationTemplatesPage() {
  const queryClient = useQueryClient()
  const [activeTab, setActiveTab] = useState<"all" | "system" | "feature">("all")
  const [searchTerm, setSearchTerm] = useState("")
  const [isCreateOpen, setIsCreateOpen] = useState(false)
  const [editingSlug, setEditingSlug] = useState<string | null>(null)
  const [previewMode, setPreviewMode] = useState<"preview" | "code">("preview")
  const [form, setForm] = useState<FormState>(EMPTY_FORM)
  const [testEmail, setTestEmail] = useState("")
  const [error, setError] = useState("")
  const [notice, setNotice] = useState("")

  const templatesQuery = useQuery({
    queryKey: ["notification-templates"],
    queryFn: () => apiRequest<EmailTemplate[]>("/api/admin/notifications/templates"),
    retry: false,
    refetchOnWindowFocus: false,
  })
  const templates = templatesQuery.data || []

  function closeModal() {
    setIsCreateOpen(false)
    setEditingSlug(null)
    setError("")
  }

  const saveMutation = useMutation({
    mutationFn: (payload: FormState) => editingSlug
      ? apiRequest(`/api/admin/notifications/templates/${editingSlug}`, { method: "PUT", body: JSON.stringify(payload) })
      : apiRequest("/api/admin/notifications/templates", { method: "POST", body: JSON.stringify(payload) }),
    onSuccess: () => {
      setNotice(editingSlug ? "Template updated successfully." : "Template created successfully.")
      window.setTimeout(() => setNotice(""), 6000)
      closeModal()
      queryClient.invalidateQueries({ queryKey: ["notification-templates"] })
    },
    onError: (requestError) => setError(requestError instanceof Error ? requestError.message : "Failed to save template."),
  })

  const deleteMutation = useMutation({
    mutationFn: (slug: string) => apiRequest(`/api/admin/notifications/templates/${slug}`, { method: "DELETE" }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["notification-templates"] }),
  })

  const testEmailMutation = useMutation({
    mutationFn: () => apiRequest<{ success?: boolean }>(`/api/admin/notifications/templates/${editingSlug}/test`, {
      method: "POST",
      body: JSON.stringify({ to: testEmail.trim() }),
    }),
    onSuccess: () => {
      setNotice(`Test email sent to ${testEmail.trim()}.`)
      window.setTimeout(() => setNotice(""), 6000)
    },
    onError: () => setError("Failed to send test email."),
  })

  function openCreate() {
    setForm(EMPTY_FORM)
    setPreviewMode("preview")
    setIsCreateOpen(true)
  }

  function openEdit(tmpl: EmailTemplate) {
    setForm({
      slug: tmpl.slug,
      category: tmpl.category || "feature",
      subject: tmpl.subject,
      htmlBody: tmpl.htmlBody,
      textBody: tmpl.textBody || "",
      headerTheme: HEADER_THEME_OPTIONS.some((option) => option.value === tmpl.headerTheme) ? tmpl.headerTheme as HeaderTheme : "default",
      headerMessage: tmpl.headerMessage || "",
    })
    setPreviewMode("preview")
    setEditingSlug(tmpl.slug)
  }

  function handleSave(event: React.FormEvent) {
    event.preventDefault()
    setError("")
    if (!form.slug.trim() || !form.subject.trim() || !form.htmlBody.trim()) {
      return setError("Please fill in all required fields (slug, subject, HTML body).")
    }
    saveMutation.mutate(form)
  }

  function handleSendTest() {
    setError("")
    if (!editingSlug) return setError("Save this template before sending a test email.")
    if (!testEmail.trim() || !testEmail.includes("@")) return setError("Please enter a valid recipient email address.")
    testEmailMutation.mutate()
  }

  const filteredTemplates = useMemo(() => templates.filter((t) => {
    const matchesCategory = activeTab === "all" ? true : activeTab === "system" ? isSystemTemplate(t) : !isSystemTemplate(t)
    const term = searchTerm.toLowerCase()
    const matchesSearch = t.slug.toLowerCase().includes(term) || t.subject.toLowerCase().includes(term)
    return matchesCategory && matchesSearch
  }), [templates, activeTab, searchTerm])

  const systemCount = templates.filter(isSystemTemplate).length
  const featureCount = templates.length - systemCount

  return (
    <PermissionGate permissions={["marketing.manage"]} fallback={<p className="p-4 text-sm text-[#a43229] sm:p-6 lg:p-8">You do not have permission to manage email templates.</p>}>
      <main className="min-w-0 p-4 sm:p-6 lg:p-8">
      <div className="mx-auto max-w-[1500px] space-y-6">
        <div className="flex flex-col justify-between gap-5 rounded-2xl bg-gradient-to-r from-[#07845f] to-[#0c6b7e] p-5 text-white shadow-lg sm:p-6 xl:flex-row xl:items-center">
          <div>
            <div className="flex items-center gap-2"><Mail className="size-6 text-[#ffcf4d]" /><h2 className="font-brand text-xl font-bold">Email templates & branding</h2></div>
            <p className="mt-1 max-w-xl text-sm text-white/80">Manage uniform email designs across authentication, automated system updates, and marketing lead nurture campaigns.</p>
          </div>
          <Button onClick={openCreate} className="h-10 self-start bg-[#ffcf4d] px-4 text-[#24423a] hover:bg-[#f5bb2a] xl:self-auto"><Plus className="size-4" /> Create new template</Button>
        </div>

        {error && !(isCreateOpen || editingSlug) && <p role="alert" className="rounded-lg border border-[#f4c7c3] bg-[#fff4f2] px-4 py-3 text-sm text-[#9f261f]">{error}</p>}
        {notice && <p role="status" className="rounded-lg border border-[#cfeee0] bg-[#eaf9f3] px-4 py-3 text-sm text-[#0c6b50]">{notice}</p>}

        <div className="flex flex-col gap-4 rounded-xl border border-[#d9dfdc] bg-white p-5 shadow-sm xl:flex-row xl:items-end xl:justify-between">
          <div className="min-w-0">
            <p className="mb-1.5 text-sm font-medium text-[#36413d]">Category</p>
            <div className="flex flex-wrap gap-2">
            <button type="button" aria-pressed={activeTab === "all"} onClick={() => setActiveTab("all")} className={`rounded-lg px-4 py-2 text-sm font-semibold transition ${activeTab === "all" ? "bg-[#07845f] text-white shadow-sm" : "text-[#68716d] hover:bg-[#f7faf9]"}`}>All templates ({templates.length})</button>
            <button type="button" aria-pressed={activeTab === "system"} onClick={() => setActiveTab("system")} className={`flex items-center gap-1.5 rounded-lg px-4 py-2 text-sm font-semibold transition ${activeTab === "system" ? "bg-[#07845f] text-white shadow-sm" : "text-[#68716d] hover:bg-[#f7faf9]"}`}><ShieldAlert className="size-4 text-[#f1b34d]" /> System default ({systemCount})</button>
            <button type="button" aria-pressed={activeTab === "feature"} onClick={() => setActiveTab("feature")} className={`flex items-center gap-1.5 rounded-lg px-4 py-2 text-sm font-semibold transition ${activeTab === "feature" ? "bg-[#07845f] text-white shadow-sm" : "text-[#68716d] hover:bg-[#f7faf9]"}`}><Sparkles className="size-4 text-[#5aa9e6]" /> Feature & marketing ({featureCount})</button>
            </div>
          </div>
          <div className="w-full xl:max-w-xs">
            <label htmlFor="template-search" className="mb-1.5 block text-sm font-medium text-[#36413d]">Search templates</label>
            <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-[#9aa19e]" />
            <Input id="template-search" type="search" value={searchTerm} onChange={(event) => setSearchTerm(event.target.value)} placeholder="Search by slug or subject..." className="h-11 bg-white pl-9" />
            </div>
          </div>
        </div>

        {templatesQuery.isLoading ? (
          <div className="rounded-xl border border-[#d9dfdc] bg-white py-16 text-center"><Loader2 className="mx-auto mb-3 size-8 animate-spin text-[#07845f]" /><p className="text-sm font-medium text-[#68716d]">Loading email templates...</p></div>
        ) : templatesQuery.isError ? (
          <div role="alert" className="flex flex-wrap items-center gap-3 rounded-xl border border-[#f4c7c3] bg-[#fff4f2] px-5 py-4 text-sm text-[#9f261f]"><p>{templatesQuery.error.message}</p><Button variant="outline" onClick={() => templatesQuery.refetch()} disabled={templatesQuery.isFetching}>Retry</Button></div>
        ) : filteredTemplates.length === 0 ? (
          <div className="rounded-xl border border-[#d9dfdc] bg-white py-16 text-center"><FileText className="mx-auto mb-3 size-12 text-[#d9dfdc]" /><h3 className="text-base font-bold text-[#17201c]">No templates found</h3><p className="mt-1 text-xs text-[#68716d]">Try adjusting your search query or filter tab.</p></div>
        ) : (
          <div className="grid grid-cols-1 gap-6 md:grid-cols-2 xl:grid-cols-3">
            {filteredTemplates.map((tmpl) => {
              const isSystem = isSystemTemplate(tmpl)
              return (
                <div key={tmpl.slug} className="flex min-w-0 flex-col justify-between rounded-2xl border border-[#d9dfdc] bg-white p-5 shadow-sm transition hover:shadow-md">
                  <div>
                    <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                      <span className={`rounded-full px-2.5 py-1 text-xs font-bold uppercase tracking-wider ${isSystem ? "border border-[#f1d9a8] bg-[#fff8e6] text-[#8a6500]" : "border border-[#cfeee0] bg-[#eaf9f3] text-[#0c6b50]"}`}>{isSystem ? "System default" : "Feature / marketing"}</span>
                      <span className="min-w-0 break-all font-mono text-xs font-medium text-[#9aa19e]">{tmpl.slug}</span>
                    </div>
                    <h3 className="mb-2 line-clamp-1 text-base font-bold text-[#17201c]">{tmpl.subject}</h3>
                    <div className="mb-4 rounded-lg border border-[#eef2f0] bg-[#f7faf9] p-3 font-mono text-xs text-[#68716d] line-clamp-3">
                      {tmpl.htmlBody.replace(/<[^>]*>?/gm, "").trim() || "No preview available"}
                    </div>
                  </div>
                  <div className="flex items-center justify-between border-t border-[#eef2f0] pt-3">
                    <button onClick={() => openEdit(tmpl)} className="inline-flex items-center gap-1 rounded-lg bg-[#eaf9f3] px-3 py-1.5 text-xs font-bold text-[#07845f] hover:bg-[#dcf3e9]"><Pencil className="size-3.5" /> Edit & preview</button>
                    {!isSystem && (
                      <button onClick={() => deleteMutation.mutate(tmpl.slug)} className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-[#a43229] hover:bg-[#fff4f2]" title="Delete template"><Trash2 className="size-3.5" /></button>
                    )}
                  </div>
                </div>
              )
            })}
          </div>
        )}

        {(isCreateOpen || editingSlug) && (
          <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-[#17201c]/50 p-4 backdrop-blur-sm">
            <div className="my-auto flex max-h-[calc(100dvh-2rem)] w-full max-w-4xl min-w-0 flex-col rounded-2xl bg-white p-4 shadow-2xl sm:p-6">
              <div className="mb-4 flex flex-wrap items-start justify-between gap-3 border-b border-[#eef2f0] pb-4">
                <div className="min-w-0">
                  <h3 className="break-words text-lg font-bold text-[#17201c]">{editingSlug ? `Edit template: ${editingSlug}` : "Create new email template"}</h3>
                  <p className="text-xs text-[#68716d]">{form.category === "system" ? "System templates handle critical auth and verification flows." : "Feature templates power marketing, reminders, and user engagement."}</p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button type="button" onClick={() => setPreviewMode("code")} className={`flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-bold transition ${previewMode === "code" ? "bg-[#07845f] text-white" : "bg-[#f2f5f3] text-[#68716d]"}`}><Code className="size-3.5" /> HTML code</button>
                  <button type="button" onClick={() => setPreviewMode("preview")} className={`flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-bold transition ${previewMode === "preview" ? "bg-[#07845f] text-white" : "bg-[#f2f5f3] text-[#68716d]"}`}><Eye className="size-3.5" /> Live preview</button>
                  <button onClick={closeModal} aria-label="Close" className="px-2 text-lg font-bold text-[#9aa19e] hover:text-[#68716d]"><X className="size-5" /></button>
                </div>
              </div>

              <form onSubmit={handleSave} className="min-h-0 flex-1 space-y-4 overflow-y-auto pr-1">
                {error && <p role="alert" className="rounded-lg border border-[#f4c7c3] bg-[#fff4f2] px-4 py-3 text-sm text-[#9f261f]">{error}</p>}
                <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                  <label className="block text-xs font-bold text-[#68716d]">Template slug (unique identifier) *
                    <Input disabled={!!editingSlug} value={form.slug} onChange={(event) => setForm((current) => ({ ...current, slug: event.target.value.toLowerCase().replace(/\s+/g, "_") }))} placeholder="e.g. lead_early_savings" className="mt-1 h-10 font-mono text-xs disabled:bg-[#f2f5f3]" required />
                  </label>
                  <label className="block text-xs font-bold text-[#68716d]">Template category *
                    <AppSelect value={form.category} onValueChange={(value) => setForm((current) => ({ ...current, category: value }))} className="mt-1" options={[{ value: "feature", label: "Feature & marketing email" }, { value: "system", label: "System default email" }]} />
                  </label>
                  <label className="block text-xs font-bold text-[#68716d]">Email subject line *
                    <Input value={form.subject} onChange={(event) => setForm((current) => ({ ...current, subject: event.target.value }))} placeholder="e.g. Start your Hajj journey early" className="mt-1 h-10 text-xs" required />
                  </label>
                </div>

                <div className="rounded-xl border border-[#d7e7de] bg-[#f7faf9] p-4">
                  <div className="mb-3">
                    <h4 className="text-sm font-bold text-[#17201c]">Email header</h4>
                    <p className="mt-0.5 text-xs text-[#68716d]">Choose a controlled UfitGo theme and optional campaign greeting. The brand frame and legal footer remain consistent.</p>
                  </div>
                  <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                    <label className="block text-xs font-bold text-[#68716d]">Header theme
                      <AppSelect value={form.headerTheme} onValueChange={(value) => setForm((current) => ({ ...current, headerTheme: HEADER_THEME_OPTIONS.some((option) => option.value === value) ? value as HeaderTheme : "default" }))} className="mt-1" options={HEADER_THEME_OPTIONS} />
                    </label>
                    <label className="block text-xs font-bold text-[#68716d]">Header greeting (optional)
                      <Input value={form.headerMessage} maxLength={160} onChange={(event) => setForm((current) => ({ ...current, headerMessage: event.target.value }))} placeholder={defaultHeaderMessage(form.headerTheme)} className="mt-1 h-10 text-xs" />
                    </label>
                  </div>
                </div>

                <label className="block text-xs font-bold text-[#68716d]">HTML body *
                  {previewMode === "code" ? (
                    <textarea required rows={12} value={form.htmlBody} onChange={(event) => setForm((current) => ({ ...current, htmlBody: event.target.value }))} className="mt-1 w-full rounded-lg border border-[#d3dad7] px-3 py-2 font-mono text-xs outline-none focus:border-[#07845f]" />
                  ) : (
                    <div className="mt-1 max-h-80 overflow-y-auto rounded-lg border border-[#eef2f0] bg-[#f7faf9]">
                      <div className={`px-6 py-5 text-center ${headerThemeClass(form.headerTheme)}`}>
                        <img src={headerLogoSrc(form.headerTheme)} alt="UfitGo" className="mx-auto h-auto w-44 max-w-full" />
                        <p className={`mt-2 text-[10px] font-bold uppercase tracking-[0.16em] ${form.headerTheme === "ivory" ? "text-[#046a38]" : "text-[#fff7d6]"}`}>{form.headerMessage || defaultHeaderMessage(form.headerTheme)}</p>
                      </div>
                      <div className="p-4" dangerouslySetInnerHTML={{ __html: form.htmlBody || "<p style='color:#9aa19e'>No content yet</p>" }} />
                    </div>
                  )}
                </label>

                <label className="block text-xs font-bold text-[#68716d]">Plain text body (optional fallback)
                  <textarea rows={3} value={form.textBody} onChange={(event) => setForm((current) => ({ ...current, textBody: event.target.value }))} className="mt-1 w-full rounded-lg border border-[#d3dad7] px-3 py-2 text-xs outline-none focus:border-[#07845f]" />
                </label>

                <div className="flex flex-col gap-2 rounded-xl border border-[#eef2f0] bg-[#f7faf9] p-4 sm:flex-row sm:items-center">
                  <Input value={testEmail} onChange={(event) => setTestEmail(event.target.value)} placeholder="Send a test to this email address" className="h-10 flex-1 bg-white text-xs" />
                  <Button type="button" variant="outline" onClick={handleSendTest} disabled={testEmailMutation.isPending || !editingSlug} className="h-10 rounded-lg text-xs" title={!editingSlug ? "Save the template before sending a test." : undefined}><Send className="size-3.5" /> {testEmailMutation.isPending ? "Sending..." : "Send saved template"}</Button>
                </div>
                {!editingSlug && <p className="text-xs text-[#68716d]">Save the template first to send a test email with its selected header.</p>}

                <div className="flex flex-wrap justify-end gap-3 border-t border-[#eef2f0] pt-4">
                  <Button type="button" variant="outline" onClick={closeModal} className="h-10 rounded-lg">Cancel</Button>
                  <Button type="submit" disabled={saveMutation.isPending} className="h-10 rounded-lg bg-[#07845f] px-5 text-white hover:bg-[#066c4e]">{saveMutation.isPending ? <Loader2 className="size-4 animate-spin" /> : editingSlug ? "Save changes" : "Create template"}</Button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
      </main>
    </PermissionGate>
  )
}
