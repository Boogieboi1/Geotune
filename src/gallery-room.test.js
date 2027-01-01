import assert from 'node:assert/strict'
import test from 'node:test'
import { createGalleryLayout, MAX_VISIBLE_GALLERY_PROJECTS } from './gallery-room.js'

test('gallery selects three projects and always includes one blank canvas', () => {
  const layout = createGalleryLayout(15, 1200, 800, () => 0)
  const projectExhibits = layout.exhibits.filter((exhibit) => exhibit.kind === 'project')
  const blankCanvases = layout.exhibits.filter((exhibit) => exhibit.kind === 'blank-canvas')

  assert.equal(layout.visibleProjectCount, 3)
  assert.equal(projectExhibits.length, 3)
  assert.equal(new Set(projectExhibits.map((exhibit) => exhibit.projectIndex)).size, 3)
  assert.equal(blankCanvases.length, 1)
  assert.equal(layout.exhibits.length, 4)
  assert.equal(layout.columns, 2)
  assert.equal(layout.rows, 2)
  assert.ok(layout.exhibits.every((exhibit) => (
    exhibit.width <= 80
    && exhibit.height <= 100
  )))
  assert.ok(layout.exhibits.every((exhibit) => (
    exhibit.x >= 0
    && exhibit.y >= 0
    && exhibit.x + exhibit.width <= 1200
    && exhibit.y + exhibit.height < layout.floorY
  )))
})

test('gallery randomly limits oversized collections and keeps their selection on resize', () => {
  const projectCount = MAX_VISIBLE_GALLERY_PROJECTS + 10
  const initialLayout = createGalleryLayout(projectCount, 1200, 800, () => 0)
  const resizedLayout = createGalleryLayout(
    projectCount,
    900,
    600,
    Math.random,
    initialLayout.projectOrder,
    initialLayout.canvasSlot,
  )

  assert.equal(initialLayout.visibleProjectCount, MAX_VISIBLE_GALLERY_PROJECTS)
  assert.equal(initialLayout.exhibits.length, MAX_VISIBLE_GALLERY_PROJECTS + 1)
  assert.deepEqual(
    resizedLayout.exhibits.filter((exhibit) => exhibit.kind === 'project').map((exhibit) => exhibit.projectIndex),
    initialLayout.exhibits.filter((exhibit) => exhibit.kind === 'project').map((exhibit) => exhibit.projectIndex),
  )
  assert.equal(resizedLayout.canvasSlot, initialLayout.canvasSlot)
  assert.equal(resizedLayout.exhibits.filter((exhibit) => exhibit.kind === 'blank-canvas').length, 1)

  const narrowLayout = createGalleryLayout(projectCount, 320, 640, () => 0)
  assert.equal(narrowLayout.visibleProjectCount, MAX_VISIBLE_GALLERY_PROJECTS)
  assert.equal(narrowLayout.exhibits.length, 4)
  assert.ok(narrowLayout.exhibits.every((exhibit) => (
    exhibit.x >= 0
    && exhibit.y >= 0
    && exhibit.x + exhibit.width <= 320
    && exhibit.y + exhibit.height < narrowLayout.floorY
  )))
})

test('gallery supports an empty archive and rejects invalid viewport dimensions', () => {
  const emptyLayout = createGalleryLayout(0, 400, 700)
  const tinyLayout = createGalleryLayout(3, 80, 120, () => 0)

  assert.equal(emptyLayout.exhibits.length, 1)
  assert.equal(emptyLayout.exhibits[0].kind, 'blank-canvas')
  assert.equal(emptyLayout.visibleProjectCount, 0)
  assert.ok(tinyLayout.exhibits.every((exhibit) => (
    exhibit.width > 0
    && exhibit.height > 0
    && exhibit.x >= 0
    && exhibit.y >= 0
    && exhibit.x + exhibit.width <= 80
    && exhibit.y + exhibit.height < tinyLayout.floorY
  )))
  assert.throws(() => createGalleryLayout(-1, 400, 700), RangeError)
  assert.throws(() => createGalleryLayout(1, 0, 700), RangeError)
  assert.throws(() => createGalleryLayout(1, 400, 0), RangeError)
})
