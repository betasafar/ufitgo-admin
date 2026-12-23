// The shared image gallery: pictures uploaded once and reused on any number of packages.
// A package only keeps the link, so the same file is never stored twice.

export const MAX_IMAGES_PER_PACKAGE = 10
export const MAX_UPLOAD_EDGE = 1600
export const MAX_UPLOAD_BYTES = 8 * 1024 * 1024

export const GALLERY_CATEGORIES = [
  { value: "makkah", label: "Makkah" },
  { value: "madinah", label: "Madinah" },
  { value: "hajj", label: "Hajj" },
  { value: "umrah", label: "Umrah" },
  { value: "hotel", label: "Hotels" },
  { value: "flight", label: "Flights" },
  { value: "general", label: "General" },
] as const

export type GalleryCategory = (typeof GALLERY_CATEGORIES)[number]["value"]

export type GalleryImage = {
  id: number
  url: string
  title: string | null
  category: GalleryCategory
  width: number | null
  height: number | null
  bytes: number | null
  usedBy: number
}

export type GalleryMeta = {
  categories: Record<string, number>
  unused: number
  unusedBytes: number
  totalBytes: number
}

export type GalleryPage = { items: GalleryImage[]; page: number; totalPages: number; total: number; meta: GalleryMeta }

// Images that ship with the admin app, offered as a starting point so the gallery is never empty.
export const STARTER_IMAGES: Array<{ src: string; title: string; category: GalleryCategory }> = [
  { src: "/images/hero-kaaba.jpg", title: "Kaaba and the Grand Mosque", category: "makkah" },
  { src: "/images/kaaba-aerial.png", title: "Kaaba from above", category: "hajj" },
  { src: "/images/mecca-skyline.png", title: "Makkah skyline", category: "makkah" },
  { src: "/images/medina.png", title: "Madinah", category: "madinah" },
  { src: "/images/masjid-quba.jpg", title: "Masjid Quba", category: "madinah" },
  { src: "/images/mount-uhud.jpg", title: "Mount Uhud", category: "madinah" },
  { src: "/images/hotel-exterior.png", title: "Hotel exterior", category: "hotel" },
  { src: "/images/hotel-room.png", title: "Hotel room", category: "hotel" },
]

const CLOUDINARY_UPLOAD = "/image/upload/"

// Cloudinary resizes on delivery, so a grid of thumbnails downloads kilobytes instead of the full pictures.
export function thumbUrl(url: string, width = 320): string {
  if (!url.includes("res.cloudinary.com/") || !url.includes(CLOUDINARY_UPLOAD)) return url
  const afterUpload = url.split(CLOUDINARY_UPLOAD)[1] ?? ""
  // Already transformed (starts with f_, w_, q_ ...): leave it alone.
  if (/^[a-z]{1,3}_[^/]*\//.test(afterUpload)) return url
  return url.replace(CLOUDINARY_UPLOAD, `${CLOUDINARY_UPLOAD}f_auto,q_auto,c_limit,w_${width}/`)
}

/** The size an image should be saved at: never bigger than the limit, same shape, never enlarged. */
export function fitWithin(width: number, height: number, maxEdge = MAX_UPLOAD_EDGE): { width: number; height: number } {
  const longest = Math.max(width, height)
  if (longest <= maxEdge || longest <= 0) return { width, height }
  const scale = maxEdge / longest
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) }
}

export function formatBytes(bytes: number | null | undefined): string {
  const value = Number(bytes)
  if (!Number.isFinite(value) || value <= 0) return "0 KB"
  if (value < 1024 * 1024) return `${Math.max(1, Math.round(value / 1024))} KB`
  return `${(value / (1024 * 1024)).toFixed(1)} MB`
}

export function titleFromFilename(name: string): string {
  return name.replace(/\.[a-z0-9]{2,5}$/i, "").replace(/[-_]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 80)
}

/** Runs async jobs a few at a time, so many uploads do not all compete for the connection. */
export async function runLimited<T>(items: T[], limit: number, job: (item: T, index: number) => Promise<void>): Promise<void> {
  let next = 0
  const workers = Array.from({ length: Math.max(1, Math.min(limit, items.length)) }, async () => {
    while (next < items.length) {
      const index = next++
      await job(items[index], index)
    }
  })
  await Promise.all(workers)
}

/** Moves an image to the front of the list: the first image is the cover travellers see. */
export function makeCover(images: string[], url: string): string[] {
  return images.includes(url) ? [url, ...images.filter((item) => item !== url)] : images
}

export function summariseAttach(result: { updated: number; results: Array<{ skippedFull: number }>; missing?: number[] }): string {
  const full = result.results.filter((row) => row.skippedFull > 0).length
  const parts = [`Images added to ${result.updated} package${result.updated === 1 ? "" : "s"}.`]
  if (full > 0) parts.push(`${full} ${full === 1 ? "was" : "were"} already at the ${MAX_IMAGES_PER_PACKAGE}-image limit, so some images were left out.`)
  if (result.missing?.length) parts.push(`${result.missing.length} package${result.missing.length === 1 ? " was" : "s were"} not found.`)
  return parts.join(" ")
}

const BASE = "/api/admin/operator-auth/package-gallery"

async function parse<T>(response: Response, fallback: string): Promise<T> {
  const payload = await response.json().catch(() => null)
  if (!response.ok) throw new Error(payload?.details?.message || payload?.message || fallback)
  return (payload?.data ?? payload) as T
}

export async function fetchGallery(params: { category?: string; q?: string; unused?: boolean; page?: number }): Promise<GalleryPage> {
  const search = new URLSearchParams()
  if (params.category) search.set("category", params.category)
  if (params.q) search.set("q", params.q)
  if (params.unused) search.set("unused", "true")
  search.set("page", String(params.page ?? 1))
  search.set("limit", "36")
  return parse<GalleryPage>(await fetch(`${BASE}?${search}`, { cache: "no-store" }), "Unable to load the gallery.")
}

export async function uploadToGallery(file: Blob, name: string, category: GalleryCategory): Promise<GalleryImage & { duplicate: boolean }> {
  const form = new FormData()
  form.append("category", category)
  form.append("title", titleFromFilename(name))
  form.append("file", file, name)
  return parse(await fetch(`${BASE}/upload`, { method: "POST", body: form }), "Unable to upload the image.")
}

export async function attachImages(packageIds: number[], imageIds: number[], makeCoverFirst: boolean) {
  return parse<{ updated: number; results: Array<{ id: number; added: number; skippedFull: number; images: string[] }>; missing: number[] }>(
    await fetch(`${BASE}/attach`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ packageIds, imageIds, makeCover: makeCoverFirst }) }),
    "Unable to add the images.",
  )
}

export async function setPackageImages(packageId: number, images: string[]) {
  return parse<{ id: number; images: string[] }>(
    await fetch(`${BASE}/packages/${packageId}`, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ images }) }),
    "Unable to update this package's images.",
  )
}

export async function updateGalleryImage(id: number, patch: { category?: GalleryCategory; title?: string }) {
  return parse<GalleryImage>(
    await fetch(`${BASE}/${id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(patch) }),
    "Unable to update the image.",
  )
}

export async function deleteGalleryImage(id: number) {
  const response = await fetch(`${BASE}/${id}`, { method: "DELETE" })
  if (!response.ok) {
    const payload = await response.json().catch(() => null)
    throw new Error(payload?.details?.message || payload?.message || "Unable to delete the image.")
  }
}

/**
 * Shrinks a photo in the browser before it is sent: at most 1600px on the long side, re-encoded as WebP
 * (JPEG where WebP is not available). A 4MB phone photo typically becomes 150-300KB, which saves upload time
 * and storage. If the result would not be smaller, the original is kept.
 */
export async function compressImage(file: File): Promise<{ blob: Blob; name: string }> {
  const bitmap = await createImageBitmap(file)
  try {
    const { width, height } = fitWithin(bitmap.width, bitmap.height)
    const canvas = document.createElement("canvas")
    canvas.width = width
    canvas.height = height
    const context = canvas.getContext("2d")
    if (!context) return { blob: file, name: file.name }
    context.drawImage(bitmap, 0, 0, width, height)
    const encode = (type: string) => new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, 0.82))
    const webp = await encode("image/webp")
    const out = webp && webp.type === "image/webp" ? webp : await encode("image/jpeg")
    const resized = width !== bitmap.width || height !== bitmap.height
    if (!out || (!resized && out.size >= file.size)) return { blob: file, name: file.name }
    const extension = out.type === "image/webp" ? "webp" : "jpg"
    return { blob: out, name: `${file.name.replace(/\.[a-z0-9]{2,5}$/i, "")}.${extension}` }
  } finally {
    bitmap.close()
  }
}
