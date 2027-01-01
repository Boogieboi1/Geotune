export function doesPlayerOverlapMenuText(playerBounds, textBounds) {
  return playerBounds.right > textBounds.left
    && playerBounds.left < textBounds.right
    && playerBounds.bottom > textBounds.top
    && playerBounds.top < textBounds.bottom
}

export function shouldBreakMenuItemOnContact(previousPlayerBounds, playerBounds, textBounds) {
  return doesPlayerOverlapMenuText(playerBounds, textBounds)
    && !doesPlayerOverlapMenuText(previousPlayerBounds, textBounds)
}
