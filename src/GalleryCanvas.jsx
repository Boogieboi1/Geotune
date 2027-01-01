import { useEffect, useRef, useState } from 'react'
import './gallery-canvas.css'

const DRAWING_WIDTH = 640
const DRAWING_HEIGHT = 360
const INK_COLORS = ['#17152b', '#e34f9d', '#168d85', '#e38732']

function GalleryCanvas({ project, initialDrawing, onDrawingChange, onExit }) {
  const [ink, setInk] = useState(INK_COLORS[0])
  const [backgroundStatus, setBackgroundStatus] = useState('loading')
  const drawingCanvasRef = useRef(null)
  const backgroundImageRef = useRef(null)
  const isDrawingRef = useRef(false)
  const keyboardPointRef = useRef({ x: DRAWING_WIDTH / 2, y: DRAWING_HEIGHT / 2 })

  useEffect(() => {
    const canvas = drawingCanvasRef.current
    const context = canvas?.getContext('2d')
    if (!canvas || !context || !project) {
      setBackgroundStatus('error')
      return
    }

    canvas.focus()
    const pixelRatio = Math.min(window.devicePixelRatio || 1, 2)
    canvas.width = DRAWING_WIDTH * pixelRatio
    canvas.height = DRAWING_HEIGHT * pixelRatio
    context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0)
    context.clearRect(0, 0, DRAWING_WIDTH, DRAWING_HEIGHT)
    context.lineCap = 'square'
    context.lineJoin = 'miter'
    backgroundImageRef.current = null
    let cancelled = false
    setBackgroundStatus('loading')
    const saved = initialDrawing ? new Image() : null
    const restoreSavedDrawing = () => {
      if (!saved) {
        setBackgroundStatus('ready')
        return
      }
      saved.onload = () => {
        saved.onload = null
        saved.onerror = null
        if (!cancelled) {
          context.drawImage(saved, 0, 0, DRAWING_WIDTH, DRAWING_HEIGHT)
          setBackgroundStatus('ready')
        }
      }
      saved.onerror = () => {
        saved.onload = null
        saved.onerror = null
        if (!cancelled) {
          setBackgroundStatus('error')
          console.error('Could not restore this project iteration; the original project remains available.')
        }
      }
      saved.src = initialDrawing
    }

    if (project.kind === 'blank-canvas') {
      backgroundImageRef.current = { kind: 'blank' }
      context.fillStyle = '#fff'
      context.fillRect(0, 0, DRAWING_WIDTH, DRAWING_HEIGHT)
      restoreSavedDrawing()
      return () => {
        cancelled = true
        if (saved) {
          saved.onload = null
          saved.onerror = null
        }
      }
    }

    if (!project.src) {
      setBackgroundStatus('error')
      return
    }
    const original = new Image()
    const drawOriginal = () => {
      context.fillStyle = '#fff'
      context.fillRect(0, 0, DRAWING_WIDTH, DRAWING_HEIGHT)
      const scale = Math.max(
        DRAWING_WIDTH / original.naturalWidth,
        DRAWING_HEIGHT / original.naturalHeight,
      )
      const sourceWidth = DRAWING_WIDTH / scale
      const sourceHeight = DRAWING_HEIGHT / scale
      context.drawImage(
        original,
        (original.naturalWidth - sourceWidth) / 2,
        (original.naturalHeight - sourceHeight) / 2,
        sourceWidth,
        sourceHeight,
        0,
        0,
        DRAWING_WIDTH,
        DRAWING_HEIGHT,
      )
    }
    original.onload = () => {
      original.onload = null
      original.onerror = null
      if (cancelled) return
      backgroundImageRef.current = original
      drawOriginal()
      restoreSavedDrawing()
    }
    original.onerror = () => {
      original.onload = null
      original.onerror = null
      if (!cancelled) {
        setBackgroundStatus('error')
        console.error(`Could not load project image for editing: ${project.src}`)
      }
    }
    original.src = project.src
    return () => {
      cancelled = true
      original.onload = null
      original.onerror = null
      if (saved) {
        saved.onload = null
        saved.onerror = null
      }
    }
  }, [initialDrawing, project?.kind, project?.src])

  const persistDrawing = () => {
    const canvas = drawingCanvasRef.current
    if (canvas && backgroundStatus === 'ready') onDrawingChange(canvas.toDataURL('image/png'))
  }

  const getDrawingPoint = (event) => {
    const bounds = drawingCanvasRef.current.getBoundingClientRect()
    if (!bounds.width || !bounds.height) return { x: 0, y: 0 }
    return {
      x: ((event.clientX - bounds.left) / bounds.width) * DRAWING_WIDTH,
      y: ((event.clientY - bounds.top) / bounds.height) * DRAWING_HEIGHT,
    }
  }

  const startDrawing = (event) => {
    if (backgroundStatus !== 'ready') return
    event.preventDefault()
    const canvas = drawingCanvasRef.current
    const point = getDrawingPoint(event)
    const context = canvas.getContext('2d')
    context.strokeStyle = ink
    context.lineWidth = 8
    context.beginPath()
    context.moveTo(point.x, point.y)
    context.lineTo(point.x + 0.1, point.y + 0.1)
    context.stroke()
    keyboardPointRef.current = point
    isDrawingRef.current = true
    canvas.setPointerCapture(event.pointerId)
  }

  const continueDrawing = (event) => {
    if (!isDrawingRef.current) return
    const point = getDrawingPoint(event)
    const context = drawingCanvasRef.current.getContext('2d')
    context.strokeStyle = ink
    context.lineWidth = 8
    context.beginPath()
    context.moveTo(keyboardPointRef.current.x, keyboardPointRef.current.y)
    context.lineTo(point.x, point.y)
    context.stroke()
    keyboardPointRef.current = point
  }

  const stopDrawing = () => {
    if (!isDrawingRef.current) return
    isDrawingRef.current = false
    persistDrawing()
  }

  const drawWithKeyboard = (event) => {
    const directions = {
      ArrowLeft: [-12, 0],
      ArrowRight: [12, 0],
      ArrowUp: [0, -12],
      ArrowDown: [0, 12],
    }
    const direction = directions[event.key]
    if (!direction || backgroundStatus !== 'ready') return
    event.preventDefault()
    const start = keyboardPointRef.current
    const next = {
      x: Math.max(0, Math.min(DRAWING_WIDTH, start.x + direction[0])),
      y: Math.max(0, Math.min(DRAWING_HEIGHT, start.y + direction[1])),
    }
    const context = drawingCanvasRef.current.getContext('2d')
    context.strokeStyle = ink
    context.lineWidth = 8
    context.beginPath()
    context.moveTo(start.x, start.y)
    context.lineTo(next.x, next.y)
    context.stroke()
    keyboardPointRef.current = next
    persistDrawing()
  }

  const clearDrawing = () => {
    const context = drawingCanvasRef.current?.getContext('2d')
    if (!context || !backgroundImageRef.current) return
    context.fillStyle = '#fff'
    context.fillRect(0, 0, DRAWING_WIDTH, DRAWING_HEIGHT)
    if (project?.kind !== 'blank-canvas') {
      const image = backgroundImageRef.current
      const scale = Math.max(
        DRAWING_WIDTH / image.naturalWidth,
        DRAWING_HEIGHT / image.naturalHeight,
      )
      const sourceWidth = DRAWING_WIDTH / scale
      const sourceHeight = DRAWING_HEIGHT / scale
      context.drawImage(
        image,
        (image.naturalWidth - sourceWidth) / 2,
        (image.naturalHeight - sourceHeight) / 2,
        sourceWidth,
        sourceHeight,
        0,
        0,
        DRAWING_WIDTH,
        DRAWING_HEIGHT,
      )
    }
    keyboardPointRef.current = { x: DRAWING_WIDTH / 2, y: DRAWING_HEIGHT / 2 }
    setBackgroundStatus('ready')
    onDrawingChange(drawingCanvasRef.current.toDataURL('image/png'))
  }

  const trapTab = (event) => {
    if (event.key !== 'Tab') return
    const controls = event.currentTarget.querySelectorAll('button:not([disabled]), canvas[tabindex="0"]')
    const first = controls[0]
    const last = controls[controls.length - 1]
    if (!first || !last) return
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault()
      last.focus()
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault()
      first.focus()
    }
  }

  return (
    <div className="gallery-canvas-overlay">
      <section
        className="gallery-canvas-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="gallery-canvas-title"
        tabIndex={-1}
        onKeyDown={trapTab}
      >
        <header className="gallery-canvas-header">
          <div>
            <p>GEOTUNE ARCHIVE · WAVE 02</p>
            <h2 id="gallery-canvas-title">
              {project?.kind === 'blank-canvas'
                ? 'YOUR CANVAS · ITERATION'
                : `PROJECT ${String((project?.projectIndex ?? -1) + 1).padStart(2, '0')} · ITERATION`}
            </h2>
          </div>
          <button type="button" onClick={onExit}>RETURN TO GALLERY</button>
        </header>
        <canvas
          ref={drawingCanvasRef}
          className="gallery-canvas-board"
          aria-label={project?.kind === 'blank-canvas'
            ? 'Blank drawing canvas. Drag with a mouse or finger to paint. Focus it and use the arrow keys to draw with the keyboard.'
            : 'Project iteration canvas. Drag with a mouse or finger to draw over the project. Focus it and use the arrow keys to draw with the keyboard.'}
          aria-describedby="gallery-canvas-help"
          tabIndex={0}
          aria-disabled={backgroundStatus !== 'ready'}
          onPointerDown={startDrawing}
          onPointerMove={continueDrawing}
          onPointerUp={stopDrawing}
          onPointerCancel={stopDrawing}
          onLostPointerCapture={stopDrawing}
          onKeyDown={drawWithKeyboard}
        >
          {project?.kind === 'blank-canvas'
            ? 'Blank drawing canvas. Use the pointer or arrow keys to paint.'
            : 'Project drawing canvas. Use the pointer or arrow keys to draw over the project.'}
        </canvas>
        <p id="gallery-canvas-help">
          {backgroundStatus === 'loading'
            ? project?.kind === 'blank-canvas' ? 'PREPARING CANVAS…' : 'LOADING PROJECT…'
            : backgroundStatus === 'error'
              ? backgroundImageRef.current
                ? project?.kind === 'blank-canvas'
                  ? 'ITERATION ERROR · RESET CANVAS TO CONTINUE'
                  : 'ITERATION ERROR · RESET TO ORIGINAL TO CONTINUE'
                : 'PROJECT COULD NOT BE LOADED · RETURN AND TRY AGAIN'
              : project?.kind === 'blank-canvas'
                ? 'PAINT ON THE BLANK CANVAS · ARROW KEYS TO PIXEL-BY-PIXEL'
                : 'DRAG TO DRAW · ARROW KEYS TO PIXEL-BY-PIXEL'}
        </p>
        <div className="gallery-canvas-tools">
          <div className="gallery-canvas-palette" aria-label="Ink color">
            {INK_COLORS.map((color, index) => (
              <button
                key={color}
                className={ink === color ? 'is-selected' : ''}
                type="button"
                style={{ '--ink-color': color }}
                aria-label={`Select ink color ${index + 1}`}
                aria-pressed={ink === color}
                onClick={() => setInk(color)}
              />
            ))}
          </div>
          <button
            className="gallery-canvas-clear"
            type="button"
            onClick={clearDrawing}
            disabled={backgroundStatus === 'loading' || !backgroundImageRef.current}
          >
            {project?.kind === 'blank-canvas' ? 'RESET CANVAS' : 'RESET TO ORIGINAL'}
          </button>
        </div>
      </section>
    </div>
  )
}

export default GalleryCanvas
