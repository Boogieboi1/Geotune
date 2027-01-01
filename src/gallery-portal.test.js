import assert from 'node:assert/strict'
import test from 'node:test'
import { getGalleryPortalSpawnX } from './gallery-portal.js'

test('keeps the portal inside the current viewport and away from the player', () => {
  const view = {
    playerX: 1620,
    cameraX: 1080,
    viewportWidth: 1080,
    worldWidth: 3240,
  }

  for (const random of [() => 0, () => 0.5, () => 0.999]) {
    const x = getGalleryPortalSpawnX(view, random)
    assert.ok(x >= view.cameraX + 120)
    assert.ok(x <= view.cameraX + view.viewportWidth - 120)
    assert.ok(Math.abs(x - view.playerX) >= 180)
  }
})

test('clamps the portal to the visible world at either camera edge', () => {
  const leftEdge = getGalleryPortalSpawnX({
    playerX: 270,
    cameraX: 0,
    viewportWidth: 1080,
    worldWidth: 3240,
  }, () => 0)
  const rightEdge = getGalleryPortalSpawnX({
    playerX: 2970,
    cameraX: 2160,
    viewportWidth: 1080,
    worldWidth: 3240,
  }, () => 0.999)

  assert.ok(leftEdge >= 0 && leftEdge <= 1080)
  assert.ok(rightEdge >= 2160 && rightEdge <= 3240)
})
