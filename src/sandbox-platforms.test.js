import assert from 'node:assert/strict'
import test from 'node:test'
import { getMenuPlatforms, hasGroundSupport } from './sandbox-platforms.js'

test('remeasured menu platforms remain jump supports after returning from the gallery', () => {
  const stalePlatforms = getMenuPlatforms(
    { left: 300, top: 200, width: 240, height: 400 },
    [{ left: 300, top: 250, bottom: 310, width: 240, height: 60 }],
    900,
  )
  const restoredPlatforms = getMenuPlatforms(
    { left: 260, top: 200, width: 240, height: 400 },
    [{ left: 260, top: 250, bottom: 310, width: 240, height: 60 }],
    1060,
  )
  const player = { x: 1510, y: 309 }

  assert.equal(hasGroundSupport(player, stalePlatforms, 700, 34), false)
  assert.equal(hasGroundSupport(player, restoredPlatforms, 700, 34), true)
})
