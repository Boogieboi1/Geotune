import assert from 'node:assert/strict'
import test from 'node:test'
import { getSandboxFlakeHorizontalLimit, getSandboxTargetScreenX } from './sandbox-target-position.js'

test('converts projected targets across the expanded sandbox canvas', () => {
  assert.equal(getSandboxTargetScreenX(0, 3240, 0, 1080), 540)
  assert.equal(getSandboxTargetScreenX(0, 3240, 0, 1240), 380)
})

test('scales the model rain bounds with the sandbox canvas width', () => {
  const viewportLimit = getSandboxFlakeHorizontalLimit(42, 8, 1080, 513)
  const worldLimit = getSandboxFlakeHorizontalLimit(42, 8, 3240, 513)
  assert.ok(Math.abs(worldLimit - viewportLimit * 3) < 1e-9)
})
