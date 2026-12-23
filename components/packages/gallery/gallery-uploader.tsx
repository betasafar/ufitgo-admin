"use client"

import { useCallback, useRef, useState } from "react"
import { CheckCircle2, CloudUpload, Loader2, XCircle } from "lucide-react"
import {
  compressImage, formatBytes, GALLERY_CATEGORIES, MAX_UPLOAD_BYTES, runLimited, STARTER_IMAGES, uploadToGallery,
  type GalleryCategory, type GalleryImage,
} from "@/lib/package-gallery"

type Row = { key: string; name: string; status: "working" | "done" | "duplicate" | "error"; detail: string }

const ACCEPTED = ["image/jpeg", "image/png", "image/webp"]

// Shrinks each file in the browser, then sends them three at a time. Identical files are recognised by the server and reused.
function useGalleryUpload(onUploaded: (images: GalleryImage[], duplicates: number) => void) {
  const [rows, setRows] = useState<Row[]>([])
  const [busy, setBusy] = useState(false)
  const counter = useRef(0)

  const upload = useCallback(async (files: File[], category: GalleryCategory) => {
    if (files.length === 0) return
    const queued = files.map((file) => ({ file, key: `${Date.now()}-${counter.current++}` }))
    setRows((current) => [...queued.map(({ file, key }) => ({ key, name: file.name, status: "working" as const, detail: "Preparing…" })), ...current].slice(0, 40))
    const patch = (key: string, change: Partial<Row>) => setRows((current) => current.map((row) => (row.key === key ? { ...row, ...change } : row)))
    const stored: GalleryImage[] = []
    let duplicates = 0
    setBusy(true)
    try {
      await runLimited(queued, 3, async ({ file, key }) => {
        if (!ACCEPTED.includes(file.type)) { patch(key, { status: "error", detail: "Only JPG, PNG or WebP images." }); return }
        try {
          const small = await compressImage(file)
          if (small.blob.size > MAX_UPLOAD_BYTES) { patch(key, { status: "error", detail: "Still over 8MB after shrinking." }); return }
          patch(key, { detail: "Uploading…" })
          const result = await uploadToGallery(small.blob, small.name, category)
          const saved = `${formatBytes(file.size)} → ${formatBytes(small.blob.size)}`
          if (result.duplicate) { duplicates += 1; patch(key, { status: "duplicate", detail: "Already in the gallery, reused." }) } else patch(key, { status: "done", detail: saved })
          stored.push(result)
        } catch (problem) {
          patch(key, { status: "error", detail: problem instanceof Error ? problem.message : "Upload failed." })
        }
      })
    } finally {
      setBusy(false)
    }
    if (stored.length) onUploaded(stored, duplicates)
  }, [onUploaded])

  return { rows, busy, upload, clear: () => setRows([]) }
}

function CategoryPicker({ value, onChange }: { value: GalleryCategory; onChange: (value: GalleryCategory) => void }) {
  return (
    <label className="flex items-center gap-2 text-sm font-semibold text-[#32443d]">
      File under
      <select value={value} onChange={(event) => onChange(event.target.value as GalleryCategory)} className="h-9 rounded-lg border border-[#d3dad7] bg-[#f8faf9] px-2 text-sm font-medium">
        {GALLERY_CATEGORIES.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
      </select>
    </label>
  )
}

function ResultRows({ rows, onClear }: { rows: Row[]; onClear: () => void }) {
  if (rows.length === 0) return null
  return (
    <div className="space-y-1.5">
      <ul className="space-y-1.5">
        {rows.map((row) => (
          <li key={row.key} className="flex items-center gap-2 rounded-lg border border-[#e3e9e6] bg-white px-3 py-2 text-xs">
            {row.status === "working" && <Loader2 className="size-4 shrink-0 animate-spin text-[#68716d]" />}
            {(row.status === "done" || row.status === "duplicate") && <CheckCircle2 className="size-4 shrink-0 text-[#0d7d5f]" />}
            {row.status === "error" && <XCircle className="size-4 shrink-0 text-[#b2382f]" />}
            <span className="min-w-0 flex-1 truncate font-semibold text-[#17201c]">{row.name}</span>
            <span className={`shrink-0 ${row.status === "error" ? "text-[#a43229]" : "text-[#68716d]"}`}>{row.detail}</span>
          </li>
        ))}
      </ul>
      <button type="button" onClick={onClear} className="text-xs font-bold text-[#68716d] hover:text-[#17201c]">Clear list</button>
    </div>
  )
}

export function GalleryUploader({ defaultCategory = "general", onUploaded }: { defaultCategory?: GalleryCategory; onUploaded: (images: GalleryImage[], duplicates: number) => void }) {
  const [category, setCategory] = useState<GalleryCategory>(defaultCategory)
  const [dragging, setDragging] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  const { rows, busy, upload, clear } = useGalleryUpload(onUploaded)

  const take = (list: FileList | null) => { if (list?.length) void upload(Array.from(list), category) }

  return (
    <div className="space-y-4">
      <CategoryPicker value={category} onChange={setCategory} />
      <div
        onDragOver={(event) => { event.preventDefault(); setDragging(true) }}
        onDragLeave={() => setDragging(false)}
        onDrop={(event) => { event.preventDefault(); setDragging(false); take(event.dataTransfer.files) }}
        className={`flex flex-col items-center gap-2 rounded-2xl border-2 border-dashed px-4 py-10 text-center transition-colors ${dragging ? "border-[#0d7d5f] bg-[#eaf9f3]" : "border-[#cbd5d0] bg-[#f8faf9]"}`}
      >
        <CloudUpload className="size-8 text-[#0d7d5f]" />
        <p className="text-sm font-bold text-[#17201c]">Drop images here</p>
        <p className="max-w-xs text-xs text-[#68716d]">As many as you like. Large photos are shrunk to 1600px before upload, and a picture already in the gallery is never stored twice.</p>
        <button type="button" disabled={busy} onClick={() => input.current?.click()} className="mt-1 rounded-lg bg-[#0d7d5f] px-4 py-2 text-sm font-bold text-white hover:bg-[#0b6b51] disabled:opacity-60">Choose images</button>
        <input ref={input} type="file" multiple accept={ACCEPTED.join(",")} className="hidden" onChange={(event) => { take(event.target.files); event.target.value = "" }} />
      </div>
      <ResultRows rows={rows} onClear={clear} />
    </div>
  )
}

// Ready-made Makkah, Madinah, Hajj and hotel pictures. Adding one copies it into the gallery (shrunk), so it can be reused like any upload.
export function StarterImages({ onUploaded }: { onUploaded: (images: GalleryImage[], duplicates: number) => void }) {
  const { rows, busy, upload, clear } = useGalleryUpload(onUploaded)

  const add = async (items: typeof STARTER_IMAGES) => {
    const files: File[] = []
    const categories = new Map<string, GalleryCategory>()
    for (const item of items) {
      try {
        const response = await fetch(item.src)
        const blob = await response.blob()
        const name = `${item.title}.${blob.type.includes("png") ? "png" : "jpg"}`
        files.push(new File([blob], name, { type: blob.type }))
        categories.set(name, item.category)
      } catch { /* a missing starter file is skipped; the rest still upload */ }
    }
    // Starters have different categories, so each group is uploaded under its own.
    for (const category of new Set(categories.values())) {
      await upload(files.filter((file) => categories.get(file.name) === category), category)
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm text-[#68716d]">Makkah, Madinah and Hajj pictures to start with. Adding one copies it into your gallery, where you can use it on any package. For hotels, upload the operator's own photos so they match the hotel on the package.</p>
        <button type="button" disabled={busy} onClick={() => void add(STARTER_IMAGES)} className="shrink-0 rounded-lg bg-[#0d7d5f] px-3 py-2 text-xs font-bold text-white hover:bg-[#0b6b51] disabled:opacity-60">Add all</button>
      </div>
      <ul className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
        {STARTER_IMAGES.map((item) => (
          <li key={item.src} className="overflow-hidden rounded-xl border border-[#e3e9e6] bg-white">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={item.src} alt={item.title} loading="lazy" decoding="async" className="aspect-[4/3] w-full object-cover" />
            <div className="flex items-center justify-between gap-2 px-2.5 py-2">
              <span className="min-w-0 truncate text-xs font-semibold text-[#17201c]">{item.title}</span>
              <button type="button" disabled={busy} onClick={() => void add([item])} className="shrink-0 rounded-md border border-[#0d7d5f] px-2 py-1 text-[11px] font-bold text-[#0d7d5f] hover:bg-[#f2fbf7] disabled:opacity-60">Add</button>
            </div>
          </li>
        ))}
      </ul>
      <ResultRows rows={rows} onClear={clear} />
    </div>
  )
}
