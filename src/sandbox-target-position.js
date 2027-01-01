export function getSandboxTargetScreenX(projectedX, viewportWidth, canvasOffset, cameraX) {
  return ((projectedX + 1) * 0.5 * viewportWidth) + canvasOffset - cameraX
}

export function getSandboxFlakeHorizontalLimit(fieldOfView, cameraDistance, viewportWidth, viewportHeight) {
  return Math.tan((fieldOfView * Math.PI) / 360)
    * cameraDistance
    * (viewportWidth / viewportHeight)
    * 0.96
}
