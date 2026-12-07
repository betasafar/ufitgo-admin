"use client"

import { useEffect, useState } from "react"
import { Download, ExternalLink, File, FileText, Loader2, X } from "lucide-react"

type DocumentKind = "image" | "pdf" | "other"

type FetchState =
  | { status: "idle" }
  | { status: "loading" }
  | { status: "ready"; objectUrl: string; contentType: string | null }
  | { status: "error" }

const IMAGE_EXTENSIONS = new Set(["png", "jpg", "jpeg", "gif", "webp", "bmp", "svg", "heic", "heif"])

function extensionOf(name?: string | null) {
  if (!name) return undefined
  const match = /\.([a-z0-9]+)$/i.exec(name.split("?")[0] || "")
  return match?.[1]?.toLowerCase()
}

function inferKind(filename?: string | null, contentType?: string | null): DocumentKind {
  if (contentType?.startsWith("image/")) return "image"
  if (contentType === "application/pdf") return "pdf"
  const ext = extensionOf(filename)
  if (ext && IMAGE_EXTENSIONS.has(ext)) return "image"
  if (ext === "pdf") return "pdf"
  return "other"
}

function displayTitle(filename?: string | null) {
  if (!filename) return "DOCUMENT"
  const withoutExt = filename.replace(/\.[a-z0-9]+$/i, "")
  const cleaned = withoutExt.replace(/[-_]+/g, " ").trim()
  return (cleaned || filename).toUpperCase()
}

export interface DocumentPreviewProps {
  /**
   * URL to fetch the document bytes from. Can safely point at an authenticated endpoint that
   * responds with `Content-Disposition: attachment` (several of our document download routes
   * do) - this component fetches the bytes itself and renders them from a blob URL, which
   * bypasses that header entirely instead of letting the browser navigate/download.
   */
  src?: string | null
  /** Display name, also used to infer file type when the response's Content-Type is missing. */
  filename?: string | null
  /** Heading shown above the snippet; defaults to `filename`. Pass `null` to omit the header
   * entirely (e.g. when the surrounding card already shows its own label). */
  label?: string | null
  /** Shown instead of the card when `src` is empty/undefined. */
  emptyLabel?: string
  className?: string
}

/**
 * Reusable "document snippet with click-to-expand full view" component, for any page that
 * shows an uploaded document (CAC certificates, licences, IDs, etc.) before a reviewer opens
 * it. Handles PDF, PNG, JPEG/JPG and other file types:
 *  - Images show a real thumbnail in the snippet and the full image in the modal.
 *  - PDFs and other file types show a generic document-card placeholder in the snippet (a true
 *    rendered first-page thumbnail isn't reliably achievable cross-browser without a dedicated
 *    rendering service) and the real file - rendered via the browser's native PDF viewer - in
 *    the modal.
 *  - Any load failure still offers a direct "Download" / "Open in a new tab" fallback.
 */
export function DocumentPreview({ src, filename, label, emptyLabel = "No file uploaded", className = "" }: DocumentPreviewProps) {
  const [state, setState] = useState<FetchState>({ status: "idle" })
  const [open, setOpen] = useState(false)

  useEffect(() => {
    if (!src) {
      setState({ status: "idle" })
      return
    }
    let active = true
    let objectUrl: string | null = null
    setState({ status: "loading" })
    fetch(src, { credentials: "include" })
      .then(async (response) => {
        if (!response.ok) throw new Error(`HTTP ${response.status}`)
        const contentType = response.headers.get("content-type")
        const blob = await response.blob()
        if (!active) return
        objectUrl = URL.createObjectURL(blob)
        setState({ status: "ready", objectUrl, contentType })
      })
      .catch(() => {
        if (active) setState({ status: "error" })
      })
    return () => {
      active = false
      if (objectUrl) URL.revokeObjectURL(objectUrl)
    }
  }, [src])

  useEffect(() => {
    if (!open) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false)
    }
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [open])

  if (!src) {
    return (
      <div className={`rounded-xl border border-dashed border-[#d9dfdc] bg-[#f9fbfa] p-4 text-center text-sm text-[#7b8580] ${className}`}>
        {emptyLabel}
      </div>
    )
  }

  const kind = inferKind(filename, state.status === "ready" ? state.contentType : undefined)
  const heading = label === null ? null : label || filename || "Document"

  return (
    <>
      <div className={`overflow-hidden rounded-xl border border-[#e5ebe8] bg-white ${className}`}>
        {heading !== null && (
          <div className="flex items-center justify-between gap-3 border-b border-[#edf1ef] px-4 py-2.5">
            <span className="truncate text-sm font-bold text-[#17201c]">{heading}</span>
            <button type="button" onClick={() => setOpen(true)} className="shrink-0 text-xs font-bold text-[#0d7d5f] hover:underline">
              Open full size
            </button>
          </div>
        )}
        <button type="button" onClick={() => setOpen(true)} className="block w-full" aria-label={`Preview ${heading || "document"}`}>
          <DocumentSnippet state={state} kind={kind} filename={filename} />
        </button>
      </div>

      {open && (
        <DocumentModal heading={heading || filename || "Document"} downloadHref={src} state={state} kind={kind} onClose={() => setOpen(false)} />
      )}
    </>
  )
}

function DocumentSnippet({ state, kind, filename }: { state: FetchState; kind: DocumentKind; filename?: string | null }) {
  if (state.status === "loading" || state.status === "idle") {
    return (
      <div className="flex h-44 items-center justify-center bg-[#f7f9f8]">
        <Loader2 className="size-5 animate-spin text-[#9aa39e]" />
      </div>
    )
  }
  if (state.status === "error") {
    return (
      <div className="flex h-44 flex-col items-center justify-center gap-2 bg-[#f7f9f8] text-[#9aa39e]">
        <File className="size-6" />
        <span className="text-xs font-semibold">Preview unavailable</span>
      </div>
    )
  }
  if (kind === "image") {
    return (
      <div className="h-44 bg-[#f7f9f8]">
        {/* eslint-disable-next-line @next/next/no-img-element -- blob: URL, next/image can't optimize it */}
        <img src={state.objectUrl} alt={filename || "Document preview"} className="h-full w-full object-cover" />
      </div>
    )
  }
  return <DocumentPlaceholderArt kind={kind} filename={filename} />
}

/**
 * Generic "document card" art for non-image files - a stylised mockup of a document page
 * rather than a real render, since a reliable cross-browser first-page PDF thumbnail isn't
 * feasible without a dedicated rendering service. The real content is rendered in the modal.
 */
function DocumentPlaceholderArt({ kind, filename }: { kind: DocumentKind; filename?: string | null }) {
  const ext = extensionOf(filename)?.toUpperCase()
  return (
    <div className="relative flex h-44 items-center justify-center bg-[#eef0ea] p-5">
      <div className="w-full max-w-[220px] rounded-lg border border-[#e2e6dd] bg-[#f6f3ea] p-4 shadow-sm">
        <p className="truncate text-[11px] font-extrabold tracking-wide text-[#4a5247]">{displayTitle(filename)}</p>
        <div className="mt-3 space-y-1.5">
          <div className="h-1.5 w-full rounded-full bg-[#dedcd0]" />
          <div className="h-1.5 w-[85%] rounded-full bg-[#dedcd0]" />
          <div className="h-1.5 w-[70%] rounded-full bg-[#dedcd0]" />
          <div className="h-1.5 w-[90%] rounded-full bg-[#dedcd0]" />
        </div>
      </div>
      <span className="absolute right-3 top-3 inline-flex items-center gap-1 rounded-full bg-white/90 px-2 py-0.5 text-[10px] font-bold text-[#49615b] shadow-sm">
        {kind === "pdf" ? <FileText className="size-3" /> : <File className="size-3" />}
        {ext || (kind === "pdf" ? "PDF" : "FILE")}
      </span>
    </div>
  )
}

function DocumentModal({
  heading,
  downloadHref,
  state,
  kind,
  onClose,
}: {
  heading: string
  downloadHref: string
  state: FetchState
  kind: DocumentKind
  onClose: () => void
}) {
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={heading}
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#17201c]/60 p-4"
      onClick={onClose}
    >
      <div className="flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl bg-white shadow-xl" onClick={(event) => event.stopPropagation()}>
        <div className="flex items-center justify-between gap-4 border-b border-[#edf1ef] px-5 py-3.5">
          <span className="truncate text-sm font-bold text-[#17201c]">{heading}</span>
          <div className="flex shrink-0 items-center gap-1">
            <a
              href={downloadHref}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-bold text-[#49615b] hover:bg-[#edf3f0] hover:text-[#0d7d5f]"
            >
              <Download className="size-3.5" /> Download
            </a>
            <button type="button" onClick={onClose} aria-label="Close" className="inline-flex size-8 items-center justify-center rounded-full text-[#68716d] hover:bg-[#edf3f0] hover:text-[#17201c]">
              <X className="size-4" />
            </button>
          </div>
        </div>
        <div className="flex min-h-[50vh] flex-1 items-center justify-center overflow-auto bg-[#f2f4f3] p-4">
          <DocumentModalBody state={state} kind={kind} heading={heading} downloadHref={downloadHref} />
        </div>
      </div>
    </div>
  )
}

function DocumentModalBody({ state, kind, heading, downloadHref }: { state: FetchState; kind: DocumentKind; heading: string; downloadHref: string }) {
  if (state.status === "loading" || state.status === "idle") {
    return <Loader2 className="size-8 animate-spin text-[#9aa39e]" />
  }
  if (state.status === "error") {
    return (
      <div className="flex flex-col items-center gap-3 text-center text-[#68716d]">
        <File className="size-10 text-[#9aa39e]" />
        <p className="text-sm font-semibold">This preview could not be loaded.</p>
        <a href={downloadHref} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 rounded-lg bg-[#07845f] px-4 py-2.5 text-sm font-bold text-white hover:bg-[#056b4d]">
          <ExternalLink className="size-4" /> Open in a new tab
        </a>
      </div>
    )
  }
  if (kind === "image") {
    return (
      // eslint-disable-next-line @next/next/no-img-element -- blob: URL, next/image can't optimize it
      <img src={state.objectUrl} alt={heading} className="max-h-[80vh] max-w-full rounded-lg object-contain shadow-sm" />
    )
  }
  if (kind === "pdf") {
    return <iframe title={heading} src={state.objectUrl} className="h-[80vh] w-full rounded-lg bg-white" />
  }
  return (
    <div className="flex flex-col items-center gap-3 text-center text-[#68716d]">
      <File className="size-10 text-[#9aa39e]" />
      <p className="text-sm font-semibold">Preview isn&apos;t available for this file type.</p>
      <a href={downloadHref} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 rounded-lg bg-[#07845f] px-4 py-2.5 text-sm font-bold text-white hover:bg-[#056b4d]">
        <Download className="size-4" /> Download to view
      </a>
    </div>
  )
}
