import assert from 'node:assert/strict'
import test from 'node:test'
import { getPaintColor, PAINT_COLORS } from './paint-weapon.js'

test('paintbrush cycles through distinct paint colors and wraps around', () => {
  const firedColors = Array.from({ length: PAINT_COLORS.length }, (_, index) => getPaintColor(index))

  assert.equal(new Set(firedColors).size, PAINT_COLORS.length)
  assert.equal(getPaintColor(PAINT_COLORS.length), firedColors[0])
})
