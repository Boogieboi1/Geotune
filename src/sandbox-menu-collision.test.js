import assert from 'node:assert/strict'
import test from 'node:test'
import { doesPlayerOverlapMenuText, shouldBreakMenuItemOnContact } from './sandbox-menu-collision.js'

test('menu collision requires overlap with visible letters, not the full menu button', () => {
  const player = { left: 80, right: 110, top: 100, bottom: 160 }
  const menuButton = { left: 0, right: 300, top: 90, bottom: 170 }
  const menuText = { left: 125, right: 175, top: 112, bottom: 138 }

  assert.ok(player.right > menuButton.left && player.left < menuButton.right)
  assert.equal(doesPlayerOverlapMenuText(player, menuText), false)
  assert.equal(
    doesPlayerOverlapMenuText(
      { left: 150, right: 180, top: 100, bottom: 160 },
      menuText,
    ),
    true,
  )
})

test('menu collision requires actual vertical overlap with the visible label', () => {
  const text = { left: 125, right: 175, top: 112, bottom: 138 }
  assert.equal(
    doesPlayerOverlapMenuText({ left: 140, right: 160, top: 50, bottom: 100 }, text),
    false,
  )
})

test('jumping into menu text breaks it on first contact', () => {
  const text = { left: 125, right: 175, top: 112, bottom: 138 }
  const beforeJump = { left: 140, right: 170, top: 140, bottom: 200 }
  const duringJump = { left: 140, right: 170, top: 105, bottom: 165 }

  assert.equal(doesPlayerOverlapMenuText(beforeJump, text), false)
  assert.equal(shouldBreakMenuItemOnContact(beforeJump, duringJump, text), true)
})

test('walking into a menu label from the side breaks it on first contact', () => {
  const text = { left: 125, right: 175, top: 112, bottom: 138 }
  const beforePush = { left: 80, right: 110, top: 100, bottom: 160 }
  const duringPush = { left: 100, right: 130, top: 100, bottom: 160 }

  assert.equal(shouldBreakMenuItemOnContact(beforePush, duringPush, text), true)
})

test('already overlapping a label does not repeatedly trigger contact', () => {
  const text = { left: 125, right: 175, top: 112, bottom: 138 }
  const beforeMove = { left: 130, right: 160, top: 100, bottom: 160 }
  const duringMove = { left: 140, right: 170, top: 100, bottom: 160 }

  assert.equal(shouldBreakMenuItemOnContact(beforeMove, duringMove, text), false)
})
