import assert from 'node:assert/strict'
import test from 'node:test'
import {
  createSquashCourt,
  hitSquashBall,
  updateSquashBall,
} from './squash-room.js'

test('squash court scales to the viewport and keeps its return portal inside', () => {
  const court = createSquashCourt(1200, 800)

  assert.ok(court.left > 0)
  assert.ok(court.right < 1200)
  assert.ok(court.ceiling > 0)
  assert.ok(court.floorY < 800)
  assert.ok(court.exitX > 0 && court.exitX < court.right)
  assert.ok(Math.abs(court.exitX - (court.left + 17)) < 58)
})

test('squash ball bounces off the court walls and floor', () => {
  const court = { left: 100, right: 1100, ceiling: 80, floorY: 700 }
  const sideBounce = updateSquashBall(
    { x: 1090, y: 300, vx: 100, vy: 0, radius: 10 },
    court,
    0.1,
  )
  const floorBounce = updateSquashBall(
    { x: 500, y: 690, vx: 0, vy: 200, radius: 10 },
    court,
    0.05,
  )

  assert.ok(sideBounce.x <= court.right - 10)
  assert.ok(sideBounce.vx < 0)
  assert.equal(floorBounce.y, court.floorY - 10)
  assert.ok(floorBounce.vy < 0)
})

test('racket only hits a nearby ball and sends it toward the aim point', () => {
  const ball = { x: 160, y: 300, vx: 0, vy: 0, radius: 10 }
  const hit = hitSquashBall(ball, { x: 100, y: 300 }, { x: 260, y: 300 }, 650, 90)
  const miss = hitSquashBall(ball, { x: 10, y: 300 }, { x: 260, y: 300 }, 650, 90)

  assert.ok(hit)
  assert.equal(hit.vx, 650)
  assert.equal(hit.vy, 0)
  assert.equal(miss, null)
})
