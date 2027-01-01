export function getGalleryPortalSpawnX({
  playerX,
  cameraX,
  viewportWidth,
  worldWidth,
  margin = 120,
  minPlayerDistance = 180,
}, random = Math.random) {
  const maxCameraX = Math.max(0, worldWidth - viewportWidth)
  const visibleLeft = Math.max(0, Math.min(cameraX, maxCameraX))
  const visibleRight = Math.min(worldWidth, visibleLeft + viewportWidth)
  const safeMargin = Math.min(margin, (visibleRight - visibleLeft) / 4)
  const left = visibleLeft + safeMargin
  const right = visibleRight - safeMargin
  const span = right - left

  if (span <= 0) return (visibleLeft + visibleRight) / 2

  const safeDistance = Math.min(minPlayerDistance, span / 2)
  const intervals = [
    { start: left, end: Math.min(right, playerX - safeDistance) },
    { start: Math.max(left, playerX + safeDistance), end: right },
  ].filter((interval) => interval.end > interval.start)
  const choices = intervals.length ? intervals : [{ start: left, end: right }]
  const totalLength = choices.reduce((total, interval) => total + interval.end - interval.start, 0)
  let offset = Math.min(0.999999, Math.max(0, random())) * totalLength

  for (const interval of choices) {
    const length = interval.end - interval.start
    if (offset < length) return interval.start + offset
    offset -= length
  }

  return choices[choices.length - 1].end
}
