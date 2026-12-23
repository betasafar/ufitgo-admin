"use client"

import { useCallback, useMemo, useRef, useState } from "react"
import { Loader2, Star, Trash2, X } from "lucide-react"
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { GalleryBrowser } from "@/components/packages/gallery/gallery-browser"
import { GalleryUploader, StarterImages } from "@/components/packages/gallery/gallery-uploader"
import {
  attachImages, deleteGalleryImage, GALLERY_CATEGORIES, makeCover, MAX_IMAGES_PER_PACKAGE, setPackageImages, summariseAttach,
  thumbUrl, updateGalleryImage, type GalleryCategory, type GalleryImage,
} from "@/lib/package-gallery"

export type GalleryTarget = { id: number; title: string; images: string[] }

type Tab = "gallery" | "upload" | "starter"

// A drawer on the right for the shared image gallery. With no packages it is just the library (upload, tidy, delete);
// with packages it also lets you pick images and add them to those packages.
export function PackageGallerySheet({ open, onOpenChange, targets, onChanged }: {
  open: boolean
  onOpenChange: (open: boolean) => void
  targets: GalleryTarget[]
  onChanged: (message?: string) => void
}) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="w-full gap-0 p-0 data-[side=right]:w-full data-[side=right]:sm:max-w-2xl">
        {open && <GalleryPanel targets={targets} onChanged={onChanged} />}
      </SheetContent>
    </Sheet>
  )
}

function GalleryPanel({ targets, onChanged }: { targets: GalleryTarget[]; onChanged: (message?: string) => void }) {
  const single = targets.length === 1 ? targets[0] : null
  const attachMode = targets.length > 0
  const [tab, setTab] = useState<Tab>("gallery")
  const [selected, setSelected] = useState<number[]>([])
  const [current, setCurrent] = useState<string[]>(single?.images ?? [])
  const [coverFirst, setCoverFirst] = useState(false)
  const [refreshKey, setRefreshKey] = useState(0)
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState<{ tone: "ok" | "error"; text: string } | null>(null)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const known = useRef(new Map<number, GalleryImage>())

  const remember = useCallback((images: GalleryImage[]) => { for (const image of images) known.current.set(image.id, image) }, [])
  const maxSelect = attachMode ? MAX_IMAGES_PER_PACKAGE : 36
  const toggle = (image: GalleryImage) => {
    remember([image])
    setConfirmDelete(false)
    setSelected((list) => (list.includes(image.id) ? list.filter((id) => id !== image.id) : [...list, image.id]))
  }

  const subject = single ? `“${single.title || `Package #${single.id}`}”` : `${targets.length} packages`
  const fail = (problem: unknown) => setNotice({ tone: "error", text: problem instanceof Error ? problem.message : "Something went wrong." })
  const finish = (text: string) => { setNotice({ tone: "ok", text }); setSelected([]); setConfirmDelete(false); setRefreshKey((key) => key + 1); onChanged(text) }

  async function addToPackages() {
    setBusy(true); setNotice(null)
    try {
      const result = await attachImages(targets.map((target) => target.id), selected, coverFirst)
      if (single) setCurrent(result.results.find((row) => row.id === single.id)?.images ?? current)
      finish(summariseAttach(result))
    } catch (problem) { fail(problem) } finally { setBusy(false) }
  }

  async function saveCurrent(next: string[]) {
    if (!single) return
    const before = current
    setCurrent(next)
    setNotice(null)
    try {
      await setPackageImages(single.id, next)
      onChanged()
      setRefreshKey((key) => key + 1)
    } catch (problem) { setCurrent(before); fail(problem) }
  }

  async function changeCategory(category: GalleryCategory) {
    setBusy(true); setNotice(null)
    try {
      for (const id of selected) await updateGalleryImage(id, { category })
      finish(`${selected.length} image${selected.length === 1 ? "" : "s"} moved to ${GALLERY_CATEGORIES.find((item) => item.value === category)?.label}.`)
    } catch (problem) { fail(problem) } finally { setBusy(false) }
  }

  async function deleteSelected() {
    setBusy(true); setNotice(null)
    const problems: string[] = []
    let removed = 0
    for (const id of selected) {
      try { await deleteGalleryImage(id); removed += 1 } catch (problem) { problems.push(problem instanceof Error ? problem.message : "Unable to delete.") }
    }
    setBusy(false)
    if (removed > 0) finish(`${removed} image${removed === 1 ? "" : "s"} deleted.${problems.length ? ` ${problems.length} could not be deleted: ${problems[0]}` : ""}`)
    else { setConfirmDelete(false); setNotice({ tone: "error", text: problems[0] ?? "Nothing was deleted." }) }
  }

  const onUploaded = useCallback((images: GalleryImage[], duplicates: number) => {
    remember(images)
    setRefreshKey((key) => key + 1)
    // Fresh uploads are pre-selected so they can go straight onto the package.
    if (attachMode) setSelected((list) => [...list, ...images.map((image) => image.id).filter((id) => !list.includes(id))].slice(0, MAX_IMAGES_PER_PACKAGE))
    setNotice({ tone: "ok", text: `${images.length - duplicates} new image${images.length - duplicates === 1 ? "" : "s"} added${duplicates ? `, ${duplicates} already in the gallery` : ""}.${attachMode ? " They are selected in the Gallery tab." : ""}` })
  }, [attachMode, remember])

  const selectedImages = useMemo(() => selected.map((id) => known.current.get(id)).filter((image): image is GalleryImage => Boolean(image)), [selected])
  const inUse = selectedImages.filter((image) => image.usedBy > 0).length
  const tabButton = (value: Tab, label: string) => (
    <button type="button" role="tab" aria-selected={tab === value} onClick={() => setTab(value)} className={`rounded-lg px-3.5 py-1.5 text-sm font-bold transition-colors ${tab === value ? "bg-[#0d7d5f] text-white" : "text-[#52605a] hover:bg-[#edf3f0]"}`}>{label}</button>
  )

  return (
    <div className="flex h-full min-h-0 flex-col">
      <SheetHeader className="gap-1 border-b border-[#e3e9e6] px-5 pb-3 pt-5">
        <SheetTitle className="font-brand text-xl font-bold text-[#17201c]">{single ? "Package images" : attachMode ? `Add images to ${subject}` : "Image gallery"}</SheetTitle>
        <SheetDescription className="text-[#68716d]">
          {single ? `${subject}. The first image is the cover travellers see.` : attachMode ? "Pick images from the gallery, or upload new ones. The first image on each package is its cover." : "Upload once, then reuse the same pictures on any package."}
        </SheetDescription>
        <div role="tablist" className="mt-2 flex gap-1">{tabButton("gallery", "Gallery")}{tabButton("upload", "Upload")}{tabButton("starter", "Suggested")}</div>
      </SheetHeader>

      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-5 py-4">
        {single && (
          <section aria-label="Images on this package" className="rounded-xl border border-[#e3e9e6] bg-[#f8faf9] p-3">
            <p className="mb-2 text-xs font-bold uppercase tracking-[0.08em] text-[#68716d]">On this package ({current.length}/{MAX_IMAGES_PER_PACKAGE})</p>
            {current.length === 0 ? (
              <p className="text-sm text-[#68716d]">No images yet. Pick some below.</p>
            ) : (
              <ul className="flex gap-2 overflow-x-auto pb-1">
                {current.map((url, index) => (
                  <li key={url} className="group relative w-24 shrink-0 overflow-hidden rounded-lg border border-[#d9dfdc] bg-white">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={thumbUrl(url, 200)} alt={index === 0 ? "Cover image" : `Image ${index + 1}`} loading="lazy" className="aspect-[4/3] w-full object-cover" />
                    {index === 0 && <span className="absolute left-1 top-1 rounded bg-[#0d7d5f] px-1.5 py-0.5 text-[9px] font-bold uppercase text-white">Cover</span>}
                    <div className="flex items-center justify-between px-1 py-0.5">
                      <button type="button" disabled={index === 0} onClick={() => void saveCurrent(makeCover(current, url))} title="Make cover" aria-label="Make cover" className="rounded p-1 text-[#8a5b00] hover:bg-[#fff4d6] disabled:opacity-30"><Star className="size-3.5" /></button>
                      <button type="button" onClick={() => void saveCurrent(current.filter((item) => item !== url))} title="Remove from this package" aria-label="Remove from this package" className="rounded p-1 text-[#a43229] hover:bg-[#fdecea]"><X className="size-3.5" /></button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}

        {notice && <p role={notice.tone === "error" ? "alert" : "status"} className={`rounded-lg px-3 py-2 text-sm ${notice.tone === "ok" ? "bg-[#eaf9f3] text-[#0c6b50]" : "bg-[#fdecea] text-[#a43229]"}`}>{notice.text}</p>}

        {/* Kept mounted so filters and the scroll position survive a visit to the other tabs. */}
        <div hidden={tab !== "gallery"}><GalleryBrowser selected={selected} onToggle={toggle} onLoaded={remember} refreshKey={refreshKey} maxSelect={maxSelect} /></div>
        {tab === "upload" && <GalleryUploader onUploaded={onUploaded} />}
        {tab === "starter" && <StarterImages onUploaded={onUploaded} />}
      </div>

      {selected.length > 0 && (
        <footer className="space-y-2 border-t border-[#e3e9e6] bg-white px-5 py-3">
          {confirmDelete ? (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm text-[#a43229]">Delete {selected.length} image{selected.length === 1 ? "" : "s"} for good?{inUse > 0 ? ` ${inUse} ${inUse === 1 ? "is" : "are"} on packages and will be kept.` : ""}</p>
              <div className="flex gap-2">
                <button type="button" disabled={busy} onClick={() => setConfirmDelete(false)} className="rounded-lg border border-[#cbd5d0] px-3 py-1.5 text-sm font-bold text-[#32443d]">Cancel</button>
                <button type="button" disabled={busy} onClick={() => void deleteSelected()} className="inline-flex items-center gap-1.5 rounded-lg bg-[#b2382f] px-3 py-1.5 text-sm font-bold text-white disabled:opacity-60">{busy && <Loader2 className="size-3.5 animate-spin" />}Delete</button>
              </div>
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm font-bold text-[#17201c]">{selected.length} selected <button type="button" onClick={() => setSelected([])} className="ml-1 text-xs font-semibold text-[#68716d] underline">Clear</button></p>
                <div className="flex flex-wrap items-center gap-2">
                  <label className="sr-only" htmlFor="gallery-move">Move to category</label>
                  <select id="gallery-move" disabled={busy} value="" onChange={(event) => event.target.value && void changeCategory(event.target.value as GalleryCategory)} className="h-9 rounded-lg border border-[#d3dad7] bg-[#f8faf9] px-2 text-xs font-semibold">
                    <option value="">Move to…</option>
                    {GALLERY_CATEGORIES.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
                  </select>
                  <button type="button" disabled={busy} onClick={() => setConfirmDelete(true)} className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#e6c4c0] px-3 text-xs font-bold text-[#a43229] hover:bg-[#fdecea]"><Trash2 className="size-3.5" /> Delete</button>
                </div>
              </div>
              {attachMode && (
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="flex items-center gap-2 text-sm text-[#32443d]">
                    <input type="checkbox" checked={coverFirst} onChange={(event) => setCoverFirst(event.target.checked)} className="size-4 accent-[#0d7d5f]" />
                    Make {selected.length === 1 ? "it" : "the first"} the cover
                  </label>
                  <button type="button" disabled={busy} onClick={() => void addToPackages()} className="inline-flex h-10 items-center gap-2 rounded-lg bg-[#0d7d5f] px-4 text-sm font-bold text-white hover:bg-[#0b6b51] disabled:opacity-60">
                    {busy && <Loader2 className="size-4 animate-spin" />}Add to {subject}
                  </button>
                </div>
              )}
            </>
          )}
        </footer>
      )}
    </div>
  )
}
