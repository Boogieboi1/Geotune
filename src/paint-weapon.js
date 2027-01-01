export const PAINTBRUSH_WEAPON = {
  id: 'paintbrush',
  title: "Painter's brush",
  label: "Painter's brush",
  cost: 0,
  mode: 'ranged',
  damage: 1,
  cooldown: 0.24,
  speed: 720,
  radius: 7,
  spread: [0],
}

export const PAINT_COLORS = [
  '#e34f9d',
  '#168d85',
  '#e38732',
  '#7881d8',
  '#e9c94a',
  '#59a6d2',
]

export function getPaintColor(index) {
  return PAINT_COLORS[index % PAINT_COLORS.length]
}
