import assert from 'node:assert/strict'
import test from 'node:test'
import { getSandboxFlakeRenderScale } from './sandbox-flake-scale.js'

test('sandbox rain models keep their base scale across depth and hover changes', () => {
  assert.equal(
    getSandboxFlakeRenderScale(1, { inSandbox: true, hovered: false }),
    1,
  )
  assert.equal(
    getSandboxFlakeRenderScale(1, { inSandbox: true, hovered: true }),
    1,
  )
})

test('homepage model hover keeps its existing slight scale emphasis', () => {
  assert.equal(getSandboxFlakeRenderScale(1, { inSandbox: false, hovered: false }), 1)
  assert.equal(getSandboxFlakeRenderScale(1, { inSandbox: false, hovered: true }), 1.12)
})
