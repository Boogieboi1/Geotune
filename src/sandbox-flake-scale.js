export function getSandboxFlakeRenderScale(modelScale, { inSandbox, hovered }) {
  if (inSandbox) return modelScale
  return hovered ? modelScale * 1.12 : modelScale
}
