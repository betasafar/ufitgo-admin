"use client"

import { useCallback, useEffect, useState } from "react"
import { Check, Loader2, Search } from "lucide-react"
import { fetchGallery, formatBytes, GALLERY_CATEGORIES, thumbUrl, type GalleryImage, type GalleryMeta } from "@/lib/package-gallery"

// The grid of everything in the gallery, with filters. Selection is owned by the parent, in the order images were picked.
export function GalleryBrowser({ selected, onToggle, onLoaded, refreshKey, maxSelect }: {
  selected: number[]
  onToggle: (image: GalleryImage) => void
  onLoaded: (images: GalleryImage[]) => void
  refreshKey: number
  maxSelect: number
}) {
  const [category, setCategory] = useState("")
  const [search, setSearch] = useState("")
  const [query, setQuery] = useState("")
  const [unused, setUnused] = useState(false)
  const [page, setPage] = useState(1)
  const [items, setItems] = useState<GalleryImage[]>([])
  const [meta, setMeta] = useState<GalleryMeta | null>(null)
  const [totalPages, setTotalPages] = useState(1)
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")

  useEffect(() => {
    const timer = setTimeout(() => setQuery(search.trim()), 300)
    return () => clearTimeout(timer)
  }, [search])

  const load = useCallback(async (pageToLoad: number, replace: boolean) => {
    setLoading(true)
    setError("")
    try {
      const result = await fetchGallery({ category, q: query, unused, page: pageToLoad })
      setItems((current) => (replace ? result.items : [...current, ...result.items.filter((item) => !current.some((c) => c.id === item.id))]))
      setMeta(result.meta)
      setTotalPages(result.totalPages)
      setTotal(result.total)
      setPage(result.page)
      onLoaded(result.items)
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : "Unable to load the gallery.")
    } finally {
      setLoading(false)
    }
  }, [category, query, unused, onLoaded])

  useEffect(() => { void load(1, true) }, [load, refreshKey])

  const chip = (active: boolean) => `rounded-full border px-3 py-1 text-xs font-bold transition-colors ${active ? "border-[#0d7d5f] bg-[#0d7d5f] text-white" : "border-[#d3dad7] bg-white text-[#52605a] hover:bg-[#edf3f0]"}`
  const everything = meta ? Object.values(meta.categories).reduce((sum, count) => sum + count, 0) : 0

  return (
    <div className="space-y-3">
      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-[#8a948f]" />
        <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search by title" aria-label="Search images" className="h-10 w-full rounded-lg border border-[#d3dad7] bg-[#f8faf9] pl-9 pr-3 text-sm outline-none focus:border-[#0d7d5f]" />
      </div>
      <div className="flex flex-wrap gap-1.5">
        <button type="button" className={chip(category === "")} onClick={() => setCategory("")}>All{meta ? ` (${everything})` : ""}</button>
        {GALLERY_CATEGORIES.map((item) => (
          <button key={item.value} type="button" className={chip(category === item.value)} onClick={() => setCategory(category === item.value ? "" : item.value)}>
            {item.label}{meta ? ` (${meta.categories[item.value] ?? 0})` : ""}
          </button>
        ))}
      </div>
      {meta && (
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#68716d]">
          <span>{formatBytes(meta.totalBytes)} stored{meta.unused > 0 ? ` · ${meta.unused} unused (${formatBytes(meta.unusedBytes)})` : ""}</span>
          {meta.unused > 0 && (
            <button type="button" onClick={() => setUnused((value) => !value)} className={chip(unused)}>{unused ? "Showing unused only" : "Show unused only"}</button>
          )}
        </div>
      )}

      {error && <p role="alert" className="rounded-lg bg-[#fdecea] px-3 py-2 text-sm text-[#a43229]">{error}</p>}

      {items.length === 0 && !loading && !error && (
        <div className="rounded-xl border border-dashed border-[#cbd5d0] px-4 py-10 text-center text-sm text-[#68716d]">
          {total === 0 && !category && !query && !unused ? "The gallery is empty. Upload images, or pick from the starter images." : "No images match these filters."}
        </div>
      )}

      <ul className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
        {items.map((image) => {
          const position = selected.indexOf(image.id)
          const isSelected = position !== -1
          const blocked = !isSelected && selected.length >= maxSelect
          return (
            <li key={image.id}>
              <button
                type="button"
                disabled={blocked}
                onClick={() => onToggle(image)}
                aria-pressed={isSelected}
                aria-label={`${isSelected ? "Deselect" : "Select"} ${image.title || "image"}`}
                title={blocked ? `You can pick up to ${maxSelect} at a time` : undefined}
                className={`group relative block w-full overflow-hidden rounded-xl border-2 bg-[#eef3f1] text-left transition ${isSelected ? "border-[#0d7d5f] ring-2 ring-[#0d7d5f]/25" : "border-transparent hover:border-[#b9c7c1]"} ${blocked ? "opacity-50" : ""}`}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={thumbUrl(image.url, 320)} alt={image.title || "Gallery image"} loading="lazy" decoding="async" className="aspect-[4/3] w-full object-cover" />
                {isSelected && <span className="absolute left-2 top-2 grid size-6 place-items-center rounded-full bg-[#0d7d5f] text-[11px] font-bold text-white shadow">{selected.length > 1 ? position + 1 : <Check className="size-3.5" />}</span>}
                <span className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-1 bg-gradient-to-t from-black/70 to-transparent px-2 pb-1.5 pt-6">
                  <span className="min-w-0 truncate text-[11px] font-semibold text-white">{image.title || "Untitled"}</span>
                  <span className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] font-bold ${image.usedBy > 0 ? "bg-white/90 text-[#0c6b50]" : "bg-[#fff4d6] text-[#8a5b00]"}`}>{image.usedBy > 0 ? `On ${image.usedBy}` : "Unused"}</span>
                </span>
              </button>
            </li>
          )
        })}
      </ul>

      {loading && <div className="flex justify-center py-4 text-[#68716d]"><Loader2 className="size-5 animate-spin" /></div>}
      {!loading && page < totalPages && (
        <button type="button" onClick={() => void load(page + 1, false)} className="w-full rounded-lg border border-[#cbd5d0] bg-white py-2 text-sm font-bold text-[#32443d] hover:bg-[#edf3f0]">Show more</button>
      )}
    </div>
  )
}
