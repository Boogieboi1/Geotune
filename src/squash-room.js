export const SQUASH_RACKET_WEAPON = {
  id: 'squash-racket',
  title: 'Squash racket',
  label: 'Squash racket',
  cost: 0,
  mode: 'ranged',
  damage: 1,
  cooldown: 0.48,
  speed: 660,
  radius: 9,
  spread: [0],
  description: 'Hit a squash ball into the slop monsters.',
}

export const SQUASH_BALL_COLOR = '#f2edaa'

export function createSquashCourt(width, height) {
  if (!Number.isFinite(width) || width <= 0) {
    throw new RangeError('Court width must be a positive number.')
  }
  if (!Number.isFinite(height) || height <= 0) {
    throw new RangeError('Court height must be a positive number.')
  }

  return {
    left: width * 0.07,
    right: width * 0.93,
    ceiling: height * 0.08,
    floorY: height * 0.84,
    exitX: Math.min(width * 0.12, width * 0.07 + 24),
  }
}

export function updateSquashBall(ball, court, delta) {
  let x = ball.x + ball.vx * delta
  let y = ball.y + ball.vy * delta
  let vx = ball.vx
  let vy = ball.vy + 760 * delta

  if (x - ball.radius < court.left) {
    x = court.left + ball.radius
    vx = Math.abs(vx) * 0.84
  } else if (x + ball.radius > court.right) {
    x = court.right - ball.radius
    vx = -Math.abs(vx) * 0.84
  }

  if (y - ball.radius < court.ceiling) {
    y = court.ceiling + ball.radius
    vy = Math.abs(vy) * 0.82
  } else if (y + ball.radius > court.floorY) {
    y = court.floorY - ball.radius
    vy = -Math.abs(vy) * 0.76
    vx *= 0.97
    if (Math.abs(vy) < 24) vy = 0
    if (Math.abs(vx) < 24) vx = 0
  }

  return { ...ball, x, y, vx, vy }
}

export function hitSquashBall(ball, origin, aim, speed, range) {
  if (Math.hypot(ball.x - origin.x, ball.y - origin.y) > range + ball.radius) return null

  const aimX = aim.x - ball.x
  const aimY = aim.y - ball.y
  const magnitude = Math.hypot(aimX, aimY) || 1
  return {
    ...ball,
    vx: (aimX / magnitude) * speed,
    vy: (aimY / magnitude) * speed,
  }
}
