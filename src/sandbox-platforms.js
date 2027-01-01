export function getMenuPlatforms(menuBounds, buttonBounds, cameraX) {
  const platforms = []
  const toWorldX = (x) => x + cameraX

  if (menuBounds.width && menuBounds.height) {
    platforms.push({
      x: toWorldX(menuBounds.left),
      y: menuBounds.top,
      width: menuBounds.width,
    })
  }

  for (const bounds of buttonBounds) {
    if (!bounds.width || !bounds.height) continue
    platforms.push({
      x: toWorldX(bounds.left),
      y: bounds.bottom - 1,
      width: bounds.width,
    })
  }

  return platforms
}

export function hasGroundSupport(player, platforms, floor, playerWidth) {
  if (player.y >= floor - 1) return true
  const halfWidth = playerWidth * 0.4
  return platforms.some((platform) => (
    player.x + halfWidth > platform.x
    && player.x - halfWidth < platform.x + platform.width
    && Math.abs(player.y - platform.y) < 2
  ))
}
