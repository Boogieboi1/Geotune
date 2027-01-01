function polygon(context, points, fill, stroke = '#203039') {
  context.beginPath()
  context.moveTo(points[0][0], points[0][1])
  for (const [x, y] of points.slice(1)) context.lineTo(x, y)
  context.closePath()
  context.fillStyle = fill
  context.fill()
  context.strokeStyle = stroke
  context.lineWidth = 1.5
  context.stroke()
}

function eyes(context, y, color, spread = 6) {
  context.fillStyle = color
  context.fillRect(-spread - 2, y, 4, 4)
  context.fillRect(spread - 2, y, 4, 4)
}

function drawCube(context, color, eyeColor, size = 1) {
  context.save()
  context.scale(size, size)
  polygon(context, [[0, -47], [-22, -35], [0, -23], [22, -35]], '#d9eff6', '#40515a')
  polygon(context, [[-22, -35], [0, -23], [0, -3], [-22, -15]], color, '#40515a')
  polygon(context, [[0, -23], [22, -35], [22, -15], [0, -3]], '#608ca4', '#40515a')
  context.fillStyle = '#243944'
  context.font = '700 5px monospace'
  context.textAlign = 'center'
  context.fillText('X', -11, -18)
  context.fillText('Y', 11, -18)
  context.fillText('Z', 0, -36)
  eyes(context, -14, eyeColor, 5)
  context.restore()
}

function drawCalibrationCube(context, color, stride, flying) {
  const accent = '#6d3b75'
  const accentDark = '#44214a'
  const top = '#d9eff6'
  const right = '#608ca4'
  const topPolygon = [[0, -47], [-22, -35], [0, -23], [22, -35]]
  const leftPolygon = [[-22, -35], [0, -23], [0, -3], [-22, -15]]
  const rightPolygon = [[0, -23], [22, -35], [22, -15], [0, -3]]

  context.save()
  context.lineCap = 'round'
  context.lineJoin = 'round'

  context.strokeStyle = accent
  context.lineWidth = 9
  context.beginPath()
  context.moveTo(-20, -25)
  context.quadraticCurveTo(-34, -20, -45, -8)
  context.stroke()
  context.beginPath()
  context.moveTo(20, -25)
  context.quadraticCurveTo(34, -20, 45, -8)
  context.stroke()
  context.fillStyle = accent
  context.beginPath()
  context.arc(-20, -25, 5.5, 0, Math.PI * 2)
  context.arc(20, -25, 5.5, 0, Math.PI * 2)
  context.fill()

  if (!flying) {
    context.strokeStyle = accent
    context.lineWidth = 10
    context.beginPath()
    context.moveTo(-9, -4)
    context.quadraticCurveTo(-11, 9, -13 + stride * 0.35, 22)
    context.stroke()
    context.beginPath()
    context.moveTo(9, -4)
    context.quadraticCurveTo(11, 9, 13 - stride * 0.35, 22)
    context.stroke()
    context.fillStyle = accent
    context.beginPath()
    context.arc(-9, -4, 6, 0, Math.PI * 2)
    context.arc(9, -4, 6, 0, Math.PI * 2)
    context.fill()
  }

  polygon(context, topPolygon, top, '#40515a')
  polygon(context, leftPolygon, color, '#40515a')
  polygon(context, rightPolygon, right, '#40515a')

  context.save()
  context.beginPath()
  context.moveTo(leftPolygon[0][0], leftPolygon[0][1])
  for (const [x, y] of leftPolygon.slice(1)) context.lineTo(x, y)
  context.closePath()
  context.clip()
  context.strokeStyle = 'rgba(68,33,74,.48)'
  context.lineWidth = 1
  for (let y = -31; y <= -7; y += 4) {
    context.beginPath()
    context.moveTo(-27, y)
    context.lineTo(6, y)
    context.stroke()
  }
  context.restore()

  context.save()
  context.beginPath()
  context.moveTo(rightPolygon[0][0], rightPolygon[0][1])
  for (const [x, y] of rightPolygon.slice(1)) context.lineTo(x, y)
  context.closePath()
  context.clip()
  context.strokeStyle = 'rgba(109,59,117,.42)'
  context.lineWidth = 1
  for (let y = -31; y <= -7; y += 4) {
    context.beginPath()
    context.moveTo(-6, y)
    context.lineTo(28, y)
    context.stroke()
  }
  context.restore()

  polygon(context, [[0, -39], [-12, -34], [0, -29], [12, -34]], accentDark, '#40515a')
  polygon(context, [[0, -37], [-8, -34], [0, -31], [8, -34]], accent, '#40515a')
  context.restore()
}

function drawBenchy(context, form, color, eyeColor, phase) {
  const boatScale = form === 'mini-benchy' ? 0.77 : 1
  context.save()
  context.translate(Math.sin(phase) * 1.5, 0)
  context.scale(boatScale, boatScale)
  polygon(context, [[-28, -13], [-25, -20], [-14, -19], [-8, -34], [6, -35], [18, -20], [27, -18], [22, -8], [15, -4], [-18, -4]], color, '#6b584a')
  context.fillStyle = '#f3d9b8'
  context.fillRect(-5, -45, 10, 14)
  context.fillRect(-2, -50, 5, 6)
  context.fillStyle = '#f5ddbd'
  context.fillRect(-10, -32, 7, 7)
  context.fillRect(4, -31, 7, 7)
  context.fillStyle = '#253841'
  context.fillRect(-8, -30, 3, 3)
  context.fillRect(6, -29, 3, 3)
  eyes(context, -18, eyeColor, 7)
  context.strokeStyle = '#ffe2b7'
  context.lineWidth = 2
  context.beginPath()
  context.moveTo(-20, -8)
  context.lineTo(16, -8)
  context.stroke()
  if (form === 'benchy-variation') {
    context.fillStyle = '#f6d89c'
    context.fillRect(13, -19, 5, 5)
    context.fillRect(-19, -17, 5, 4)
  }
  context.restore()
}

function drawSpinner(context, time, phase, color, eyeColor) {
  context.fillStyle = color
  for (let index = 0; index < 3; index += 1) {
    const angle = time * 1.8 + phase + index * Math.PI * 2 / 3
    const x = Math.cos(angle) * 15
    const y = -29 + Math.sin(angle) * 12
    context.beginPath()
    context.arc(x, y, 9, 0, Math.PI * 2)
    context.fill()
    context.fillStyle = '#e8dfff'
    context.beginPath()
    context.arc(x, y, 3, 0, Math.PI * 2)
    context.fill()
    context.fillStyle = color
  }
  context.beginPath()
  context.arc(0, -29, 7, 0, Math.PI * 2)
  context.fill()
  eyes(context, -31, eyeColor, 4)
}

function drawCharacter(context, form, color, eyeColor, stride) {
  if (form === 'sproutling') {
    polygon(context, [[-15, -19], [-14, -39], [-8, -51], [0, -47], [9, -53], [16, -40], [15, -19], [8, -12], [-8, -12]], '#a8b879')
    context.fillStyle = '#775d43'
    context.fillRect(-9, -19, 18, 16)
    context.fillStyle = '#6e9a62'
    polygon(context, [[-12, -48], [-22, -57], [-10, -55], [-4, -63], [2, -52], [15, -59], [10, -46]], '#82b979')
    eyes(context, -41, eyeColor, 6)
    context.strokeStyle = '#5d4537'
    context.lineWidth = 2
    context.beginPath()
    context.moveTo(-7, -4)
    context.lineTo(-13 + stride, 0)
    context.moveTo(7, -4)
    context.lineTo(13 - stride, 0)
    context.stroke()
    return
  }

  if (form === 'low-poly-figure') {
    polygon(context, [[-12, -35], [-16, -48], [-6, -57], [8, -54], [16, -43], [11, -31], [0, -27]], '#e4c8a5')
    polygon(context, [[-14, -28], [0, -34], [13, -27], [17, -8], [0, -2], [-17, -9]], color)
    polygon(context, [[-15, -26], [-25, -14], [-17, -10], [-6, -21]], '#d7ae8d')
    polygon(context, [[14, -26], [24, -14], [16, -9], [6, -21]], '#d7ae8d')
    eyes(context, -45, eyeColor, 5)
  } else {
    context.fillStyle = '#e2c9ac'
    context.fillRect(-11, -49, 22, 20)
    context.fillStyle = color
    context.fillRect(-14, -27, 28, 19)
    context.strokeStyle = color
    context.lineWidth = 5
    context.beginPath()
    context.moveTo(-12, -23)
    context.lineTo(-22, -13 + stride)
    context.moveTo(12, -23)
    context.lineTo(22, -13 - stride)
    context.stroke()
    eyes(context, -42, eyeColor, 5)
  }
}

function drawArticulated(context, form, time, phase, color, eyeColor) {
  if (form === 'articulated-octopus') {
    context.fillStyle = color
    context.beginPath()
    context.ellipse(0, -36, 18, 16, 0, Math.PI, Math.PI * 2)
    context.lineTo(18, -24)
    context.quadraticCurveTo(0, -15, -18, -24)
    context.fill()
    for (let arm = 0; arm < 8; arm += 1) {
      const side = arm < 4 ? -1 : 1
      const row = arm % 4
      const startX = side * (7 + row * 3)
      const endX = side * (19 + row * 4)
      const sway = Math.sin(time * 3 + phase + arm) * 4
      context.strokeStyle = color
      context.lineWidth = 4
      context.beginPath()
      context.moveTo(startX, -24)
      context.quadraticCurveTo(startX + sway, -12, endX + sway, -5 + row * 1.5)
      context.stroke()
      context.fillStyle = '#f1c8d6'
      context.beginPath()
      context.arc(endX + sway, -5 + row * 1.5, 2, 0, Math.PI * 2)
      context.fill()
    }
    eyes(context, -38, eyeColor, 6)
    return
  }

  const isDragon = form === 'flexi-dragon' || form === 'articulated-dragon' || form === 'crystal-dragon' || form === 'multicolor-dragon'
  const isCrystal = form === 'crystal-dragon'
  const isColorful = form === 'multicolor-dragon'
  const pieces = form === 'flexi-animal' ? 5 : 7
  for (let index = 0; index < pieces; index += 1) {
    const x = -22 + index * 7
    const y = -25 + Math.sin(index * 0.65 + time * 2 + phase) * 5
    const radius = index === 0 ? 8 : Math.max(3, 8 - index * 0.55)
    const segmentColor = isColorful ? ['#f28c83', '#f6c978', '#89cf9b', '#8acde0', '#a99be8'][index % 5] : color
    if (isCrystal) {
      polygon(context, [[x - radius, y], [x - 2, y - radius - 2], [x + radius, y - 1], [x + 2, y + radius]], segmentColor, '#e2fbff')
    } else {
      context.fillStyle = segmentColor
      context.beginPath()
      context.ellipse(x, y, radius, radius * 0.72, 0, 0, Math.PI * 2)
      context.fill()
    }
  }

  context.fillStyle = isCrystal ? '#b5f3f3' : color
  context.beginPath()
  context.ellipse(-25, -32, 10, 7, -0.15, 0, Math.PI * 2)
  context.fill()
  eyes(context, -34, eyeColor, 3)
  if (isDragon) {
    polygon(context, [[-9, -29], [-22, -51], [-2, -40], [2, -29]], isColorful ? '#c495e7' : '#8db7d3', '#d9f4ef')
    polygon(context, [[-8, -26], [-15, -44], [1, -33], [4, -25]], isColorful ? '#f3a08b' : '#7399b0', '#d9f4ef')
    polygon(context, [[21, -24], [32, -34], [27, -19]], isColorful ? '#ff9d82' : color, '#d9f4ef')
  } else if (form === 'flexi-animal') {
    context.strokeStyle = color
    context.lineWidth = 3
    context.beginPath()
    context.moveTo(-10, -16)
    context.lineTo(-13, -7)
    context.moveTo(5, -16)
    context.lineTo(8, -7)
    context.stroke()
  }
}

function drawEgg(context, color, eyeColor) {
  context.fillStyle = color
  context.beginPath()
  context.ellipse(0, -31, 20, 27, 0, 0, Math.PI * 2)
  context.fill()
  context.strokeStyle = '#effaff'
  context.lineWidth = 2
  for (let row = 0; row < 3; row += 1) {
    for (let column = -1; column <= 1; column += 1) {
      const x = column * 9 + (row % 2) * 4
      const y = -44 + row * 12
      polygon(context, [[x, y - 4], [x + 4, y], [x, y + 4], [x - 4, y]], 'rgba(255,255,255,.12)', '#e9f8ff')
    }
  }
  context.strokeStyle = '#31434b'
  context.beginPath()
  context.moveTo(-2, -55)
  context.lineTo(3, -48)
  context.lineTo(-2, -42)
  context.lineTo(4, -35)
  context.stroke()
  eyes(context, -29, eyeColor, 5)
}

function drawMechanical(context, form, time, color, eyeColor) {
  if (form === 'print-in-place-gears') {
    context.save()
    context.translate(0, -29)
    context.rotate(time * 0.75)
    context.fillStyle = color
    for (let tooth = 0; tooth < 12; tooth += 1) {
      context.save()
      context.rotate(tooth * Math.PI / 6)
      context.fillRect(-4, -25, 8, 8)
      context.restore()
    }
    context.beginPath()
    context.arc(0, 0, 21, 0, Math.PI * 2)
    context.fill()
    context.fillStyle = '#26383d'
    context.beginPath()
    context.arc(0, 0, 11, 0, Math.PI * 2)
    context.fill()
    context.restore()
    eyes(context, -31, eyeColor, 5)
    return
  }
  if (form === 'torture-toaster') {
    context.fillStyle = color
    context.beginPath()
    context.roundRect(-24, -39, 48, 32, 6)
    context.fill()
    context.fillStyle = '#35474b'
    context.fillRect(-14, -45, 8, 13)
    context.fillRect(6, -45, 8, 13)
    context.fillStyle = '#dfb47b'
    context.fillRect(-13, -52, 7, 12)
    context.fillRect(7, -50, 7, 10)
    context.fillStyle = '#e99479'
    context.beginPath()
    context.arc(15, -23, 3, 0, Math.PI * 2)
    context.fill()
    eyes(context, -27, eyeColor, 7)
    return
  }
  context.fillStyle = color
  context.fillRect(-22, -39, 44, 27)
  context.fillStyle = '#35474b'
  context.fillRect(-17, -33, 34, 12)
  context.fillStyle = '#e2b26e'
  for (const x of [-15, 15]) {
    context.beginPath()
    context.arc(x, -8, 8, 0, Math.PI * 2)
    context.fill()
    context.fillStyle = '#35474b'
    context.beginPath()
    context.arc(x, -8, 3, 0, Math.PI * 2)
    context.fill()
    context.fillStyle = '#e2b26e'
  }
  eyes(context, -28, eyeColor, 6)
}

function drawAnimals(context, form, time, phase, color, eyeColor) {
  if (form === 'axolotl') {
    context.fillStyle = color
    context.beginPath()
    context.ellipse(0, -26, 23, 12, 0, 0, Math.PI * 2)
    context.fill()
    polygon(context, [[18, -26], [31, -34], [29, -20]], '#e9a3b4')
    for (const side of [-1, 1]) {
      for (let gill = 0; gill < 3; gill += 1) {
        const x = side * 18
        const y = -34 + gill * 5
        context.strokeStyle = '#f09aae'
        context.lineWidth = 2.5
        context.beginPath()
        context.moveTo(x, y)
        context.lineTo(x + side * (7 + Math.sin(time * 4 + phase + gill) * 2), y - 6)
        context.stroke()
      }
    }
    eyes(context, -30, eyeColor, 9)
    return
  }
  if (form === 'flexi-frog') {
    context.fillStyle = color
    context.beginPath()
    context.ellipse(0, -18, 22, 14, 0, 0, Math.PI * 2)
    context.fill()
    for (const x of [-13, 13]) {
      context.beginPath()
      context.arc(x, -34, 8, 0, Math.PI * 2)
      context.fill()
      context.fillStyle = '#d9f4b6'
      context.beginPath()
      context.arc(x, -34, 3, 0, Math.PI * 2)
      context.fill()
      context.fillStyle = color
    }
    context.strokeStyle = '#29423c'
    context.lineWidth = 2
    context.beginPath()
    context.arc(0, -18, 13, 0.2, Math.PI - 0.2)
    context.stroke()
    return
  }
  if (form === 'flexi-shark') {
    polygon(context, [[-27, -17], [-17, -28], [1, -31], [19, -25], [28, -18], [17, -9], [-14, -9]], color, '#e0f7f2')
    polygon(context, [[-1, -28], [6, -43], [13, -26]], '#83b9c0', '#e0f7f2')
    polygon(context, [[8, -12], [19, -1], [4, -9]], '#83b9c0', '#e0f7f2')
    eyes(context, -26, eyeColor, 10)
    context.fillStyle = '#392f38'
    context.beginPath()
    context.moveTo(9, -16)
    context.lineTo(24, -14)
    context.lineTo(11, -10)
    context.closePath()
    context.fill()
    for (let tooth = 0; tooth < 3; tooth += 1) {
      polygon(context, [[12 + tooth * 3, -15], [14 + tooth * 3, -12], [16 + tooth * 3, -15]], '#fff4db', '#fff4db')
    }
    return
  }
  for (let segment = 0; segment < 7; segment += 1) {
    const x = -23 + segment * 7
    const y = -20 + Math.sin(time * 3 + phase + segment * 0.7) * 8
    context.fillStyle = segment % 2 ? '#78bfa8' : color
    context.beginPath()
    context.ellipse(x, y, 6, 5, 0, 0, Math.PI * 2)
    context.fill()
  }
  context.fillStyle = color
  context.beginPath()
  context.arc(-25, -24, 8, 0, Math.PI * 2)
  context.fill()
  eyes(context, -26, eyeColor, 3)
  context.strokeStyle = '#ff9a83'
  context.lineWidth = 2
  context.beginPath()
  context.moveTo(-31, -19)
  context.lineTo(-38, -15 + Math.sin(time * 5) * 2)
  context.stroke()
}

function drawFigure(context, form, color, eyeColor, stride) {
  const modular = form === 'modular-figure'
  const custom = form === 'custom-character'
  const headColor = custom ? '#e8c6aa' : '#ccd1c7'
  if (modular) {
    context.fillStyle = headColor
    context.fillRect(-10, -50, 20, 17)
    context.fillStyle = color
    context.fillRect(-13, -31, 26, 18)
    context.fillRect(-21, -29, 8, 16)
    context.fillRect(13, -29, 8, 16)
    context.fillStyle = '#d6bd8e'
    for (const [x, y] of [[-10, -31], [10, -31], [-7, -12], [7, -12], [-20, -14], [20, -14]]) {
      context.beginPath()
      context.arc(x, y, 3, 0, Math.PI * 2)
      context.fill()
    }
  } else {
    context.fillStyle = headColor
    context.beginPath()
    context.arc(0, -42, custom ? 12 : 10, 0, Math.PI * 2)
    context.fill()
    context.fillStyle = color
    polygon(context, [[-12, -29], [0, -34], [12, -29], [14, -11], [-14, -11]], color)
    context.strokeStyle = color
    context.lineWidth = 5
    context.beginPath()
    context.moveTo(-10, -26)
    context.lineTo(-20, -15 + stride)
    context.moveTo(10, -26)
    context.lineTo(20, -15 - stride)
    context.stroke()
    if (custom) {
      context.strokeStyle = '#d5ba88'
      context.lineWidth = 2
      context.beginPath()
      context.moveTo(-5, -55)
      context.lineTo(-9, -62)
      context.moveTo(5, -55)
      context.lineTo(9, -62)
      context.stroke()
    }
  }
  eyes(context, -43, eyeColor, 5)
}

function drawLayeredArt(context, color, eyeColor) {
  context.fillStyle = '#d7ded3'
  context.fillRect(-25, -53, 50, 45)
  context.strokeStyle = '#f8f5e8'
  context.lineWidth = 3
  context.strokeRect(-25, -53, 50, 45)
  const layers = ['#f6b86e', '#f18b72', '#8bd2b1', '#79afcf', '#aaa0d7']
  layers.forEach((layer, index) => {
    context.fillStyle = layer
    context.fillRect(-19, -47 + index * 7, 38, 7)
  })
  polygon(context, [[-13, -16], [0, -37], [13, -16]], color, '#f4f3e9')
  eyes(context, -26, eyeColor, 5)
}

export function drawPrintedMonster(context, {
  x,
  y,
  form,
  time,
  phase = 0,
  scale = 1,
  hostile = false,
  health = 1,
  maxHealth = 1,
  flying = false,
  color = '#90c5ed',
}) {
  const eyeColor = hostile ? '#ff5266' : '#17252a'
  const stride = Math.sin(time * 7 + phase) * 3
  context.save()
  context.translate(x, y)
  context.scale(scale, scale)

  if (!flying && !['calibration-cube', 'flexi-snake', 'flexi-animal', 'flexi-shark', 'axolotl'].includes(form)) {
    context.strokeStyle = color
    context.lineWidth = 4
    context.beginPath()
    context.moveTo(-8, -8)
    context.lineTo(-10 + stride, -1)
    context.moveTo(8, -8)
    context.lineTo(10 - stride, -1)
    context.stroke()
  }

  if (form === 'calibration-cube') drawCalibrationCube(context, color, stride, flying)
  else if (form === 'cube-20mm') drawCube(context, color, eyeColor, 0.76)
  else if (form === 'temperature-tower') {
    for (let layer = 0; layer < 5; layer += 1) {
      const width = 31 - layer * 2.8
      context.fillStyle = layer % 2 ? '#708ca3' : color
      context.fillRect(-width / 2, -10 - layer * 7, width, 7)
    }
    context.fillStyle = '#e1f2ed'
    context.font = '700 5px monospace'
    context.textAlign = 'center'
    context.fillText('TEMP', 0, -43)
    eyes(context, -17, eyeColor, 5)
  } else if (form.includes('benchy')) drawBenchy(context, form, color, eyeColor, phase)
  else if (form === 'fidget-spinner') drawSpinner(context, time, phase, color, eyeColor)
  else if (form === 'infinity-cube') {
    context.save()
    context.translate(0, -29)
    context.rotate(Math.sin(time * 1.5 + phase) * 0.2)
    context.strokeStyle = color
    context.lineWidth = 8
    context.strokeRect(-16, -16, 22, 22)
    context.strokeRect(-5, -7, 22, 22)
    context.fillStyle = '#d9cfff'
    context.fillRect(-5, -5, 6, 6)
    context.restore()
    eyes(context, -30, eyeColor, 5)
  } else if (form === 'fidget-clicker') {
    context.fillStyle = color
    context.beginPath()
    context.roundRect(-22, -39, 44, 28, 6)
    context.fill()
    context.fillRect(-17, -16, 8, 8)
    context.fillRect(9, -16, 8, 8)
    context.fillStyle = '#efe8ff'
    context.beginPath()
    context.arc(0, -30 + Math.sin(time * 9 + phase) * 2, 8, 0, Math.PI * 2)
    context.fill()
    eyes(context, -31, eyeColor, 6)
  } else if (['sproutling', 'low-poly-figure', 'mini-character'].includes(form)) {
    drawCharacter(context, form, color, eyeColor, stride)
  } else if (['articulated-octopus', 'flexi-animal', 'flexi-dragon', 'crystal-dragon', 'articulated-dragon', 'multicolor-dragon'].includes(form)) {
    drawArticulated(context, form, time, phase, color, eyeColor)
  } else if (form === 'dragon-egg') drawEgg(context, color, eyeColor)
  else if (['torture-toaster', 'print-in-place-gears', 'mechanical-toy'].includes(form)) {
    drawMechanical(context, form, time, color, eyeColor)
  } else if (['axolotl', 'flexi-frog', 'flexi-shark', 'flexi-snake'].includes(form)) {
    drawAnimals(context, form, time, phase, color, eyeColor)
  } else if (['jointed-figure', 'modular-figure', 'custom-character'].includes(form)) {
    drawFigure(context, form, color, eyeColor, stride)
  } else if (form === 'layered-relief') drawLayeredArt(context, color, eyeColor)
  else if (form === 'multicolor-animal') {
    const bands = ['#ee857e', '#edbd69', '#8dc995', '#7abbd5', '#aa99d7']
    bands.forEach((band, index) => {
      context.fillStyle = band
      context.beginPath()
      context.ellipse(-12 + index * 6, -25 + Math.sin(time * 2 + phase + index) * 2, 8, 7, 0, 0, Math.PI * 2)
      context.fill()
    })
    polygon(context, [[-22, -27], [-31, -35], [-23, -18]], color, '#eaf5ef')
    eyes(context, -29, eyeColor, 7)
  }

  if (flying && !form.includes('dragon') && !['fidget-spinner', 'print-in-place-gears'].includes(form)) {
    const flap = Math.sin(time * 15 + phase) * 5
    context.strokeStyle = color
    context.lineWidth = 2.5
    context.beginPath()
    context.moveTo(-12, -27)
    context.quadraticCurveTo(-25, -39 - flap, -32, -23)
    context.moveTo(12, -27)
    context.quadraticCurveTo(25, -39 + flap, 32, -23)
    context.stroke()
  }

  if (hostile) {
    const barY = form.includes('dragon') ? -72 : -64
    context.fillStyle = 'rgba(255,255,255,.26)'
    context.fillRect(-20, barY, 40, 4)
    context.fillStyle = '#ff5266'
    context.fillRect(-20, barY, 40 * Math.max(0, health / maxHealth), 4)
  }
  context.restore()
}
