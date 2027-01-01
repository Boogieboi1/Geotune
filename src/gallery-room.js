export const MAX_VISIBLE_GALLERY_PROJECTS = 3
const FRAME_WIDTH = 78
const FRAME_HEIGHT = 96

function createProjectOrder(projectCount, random, previousOrder) {
  const seen = new Set()
  const order = Array.isArray(previousOrder)
    ? previousOrder.filter((index) => {
      if (!Number.isInteger(index) || index < 0 || index >= projectCount || seen.has(index)) return false
      seen.add(index)
      return true
    })
    : []
  const missing = Array.from({ length: projectCount }, (_, index) => index)
    .filter((index) => !seen.has(index))

  for (let index = missing.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.max(0, Math.min(index, Math.floor(random() * (index + 1))))
    const currentProject = missing[index]
    missing[index] = missing[swapIndex]
    missing[swapIndex] = currentProject
  }

  return [...order, ...missing]
}

export function createGalleryLayout(
  projectCount,
  viewportWidth,
  viewportHeight,
  random = Math.random,
  previousOrder,
  previousCanvasSlot,
) {
  if (!Number.isInteger(projectCount) || projectCount < 0) {
    throw new RangeError('Project count must be a non-negative integer.')
  }
  if (!Number.isFinite(viewportWidth) || viewportWidth <= 0) {
    throw new RangeError('Viewport width must be a positive number.')
  }
  if (!Number.isFinite(viewportHeight) || viewportHeight <= 0) {
    throw new RangeError('Viewport height must be a positive number.')
  }

  const marginX = Math.min(84, viewportWidth * 0.08)
  const gapX = Math.min(28, Math.max(1, viewportWidth * 0.025))
  const columns = Math.max(
    1,
    Math.min(
      2,
      Math.floor((viewportWidth - marginX * 2 + gapX) / (FRAME_WIDTH + gapX)),
    ),
  )
  const floorY = viewportHeight * 0.88
  const visibleCount = Math.min(projectCount, MAX_VISIBLE_GALLERY_PROJECTS)
  const projectOrder = createProjectOrder(projectCount, random, previousOrder)
  const selectedProjects = projectOrder.slice(0, visibleCount)
  const exhibitCount = visibleCount + 1
  const columnsUsed = Math.min(columns, exhibitCount)
  const rows = Math.ceil(exhibitCount / columnsUsed)
  const slotWidth = (viewportWidth - marginX * 2 - gapX * (columnsUsed - 1)) / columnsUsed
  const topPadding = Math.min(32, viewportHeight * 0.08)
  const floorClearance = Math.min(50, viewportHeight * 0.1)
  const availableHeight = Math.max(0.1, floorY - topPadding - floorClearance)
  const rowGap = 20
  const frameScale = Math.min(
    1,
    slotWidth / FRAME_WIDTH,
    availableHeight / (rows * FRAME_HEIGHT + (rows - 1) * rowGap),
  )
  const frameWidth = FRAME_WIDTH * frameScale
  const frameHeight = FRAME_HEIGHT * frameScale
  const scaledRowGap = rowGap * frameScale
  const top = floorY - floorClearance - (rows * frameHeight + (rows - 1) * scaledRowGap)
  const canvasSlot = Number.isInteger(previousCanvasSlot)
    && previousCanvasSlot >= 0
    && previousCanvasSlot < exhibitCount
    ? previousCanvasSlot
    : Math.max(0, Math.min(exhibitCount - 1, Math.floor(random() * exhibitCount)))
  const entries = []
  let projectIndex = 0
  for (let index = 0; index < exhibitCount; index += 1) {
    entries.push(index === canvasSlot
      ? { kind: 'blank-canvas' }
      : { kind: 'project', projectIndex: selectedProjects[projectIndex++] })
  }

  return {
    projectOrder,
    projectCount,
    visibleProjectCount: visibleCount,
    canvasSlot,
    columns: columnsUsed,
    rows,
    floorY,
    top,
    exitX: Math.min(viewportWidth / 2, Math.max(38, Math.round(marginX / 2))),
    exhibits: entries.map((entry, index) => {
      const column = index % columnsUsed
      const row = Math.floor(index / columnsUsed)
      return {
        ...entry,
        column,
        row,
        x: marginX + column * (slotWidth + gapX) + (slotWidth - frameWidth) / 2,
        y: top + row * (frameHeight + scaledRowGap),
        width: frameWidth,
        height: frameHeight,
      }
    }),
  }
}
