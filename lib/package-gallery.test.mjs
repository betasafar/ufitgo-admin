import assert from "node:assert/strict"
import { test } from "node:test"
import { fitWithin, formatBytes, makeCover, runLimited, summariseAttach, thumbUrl, titleFromFilename } from "./package-gallery.ts"

test("thumbnails ask Cloudinary for a small, optimised copy and leave other links alone", () => {
  assert.equal(
    thumbUrl("https://res.cloudinary.com/demo/image/upload/v1/ufitgo/gallery/abc.webp", 240),
    "https://res.cloudinary.com/demo/image/upload/f_auto,q_auto,c_limit,w_240/v1/ufitgo/gallery/abc.webp",
  )
  const already = "https://res.cloudinary.com/demo/image/upload/w_100/v1/a.jpg"
  assert.equal(thumbUrl(already), already)
  assert.equal(thumbUrl("/images/hero-kaaba.jpg"), "/images/hero-kaaba.jpg")
})

test("large photos are shrunk to the limit, small ones are never enlarged", () => {
  assert.deepEqual(fitWithin(4000, 3000), { width: 1600, height: 1200 })
  assert.deepEqual(fitWithin(3000, 4000), { width: 1200, height: 1600 })
  assert.deepEqual(fitWithin(800, 600), { width: 800, height: 600 })
})

test("sizes and titles read cleanly", () => {
  assert.equal(formatBytes(0), "0 KB")
  assert.equal(formatBytes(150 * 1024), "150 KB")
  assert.equal(formatBytes(3.5 * 1024 * 1024), "3.5 MB")
  assert.equal(titleFromFilename("makkah_skyline-01.JPG"), "makkah skyline 01")
})

test("the cover is the first image", () => {
  assert.deepEqual(makeCover(["a", "b", "c"], "c"), ["c", "a", "b"])
  assert.deepEqual(makeCover(["a"], "zzz"), ["a"])
})

test("uploads run a few at a time and every job finishes", async () => {
  let running = 0
  let peak = 0
  const done = []
  await runLimited([1, 2, 3, 4, 5, 6, 7], 3, async (item) => {
    running += 1
    peak = Math.max(peak, running)
    await new Promise((resolve) => setTimeout(resolve, 5))
    running -= 1
    done.push(item)
  })
  assert.equal(peak, 3)
  assert.deepEqual(done.sort(), [1, 2, 3, 4, 5, 6, 7])
})

test("the attach summary mentions packages that were full or missing", () => {
  assert.equal(summariseAttach({ updated: 1, results: [{ skippedFull: 0 }] }), "Images added to 1 package.")
  assert.match(summariseAttach({ updated: 2, results: [{ skippedFull: 1 }, { skippedFull: 0 }], missing: [9] }), /1 was already at the 10-image limit.*1 package was not found/)
})
