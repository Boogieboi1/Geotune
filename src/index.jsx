import './style.css'
import './site.css'
import './projects.css'
import './projects-grid.css'
import './print.css'
import './settings.css'
import ReactDOM from 'react-dom/client'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { GizmoHelper, GizmoViewport, OrbitControls } from '@react-three/drei'
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { OBJLoader } from 'three/examples/jsm/loaders/OBJLoader.js'
import { STLLoader } from 'three/examples/jsm/loaders/STLLoader.js'
import { ThreeMFLoader } from 'three/examples/jsm/loaders/3MFLoader.js'
import { configureModelLoader } from './model-loaders.js'
import { SANDBOX_WORLD_WIDTH_MULTIPLIER } from './sandbox-world.js'
import { getSandboxFlakeHorizontalLimit, getSandboxTargetScreenX } from './sandbox-target-position.js'
import { getSandboxFlakeRenderScale } from './sandbox-flake-scale.js'

let sandboxGameModule
function loadSandboxGame() {
  if (!sandboxGameModule) sandboxGameModule = import('./SandboxGame.jsx')
  return sandboxGameModule
}

function preloadSandboxGame() {
  void loadSandboxGame().catch((error) => {
    console.error('Failed to preload Sandbox', error)
  })
}

const SandboxGame = lazy(loadSandboxGame)
const Experience = lazy(() => import('./Experience.jsx'))
const Leva = lazy(() => import('leva').then((module) => ({ default: module.Leva })))

const PERSONAL_MODELS = [
  {
    id: 'bamix',
    title: 'Bamix Holder',
    url: '/models/Bamix_Holder.glb',
    text: 'A replacement holder for a Bamix hand blender, designed as a functional 3D-printed part.',
  },
  {
    id: 'knife',
    title: 'Knife Magnetic Holder',
    url: '/models/knife_good.glb',
    text: 'A magnetic knife holder designed to attach to the refrigerator, using standardized blades.',
  },
  {
    id: 'fidget',
    title: 'Fidget spinner squashball holder',
    url: '/models/fidget_squash.glb',
    text: 'A fidget spinner with a squash twist',
  },
  {
    id: 'houtrust',
    title: 'Houtrust Squash ball case',
    url: '/models/Houtrust_Squashcase.glb',
    text: 'A custom squash ball case with custom text for the Houtrust.',
  },
  {
    id: 'kas',
    title: 'Greenhouse structure',
    url: '/models/Kas_Donnie.glb',
    text: 'Structure for a small greenhouse on a balcony.',
  },
  {
    id: 'mosquito table',
    title: 'Mosquito',
    url: '/models/mosquito.glb',
    text: 'A detailed insect model for visual presentation and product contexts.',
  },
  {
    id: 'rail',
    title: 'Rail Crossing',
    url: '/models/Rail_Kruising.glb',
    text: 'A rail-crossing model created as a technical design and 3D-printable part.',
  },
  {
    id: 'cablegutter',
    title: 'Cable gutter with integrated hinge',
    url: '/models/Cablegutter with integrated hinge.glb',
    text: 'A cable gutter with an integrated hinge for cable management.',
  },
  {
    id: 'mini-planter',
    title: 'Mini planter',
    url: '/models/Mini planter.glb',
    text: 'A compact planter for small plants.',
  },
  {
    id: 'mx-feet',
    title: 'MX mechanical replacement feet',
    url: '/models/Mx mechanical replacement feet.glb',
    text: 'Replacement feet for an MX mechanical keyboard.',
  },
  {
    id: 'rc-car',
    title: 'RC car',
    url: '/models/Rccar.glb',
    text: 'A detailed RC car model for display.',
  },
  {
    id: 'beamermount',
    title: 'Beamermount',
    url: '/models/beamermount.glb',
    text: 'A mounting part designed to hold a projector.',
  },
  {
    id: 'flutepeppe',
    title: 'Flute',
    url: '/models/flutepeppe.glb',
    text: 'A Functional flute model.',
  },
  {
    id: 'grenade-vase',
    title: 'Grenade vase',
    url: '/models/grenadevase.glb',
    text: 'A grenade inspired decorative vase.',
  },
  {
    id: 'planter-frame',
    title: 'Planter frame',
    url: '/models/plantenbak frame.glb',
    text: 'A frame for a planter or raised planting container.',
  },
  {
    id: 'squash racket',
    title: 'Squash racket',
    url: '/models/squashracket.glb',
    text: 'A squash racket used as part of a trophy.',
  },
  {
    id: 'Shark Coffee table',
    title: 'Shark Coffee table',
    url: '/models/Shark Coffee table.glb',
    text: 'A Design of a coffee table in the shape of the jaws of a shark',
  },
]

const PERSONAL_MODEL_IDS = PERSONAL_MODELS.map((model) => model.id)
const getPersonalModelIndex = (type) => PERSONAL_MODELS.findIndex((model) => model.id === type)
const TOP_SPAWN_Y = 6.8

function useEscapeKey(onEscape, enabled = true) {
  useEffect(() => {
    if (!enabled) return undefined

    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        onEscape()
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [enabled, onEscape])
}

function createFlake(index, count, initial = false) {
  return {
    type: PERSONAL_MODEL_IDS[index % PERSONAL_MODEL_IDS.length],
    x: (Math.random() - 0.5) * 13.2,
    y: initial
      ? -4.8 + (index / Math.max(count - 1, 1)) * 11.3 + (Math.random() - 0.5) * 0.16
      : TOP_SPAWN_Y + (Math.random() - 0.5) * 0.16,
    z: (Math.random() - 0.5) * 7,
    rx: Math.random() * Math.PI,
    ry: Math.random() * Math.PI,
    rz: Math.random() * Math.PI,
    speed: 0.34 + Math.random() * 0.28,
    drift: 0.28 + Math.random() * 0.8,
    spin: 0.16 + Math.random() * 0.38,
    phase: Math.random() * Math.PI * 2,
  }
}

function randomFlakeX(camera, z, width, height, worldWidthMultiplier) {
  if (worldWidthMultiplier === 1) return (Math.random() - 0.5) * 12
  return (Math.random() * 2 - 1) * getSandboxFlakeHorizontalLimit(
    camera.fov,
    camera.position.z - z,
    width,
    height,
  )
}

const PRIMITIVES = {
  sphere: {
    title: 'Sphere',
    text: 'A perfectly round shape with a soft balance. Ideal for buttons, decorative parts, and organic details.',
  },
  torus: {
    title: 'Torus',
    text: 'A robust ring shape that works well for machine parts, handles, and circular structures.',
  },
  box: {
    title: 'Cube',
    text: 'Clean, functional, and easy to customize. A basic shape for enclosures, connectors, and prototypes.',
  },
  cone: {
    title: 'Cone',
    text: 'A clear transition from wide to narrow. Suitable for accessories, markers, and aerodynamic shapes.',
  },
  ...Object.fromEntries(PERSONAL_MODELS.map(({ id, title, text }) => [id, { title, text }])),
}

const gltfLoader = new GLTFLoader()
const modelLoadCache = new Map()
const loadedModelCache = new Map()

function loadModel(url, renderer) {
  configureModelLoader(gltfLoader, renderer)

  let load = modelLoadCache.get(url)
  if (!load) {
    load = new Promise((resolve, reject) => {
      gltfLoader.load(url, (gltf) => {
        loadedModelCache.set(url, gltf.scene)
        resolve(gltf)
      }, undefined, reject)
    })
    modelLoadCache.set(url, load)
    load.catch(() => {
      if (modelLoadCache.get(url) === load) modelLoadCache.delete(url)
    })
  }
  return load
}

function PersonalModel({ hovered = false, showMaterials = false, modelRef, scale = 1, modelIndex = 0, onLoaded }) {
  const { gl } = useThree()
  const [loadedScene, setLoadedScene] = useState(
    () => loadedModelCache.get(PERSONAL_MODELS[modelIndex].url) || null
  )

  useEffect(() => {
    let disposed = false
    const url = PERSONAL_MODELS[modelIndex].url
    const cachedScene = loadedModelCache.get(url)
    if (cachedScene) {
      setLoadedScene(cachedScene)
      return () => { disposed = true }
    }

    loadModel(url, gl).then((gltf) => {
      if (!disposed) setLoadedScene(gltf.scene)
    }).catch((error) => {
      if (!disposed) {
        console.error(`Failed to load 3D model from ${url}.`, error)
        onLoaded?.()
      }
    })
    return () => { disposed = true }
  }, [modelIndex, gl, onLoaded])

  const model = useMemo(() => {
    if (!loadedScene) return null
    const clone = loadedScene.clone(true)
    clone.updateMatrixWorld(true)

    const visibleBounds = new THREE.Box3()
    clone.traverse((child) => {
      if (!child.isMesh || !child.visible) return
      const childBounds = new THREE.Box3().setFromObject(child, true)
      if (!childBounds.isEmpty()) visibleBounds.union(childBounds)
    })

    const bounds = visibleBounds.isEmpty()
      ? new THREE.Box3().setFromObject(clone)
      : visibleBounds
    const size = bounds.getSize(new THREE.Vector3())
    const center = bounds.getCenter(new THREE.Vector3())
    const largestSide = Math.max(size.x, size.y, size.z)

    const normalizedScale = largestSide > 0 ? scale / largestSide : scale
    clone.position.sub(center).multiplyScalar(normalizedScale)
    clone.scale.setScalar(normalizedScale)

    if (!showMaterials) {
      const greyMaterial = new THREE.MeshStandardMaterial({
        color: '#dfe3dd',
        roughness: 0.48,
        metalness: 0.08,
      })
      clone.traverse((child) => {
        if (child.isMesh) {
          child.material = greyMaterial
          child.castShadow = false
          child.receiveShadow = false
        }
      })
    }

    if (showMaterials) {
      clone.traverse((child) => {
        if (child.isMesh) {
          const materials = Array.isArray(child.material) ? child.material : [child.material]
          materials.forEach((material) => {
            if (material.isMeshStandardMaterial || material.isMeshPhysicalMaterial) {
              material.envMapIntensity = 1.8
              if (modelIndex === 1) {
                material.color.set('#444843')
                material.emissive?.set('#111310')
                material.emissiveIntensity = 0.15
              }
              material.needsUpdate = true
            }
          })
        }
      })
    }

    clone.updateMatrixWorld(true)
    return clone
  }, [loadedScene, scale, showMaterials, modelIndex])

  useEffect(() => {
    if (model) onLoaded?.()
  }, [model, onLoaded])

  if (!model) return null
  return <primitive ref={modelRef} object={model} />
}

function PrimitiveFlake({ type, initial, onOpen, registry, id, settings, fallOnViewer = false, worldWidthMultiplier = 1, sandboxTargetsRef, sandboxCameraXRef, sandboxWaveActiveRef }) {
  const mesh = useRef()
  const destroyed = useRef(false)
  const destroyedAt = useRef(0)
  const worldPosition = useRef(new THREE.Vector3())
  const projectedPosition = useRef(new THREE.Vector3())
  const projectedEdge = useRef(new THREE.Vector3())
  const screenPosition = useRef({ x: 0, y: 0, radius: 0 })
  const isPersonalModel = PERSONAL_MODEL_IDS.includes(type)
  const [modelReady, setModelReady] = useState(!isPersonalModel)
  const markModelReady = useCallback(() => setModelReady(true), [])
  const [hovered, setHovered] = useState(false)
  const hoverTimer = useRef(null)
  const hoverScale = useRef(settings.modelScale)
  const dragging = useRef(false)
  const dragMoved = useRef(false)
  const dragStart = useRef({ x: 0, y: 0 })
  const dragVelocity = useRef({ x: 0, y: 0 })
  const previousPosition = useRef(new THREE.Vector3())
  const velocity = useRef({ x: 0, y: 0 })
  const spawnAge = useRef(0)
  const { camera, raycaster, pointer } = useThree()
  const dragPlane = useMemo(() => new THREE.Plane(new THREE.Vector3(0, 0, 1), -initial.z), [initial.z])
  const dragPoint = useMemo(() => new THREE.Vector3(), [])

  useEffect(() => {
    if (!sandboxTargetsRef) return
    if (hoverTimer.current) clearTimeout(hoverTimer.current)
    setHovered(false)
    document.body.style.cursor = 'default'
  }, [sandboxTargetsRef])

  useFrame((state, delta) => {
    if (!mesh.current || !modelReady) return
    if (sandboxWaveActiveRef?.current) {
      sandboxTargetsRef?.current.delete(id)
      return
    }
    if (destroyed.current) {
      if (state.clock.elapsedTime - destroyedAt.current < 0.72) return
      destroyed.current = false
      mesh.current.visible = true
      const spawnZ = fallOnViewer ? -8 + (Math.random() - 0.5) * 2 : initial.z
      mesh.current.position.set(
        randomFlakeX(camera, spawnZ, state.size.width, state.size.height, worldWidthMultiplier),
        TOP_SPAWN_Y + (Math.random() - 0.5) * 0.16,
        spawnZ,
      )
      mesh.current.rotation.set(initial.rx, initial.ry, initial.rz)
      spawnAge.current = 0
      velocity.current.x = 0
      velocity.current.y = 0
    }
    spawnAge.current += delta

    const targetScale = getSandboxFlakeRenderScale(settings.modelScale, {
      inSandbox: Boolean(sandboxTargetsRef),
      hovered: hovered || dragging.current,
    })
    hoverScale.current = THREE.MathUtils.lerp(
      hoverScale.current,
      targetScale,
      1 - Math.exp(-delta * 5.5)
    )
    mesh.current.scale.setScalar(hoverScale.current)

    if (dragging.current) {
      previousPosition.current.copy(mesh.current.position)
      raycaster.setFromCamera(pointer, camera)
      if (raycaster.ray.intersectPlane(dragPlane, dragPoint)) {
        mesh.current.position.x = THREE.MathUtils.lerp(mesh.current.position.x, dragPoint.x, 1 - Math.exp(-delta * 14))
        mesh.current.position.y = THREE.MathUtils.lerp(mesh.current.position.y, dragPoint.y, 1 - Math.exp(-delta * 14))

        dragVelocity.current.x = THREE.MathUtils.clamp((mesh.current.position.x - previousPosition.current.x) / Math.max(delta, 0.001), -7, 7)
        dragVelocity.current.y = THREE.MathUtils.clamp((mesh.current.position.y - previousPosition.current.y) / Math.max(delta, 0.001), -7, 7)
      }
    } else if (!settings.paused) {
      mesh.current.position.y -= delta * (initial.speed * 0.45 * settings.fallSpeed * (settings.reduceMotion ? 0.35 : 1))
      if (fallOnViewer) {
        mesh.current.position.z += delta * (0.34 + initial.speed * 0.22)
      }
      mesh.current.position.x += Math.sin(state.clock.elapsedTime * initial.drift * settings.driftSpeed + initial.phase) * delta * (0.018 * settings.driftSpeed)
      mesh.current.position.x += velocity.current.x * delta
      mesh.current.position.y += velocity.current.y * delta
      velocity.current.x *= Math.pow(0.42, delta)
      velocity.current.y *= Math.pow(0.55, delta)

      mesh.current.rotation.z += velocity.current.x * delta * 0.28
    }

    if (!settings.paused) {
      mesh.current.rotation.x += delta * initial.spin * settings.spinSpeed
      mesh.current.rotation.y += delta * initial.spin * 0.7 * settings.spinSpeed
    }

    const horizontalLimit = worldWidthMultiplier > 1
      ? getSandboxFlakeHorizontalLimit(
        camera.fov,
        camera.position.z - mesh.current.position.z,
        state.size.width,
        state.size.height,
      )
      : 6.2
    if (mesh.current.position.x > horizontalLimit) {
      mesh.current.position.x = horizontalLimit
      velocity.current.x = -Math.abs(velocity.current.x) * 0.45
    } else if (mesh.current.position.x < -horizontalLimit) {
      mesh.current.position.x = -horizontalLimit
      velocity.current.x = Math.abs(velocity.current.x) * 0.45
    }

    if (mesh.current.position.y < -5.8) {
      if (Math.abs(velocity.current.y) > 0.6) {
        mesh.current.position.y = -5.8
        velocity.current.y = Math.abs(velocity.current.y) * 0.38
      } else {
        mesh.current.position.y = TOP_SPAWN_Y + (Math.random() - 0.5) * 0.16
        if (fallOnViewer) mesh.current.position.z = -8 + (Math.random() - 0.5) * 2
        mesh.current.position.x = randomFlakeX(
          camera,
          mesh.current.position.z,
          state.size.width,
          state.size.height,
          worldWidthMultiplier,
        )
        spawnAge.current = 0
        velocity.current.x = 0
        velocity.current.y = 0
      }
    }

    if (fallOnViewer && mesh.current.position.z > 7.8) {
      mesh.current.position.z = -8 + (Math.random() - 0.5) * 2
      mesh.current.position.y = TOP_SPAWN_Y + (Math.random() - 0.5) * 0.16
      mesh.current.position.x = randomFlakeX(
        camera,
        mesh.current.position.z,
        state.size.width,
        state.size.height,
        worldWidthMultiplier,
      )
      spawnAge.current = 0
    }

    if (fallOnViewer) {
      const opacity = THREE.MathUtils.smoothstep(spawnAge.current, 0, 1.15)
      mesh.current.traverse((child) => {
        if (!child.isMesh) return
        const materials = Array.isArray(child.material) ? child.material : [child.material]
        materials.forEach((material) => {
          material.transparent = true
          material.depthWrite = true
          material.opacity = opacity
          material.needsUpdate = true
        })
      })
    }

    const upperLimit = TOP_SPAWN_Y
    if (mesh.current.position.y > upperLimit) {
      mesh.current.position.y = upperLimit
      velocity.current.y = -Math.abs(velocity.current.y) * 0.35
    }

    registry.current[id] = { mesh: mesh.current, dragging: dragging.current, velocity: velocity.current, scale: settings.modelScale }

    for (let index = 0; index < registry.current.length; index++) {
      const other = registry.current[index]
      if (!other || other.mesh === mesh.current) continue

      const dx = other.mesh.position.x - mesh.current.position.x
      const dy = other.mesh.position.y - mesh.current.position.y
      const distance = Math.sqrt(dx * dx + dy * dy)
      const ownRadius = (type === 'aquarium' || type === 'bamix' || type === 'knife' ? 0.38 : 0.30) * hoverScale.current
      const otherScale = other.scale || 1
      const collisionRadius = ownRadius + 0.30 * otherScale

      const zDistance = Math.abs(mesh.current.position.z - (other.mesh.position.z || 0))
      if (zDistance > 1.25) continue

      if (distance < collisionRadius) {
        const safeDistance = Math.max(distance, 0.05)
        const nx = dx / safeDistance
        const ny = dy / safeDistance
        const overlap = collisionRadius - distance

        const separation = overlap * 0.72
        mesh.current.position.x -= nx * separation
        mesh.current.position.y -= ny * separation
        other.mesh.position.x += nx * separation
        other.mesh.position.y += ny * separation

        if (other.velocity) {
          const ownVelocityX = dragging.current ? dragVelocity.current.x : velocity.current.x
          const ownVelocityY = dragging.current ? dragVelocity.current.y : velocity.current.y
          const relativeX = ownVelocityX - other.velocity.x
          const relativeY = ownVelocityY - other.velocity.y
          const closingSpeed = relativeX * nx + relativeY * ny

          if (closingSpeed > 0) {
            const bounce = 0.48
            const impulse = closingSpeed * bounce
            velocity.current.x -= nx * impulse * 0.5
            velocity.current.y -= ny * impulse * 0.5
            other.velocity.x += nx * impulse * 0.5
            other.velocity.y += ny * impulse * 0.5
          }
        }
      }
    }

    if (sandboxTargetsRef) {
      mesh.current.getWorldPosition(worldPosition.current)
      projectedPosition.current.copy(worldPosition.current).project(camera)
      const screenX = getSandboxTargetScreenX(
        projectedPosition.current.x,
        state.size.width,
        0,
        sandboxCameraXRef?.current || 0,
      )
      const screenY = (1 - projectedPosition.current.y) * 0.5 * state.size.height
      projectedEdge.current.copy(worldPosition.current)
      projectedEdge.current.x += 0.42 * hoverScale.current
      projectedEdge.current.project(camera)
      const radius = Math.max(
        16,
        Math.abs(projectedEdge.current.x - projectedPosition.current.x) * state.size.width * 0.5,
      )

      if (projectedPosition.current.z >= -1 && projectedPosition.current.z <= 1) {
        screenPosition.current = { x: screenX, y: screenY, radius }
        sandboxTargetsRef.current.set(id, {
          ...screenPosition.current,
          isGlb: isPersonalModel,
          push: (direction, force = 5) => {
            if (!mesh.current || destroyed.current || dragging.current) return false
            velocity.current.x = THREE.MathUtils.clamp(
              velocity.current.x + direction * force,
              -9,
              9,
            )
            velocity.current.y = Math.min(5, velocity.current.y + 1.2)
            mesh.current.rotation.z += direction * 0.3
            return true
          },
          hit: () => {
            if (!mesh.current || destroyed.current) return null
            destroyed.current = true
            destroyedAt.current = state.clock.elapsedTime
            mesh.current.visible = false
            sandboxTargetsRef.current.delete(id)
            return { ...screenPosition.current, color: settings.accentColor }
          },
        })
      } else {
        sandboxTargetsRef.current.delete(id)
      }
    }
  })

  useEffect(() => () => {
    sandboxTargetsRef?.current.delete(id)
  }, [id, sandboxTargetsRef])

  const geometry = isPersonalModel
    ? (
        <Suspense fallback={
          null
        }>
          <PersonalModel
            hovered={hovered || dragging.current}
            showMaterials={hovered || dragging.current}
            modelIndex={getPersonalModelIndex(type)}
            scale={0.62}
            onLoaded={markModelReady}
          />
        </Suspense>
      )
    : {
        sphere: <sphereGeometry args={[0.25, 16, 16]} />,
        torus: <torusGeometry args={[0.22, 0.055, 8, 24]} />,
        box: <boxGeometry args={[0.52, 0.52, 0.52]} />,
        cone: <coneGeometry args={[0.27, 0.54, 16]} />,
      }[type]

  const endDrag = (event) => {
    event.stopPropagation()
    dragging.current = false
    if (dragMoved.current) {
      velocity.current.x = dragVelocity.current.x * 1.08
      velocity.current.y = dragVelocity.current.y * 1.08
    } else {
      velocity.current.x = 0
      velocity.current.y = 0
    }
    document.body.style.cursor = hovered ? 'pointer' : 'default'
  }

  return (
    <mesh
      ref={mesh}
      visible={modelReady}
      position={[initial.x, initial.y, initial.z]}
      rotation={[initial.rx, initial.ry, initial.rz]}
      onPointerOver={sandboxTargetsRef ? undefined : (event) => {
        event.stopPropagation()
        if (hoverTimer.current) clearTimeout(hoverTimer.current)
        if (!dragging.current) {
          hoverTimer.current = setTimeout(() => setHovered(true), 55)
          document.body.style.cursor = 'pointer'
        }
      }}
      onPointerOut={sandboxTargetsRef ? undefined : (event) => {
        event.stopPropagation()
        if (hoverTimer.current) clearTimeout(hoverTimer.current)
        if (!dragging.current) {
          hoverTimer.current = setTimeout(() => setHovered(false), 140)
          document.body.style.cursor = 'default'
        }
      }}
      onPointerDown={sandboxTargetsRef ? undefined : (event) => {
        event.stopPropagation()
        dragging.current = true
        dragMoved.current = false
        dragStart.current.x = event.clientX
        dragStart.current.y = event.clientY
        dragVelocity.current.x = 0
        dragVelocity.current.y = 0
        document.body.style.cursor = 'grabbing'
        event.target.setPointerCapture?.(event.pointerId)
      }}
      onPointerMove={sandboxTargetsRef ? undefined : (event) => {
        if (!dragging.current) return
        const distance = Math.hypot(event.clientX - dragStart.current.x, event.clientY - dragStart.current.y)
        if (distance > 5) dragMoved.current = true
      }}
      onPointerUp={sandboxTargetsRef ? undefined : (event) => {
        endDrag(event)
        if (!dragMoved.current) onOpen(type)
        event.target.releasePointerCapture?.(event.pointerId)
      }}
      onPointerCancel={sandboxTargetsRef ? undefined : (event) => {
        endDrag(event)
        event.target.releasePointerCapture?.(event.pointerId)
      }}
    >
      {geometry}
      {isPersonalModel && (
        <mesh>
          <boxGeometry args={[0.78, 0.78, 0.78]} />
          <meshBasicMaterial
            transparent
            opacity={0}
            depthWrite={false}
            colorWrite={false}
          />
        </mesh>
      )}
      {!isPersonalModel && <meshStandardMaterial
        color={hovered || dragging.current ? settings.accentColor : '#dfe3dd'}
        emissive={hovered || dragging.current ? settings.accentColor : '#232820'}
        emissiveIntensity={hovered || dragging.current ? 0.8 : 0.18}
        roughness={0.48}
        metalness={0.08}
      />}
    </mesh>
  )
}

function FallingPrimitives({ onOpen, settings, fallOnViewer = false, sandboxTargetsRef, sandboxCameraXRef, sandboxWaveActiveRef }) {
  const worldWidthMultiplier = SANDBOX_WORLD_WIDTH_MULTIPLIER
  const registry = useRef([])
  const allFlakes = useRef([])
  if (allFlakes.current.length === 0 && settings.rainCount > 0) {
    allFlakes.current = Array.from(
      { length: settings.rainCount },
      (_, index) => createFlake(index, settings.rainCount, true)
    )
  }

  while (allFlakes.current.length < settings.rainCount) {
    allFlakes.current.push(createFlake(allFlakes.current.length, settings.rainCount))
  }

  const flakes = allFlakes.current.slice(0, settings.rainCount)

  return (
    <>
      {flakes.map((flake, index) => (
        <PrimitiveFlake key={index} id={index} type={flake.type} initial={flake} onOpen={onOpen} registry={registry} settings={settings} fallOnViewer={fallOnViewer} worldWidthMultiplier={worldWidthMultiplier} sandboxTargetsRef={sandboxTargetsRef} sandboxCameraXRef={sandboxCameraXRef} sandboxWaveActiveRef={sandboxWaveActiveRef} />
      ))}
    </>
  )
}

function HomepageScene({ onOpen, settings, sandboxTargetsRef, sandboxCameraXRef, sandboxWaveActiveRef }) {
  const sandboxActive = Boolean(sandboxTargetsRef)
  return (
    <Canvas
      dpr={[1, 1]}
      gl={{ antialias: true, alpha: true }}
      camera={{ fov: 42, position: [0, 0, 8], near: 0.1, far: 40 }}
    >
      {!sandboxActive && <color attach="background" args={[settings.sceneColor]} />}
      {!sandboxActive && <fog attach="fog" args={[settings.sceneColor, settings.fogNear, settings.fogFar]} />}
      <ambientLight intensity={settings.ambientLight} />
      <directionalLight position={[4, 6, 5]} intensity={3.2} color="#78aee8" />
      <pointLight position={[-4, -1, 3]} intensity={18} distance={8} color={settings.accentColor} />
      <FallingPrimitives
        onOpen={onOpen}
        settings={settings}
        sandboxTargetsRef={sandboxTargetsRef}
        sandboxCameraXRef={sandboxCameraXRef}
        sandboxWaveActiveRef={sandboxWaveActiveRef}
      />
    </Canvas>
  )
}

function PreviewGeometry({ type, modelRef }) {
  if (PERSONAL_MODEL_IDS.includes(type)) {
    return (
      <PersonalModel
        modelRef={modelRef}
        showMaterials
        modelIndex={getPersonalModelIndex(type)}
        scale={1.8}
      />
    )
  }

  const geometry = {
    sphere: <sphereGeometry args={[1.05, 64, 64]} />,
    torus: <torusGeometry args={[0.95, 0.28, 32, 96]} />,
    box: <boxGeometry args={[1.7, 1.7, 1.7, 4, 4, 4]} />,
    cone: <coneGeometry args={[1.08, 2, 64]} />,
  }[type]

  return (
    <mesh ref={modelRef}>
      {geometry}
      <meshStandardMaterial color="#dbe0dc" roughness={0.38} metalness={0.08} />
    </mesh>
  )
}

function PrimitiveModal({ type, onClose, settings, showRotationHint }) {
  const modelRef = useRef()
  const data = PRIMITIVES[type]
  const [rotationHintVisible, setRotationHintVisible] = useState(showRotationHint)

  useEscapeKey(onClose)

  useEffect(() => {
    if (!rotationHintVisible) return
    const timeout = window.setTimeout(() => setRotationHintVisible(false), 2800)
    return () => window.clearTimeout(timeout)
  }, [rotationHintVisible])

  return (
    <div className="modal-backdrop" key={type} onClick={onClose}>
      <section className="primitive-modal" role="dialog" aria-modal="true" aria-label={`${data.title} details`} onClick={(event) => event.stopPropagation()}>
        <header className="preview-titlebar">
          <h2 className="preview-title">{data.title}</h2>
          <button className="close-button preview-close" type="button" onClick={onClose} aria-label="Close">×</button>
        </header>
        <div className="modal-copy">
          <span className="modal-kicker">3D OBJECT</span>
          <p>{data.text}</p>
        </div>
        <div className="model-view">
          <Canvas key={type} dpr={[1, 2]} gl={{ antialias: true, alpha: false }} frameloop="always" camera={{ fov: 38, position: [4, 3.2, 5], near: 0.01, far: 100 }}>
            <color attach="background" args={[settings.sceneColor]} />
            <hemisphereLight args={["#a9cbed", settings.sceneColor, 2.2]} />
            <ambientLight intensity={1.2} />
            <directionalLight position={[3, 5, 4]} intensity={3.5} color={settings.accentColor} />
            <directionalLight position={[-4, 1, 2]} intensity={2.2} color="#78aee8" />
            <Suspense fallback={
              <mesh>
                <boxGeometry args={[1.2, 1.2, 1.2]} />
                <meshStandardMaterial color="#dfe3dd" roughness={0.55} />
              </mesh>
            }>
              <PreviewGeometry type={type} modelRef={modelRef} />
            </Suspense>
            <OrbitControls makeDefault target={[0, 0, 0]} enablePan enableDamping dampingFactor={0.06} />
            <GizmoHelper alignment="bottom-right" margin={[70, 70]}>
              <GizmoViewport axisColors={[settings.accentColor, '#78aee8', '#dce9f5']} labelColor="#edf0e9" />
            </GizmoHelper>
          </Canvas>
          {rotationHintVisible && (
            <div className="rotation-hint" aria-hidden="true">
              <svg className="rotation-hint-hand" viewBox="0 0 32 32" shapeRendering="crispEdges">
                <path d="M8 28h14v-2h3v-4h2v-8h-3v3h-2V10h-3v5h-2V5h-3v10h-2V3H9v15H7l-4-3-2 3 7 9z" fill="#f4f6ef" stroke="#07131d" strokeWidth="1.5" strokeLinejoin="miter" />
                <path d="M9 25h13v3H9z" fill="#78aee8" stroke="#07131d" strokeWidth="1" />
              </svg>
            </div>
          )}
          <span className="orbit-label">DRAG TO ROTATE · RIGHT-CLICK TO PAN</span>
        </div>
      </section>
    </div>
  )
}

function Configurator({ onClose, closeLabel = '← Back to home' }) {
  useEscapeKey(onClose)

  return (
    <main className="configurator-shell">
      <button className="configurator-close" type="button" onClick={onClose}>{closeLabel}</button>
      <Suspense fallback={null}>
        <Leva hidden={false} />
      </Suspense>
      <Canvas
        dpr={[1, 2]}
        gl={{ antialias: true }}
        camera={{ fov: 45, near: 0.1, far: 10000, position: [0, 0, 235] }}
      >
        <color attach="background" args={["#07131d"]} />
        <Suspense fallback={null}>
          <Experience betaEnabled />
        </Suspense>
      </Canvas>
    </main>
  )
}

function FinishedProjectsPanel({ onClose }) {
  const [images, setImages] = useState([])
  const [activeImage, setActiveImage] = useState(null)

  useEscapeKey(() => {
    if (activeImage === null) onClose()
    else setActiveImage(null)
  })

  useEffect(() => {
    fetch('/projects.json')
      .then((response) => response.ok ? response.json() : [])
      .then(setImages)
      .catch(() => setImages([]))
  }, [])

  useEffect(() => {
    if (activeImage === null) return undefined

    const handleKeyDown = (event) => {
      if (event.key === 'ArrowLeft') {
        event.preventDefault()
        setActiveImage((current) => (current - 1 + images.length) % images.length)
      } else if (event.key === 'ArrowRight') {
        event.preventDefault()
        setActiveImage((current) => (current + 1) % images.length)
      } else if (event.key === 'Escape') {
        event.preventDefault()
        setActiveImage(null)
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [activeImage, images.length])

  return (
    <div className="projects-backdrop" onClick={onClose}>
      <section className="projects-grid-panel" role="dialog" aria-modal="true" aria-label="Finished Projects" onClick={(event) => event.stopPropagation()}>
        <button className="projects-close" type="button" onClick={onClose} aria-label="Close">×</button>
        <div className="projects-grid-header">
          <span className="modal-kicker">SELECTED WORK</span>
          <h2>Finished Projects</h2>
        </div>
        <div className="projects-grid">
          {images.map((image, index) => (
            <button
              key={image}
              type="button"
              className="projects-grid-item"
              onClick={() => setActiveImage(index)}
              aria-label={`Open finished project ${index + 1}`}
            >
              <img src={image} alt={`Finished project ${index + 1}`} />
            </button>
          ))}
        </div>

        {activeImage !== null && (
          <div className="projects-lightbox" role="dialog" aria-modal="true" aria-label="Project image preview" onClick={() => setActiveImage(null)}>
            <button className="projects-lightbox-close" type="button" onClick={() => setActiveImage(null)} aria-label="Close">×</button>
            <button
              className="projects-lightbox-arrow projects-lightbox-prev"
              type="button"
              onClick={(event) => {
                event.stopPropagation()
                setActiveImage((activeImage - 1 + images.length) % images.length)
              }}
              aria-label="Previous image"
            >‹</button>
            <img
              src={images[activeImage]}
              alt={`Finished project ${activeImage + 1}`}
              onClick={(event) => event.stopPropagation()}
            />
            <button
              className="projects-lightbox-arrow projects-lightbox-next"
              type="button"
              onClick={(event) => {
                event.stopPropagation()
                setActiveImage((activeImage + 1) % images.length)
              }}
              aria-label="Next image"
            >›</button>
          </div>
        )}
      </section>
    </div>
  )
}

const MAX_TOTAL_UPLOAD_BYTES = 10_000_000

function disposePreviewObject(object) {
  object.traverse((child) => {
    if (!child.isMesh) return
    child.geometry?.dispose()
    const materials = Array.isArray(child.material) ? child.material : [child.material]
    materials.forEach((material) => {
      if (!material) return
      Object.values(material).forEach((value) => {
        if (value?.isTexture) value.dispose()
      })
      material.dispose()
    })
  })
}

async function loadPreviewObject(file) {
  const extension = file.name.split('.').pop()?.toLowerCase()

  if (extension === 'stl') {
    const geometry = new STLLoader().parse(await file.arrayBuffer())
    return new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ color: '#dbe0dc', roughness: 0.55 }))
  }

  if (extension === 'obj') {
    return new OBJLoader().parse(await file.text())
  }

  if (extension === '3mf') {
    return new ThreeMFLoader().parse(await file.arrayBuffer())
  }

  if (extension === 'glb' || extension === 'gltf') {
    const data = extension === 'gltf' ? await file.text() : await file.arrayBuffer()
    return new Promise((resolve, reject) => {
      new GLTFLoader().parse(data, '', (gltf) => resolve(gltf.scene), reject)
    })
  }

  return null
}

function UploadedModelPreview({ file }) {
  const [preview, setPreview] = useState(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    let cancelled = false
    let loadedObject = null
    setPreview(null)
    setError('')

    loadPreviewObject(file)
      .then((object) => {
        if (!object) {
          setError('A preview is not available for this file type.')
          return
        }

        if (cancelled) {
          disposePreviewObject(object)
          return
        }

        object.updateMatrixWorld(true)
        const bounds = new THREE.Box3().setFromObject(object)
        const size = bounds.getSize(new THREE.Vector3())
        const maxDimension = Math.max(size.x, size.y, size.z)
        if (bounds.isEmpty() || !Number.isFinite(maxDimension) || maxDimension <= 0) {
          disposePreviewObject(object)
          setError('This file does not contain a previewable 3D model.')
          return
        }

        loadedObject = object
        setPreview({
          object,
          center: bounds.getCenter(new THREE.Vector3()),
          scale: 2.4 / maxDimension,
        })
      })
      .catch(() => {
        if (!cancelled) setError('This file could not be previewed. Check that it is a valid, self-contained 3D model.')
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })

    setLoading(true)
    return () => {
      cancelled = true
      if (loadedObject) disposePreviewObject(loadedObject)
    }
  }, [file])

  return (
    <div className="upload-model-preview">
      <div className="upload-model-preview-heading">
        <span>3D preview</span>
        <span className="upload-model-preview-filename">{file.name}</span>
      </div>
      {preview ? (
        <div className="upload-model-preview-canvas">
          <Canvas dpr={[1, 1.5]} camera={{ fov: 40, position: [3, 2.5, 4], near: 0.01, far: 100 }}>
            <color attach="background" args={['#07131d']} />
            <hemisphereLight args={['#c3d9e8', '#14202a', 2]} />
            <directionalLight position={[4, 5, 4]} intensity={3} />
            <directionalLight position={[-3, 2, -2]} intensity={1.5} />
            <group position={preview.center.clone().multiplyScalar(-preview.scale).toArray()} scale={preview.scale}>
              <primitive object={preview.object} />
            </group>
            <OrbitControls makeDefault target={[0, 0, 0]} enablePan={false} enableDamping dampingFactor={0.06} />
          </Canvas>
          <span className="upload-model-preview-hint">Drag to rotate</span>
        </div>
      ) : (
        <p className="upload-model-preview-message" role={error ? 'status' : undefined}>
          {error || (loading ? 'Loading preview…' : '')}
        </p>
      )}
    </div>
  )
}

function getTotalUploadSize(form) {
  return Array.from(form.querySelectorAll('input[type="file"]')).reduce(
    (total, input) => total + Array.from(input.files || []).reduce((size, file) => size + file.size, 0),
    0,
  )
}

function PrintRequestPanel({ isOpen, onClose, onSubmitted }) {
  const [uploadError, setUploadError] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [previewFile, setPreviewFile] = useState(null)
  const [modelFileCount, setModelFileCount] = useState(1)
  const [modelFiles, setModelFiles] = useState([])

  useEscapeKey(onClose, isOpen)

  const handleFileChange = (event) => {
    const totalSize = getTotalUploadSize(event.currentTarget.form)
    setUploadError(totalSize > MAX_TOTAL_UPLOAD_BYTES
      ? 'Total file size must not exceed 10 MB. Remove a file or choose smaller files.'
      : '')
    if (event.currentTarget.name.startsWith('3D file')) {
      const file = event.currentTarget.files?.[0] || null
      const index = Number(event.currentTarget.name.replace('3D file ', '')) - 1
      setModelFiles((files) => {
        const nextFiles = [...files]
        if (file) nextFiles[index] = file
        else delete nextFiles[index]
        return nextFiles.filter(Boolean)
      })
      if (file) setPreviewFile(file)
    }
  }

  const removeModelFile = (index) => {
    const nextFiles = modelFiles.filter((_, fileIndex) => fileIndex !== index)
    setModelFiles(nextFiles)
    if (previewFile === modelFiles[index]) setPreviewFile(nextFiles[0] || null)
    setModelFileCount((count) => Math.max(1, count - 1))
  }

  const handleSubmit = async (event) => {
    event.preventDefault()
    const form = event.currentTarget

    if (getTotalUploadSize(form) > MAX_TOTAL_UPLOAD_BYTES) {
      setUploadError('Total file size must not exceed 10 MB. Remove a file or choose smaller files.')
      return
    }

    setUploadError('')
    setIsSubmitting(true)
    const controller = new AbortController()
    const timeout = window.setTimeout(() => controller.abort(), 60000)

    try {
      const response = await fetch('https://formsubmit.co/ajax/geotune.nl@gmail.com', {
        method: 'POST',
        headers: { Accept: 'application/json' },
        body: new FormData(form),
        signal: controller.signal,
      })
      let result = null
      try {
        result = await response.json()
      } catch {
        result = null
      }
      if (!response.ok || (result && result.success === false)) {
        throw new Error(result?.message || 'The form service could not accept this request.')
      }
      onSubmitted(String(new FormData(form).get('Name') || ''))
    } catch (error) {
      setUploadError(
        error.name === 'AbortError'
          ? 'Sending timed out. Please check your connection and try again.'
          : `We couldn’t send the request. ${error.message || 'Please try again.'}`,
      )
    } finally {
      window.clearTimeout(timeout)
      setIsSubmitting(false)
    }
  }

  return (
    <div className="simple-panel print-panel" hidden={!isOpen} onClick={onClose}>
      <section className="print-panel-inner" onClick={(event) => event.stopPropagation()}>
        <button className="simple-close" type="button" onClick={onClose} aria-label="Close">×</button>
        <span className="modal-kicker">3D PRINT SERVICE</span>
        <h2>Request a print</h2>
        <p className="print-intro">
          Send a few details to get started. I’ll review your request and send a price and estimated delivery date before printing.
          There’s no commitment until you approve the quote.
        </p>

        <section className="print-process" aria-labelledby="print-process-title">
          <h3 id="print-process-title">What happens next?</h3>
          <ol>
            <li><strong>Request received</strong><span>I’ll look over your description and files.</span></li>
            <li><strong>File checked</strong><span>I’ll check whether the model can be printed as requested.</span></li>
            <li><strong>Price and timing</strong><span>You’ll receive a quote and estimated delivery date.</span></li>
            <li><strong>Your approval</strong><span>Printing only starts after you approve the quote.</span></li>
            <li><strong>Print and delivery</strong><span>I’ll check the finished part, then arrange delivery or collection.</span></li>
          </ol>
        </section>

        <form
          className="print-form"
          action="https://formsubmit.co/geotune.nl@gmail.com"
          method="POST"
          encType="multipart/form-data"
          onSubmit={handleSubmit}
          aria-busy={isSubmitting}
        >
          <input type="hidden" name="_subject" value="New 3D print request via GeoTune" />
          <input type="hidden" name="_next" value="https://geotune.nl/?submitted=1" />
          <input type="hidden" name="_captcha" value="false" />
          <input type="hidden" name="_template" value="table" />
          <input type="text" name="_honey" style={{ display: 'none' }} tabIndex="-1" autoComplete="off" />

          <div className="form-row">
            <label>
              Name
              <input type="text" name="Name" required placeholder="Your name" />
            </label>
            <label>
              Email
              <input type="email" name="Email" required placeholder="you@email.com" />
            </label>
          </div>

          <label>
            What would you like printed?
            <textarea name="Request" required rows={4} placeholder="Briefly describe the object or project..." />
          </label>

          <label>
            <span>3D file(s) <span className="print-optional">(optional)</span></span>
            {Array.from({ length: modelFileCount }, (_, index) => (
              <span className="print-file-row" key={index}>
                <input
                  type="file"
                  name={`3D file ${index + 1}`}
                  accept=".stl,.3mf,.step,.stp,.obj,.glb,.gltf,.zip"
                  onChange={handleFileChange}
                />
                {modelFileCount > 1 && index === modelFileCount - 1 && (
                  <button
                    type="button"
                    className="print-remove-file"
                    onClick={() => removeModelFile(index)}
                    aria-label={`Remove 3D file ${index + 1}`}
                  >
                    Remove
                  </button>
                )}
              </span>
            ))}
            <button type="button" className="print-add-file" onClick={() => setModelFileCount((count) => count + 1)}>
              + Add another 3D file
            </button>
            <span className="print-field-hint">STL, 3MF, STEP, OBJ, GLB, GLTF or ZIP. The preview shows the first selected model.</span>
          </label>

          <label>
            <span>Document(s) <span className="print-optional">(optional)</span></span>
            <input type="file" name="Documents" multiple onChange={handleFileChange} />
            <span className="print-field-hint">You can select any number and type of documents. 10 MB combined total for all uploaded files.</span>
          </label>

          <details className="print-extra-details">
            <summary>Have specific requirements? <span>(optional)</span></summary>
            <div className="print-extra-fields">
              <div className="form-grid">
                <label>
                  Material
                  <select name="Material">
                    <option value="No preference">No preference</option>
                    <option value="PLA">PLA</option>
                    <option value="PETG">PETG</option>
                    <option value="ABS / ASA">ABS / ASA</option>
                    <option value="Nylon">Nylon</option>
                    <option value="TPU / flex">TPU / flex</option>
                    <option value="Resin">Resin</option>
                  </select>
                </label>
                <label>
                  Color
                  <input type="text" name="Color" placeholder="For example: black, red or natural" />
                </label>
                <label>
                  Quantity
                  <input type="number" name="Quantity" min="1" defaultValue="1" />
                </label>
                <label>
                  Preferred delivery date
                  <input type="date" name="Preferred delivery date" />
                </label>
              </div>

              <div className="form-row">
                <label>
                  Dimensions
                  <input type="text" name="Dimensions" placeholder="L × W × H in mm" />
                </label>
              </div>

              <label>
                <span>Reference photos <span className="print-optional">(optional)</span></span>
                <input type="file" name="Reference photos" accept="image/*" multiple onChange={handleFileChange} />
              </label>
            </div>
          </details>

          {modelFiles.length > 1 && (
            <label>
              Preview 3D file
              <select
                name="Preview 3D file"
                value={modelFiles.indexOf(previewFile)}
                onChange={(event) => setPreviewFile(modelFiles[Number(event.currentTarget.value)] || null)}
              >
                {modelFiles.map((file, index) => (
                  <option key={`${file.name}-${index}`} value={index}>
                    {file.name}
                  </option>
                ))}
              </select>
            </label>
          )}

          {previewFile && <UploadedModelPreview file={previewFile} />}

          {uploadError && <p className="print-form-error" role="alert">{uploadError}</p>}

          <p className="print-price-note">The price depends on factors like material, size, print time and any finishing needed. I’ll confirm the price with you before printing.</p>
          <button className={`print-submit${isSubmitting ? ' is-sending' : ''}`} type="submit" disabled={isSubmitting}>
            <span className="print-submit-label">
              {isSubmitting ? 'Sending your request…' : 'Send print request'}
            </span>
            <span className="print-submit-indicator" aria-hidden="true">
              {isSubmitting ? <span className="print-submit-spinner" /> : '→'}
            </span>
          </button>
          {isSubmitting && (
            <p className="print-submit-status" role="status" aria-live="polite">
              Please keep this page open. We’re uploading your request and files.
            </p>
          )}
        </form>
      </section>
    </div>
  )
}

const getSuccessMessage = (name) => {
  const fullName = String(name || '').trim()
  return fullName
    ? `Thanks, ${fullName}. Your form was sent successfully. We’ll get in touch with you within 24 hours.`
    : 'Your form was sent successfully. We’ll get in touch with you within 24 hours.'
}

function SmashBurst({ position }) {
  const pieces = useMemo(() => Array.from({ length: 14 }, (_, index) => ({
    id: index,
    direction: new THREE.Vector3(
      (Math.random() - .5) * 3,
      Math.random() * 2,
      (Math.random() - .5) * 3,
    ).normalize(),
  })), [])
  const group = useRef()

  useFrame((_, delta) => {
    if (!group.current) return
    group.current.children.forEach((piece, index) => {
      piece.position.addScaledVector(pieces[index].direction, delta * 2.2)
      piece.rotation.x += delta * 5
      piece.rotation.z += delta * 3
    })
  })

  return (
    <group ref={group} position={position}>
      {pieces.map((piece) => (
        <mesh key={piece.id} position={[0, 0, 0]}>
          <boxGeometry args={[.09, .09, .09]} />
          <meshStandardMaterial color="#f28c28" roughness={.45} />
        </mesh>
      ))}
    </group>
  )
}

function TuneGame({ onClose }) {
  const [score, setScore] = useState(0)
  const [destroyed, setDestroyed] = useState([])
  const [bursts, setBursts] = useState([])
  const targets = [
    { modelIndex: 1, position: [-2.7, -.1, 0], rotation: [.1, .35, 0] },
    { modelIndex: 3, position: [-1.35, .05, .2], rotation: [.1, -.25, 0] },
    { modelIndex: 7, position: [0, -.05, 0], rotation: [.1, .15, 0] },
    { modelIndex: 9, position: [1.35, -.05, .15], rotation: [.1, -.15, 0] },
    { modelIndex: 11, position: [2.7, -.05, 0], rotation: [.1, .25, 0] },
  ]

  const smash = (targetIndex, position) => {
    if (destroyed.includes(targetIndex)) return
    setDestroyed((current) => [...current, targetIndex])
    setBursts((current) => [...current, { id: `${targetIndex}-${Date.now()}`, position }])
    setScore((current) => current + 1)
  }

  const reset = () => {
    setDestroyed([])
    setBursts([])
    setScore(0)
  }

  return (
    <section className="tune-game" aria-label="Geotune easter egg game">
      <div className="tune-game-header">
        <div>
          <span className="modal-kicker">HIDDEN CALIBRATION</span>
          <h3>Tune the prototype</h3>
        </div>
        <button type="button" className="simple-close" onClick={onClose} aria-label="Close game">×</button>
      </div>
      <p>Smash the existing GeoTune prototypes to clear the calibration bench.</p>
      <div className="tune-game-arena">
        <Canvas camera={{ position: [0, 1.2, 7.8], fov: 42 }}>
          <color attach="background" args={['#07131d']} />
          <ambientLight intensity={1.8} />
          <directionalLight position={[4, 6, 5]} intensity={3} />
          {targets.map((target, targetIndex) => !destroyed.includes(targetIndex) && (
            <group
              key={targetIndex}
              position={target.position}
              rotation={target.rotation}
              onClick={(event) => {
                event.stopPropagation()
                smash(targetIndex, target.position)
              }}
            >
              <PersonalModel modelIndex={target.modelIndex} scale={1.65} showMaterials />
            </group>
          ))}
          {bursts.map((burst) => <SmashBurst key={burst.id} position={burst.position} />)}
          <mesh position={[0, -1.35, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            <planeGeometry args={[12, 5]} />
            <meshStandardMaterial color="#0b1b28" roughness={.8} />
          </mesh>
        </Canvas>
        {score === targets.length && (
          <div className="tune-game-result">
            <strong>BENCH CLEARED</strong>
            <span>All prototypes smashed. Nicely done.</span>
          </div>
        )}
      </div>
      <div className="tune-game-footer">
        <span>Prototypes: {score} / {targets.length}</span>
        {score === targets.length && <button type="button" onClick={reset}>Smash again</button>}
      </div>
    </section>
  )
}

function SubmissionSuccess({ onHome, name }) {
  const [typedLength, setTypedLength] = useState(0)
  const successMessage = getSuccessMessage(name)

  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setTypedLength(successMessage.length)
      return undefined
    }

    const startedAt = performance.now()
    const duration = 5000 / 1.5
    let frame
    const tick = (now) => {
      const progress = Math.min(1, (now - startedAt) / duration)
      setTypedLength(Math.floor(successMessage.length * progress))
      if (progress < 1) frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [successMessage])

  const typedDone = typedLength >= successMessage.length

  return (
    <main className="submission-success">
      <div className="submission-success-content">
        <span className="modal-kicker">REQUEST RECEIVED</span>
        <p className="submission-success-message" aria-live="polite">
          {successMessage.slice(0, typedLength)}
          {!typedDone && <span className="submission-success-cursor" aria-hidden="true" />}
        </p>
        <div className={`submission-success-actions${typedDone ? ' is-visible' : ''}`} aria-hidden={!typedDone}>
          <button type="button" onClick={onHome}>Back to homepage</button>
        </div>
      </div>
    </main>
  )
}

function FallingModel({ modelIndex, position, delay = 0, scale = 1 }) {
  const group = useRef()
  const model = useRef()
  const elapsed = useRef(-delay)

  useFrame((_, delta) => {
    elapsed.current += delta
    const progress = THREE.MathUtils.clamp(elapsed.current / 1.85, 0, 1)
    const eased = 1 - Math.pow(1 - progress, 3)
    if (!group.current) return

    group.current.position.set(
      position[0],
      THREE.MathUtils.lerp(position[1], position[1] < 0 ? position[1] : -2.3, eased),
      THREE.MathUtils.lerp(position[2] - 3.2, position[2] + 2.2, eased),
    )
    group.current.rotation.x = THREE.MathUtils.lerp(-Math.PI / 2, 0, eased)
    group.current.rotation.z = THREE.MathUtils.lerp((modelIndex % 2 ? -.18 : .18), 0, eased)

    if (model.current) {
      const opacity = THREE.MathUtils.smoothstep(progress, 0, .55)
      model.current.traverse((child) => {
        if (!child.isMesh) return
        const materials = Array.isArray(child.material) ? child.material : [child.material]
        materials.forEach((material) => {
          material.transparent = true
          material.depthWrite = opacity > .35
          material.opacity = opacity
          material.needsUpdate = true
        })
      })
    }
  })

  return (
    <group ref={group}>
      <PersonalModel modelIndex={modelIndex} modelRef={model} scale={scale} showMaterials />
    </group>
  )
}

function SimplePanel({ onClose }) {
  useEscapeKey(onClose)

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <section className="simple-panel contact-panel" role="dialog" aria-modal="true" aria-label="Contact" onClick={(event) => event.stopPropagation()}>
        <button className="simple-close" type="button" onClick={onClose} aria-label="Close">×</button>
        <span className="modal-kicker">GEOTUNE</span>
        <h2>Hi, welcome!</h2>
        <p>I'm based in The Hague, where I spend some of my time bringing ideas to life through 3D printing. This website is a little collection of things I make, things I experiment with and occasionally some other ideas that find their way onto the page.</p>
        <p>I enjoy making things that people are genuinely happy with. Making a profit isn't really the main driving force behind what I do. I'm much more interested in the process, the challenge and seeing an idea turn into something tangible.</p>
        <p>Curious about 3D printing but not sure where to start? I'm always happy to share what I've learned and show you what's possible before you decide to buy a printer yourself.</p>
        <p>One of the things I enjoy most is hearing other people's ideas. They often make me look at things differently, question what I thought I knew or explore directions I hadn't considered before.</p>
        <p>That's what keeps things interesting for me.</p>
        <p>You can also find me on <a href="https://makerworld.com/en/@GeoTune/upload" target="_blank" rel="noopener noreferrer">MakerWorld</a>.</p>
        <p>Or send an email to <a href="mailto:geotune.nl@gmail.com">geotune.nl@gmail.com</a>.</p>
        <p>And just so you know: Dutch is perfectly fine too! Feel free to get in touch in either English or Dutch.</p>
      </section>
    </div>
  )
}

const DEFAULT_SETTINGS = {
  rainCount: 32,
  fallSpeed: 1,
  driftSpeed: 1,
  spinSpeed: 1,
  modelScale: 1,
  fogNear: 6.5,
  fogFar: 13,
  ambientLight: 0.7,
  grainOpacity: 0.14,
  logoSize: 250,
  logoOffset: 148,
  menuWidth: 260,
  accentColor: '#f28c28',
  sceneColor: '#07131d',
  paused: false,
  grain: true,
  reduceMotion: false,
}

function SettingsPanel({ settings, updateSetting, resetSettings, onClose }) {
  useEscapeKey(onClose)

  const presets = {
    Retro: { accentColor: '#f28c28', sceneColor: '#07131d' },
    Ocean: { accentColor: '#77c9c5', sceneColor: '#081d2a' },
    Sunset: { accentColor: '#ff6b45', sceneColor: '#261018' },
    Mono: { accentColor: '#e4e4e4', sceneColor: '#101010' },
  }

  const applyPreset = (preset) => {
    updateSetting('accentColor', preset.accentColor)
    updateSetting('sceneColor', preset.sceneColor)
  }

  return (
    <aside className="settings-panel" role="dialog" aria-label="Website settings">
      <div className="settings-header">
        <div>
          <span>SECRET WORKSHOP</span>
          <h2>Site Settings</h2>
        </div>
        <button type="button" onClick={onClose} aria-label="Close settings">×</button>
      </div>

      <div className="settings-scroll">
        <section>
          <h3>Atmosphere</h3>
          <label>Rain count <output>{settings.rainCount}</output><input type="range" min="8" max="64" step="4" value={settings.rainCount} onChange={(event) => updateSetting('rainCount', Number(event.target.value))} /></label>
          <label>Fall speed <output>{settings.fallSpeed.toFixed(2)}×</output><input type="range" min="0.25" max="2.5" step="0.05" value={settings.fallSpeed} onChange={(event) => updateSetting('fallSpeed', Number(event.target.value))} /></label>
          <label>Drift <output>{settings.driftSpeed.toFixed(2)}×</output><input type="range" min="0" max="2.5" step="0.05" value={settings.driftSpeed} onChange={(event) => updateSetting('driftSpeed', Number(event.target.value))} /></label>
          <label>Rotation <output>{settings.spinSpeed.toFixed(2)}×</output><input type="range" min="0" max="2.5" step="0.05" value={settings.spinSpeed} onChange={(event) => updateSetting('spinSpeed', Number(event.target.value))} /></label>
          <label>Model size <output>{Math.round(settings.modelScale * 100)}%</output><input type="range" min="0.6" max="1.8" step="0.05" value={settings.modelScale} onChange={(event) => updateSetting('modelScale', Number(event.target.value))} /></label>
        </section>

        <section>
          <h3>Weather</h3>
          <label>Fog near <output>{settings.fogNear.toFixed(1)}</output><input type="range" min="1" max="10" step="0.5" value={settings.fogNear} onChange={(event) => updateSetting('fogNear', Number(event.target.value))} /></label>
          <label>Fog far <output>{settings.fogFar.toFixed(1)}</output><input type="range" min="8" max="25" step="0.5" value={settings.fogFar} onChange={(event) => updateSetting('fogFar', Number(event.target.value))} /></label>
          <label>Light <output>{settings.ambientLight.toFixed(1)}</output><input type="range" min="0" max="3" step="0.1" value={settings.ambientLight} onChange={(event) => updateSetting('ambientLight', Number(event.target.value))} /></label>
          <label>Grain <output>{Math.round(settings.grainOpacity * 100)}%</output><input type="range" min="0" max="0.35" step="0.01" value={settings.grainOpacity} onChange={(event) => updateSetting('grainOpacity', Number(event.target.value))} /></label>
        </section>

        <section>
          <h3>Layout</h3>
          <label>Logo size <output>{settings.logoSize}px</output><input type="range" min="160" max="340" step="10" value={settings.logoSize} onChange={(event) => updateSetting('logoSize', Number(event.target.value))} /></label>
          <label>Logo height <output>{settings.logoOffset}px</output><input type="range" min="70" max="210" step="2" value={settings.logoOffset} onChange={(event) => updateSetting('logoOffset', Number(event.target.value))} /></label>
          <label>Menu width <output>{settings.menuWidth}px</output><input type="range" min="220" max="420" step="10" value={settings.menuWidth} onChange={(event) => updateSetting('menuWidth', Number(event.target.value))} /></label>
        </section>

        <section>
          <h3>Color presets</h3>
          <div className="settings-presets">
            {Object.entries(presets).map(([name, preset]) => (
              <button key={name} type="button" onClick={() => applyPreset(preset)}>
                <span style={{ background: preset.accentColor }} />{name}
              </button>
            ))}
          </div>
          <div className="settings-colors">
            <label>Accent <input type="color" value={settings.accentColor} onChange={(event) => updateSetting('accentColor', event.target.value)} /></label>
            <label>Scene <input type="color" value={settings.sceneColor} onChange={(event) => updateSetting('sceneColor', event.target.value)} /></label>
          </div>
        </section>

        <section>
          <h3>Modes</h3>
          <label className="settings-toggle"><span>Pause rain</span><input type="checkbox" checked={settings.paused} onChange={(event) => updateSetting('paused', event.target.checked)} /></label>
          <label className="settings-toggle"><span>Show grain</span><input type="checkbox" checked={settings.grain} onChange={(event) => updateSetting('grain', event.target.checked)} /></label>
          <label className="settings-toggle"><span>Reduce motion</span><input type="checkbox" checked={settings.reduceMotion} onChange={(event) => updateSetting('reduceMotion', event.target.checked)} /></label>
        </section>

        <button className="settings-reset" type="button" onClick={resetSettings}>Reset all settings</button>
      </div>
    </aside>
  )
}

function App() {
  const previewHash = window.location.hash.startsWith('#preview-')
    ? window.location.hash.replace('#preview-', '')
    : null
  const hashPreview = PERSONAL_MODEL_IDS.includes(previewHash) ? previewHash : null
  const [modalPrimitive, setModalPrimitive] = useState(hashPreview)
  const [hasShownRotationHint, setHasShownRotationHint] = useState(false)
  const [mode, setMode] = useState(() => new URLSearchParams(window.location.search).has('submitted') ? 'success' : 'home')
  const homepageRef = useRef(null)
  const sandboxTargetsRef = useRef(new Map())
  const sandboxCameraXRef = useRef(0)
  const sandboxWaveActiveRef = useRef(false)
  const returnHome = useCallback(() => {
    sandboxCameraXRef.current = 0
    sandboxWaveActiveRef.current = false
    if (homepageRef.current) homepageRef.current.style.transform = ''
    setMode('home')
  }, [])
  const handleHomepageOpen = useCallback((type) => {
    if (mode === 'sandbox') return
    window.history.replaceState(null, '', `#preview-${type}`)
    setModalPrimitive(type)
  }, [mode])
  const [successName, setSuccessName] = useState('')
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [settings, setSettings] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem('geotune-site-settings'))
      return saved ? { ...DEFAULT_SETTINGS, ...saved } : DEFAULT_SETTINGS
    } catch {
      return DEFAULT_SETTINGS
    }
  })

  const updateSetting = (key, value) => {
    setSettings((current) => ({ ...current, [key]: value }))
  }

  const resetSettings = () => {
    setSettings(DEFAULT_SETTINGS)
  }

  useEffect(() => {
    if (modalPrimitive) setHasShownRotationHint(true)
  }, [modalPrimitive])

  useEffect(() => {
    localStorage.setItem('geotune-site-settings', JSON.stringify(settings))
    document.documentElement.style.setProperty('--accent', settings.accentColor)
    document.documentElement.style.setProperty('--scene', settings.sceneColor)
    document.documentElement.style.setProperty('--grain-opacity', settings.grain ? settings.grainOpacity : 0)
    document.documentElement.style.setProperty('--logo-size', `${settings.logoSize}px`)
    document.documentElement.style.setProperty('--logo-offset', `${settings.logoOffset}px`)
    document.documentElement.style.setProperty('--menu-width', `${settings.menuWidth}px`)
  }, [settings])

  return (
    <div className="app-shell">
      <main
        ref={homepageRef}
        className={`homepage${mode === 'configurator' || mode === 'success' ? ' homepage-hidden' : ''}${mode === 'sandbox' ? ' sandbox-active' : ''}`}
        aria-hidden={mode === 'configurator' || mode === 'success'}
      >
        <HomepageScene
          settings={settings}
          onOpen={handleHomepageOpen}
          sandboxTargetsRef={mode === 'sandbox' ? sandboxTargetsRef : null}
          sandboxCameraXRef={mode === 'sandbox' ? sandboxCameraXRef : null}
          sandboxWaveActiveRef={mode === 'sandbox' ? sandboxWaveActiveRef : null}
        />
        <div className="grain" />
        {(mode === 'home' || mode === 'sandbox') && (
          <>
            <header className="brand-lockup">
              <button className="brand-home-button" type="button" onClick={returnHome} aria-label="Return to homepage">
                <img src="/LogoM.png" alt="Geotune" />
              </button>
            </header>
            <nav className="main-menu" aria-label="Main menu" aria-hidden={mode === 'sandbox'} inert={mode === 'sandbox'}>
              <button type="button" onClick={() => setMode('print')}><span className="sandbox-menu-label">3D print service</span></button>
              <button type="button" onClick={() => setMode('projects')}><span className="sandbox-menu-label">Finished Projects</span></button>
              <button type="button" onClick={() => setMode('configurator')}><span className="sandbox-menu-label">3D configurator (Beta)</span></button>
              <button type="button" onClick={() => {
                setSettingsOpen(false)
                setMode('sandbox')
              }} onPointerEnter={preloadSandboxGame} onFocus={preloadSandboxGame}>
                <span className="sandbox-menu-label">Sandbox</span>
              </button>
              <button type="button" onClick={() => setMode('contact')}><span className="sandbox-menu-label">About me</span></button>
            </nav>
          </>
        )}
      </main>

      {mode === 'sandbox' && (
        <Suspense fallback={null}>
          <SandboxGame
            onExit={returnHome}
            targetsRef={sandboxTargetsRef}
            homepageRef={homepageRef}
            cameraXRef={sandboxCameraXRef}
            sandboxWaveActiveRef={sandboxWaveActiveRef}
            sceneColor={settings.sceneColor}
          />
        </Suspense>
      )}
      <PrintRequestPanel
        isOpen={mode === 'print'}
        onClose={() => setMode('home')}
        onSubmitted={(name) => {
          setSuccessName(name)
          window.history.replaceState(null, '', `${window.location.pathname}?submitted=1`)
          setMode('success')
        }}
      />
      {mode === 'projects' && <FinishedProjectsPanel onClose={() => setMode('home')} />}
      {mode === 'contact' && <SimplePanel onClose={() => setMode('home')} />}
      {mode === 'configurator' && <Configurator onClose={() => setMode('home')} />}
      {mode === 'success' && (
        <SubmissionSuccess
          name={successName}
          onHome={() => {
            window.history.replaceState(null, '', window.location.pathname)
            setMode('home')
          }}
        />
      )}
      <button
        type="button"
        className="settings-gear"
        onClick={() => setSettingsOpen((open) => !open)}
        aria-label="Open website settings"
      >⚙</button>
      {settingsOpen && (
        <SettingsPanel
          settings={settings}
          updateSetting={updateSetting}
          resetSettings={resetSettings}
          onClose={() => setSettingsOpen(false)}
        />
      )}
      {modalPrimitive && mode !== 'sandbox' && <PrimitiveModal type={modalPrimitive} settings={settings} showRotationHint={!hasShownRotationHint && !settings.reduceMotion} onClose={() => {
        window.history.replaceState(null, '', window.location.pathname)
        setModalPrimitive(null)
      }} />}
    </div>
  )
}

const rootElement = document.querySelector('#root')
const root = globalThis.__geotuneRoot ??= ReactDOM.createRoot(rootElement)

root.render(<App />)