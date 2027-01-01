import { Component, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { useGLTF } from '@react-three/drei'
import * as THREE from 'three'
import { configureModelLoader } from './model-loaders.js'
import DreamDesktop, { PRINT_DESIGNS, PRINTABLE_EQUIPMENT } from './DreamDesktop.jsx'
import GalleryCanvas from './GalleryCanvas.jsx'
import { getAvailableDesktopItemIds } from './desktop-availability.js'
import { ENEMY_WAVES, getEnemyWave } from './enemy-waves.js'
import { drawPrintedMonster } from './draw-printed-monster.js'
import { getGalleryPortalSpawnX } from './gallery-portal.js'
import { createGalleryLayout } from './gallery-room.js'
import { getPaintColor, PAINTBRUSH_WEAPON } from './paint-weapon.js'
import {
  getMenuPlatforms,
  hasGroundSupport as playerHasGroundSupport,
} from './sandbox-platforms.js'
import {
  createSquashCourt,
  hitSquashBall,
  SQUASH_BALL_COLOR,
  SQUASH_RACKET_WEAPON,
  updateSquashBall,
} from './squash-room.js'
import { shouldBreakMenuItemOnContact } from './sandbox-menu-collision.js'
import { SANDBOX_WORLD_WIDTH_MULTIPLIER } from './sandbox-world.js'
import './sandbox-game.css'

const PLAYER_WIDTH = 34
const PLAYER_HEIGHT = 68
const PLAYER_SPEED = 320
const GRAVITY = 1850
const JETPACK_THRUST = 2800
const JETPACK_MAX_SPEED = 620
const JETPACK_X_RATIO = 0.92
const MAX_LIVES = 3
const ENEMY_LIMIT = 5
const MAX_WAVES = ENEMY_WAVES.length
const MONSTER_MODEL_URLS = [...new Set(ENEMY_WAVES.flatMap((wave) => (
  wave.variants.map((variant) => variant.modelUrl).filter(Boolean)
)))]
const MODEL_TRIGGER_MIN = 5
const MODEL_TRIGGER_MAX = 10
const INVASION_DIALOGUE = [
  "Don't you like my creations?!",
  'Well, well, well. I think I may know what you might like! HAHAHAHAHAAH!',
]
const REBUILD_DIALOGUE = 'Oke lets fix this mess!'
const BUILDER_SCOLD_DIALOGUE = "I'm trying to work here!!"
const BUILDER_COMPLIMENT_DIALOGUE = 'Looks like its always been like this.'
const ENDING_DIALOGUE = 'The game is over, but never finished. Probably the next time when you visit it will be different! CHEERS!'
const WAVE_REWARDS = [
  { id: 'repair', type: 'item', title: 'Repair kit', description: 'Restore one heart, or gain an energy cell at full health.' },
  { id: 'shield', type: 'item', title: 'Print-shield', description: 'Block the next hit from a slop monster.' },
  { id: 'energy', type: 'item', title: 'Energy cell', description: 'Add one energy cell to your inventory.' },
]
const BLANK_CANVAS_DRAWING_KEY = 'gallery-blank-canvas'
const DESKTOP_WEAPONS = [...PRINT_DESIGNS, PAINTBRUSH_WEAPON, SQUASH_RACKET_WEAPON]
const WEAPONS = Object.fromEntries(
  DESKTOP_WEAPONS.map((design) => [design.id, design]),
)
const BASEMENT_SWITCHES = [
  { id: 'triangle', symbol: '△', color: '#8df3dc', xRatio: 0.34 },
  { id: 'circle', symbol: '○', color: '#ffb27e', xRatio: 0.51 },
  { id: 'square', symbol: '□', color: '#90c5ed', xRatio: 0.68 },
]
const BASEMENT_SEQUENCE = ['triangle', 'square', 'circle']
const HOUSE_INTERACTIONS = [
  {
    id: 'basement',
    xRatio: 0.14,
    label: 'Open hidden basement',
    kicker: 'A LOOSE FLOORBOARD',
    title: 'Something underneath',
    description: 'A narrow hatch is hidden beneath the workshop shelf.',
  },
  {
    id: 'film',
    xRatio: 0.53,
    label: 'Play print loop',
    kicker: 'LOOPING WORKSHOP FILM',
    title: 'One more Benchy',
    description: 'A tiny printer starts another Benchy. The print never quite comes out the same twice.',
  },
  {
    id: 'desktop',
    xRatio: 0.76,
    label: 'Open Dream Desktop',
    kicker: 'DREAM DESKTOP · ONLINE',
    title: 'The workshop printer',
    description: 'The old desktop is still connected to the printer. New weapon blueprints appear here after each wave.',
  },
  {
    id: 'note',
    xRatio: 0.36,
    label: 'Read field note',
    kicker: 'FIELD NOTE 01',
    title: 'Well well well, I think I know what you might like! HAHAAHAHAHAA!!!!',
    description: 'Every prototype is a beginning. Keep the strange version; it might be the one that works.',
  },
  {
    id: 'image',
    xRatio: 0.67,
    label: 'View project image',
    kicker: 'FROM THE WORKSHOP',
    title: 'A printed speaker',
    description: 'A small speaker enclosure, designed and printed as a functional object.',
  },
  {
    id: 'toy',
    xRatio: 0.88,
    label: 'Kick the misprint',
    kicker: 'LOOSE PART',
    title: 'Tiny misprint',
    description: 'A little test print. Give it a nudge and see where it rolls.',
  },
]
function prepareMonsterModel(scene) {
  const model = scene.clone(true)
  model.updateMatrixWorld(true)
  const bounds = new THREE.Box3().setFromObject(model)
  const size = bounds.getSize(new THREE.Vector3())
  const center = bounds.getCenter(new THREE.Vector3())
  const largestSide = Math.max(size.x, size.y, size.z, 0.001)
  const materials = []

  model.position.sub(center)
  model.scale.setScalar(58 / largestSide)
  model.traverse((child) => {
    if (!child.isMesh) return
    child.castShadow = false
    child.receiveShadow = false
    const sourceMaterials = Array.isArray(child.material) ? child.material : [child.material]
    const clonedMaterials = sourceMaterials.map((source) => {
      const material = source.clone()
      material.color?.multiplyScalar(0.68)
      if (material.emissive) {
        material.emissive.set('#39285b')
        material.emissiveIntensity = 0.55
      }
      material.roughness = Math.max(material.roughness ?? 0.6, 0.58)
      materials.push(material)
      return material
    })
    child.material = Array.isArray(child.material) ? clonedMaterials : clonedMaterials[0]
  })

  return { model, materials }
}

class MonsterAssetErrorBoundary extends Component {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  componentDidCatch(error) {
    console.error(`Failed to render Sandbox monster model ${this.props.url}.`, error)
  }

  render() {
    return this.state.failed ? null : this.props.children
  }
}

function MonsterAppendages({ flying, phase }) {
  const leftArm = useRef(null)
  const rightArm = useRef(null)
  const leftLeg = useRef(null)
  const rightLeg = useRef(null)
  const leftWing = useRef(null)
  const rightWing = useRef(null)

  useFrame(({ clock }) => {
    const stride = Math.sin(clock.elapsedTime * 9 + phase) * 0.28
    if (leftArm.current) leftArm.current.rotation.z = 0.28 + stride
    if (rightArm.current) rightArm.current.rotation.z = -0.28 - stride
    if (leftLeg.current) leftLeg.current.rotation.z = stride
    if (rightLeg.current) rightLeg.current.rotation.z = -stride
    const flap = Math.sin(clock.elapsedTime * 18 + phase) * 0.5
    if (leftWing.current) leftWing.current.rotation.y = flap
    if (rightWing.current) rightWing.current.rotation.y = -flap
  })

  return (
    <>
      <mesh position={[0, 0, -25]}>
        <torusGeometry args={[33, 0.8, 6, 48]} />
        <meshBasicMaterial color="#a78bd8" transparent opacity={0.28} />
      </mesh>
      <mesh ref={leftArm} position={[-23, 5, 23]} rotation={[0, 0, 0.3]}>
        <capsuleGeometry args={[3, 16, 4, 8]} />
        <meshStandardMaterial color="#849a9f" metalness={0.28} roughness={0.62} emissive="#302246" emissiveIntensity={0.7} />
      </mesh>
      <mesh ref={rightArm} position={[23, 5, 23]} rotation={[0, 0, -0.3]}>
        <capsuleGeometry args={[3, 16, 4, 8]} />
        <meshStandardMaterial color="#849a9f" metalness={0.28} roughness={0.62} emissive="#302246" emissiveIntensity={0.7} />
      </mesh>
      <mesh position={[-31, -5, 25]}>
        <sphereGeometry args={[4, 10, 8]} />
        <meshStandardMaterial color="#c5b5ff" emissive="#8e65d1" emissiveIntensity={1.4} />
      </mesh>
      <mesh position={[31, -5, 25]}>
        <sphereGeometry args={[4, 10, 8]} />
        <meshStandardMaterial color="#c5b5ff" emissive="#8e65d1" emissiveIntensity={1.4} />
      </mesh>
      <mesh position={[-7, 7, 32]}>
        <sphereGeometry args={[2.2, 10, 8]} />
        <meshBasicMaterial color="#8df3dc" />
      </mesh>
      <mesh position={[7, 7, 32]}>
        <sphereGeometry args={[2.2, 10, 8]} />
        <meshBasicMaterial color="#8df3dc" />
      </mesh>
      {flying ? (
        <>
          <mesh ref={leftWing} position={[-17, 12, -4]} rotation={[0, 0, -0.25]}>
            <planeGeometry args={[34, 20]} />
            <meshStandardMaterial color="#75619a" emissive="#49366d" emissiveIntensity={0.7} transparent opacity={0.72} side={THREE.DoubleSide} />
          </mesh>
          <mesh ref={rightWing} position={[17, 12, -4]} rotation={[0, 0, 0.25]}>
            <planeGeometry args={[34, 20]} />
            <meshStandardMaterial color="#75619a" emissive="#49366d" emissiveIntensity={0.7} transparent opacity={0.72} side={THREE.DoubleSide} />
          </mesh>
        </>
      ) : (
        <>
          <mesh ref={leftLeg} position={[-9, -23, 22]}>
            <capsuleGeometry args={[4, 16, 4, 8]} />
            <meshStandardMaterial color="#778d93" metalness={0.25} roughness={0.68} emissive="#302246" emissiveIntensity={0.55} />
          </mesh>
          <mesh ref={rightLeg} position={[9, -23, 22]}>
            <capsuleGeometry args={[4, 16, 4, 8]} />
            <meshStandardMaterial color="#778d93" metalness={0.25} roughness={0.68} emissive="#302246" emissiveIntensity={0.55} />
          </mesh>
          <mesh position={[-9, -34, 23]}>
            <boxGeometry args={[12, 5, 9]} />
            <meshStandardMaterial color="#4a405b" emissive="#302246" emissiveIntensity={0.5} />
          </mesh>
          <mesh position={[9, -34, 23]}>
            <boxGeometry args={[12, 5, 9]} />
            <meshStandardMaterial color="#4a405b" emissive="#302246" emissiveIntensity={0.5} />
          </mesh>
        </>
      )}
    </>
  )
}

function MonsterActor({ enemy, scene, viewport }) {
  const body = useRef(null)
  const { model, materials } = useMemo(() => prepareMonsterModel(scene), [scene])

  useEffect(() => () => {
    materials.forEach((material) => material.dispose())
  }, [materials])

  useFrame(({ clock }) => {
    if (!body.current) return
    body.current.rotation.y = (enemy.facing < 0 ? Math.PI : 0)
      + Math.sin(clock.elapsedTime * 1.8 + enemy.phase) * 0.16
    body.current.rotation.z = Math.sin(clock.elapsedTime * 3 + enemy.phase) * (enemy.flying ? 0.12 : 0.035)
  })

  return (
    <group position={[enemy.x - viewport.width / 2, viewport.height / 2 - enemy.y, 0]}>
      <group ref={body}>
        <primitive object={model} dispose={null} />
      </group>
      <MonsterAppendages flying={enemy.flying} phase={enemy.phase} />
    </group>
  )
}

function MonsterModelGroup({ url, enemies, viewport, onLoaded, extendLoader }) {
  const { scene } = useGLTF(url, false, false, extendLoader)
  useEffect(() => onLoaded(url), [onLoaded, url])

  return enemies.map((enemy) => (
    <MonsterActor key={enemy.id} enemy={enemy} scene={scene} viewport={viewport} />
  ))
}

function MonsterLayer({ enemyLayer, onLoaded }) {
  const { gl } = useThree()
  const extendLoader = useCallback((loader) => configureModelLoader(loader, gl), [gl])

  return MONSTER_MODEL_URLS.map((url) => {
    const enemies = enemyLayer.enemies.filter((enemy) => enemy.modelUrl === url)
    if (!enemies.length) return null
    return (
      <MonsterAssetErrorBoundary key={url} url={url}>
        <Suspense fallback={null}>
          <MonsterModelGroup
            url={url}
            enemies={enemies}
            viewport={enemyLayer}
            onLoaded={onLoaded}
            extendLoader={extendLoader}
          />
        </Suspense>
      </MonsterAssetErrorBoundary>
    )
  })
}

function groundAt(game) {
  return game.height * 0.83
}

function hasGroundSupport(game) {
  return playerHasGroundSupport(game.player, game.menuPlatforms, groundAt(game), PLAYER_WIDTH)
}

function syncHomepageCamera(game, homepageRef, cameraXRef) {
  game.cameraX = Math.max(
    0,
    Math.min(game.player.x - game.width * 0.5, game.worldEnd - game.width),
  )
  cameraXRef.current = game.cameraX
  if (homepageRef.current) {
    const homepageX = game.homeOffset - game.cameraX
    homepageRef.current.style.transform = homepageX
      ? `translate3d(${homepageX}px, 0, 0)`
      : ''
  }
}

function distanceToSegmentSquared(point, start, end) {
  const dx = end.x - start.x
  const dy = end.y - start.y
  const lengthSquared = dx * dx + dy * dy
  if (!lengthSquared) return (point.x - start.x) ** 2 + (point.y - start.y) ** 2
  const projection = Math.max(0, Math.min(1, ((point.x - start.x) * dx + (point.y - start.y) * dy) / lengthSquared))
  const nearestX = start.x + projection * dx
  const nearestY = start.y + projection * dy
  return (point.x - nearestX) ** 2 + (point.y - nearestY) ** 2
}

function addBurst(game, x, y, color, amount = 12) {
  for (let index = 0; index < amount; index += 1) {
    const angle = Math.PI * 2 * Math.random()
    const speed = 70 + Math.random() * 260
    game.particles.push({
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      life: 0.35 + Math.random() * 0.5,
      maxLife: 0.85,
      size: 1.5 + Math.random() * 3,
      color,
    })
  }
}

function addModelShatter(game, x, y, color) {
  for (let index = 0; index < 28; index += 1) {
    const angle = Math.PI * 2 * (index / 28) + (Math.random() - 0.5) * 0.35
    const speed = 90 + Math.random() * 300
    game.particles.push({
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      life: 0.42 + Math.random() * 0.45,
      maxLife: 0.87,
      size: 4 + Math.random() * 7,
      rotation: Math.random() * Math.PI,
      spin: (Math.random() - 0.5) * 9,
      color,
      shard: true,
    })
  }
}

function spawnDrop(game, target, position) {
  game.items.push({
    id: `${target.id}-${Math.floor(game.time * 1000)}`,
    type: 'filament',
    x: position.x,
    y: position.y,
    vy: -360,
    life: 24,
    phase: Math.random() * Math.PI * 2,
    color: ['#8df3dc', '#90c5ed', '#ffb27e'][Math.floor(Math.random() * 3)],
  })
}

function spawnPrintedEnemy(game) {
  if (game.enemies.length >= ENEMY_LIMIT) return false
  const wave = getEnemyWave(game.waveNumber)
  const fallbackDirection = Math.sign(game.lastMoveDirection || 1)
  const proposedSpawnX = game.player.x + fallbackDirection * (game.width * 0.62)
  const spawnX = Math.max(
    PLAYER_WIDTH / 2,
    Math.min(game.worldEnd - PLAYER_WIDTH / 2, proposedSpawnX),
  )
  const variant = wave.variants[Math.floor(Math.random() * wave.variants.length)]
  const flying = variant.flying || Math.random() < wave.flyingChance
  game.discoveredEnemies.add(variant.id)
  game.enemies.push({
    id: game.nextEnemyId,
    x: spawnX,
    hp: wave.enemyHealth,
    maxHp: wave.enemyHealth,
    radius: flying ? 24 : 28,
    speed: wave.enemySpeed + Math.random() * 18 - (flying ? 8 : 0),
    knockbackX: 0,
    ramCooldown: 0,
    flying,
    y: groundAt(game) - (flying ? 110 : 0),
    variant: variant.form,
    color: wave.color,
    modelUrl: variant.modelUrl || null,
    phase: Math.random() * Math.PI * 2,
  })
  game.nextEnemyId += 1
  return true
}

function getWeaponStats(game) {
  const weapon = WEAPONS[game.weapon]
  return weapon?.mode === 'ranged' ? weapon : null
}

function startWave(game, waveNumber) {
  for (const target of game.targetsRef.current.values()) {
    if (!target.isGlb) continue
    const shattered = target.hit()
    if (!shattered) continue
    const worldX = shattered.x + game.cameraX
    addModelShatter(game, worldX, shattered.y, shattered.color)
    addBurst(game, worldX, shattered.y, shattered.color, 12)
  }
  game.targetsRef.current.clear()
  game.sandboxWaveActiveRef.current = true
  game.waveNumber = waveNumber
  game.waveState = 'active'
  game.galleryPortal = waveNumber === 2
    ? {
        x: getGalleryPortalSpawnX({
          playerX: game.player.x,
          cameraX: game.cameraX,
          viewportWidth: game.width,
          worldWidth: game.worldEnd,
        }),
      }
    : null
  game.squashPortal = waveNumber === 3
    ? {
        x: getGalleryPortalSpawnX({
          playerX: game.player.x,
          cameraX: game.cameraX,
          viewportWidth: game.width,
          worldWidth: game.worldEnd,
        }),
      }
    : null
  game.nearGalleryPortal = false
  game.nearSquashPortal = false
  game.waveSpawnRemaining = getEnemyWave(waveNumber).spawnCount
  game.enemySpawnTimer = 0.55
}

function beginWebsiteRebuild(game, setHud) {
  refreshLogoTarget(game, game.homepageRef)
  game.waveState = 'rebuild-intro'
  game.currentDialogue = REBUILD_DIALOGUE
  game.angryMessageTime = 3.2
  game.sandboxWaveActiveRef.current = true
  game.builder = null
  game.builderState = 'working'
  game.builderInterrupted = false
  game.rebuildPieces = []
  game.menuFalls = []
  game.logoFall = null
  game.items = []
  game.bullets = []
  game.particles = []

  const homepage = game.homepageRef.current
  homepage?.classList.remove('sandbox-logo-broken')
  homepage?.classList.add('sandbox-rebuilding')
  homepage?.querySelector('.brand-lockup')?.setAttribute('data-sandbox-restored', 'false')

  for (const item of game.menuItems) {
    item.broken = true
    item.element.dataset.sandboxBroken = 'true'
    item.element.dataset.sandboxRestored = 'false'
    game.rebuildPieces.push({
      id: item.id,
      kind: 'menu',
      x: item.textX,
      y: item.textY,
      width: item.textWidth,
      height: item.textHeight,
      label: item.label,
      fontSize: item.fontSize,
      fontWeight: item.fontWeight,
      fontFamily: item.fontFamily,
      progress: 0,
      complete: false,
    })
  }

  if (game.logoTarget) {
    game.rebuildPieces.push({
      id: 'website-logo',
      kind: 'logo',
      x: game.logoTarget.left + game.logoTarget.width / 2,
      y: game.logoTarget.top + game.logoTarget.height / 2,
      width: game.logoTarget.width,
      height: game.logoTarget.height,
      image: game.logoTarget.image,
      progress: 0,
      complete: false,
    })
  }
  game.logoBroken = true
  game.logoTarget = null
  setHudSnapshot(game, setHud)
}

function startBuilder(game) {
  if (!game.rebuildPieces.some((piece) => piece.kind === 'logo')) {
    refreshLogoTarget(game, game.homepageRef)
    if (game.logoTarget) {
      game.rebuildPieces.push({
        id: 'website-logo',
        kind: 'logo',
        x: game.logoTarget.left + game.logoTarget.width / 2,
        y: game.logoTarget.top + game.logoTarget.height / 2,
        width: game.logoTarget.width,
        height: game.logoTarget.height,
        image: game.logoTarget.image,
        progress: 0,
        complete: false,
      })
    }
  }
  const direction = game.player.x < game.worldEnd - game.width * 0.3 ? 1 : -1
  game.builder = {
    x: Math.max(
      PLAYER_WIDTH / 2,
      Math.min(game.worldEnd - PLAYER_WIDTH / 2, game.player.x + direction * 180),
    ),
    y: groundAt(game),
    weapon: game.weapon,
    jetpackOwned: game.jetpackOwned,
    movingDirection: 0,
    facing: -direction,
    mergeOpacity: 1,
    hasShoved: false,
  }
  game.waveState = 'rebuilding'
  game.builderState = 'working'
  game.currentDialogue = ''
}

function interruptBuilder(game) {
  if (!game.builder || game.builderInterrupted) return
  game.builderInterrupted = true
  game.builderState = 'shoving'
  game.builderTimer = 10
  game.builderActionTime = 0
  game.builder.hasShoved = false
  game.currentDialogue = BUILDER_SCOLD_DIALOGUE
  game.angryMessageTime = 3
}

function breakMenuItem(game, item) {
  if (item.broken) return false
  item.broken = true
  item.element.dataset.sandboxBroken = 'true'
  item.element.dataset.sandboxRestored = 'false'
  const piece = game.rebuildPieces.find((candidate) => candidate.id === item.id)
  if (piece) {
    piece.complete = false
    piece.progress = 0
  }
  const direction = game.lastMoveDirection || 1
  game.menuFalls.push({
    ...item,
    x: item.textX,
    y: item.textY,
    width: item.textWidth,
    height: item.textHeight,
    vx: direction * 90,
    vy: -35,
    rotation: 0,
    direction,
    time: 0,
    phase: 'falling',
    shards: [],
  })
  if (game.waveState === 'rebuilding') interruptBuilder(game)
  return true
}

function restoreBuildPiece(game, piece) {
  const item = piece.kind === 'menu'
    ? game.menuItems.find((candidate) => candidate.id === piece.id)
    : null
  if (piece.kind === 'menu' && !item) {
    throw new Error(`Cannot rebuild missing homepage menu item: ${piece.id}`)
  }

  piece.progress = 1
  piece.complete = true
  addBurst(game, piece.x, piece.y, '#8df3dc', 16)
  if (piece.kind === 'menu') {
    item.broken = false
    item.rebuiltAt = game.time
    item.element.dataset.sandboxRebuiltAt = `${game.time}`
    item.element.removeAttribute('data-sandbox-broken')
    item.element.dataset.sandboxRestored = 'true'
    return
  }

  game.logoBroken = false
  game.logoRebuiltAt = game.time
  game.homepageRef.current?.classList.remove('sandbox-logo-broken')
  game.homepageRef.current?.querySelector('.brand-lockup')?.setAttribute('data-sandbox-restored', 'true')
  refreshLogoTarget(game, game.homepageRef)
}

function finishWebsiteRebuild(game, setHud) {
  game.builder = null
  game.rebuildPieces = []
  game.waveSpawnRemaining = 0
  game.waveState = 'ending-approach'
  game.currentDialogue = ''
  game.enemies = []
  game.enemySpawnTimer = 0
  game.ending = {
    time: 0,
    progress: 0,
    startX: Math.max(60, Math.min(game.width - 60, game.player.x - game.cameraX)),
  }
  game.keys.clear()
  game.jumpRequested = false
  game.pointerDown = false
  game.sandboxWaveActiveRef.current = true
  game.logoBroken = false
  game.cameraX = 0
  game.cameraXRef.current = 0
  if (game.homepageRef.current) game.homepageRef.current.style.transform = ''
  game.homepageRef.current?.classList.remove('sandbox-rebuilding', 'sandbox-logo-broken')
  game.homepageRef.current?.querySelectorAll('[data-sandbox-restored]').forEach((item) => {
    item.removeAttribute('data-sandbox-restored')
  })
  game.homepageRef.current?.querySelectorAll('[data-sandbox-broken]').forEach((item) => {
    item.removeAttribute('data-sandbox-broken')
  })
  game.homepageRef.current?.querySelectorAll('[data-sandbox-rebuilt-at]').forEach((item) => {
    item.removeAttribute('data-sandbox-rebuilt-at')
  })
  refreshLogoTarget(game, game.homepageRef)
  setHudSnapshot(game, setHud)
}

function updateEnding(game, delta, setHud, onExit) {
  if (game.waveState === 'ending-approach') {
    game.ending.time += delta
    game.ending.progress = Math.min(1, game.ending.time / 1.8)
    if (game.ending.progress < 1) return
    game.ending.time = 0
    game.waveState = 'ending-dialogue'
    game.currentDialogue = ENDING_DIALOGUE
    setHudSnapshot(game, setHud)
    return
  }

  if (game.waveState === 'ending-dialogue') {
    game.ending.time += delta
    if (game.ending.time < 5) return
    game.ending.time = 0
    game.waveState = 'ending-exit'
    game.currentDialogue = ''
    setHudSnapshot(game, setHud)
    return
  }

  if (game.waveState === 'ending-exit') {
    game.ending.time += delta
    if (game.ending.time < 1.8 || game.ending.homeExitRequested) return
    game.ending.homeExitRequested = true
    onExit()
  }
}

function updateBuilder(game, delta, setHud) {
  const builder = game.builder
  if (!builder) return

  if (game.builderState === 'shoving') {
    game.builderTimer -= delta
    game.builderActionTime += delta
    builder.movingDirection = Math.sign(game.player.x - builder.x)
    builder.facing = builder.movingDirection || builder.facing
    if (game.builderActionTime < 1.25) {
      builder.x += builder.movingDirection * 250 * delta
      if (!builder.hasShoved && Math.abs(game.player.x - builder.x) < 58) {
        const pushDirection = Math.sign(game.player.x - builder.x) || game.lastMoveDirection
        game.player.x = Math.max(
          PLAYER_WIDTH / 2,
          Math.min(game.worldEnd - PLAYER_WIDTH / 2, game.player.x + pushDirection * 115),
        )
        game.player.velocityY = -210
        game.player.grounded = false
        builder.hasShoved = true
        addBurst(game, game.player.x, game.player.y - 38, '#ffb27e', 18)
      }
    } else {
      builder.movingDirection = 0
    }
    if (game.angryMessageTime <= 0) game.currentDialogue = ''
    if (game.builderTimer <= 0) {
      game.builderState = 'working'
      game.currentDialogue = ''
      setHudSnapshot(game, setHud)
    }
    return
  }

  if (game.waveState === 'compliment') {
    builder.movingDirection = 0
    builder.facing = Math.sign(game.player.x - builder.x) || builder.facing
    if (game.angryMessageTime <= 0) {
      game.currentDialogue = ''
      game.waveState = 'merging'
      setHudSnapshot(game, setHud)
    }
    return
  }

  if (game.waveState === 'merging') {
    const direction = Math.sign(game.player.x - builder.x)
    builder.facing = direction || builder.facing
    builder.movingDirection = direction
    builder.x += direction * 230 * delta
    builder.mergeOpacity = Math.min(
      builder.mergeOpacity,
      Math.max(0, Math.abs(game.player.x - builder.x) / 110),
    )
    if (Math.abs(game.player.x - builder.x) <= 34) {
      addBurst(game, game.player.x, game.player.y - 40, '#8df3dc', 28)
      finishWebsiteRebuild(game, setHud)
    }
    return
  }

  const piece = game.rebuildPieces.find((candidate) => !candidate.complete)
  if (!piece) {
    addBurst(game, builder.x, builder.y - 40, '#8df3dc', 18)
    const reunionDirection = Math.sign(game.player.x - builder.x) || 1
    const reunionDistance = Math.min(220, game.width * 0.3)
    builder.x = Math.max(
      PLAYER_WIDTH / 2,
      Math.min(
        game.worldEnd - PLAYER_WIDTH / 2,
        game.player.x - reunionDirection * reunionDistance,
      ),
    )
    addBurst(game, builder.x, builder.y - 40, '#8df3dc', 18)
    game.waveState = 'compliment'
    game.builderState = 'compliment'
    game.currentDialogue = BUILDER_COMPLIMENT_DIALOGUE
    game.angryMessageTime = 3
    setHudSnapshot(game, setHud)
    return
  }

  const direction = Math.sign(piece.x - builder.x)
  builder.facing = direction || builder.facing
  builder.movingDirection = Math.abs(piece.x - builder.x) > 28 ? direction : 0
  builder.x += builder.movingDirection * 205 * delta
  if (builder.movingDirection === 0) {
    piece.progress = Math.min(1, piece.progress + delta / 0.9)
    if (piece.progress >= 1) restoreBuildPiece(game, piece)
  }
}

function grantWaveSupply(game) {
  const reward = WAVE_REWARDS[Math.floor(Math.random() * WAVE_REWARDS.length)]
  if (reward.id === 'repair') {
    if (game.player.lives < MAX_LIVES) game.player.lives += 1
    else game.inventory.energy += 1
  } else if (reward.id === 'shield') {
    game.inventory.shields += 1
  } else {
    game.inventory.energy += 1
  }
}

function startInvasion(game, setHud) {
  if (game.invasionStarted) return
  game.invasionStarted = true
  game.waveState = 'warning'
  game.dialogueIndex = 0
  game.angryMessageTime = 2.6
  game.modelsDestroyed = game.modelsUntilInvasion
  setHudSnapshot(game, setHud)
}

function registerDestroyedModel(game, setHud) {
  if (game.invasionStarted) return
  game.modelsDestroyed += 1
  if (game.modelsDestroyed >= game.modelsUntilInvasion) startInvasion(game, setHud)
  else setHudSnapshot(game, setHud)
}

function setHudSnapshot(game, setHud) {
  setHud({
    lives: game.player.lives,
    energy: game.inventory.energy,
    filament: game.inventory.filament,
    blueprints: game.inventory.blueprints,
    score: game.score,
    jetpackOwned: game.jetpackOwned,
    paintbrushOwned: game.paintbrushOwned,
    squashRacketOwned: game.squashRacketOwned,
    waveNumber: game.waveNumber,
    waveState: game.waveState,
    dialogue: game.currentDialogue
      || (game.waveState === 'warning' ? INVASION_DIALOGUE[game.dialogueIndex] : ''),
    modelsDestroyed: game.modelsDestroyed,
    modelsUntilInvasion: game.modelsUntilInvasion,
    invasionStarted: game.invasionStarted,
    weapon: WEAPONS[game.weapon]?.label || 'Unarmed',
    activeWeapon: game.weapon,
    unlockedWeaponIds: [...game.unlockedWeapons],
    printedWeaponIds: [...game.printedWeapons],
    newlyUnlockedWeapon: game.newlyUnlockedWeapon,
    discoveredEnemies: [...game.discoveredEnemies],
    shields: game.inventory.shields,
  })
}

function getDesktopAvailability(game) {
  return new Set(getAvailableDesktopItemIds({
    unlockedWeaponIds: game.unlockedWeapons,
    printedWeaponIds: game.printedWeapons,
    activeWeapon: game.weapon,
    filament: game.inventory.filament,
    jetpackOwned: game.jetpackOwned,
  }, DESKTOP_WEAPONS, PRINTABLE_EQUIPMENT))
}

function syncDesktopAvailability(game) {
  const availableItemIds = getDesktopAvailability(game)
  const hasNewItem = [...availableItemIds].some((id) => !game.availableDesktopItemIds.has(id))
  game.availableDesktopItemIds = availableItemIds
  if (hasNewItem && !game.housePanelOpen) game.computerAlertUntil = game.time + 10
}

function drawPolygon(context, points, fill, stroke) {
  context.beginPath()
  context.moveTo(points[0][0], points[0][1])
  for (let index = 1; index < points.length; index += 1) context.lineTo(points[index][0], points[index][1])
  context.closePath()
  if (fill) {
    context.fillStyle = fill
    context.fill()
  }
  if (stroke) {
    context.strokeStyle = stroke
    context.stroke()
  }
}

function drawHouse(context, house, cameraX, floor) {
  const x = house.x - cameraX
  const width = house.width
  const height = house.height
  const top = floor - height
  const pearl = context.createLinearGradient(x, top, x + width, floor)
  pearl.addColorStop(0, '#ffffff')
  pearl.addColorStop(0.46, '#e9ebea')
  pearl.addColorStop(0.8, '#c8cdcd')
  pearl.addColorStop(1, '#8d9699')

  context.save()
  context.shadowColor = 'rgba(0,0,0,.6)'
  context.shadowBlur = 20
  context.shadowOffsetY = 8
  context.fillStyle = '#aab2b4'
  context.strokeStyle = 'rgba(245,249,248,.8)'
  context.lineWidth = 1.5
  const chimneyX = x + width * 0.39
  const chimneyWidth = width * 0.25
  const chimneyTop = floor - height * 1.04
  const chimneyBottom = floor - height * 0.65
  context.beginPath()
  context.roundRect(chimneyX, chimneyTop, chimneyWidth, chimneyBottom - chimneyTop, [5, 5, 3, 3])
  const chimneyShade = context.createLinearGradient(chimneyX, 0, chimneyX + chimneyWidth, 0)
  chimneyShade.addColorStop(0, '#7e878a')
  chimneyShade.addColorStop(0.18, '#f4f5f4')
  chimneyShade.addColorStop(0.74, '#d8dbda')
  chimneyShade.addColorStop(1, '#858e91')
  context.fillStyle = chimneyShade
  context.fill()
  context.stroke()
  context.beginPath()
  context.ellipse(chimneyX + chimneyWidth / 2, chimneyTop + 2, chimneyWidth / 2 + 2, 6, 0, 0, Math.PI * 2)
  context.fillStyle = '#d3d7d7'
  context.fill()
  context.stroke()
  context.beginPath()
  context.ellipse(chimneyX + chimneyWidth / 2, chimneyTop + 2, chimneyWidth * 0.39, 3, 0, 0, Math.PI * 2)
  context.fillStyle = '#727c7f'
  context.fill()

  context.shadowColor = 'rgba(255,255,255,.2)'
  context.shadowBlur = 13
  context.shadowOffsetY = 0
  context.beginPath()
  context.moveTo(x + width * 0.05, floor + 1)
  context.bezierCurveTo(x - width * 0.02, floor - height * 0.18, x + width * 0.12, floor - height * 0.51, x + width * 0.3, floor - height * 0.64)
  context.bezierCurveTo(x + width * 0.35, floor - height * 0.88, x + width * 0.63, floor - height * 0.88, x + width * 0.75, floor - height * 0.63)
  context.bezierCurveTo(x + width * 0.93, floor - height * 0.5, x + width * 1.02, floor - height * 0.22, x + width * 0.97, floor + 1)
  context.closePath()
  context.moveTo(x + width * 0.12, floor + 2)
  context.bezierCurveTo(x + width * 0.1, floor - height * 0.23, x + width * 0.39, floor - height * 0.32, x + width * 0.58, floor - height * 0.18)
  context.bezierCurveTo(x + width * 0.68, floor - height * 0.1, x + width * 0.75, floor - height * 0.03, x + width * 0.77, floor + 2)
  context.closePath()
  context.fillStyle = pearl
  context.strokeStyle = 'rgba(251,253,252,.74)'
  context.lineWidth = 1.6
  context.fill('evenodd')
  context.stroke()

  const spheres = [
    [0.27, 0.39, 0.18],
    [0.74, 0.4, 0.17],
    [0.5, 0.55, 0.22],
    [0.2, 0.65, 0.13],
    [0.78, 0.67, 0.15],
    [0.39, 0.74, 0.15],
    [0.59, 0.77, 0.12],
  ]
  for (const [xRatio, yRatio, radiusRatio] of spheres) {
    const cx = x + width * xRatio
    const cy = floor - height * yRatio
    const radius = width * radiusRatio
    const shade = context.createRadialGradient(
      cx - radius * 0.34,
      cy - radius * 0.38,
      radius * 0.04,
      cx,
      cy,
      radius,
    )
    shade.addColorStop(0, '#ffffff')
    shade.addColorStop(0.44, '#f0f1f0')
    shade.addColorStop(0.79, '#cbd0d0')
    shade.addColorStop(1, '#8c9598')
    context.beginPath()
    context.arc(cx, cy, radius, 0, Math.PI * 2)
    context.fillStyle = shade
    context.strokeStyle = 'rgba(255,255,255,.78)'
    context.lineWidth = 1
    context.fill()
    context.stroke()
  }
  context.restore()
}

function drawPrinterUnit(game, context, printer) {
  if (printer.hp <= 0) return
  const x = printer.x - game.cameraX
  const floor = groundAt(game)
  const printHeadX = x + Math.sin(game.time * 2.5 + printer.phase) * 11

  context.save()
  context.fillStyle = 'rgba(0,0,0,.36)'
  context.beginPath()
  context.ellipse(x, floor + 3, 38, 7, 0, 0, Math.PI * 2)
  context.fill()

  context.fillStyle = '#26383d'
  context.strokeStyle = '#8df3dc'
  context.lineWidth = 2
  context.fillRect(x - 30, floor - 76, 60, 72)
  context.strokeRect(x - 30, floor - 76, 60, 72)
  context.strokeStyle = '#a8b9ad'
  context.lineWidth = 4
  context.beginPath()
  context.moveTo(x - 23, floor - 68)
  context.lineTo(x - 23, floor - 78)
  context.lineTo(x + 23, floor - 78)
  context.lineTo(x + 23, floor - 68)
  context.moveTo(x - 21, floor - 68)
  context.lineTo(x - 21, floor - 27)
  context.moveTo(x + 21, floor - 68)
  context.lineTo(x + 21, floor - 27)
  context.stroke()

  context.fillStyle = '#122127'
  context.fillRect(x - 17, floor - 61, 34, 30)
  context.fillStyle = '#40565a'
  context.fillRect(x - 25, floor - 26, 50, 7)
  context.fillStyle = '#ffb27e'
  context.fillRect(printHeadX - 4, floor - 67, 8, 11)
  context.fillStyle = '#fff0b0'
  context.fillRect(printHeadX - 1, floor - 57, 2, 5)

  context.strokeStyle = '#90c5ed'
  context.lineWidth = 3
  context.beginPath()
  context.arc(x + 24, floor - 83, 9, 0, Math.PI * 2)
  context.stroke()
  context.fillStyle = '#90c5ed'
  context.fillRect(x + 19, floor - 92, 10, 4)
  drawPrintedMonster(context, {
    x,
    y: floor - 25,
    form: printer.variant,
    time: game.time,
    phase: printer.phase,
    scale: 0.42,
    color: printer.color,
  })

  context.fillStyle = '#ff9a83'
  context.font = '600 8px "Space Grotesk", sans-serif'
  context.textAlign = 'center'
  context.fillText('AI SLOP', x, floor - 94)
  context.fillStyle = 'rgba(237,240,233,.2)'
  context.fillRect(x - 18, floor - 101, 36, 3)
  context.fillStyle = '#ff9a83'
  context.fillRect(x - 18, floor - 101, 36 * (printer.hp / 3), 3)
  context.restore()
}

function drawSlopEnemy(game, context, enemy, hasLoadedModel) {
  const x = enemy.x - game.cameraX
  const floor = groundAt(game)
  const bodyY = enemy.flying ? enemy.y : floor
  context.save()
  context.fillStyle = enemy.flying ? 'rgba(0,0,0,.15)' : 'rgba(0,0,0,.38)'
  context.beginPath()
  context.ellipse(x, floor + 3, enemy.flying ? 18 : 29, enemy.flying ? 4 : 6, 0, 0, Math.PI * 2)
  context.fill()
  if (!hasLoadedModel) {
    drawPrintedMonster(context, {
      x,
      y: bodyY,
      form: enemy.variant,
      time: game.time,
      phase: enemy.phase,
      hostile: true,
      health: enemy.hp,
      maxHealth: enemy.maxHp,
      flying: enemy.flying,
      color: enemy.color,
    })
  }
  context.restore()
}

function enemyCenterY(game, enemy) {
  return enemy.flying ? enemy.y - 31 : groundAt(game) - 43
}

function drawHouseInterior(game, context) {
  const floor = groundAt(game)
  const style = game.insideHouse.house.style
  const wallColors = ['#243634', '#273342', '#3b302b']
  const accentColors = ['#8df3dc', '#90c5ed', '#ffb27e']
  const wall = context.createLinearGradient(0, 0, 0, floor)
  wall.addColorStop(0, '#0e1a24')
  wall.addColorStop(1, wallColors[style])
  context.fillStyle = wall
  context.fillRect(0, 0, game.width, game.height)

  context.fillStyle = '#111a20'
  context.fillRect(0, floor, game.width, game.height - floor)
  context.fillStyle = accentColors[style]
  context.globalAlpha = 0.6
  context.fillRect(0, floor, game.width, 2)
  context.globalAlpha = 1

  for (const x of [game.width * 0.2, game.width * 0.72]) {
    context.fillStyle = '#101b24'
    context.fillRect(x, floor * 0.25, 112, 100)
    context.fillStyle = accentColors[style]
    context.globalAlpha = 0.55
    context.fillRect(x + 6, floor * 0.25 + 6, 100, 88)
    context.globalAlpha = 1
    context.strokeStyle = '#d6e4d9'
    context.lineWidth = 4
    context.strokeRect(x, floor * 0.25, 112, 100)
    context.beginPath()
    context.moveTo(x + 56, floor * 0.25)
    context.lineTo(x + 56, floor * 0.25 + 100)
    context.stroke()
  }

  context.fillStyle = '#17252a'
  context.fillRect(game.width * 0.12, floor - 84, game.width * 0.25, 84)
  context.fillStyle = accentColors[style]
  context.globalAlpha = 0.78
  if (style === 0) {
    context.fillRect(game.width * 0.16, floor - 62, game.width * 0.16, 10)
    context.fillRect(game.width * 0.18, floor - 52, 8, 52)
    context.fillRect(game.width * 0.28, floor - 52, 8, 52)
    context.fillRect(game.width * 0.14, floor - 80, game.width * 0.2, 8)
  } else if (style === 1) {
    context.fillRect(game.width * 0.17, floor - 58, game.width * 0.16, 38)
    context.fillRect(game.width * 0.15, floor - 20, game.width * 0.2, 10)
  } else {
    for (let shelf = 0; shelf < 3; shelf += 1) {
      context.fillRect(game.width * 0.15, floor - 72 + shelf * 22, game.width * 0.18, 5)
    }
  }
  context.globalAlpha = 1

  for (const interaction of HOUSE_INTERACTIONS) {
    if (interaction.id === 'toy') continue
    const x = game.width * interaction.xRatio
    const y = floor - 116
    context.save()
    if (interaction.id === 'basement') {
      context.fillStyle = '#101b24'
      context.fillRect(x - 32, floor - 14, 64, 14)
      context.strokeStyle = accentColors[style]
      context.lineWidth = 2
      context.strokeRect(x - 32, floor - 14, 64, 14)
      context.beginPath()
      context.moveTo(x - 21, floor - 8)
      context.lineTo(x + 21, floor - 8)
      context.stroke()
      context.fillStyle = '#ffb27e'
      context.fillRect(x + 18, floor - 12, 4, 4)
    } else if (interaction.id === 'film') {
      context.fillStyle = '#101b24'
      context.fillRect(x - 58, y - 48, 116, 78)
      context.strokeStyle = accentColors[style]
      context.lineWidth = 3
      context.strokeRect(x - 58, y - 48, 116, 78)
      context.fillStyle = '#203b43'
      context.fillRect(x - 49, y - 39, 98, 60)
      const printHead = x - 28 + ((game.time * 24) % 56)
      context.strokeStyle = '#90c5ed'
      context.lineWidth = 2
      context.beginPath()
      context.moveTo(x - 35, y + 9)
      context.lineTo(x + 35, y + 9)
      context.moveTo(printHead, y - 31)
      context.lineTo(printHead, y + 5)
      context.stroke()
      context.fillStyle = '#ffb27e'
      context.fillRect(x - 12, y + 2, 24, 7)
      context.fillStyle = '#8df3dc'
      context.fillRect(x - 8, y - 5, 16, 7)
    } else if (interaction.id === 'desktop') {
      context.fillStyle = '#101b24'
      context.fillRect(x - 55, y - 56, 110, 62)
      context.strokeStyle = accentColors[style]
      context.lineWidth = 3
      context.strokeRect(x - 55, y - 56, 110, 62)
      context.fillStyle = '#17252a'
      context.fillRect(x - 47, y - 48, 94, 46)
      context.fillStyle = '#8df3dc'
      context.font = '600 8px "Space Grotesk", sans-serif'
      context.textAlign = 'center'
      context.fillText('DREAM DESKTOP', x, y - 35)
      context.fillStyle = '#90c5ed'
      context.fillRect(x - 35, y - 25, 70, 2)
      context.fillStyle = '#ffb27e'
      context.fillRect(x - 25, y - 17, 18, 9)
      context.fillStyle = '#8df3dc'
      context.fillRect(x + 3, y - 17, 22, 9)
      context.fillStyle = '#a8b9ad'
      context.fillRect(x - 8, y + 6, 16, 13)
      context.fillRect(x - 25, y + 18, 50, 4)
    } else {
      context.fillStyle = '#ede6cd'
      context.fillRect(x - 35, y - 43, 70, 62)
      context.strokeStyle = accentColors[style]
      context.lineWidth = 3
      context.strokeRect(x - 35, y - 43, 70, 62)
      context.fillStyle = interaction.id === 'note' ? '#47564d' : '#90c5ed'
      if (interaction.id === 'note') {
        for (let line = 0; line < 3; line += 1) {
          context.fillRect(x - 24, y - 27 + line * 13, 44 - line * 7, 2)
        }
      } else {
        context.fillRect(x - 25, y - 29, 50, 36)
        context.fillStyle = '#ffb27e'
        context.fillRect(x - 15, y - 19, 30, 15)
        context.fillStyle = '#17252a'
        context.fillRect(x - 11, y - 16, 3, 3)
        context.fillRect(x + 8, y - 16, 3, 3)
      }
    }
    context.restore()
  }

  const toy = game.houseToy
  context.save()
  context.translate(toy.x, toy.y)
  context.rotate(toy.rotation)
  context.fillStyle = '#ffb27e'
  context.shadowColor = '#ffb27e'
  context.shadowBlur = 10
  context.fillRect(-11, -10, 22, 20)
  context.fillStyle = '#273b42'
  context.fillRect(-6, -5, 12, 10)
  context.restore()

  if (!game.jetpackOwned) {
    const jetpackX = game.width * JETPACK_X_RATIO
    context.save()
    context.translate(jetpackX, floor)
    context.shadowColor = accentColors[style]
    context.shadowBlur = 14
    context.fillStyle = '#738c89'
    context.fillRect(-17, -43, 34, 30)
    context.fillStyle = '#a8b9ad'
    context.fillRect(-25, -39, 9, 25)
    context.fillRect(16, -39, 9, 25)
    context.fillStyle = '#24373b'
    context.fillRect(-9, -37, 18, 19)
    context.fillStyle = '#ffb27e'
    context.fillRect(-22, -12, 6, 7)
    context.fillRect(16, -12, 6, 7)
    context.strokeStyle = accentColors[style]
    context.lineWidth = 1.5
    context.strokeRect(-17, -43, 34, 30)
    context.restore()

    if (game.nearJetpack) {
      context.textAlign = 'center'
      context.font = '500 11px "Space Grotesk", sans-serif'
      context.fillStyle = '#edf0e9'
      context.fillText('E  ·  PICK UP JETPACK', jetpackX, floor - 60)
    }
  }

  context.textAlign = 'center'
  context.font = '500 12px "Space Grotesk", sans-serif'
  context.fillStyle = '#edf0e9'
  context.fillText('E  ·  LEAVE HOUSE', game.width * 0.5, 42)
  if (game.nearHouseInteraction) {
    const interaction = game.nearHouseInteraction
    const x = interaction.id === 'toy' ? toy.x : game.width * interaction.xRatio
    context.font = '500 10px "Space Grotesk", sans-serif'
    context.fillStyle = '#edf0e9'
    context.fillText(`E  ·  ${interaction.label.toUpperCase()}`, x, floor - (interaction.id === 'desktop' ? 194 : 156))
  }
}

function drawBasement(game, context) {
  const floor = groundAt(game)
  const puzzle = game.basementPuzzle
  const wall = context.createLinearGradient(0, 0, 0, floor)
  wall.addColorStop(0, '#0a111b')
  wall.addColorStop(1, '#17252d')
  context.fillStyle = wall
  context.fillRect(0, 0, game.width, game.height)
  context.fillStyle = '#111a20'
  context.fillRect(0, floor, game.width, game.height - floor)
  context.strokeStyle = 'rgba(141,243,220,.15)'
  context.lineWidth = 1
  for (let y = 42; y < floor - 20; y += 34) {
    context.beginPath()
    context.moveTo(0, y)
    context.lineTo(game.width, y)
    context.stroke()
  }
  context.fillStyle = '#8df3dc'
  context.globalAlpha = 0.42
  context.fillRect(0, floor, game.width, 2)
  context.globalAlpha = 1

  context.fillStyle = '#8df3dc'
  context.font = '500 10px "Space Grotesk", sans-serif'
  context.textAlign = 'left'
  context.fillText('GEOTUNE WORKSHOP  /  SUBLEVEL 01', 26, 32)

  const clueX = game.width * 0.5
  context.fillStyle = 'rgba(7,17,25,.88)'
  context.fillRect(clueX - 112, 58, 224, 82)
  context.strokeStyle = 'rgba(141,243,220,.35)'
  context.strokeRect(clueX - 112, 58, 224, 82)
  context.textAlign = 'center'
  context.fillStyle = 'rgba(237,240,233,.64)'
  context.font = '500 9px "Space Grotesk", sans-serif'
  context.fillText('PRINT ORDER', clueX, 78)
  const sequenceSymbols = BASEMENT_SEQUENCE.map((id) => BASEMENT_SWITCHES.find((item) => item.id === id))
  sequenceSymbols.forEach((item, index) => {
    const symbolX = clueX + (index - 1) * 48
    context.fillStyle = item.color
    context.font = '600 22px "Space Grotesk", sans-serif'
    context.fillText(item.symbol, symbolX, 116)
    if (index < sequenceSymbols.length - 1) {
      context.fillStyle = 'rgba(237,240,233,.56)'
      context.font = '12px "Space Grotesk", sans-serif'
      context.fillText('›', symbolX + 24, 114)
    }
  })

  BASEMENT_SWITCHES.forEach((item) => {
    const x = game.width * item.xRatio
    const active = puzzle.progress > 0 && BASEMENT_SEQUENCE[puzzle.progress - 1] === item.id
    context.fillStyle = '#101b24'
    context.fillRect(x - 38, floor - 76, 76, 76)
    context.strokeStyle = item.color
    context.lineWidth = 2
    context.strokeRect(x - 38, floor - 76, 76, 76)
    context.fillStyle = active ? item.color : 'rgba(237,240,233,.16)'
    context.beginPath()
    context.arc(x, floor - 59, 5, 0, Math.PI * 2)
    context.fill()
    context.fillStyle = item.color
    context.font = '600 28px "Space Grotesk", sans-serif'
    context.textAlign = 'center'
    context.fillText(item.symbol, x, floor - 24)
    context.fillStyle = 'rgba(237,240,233,.52)'
    context.font = '8px "Space Grotesk", sans-serif'
    context.fillText(item.id.toUpperCase(), x, floor - 5)
  })

  const stairsX = game.width * 0.13
  context.fillStyle = '#26383d'
  for (let step = 0; step < 5; step += 1) {
    context.fillRect(stairsX - 32 + step * 6, floor - 18 - step * 11, 38, 7)
  }
  context.fillStyle = '#8df3dc'
  context.font = '500 8px "Space Grotesk", sans-serif'
  context.fillText('WORKSHOP', stairsX, floor - 83)

  const rewardX = game.width * 0.87
  context.fillStyle = puzzle.unlocked ? '#8df3dc' : '#26383d'
  context.globalAlpha = puzzle.unlocked ? 0.86 : 0.7
  context.fillRect(rewardX - 26, floor - 48, 52, 44)
  context.globalAlpha = 1
  context.strokeStyle = puzzle.unlocked ? '#d9eaa2' : '#90c5ed'
  context.strokeRect(rewardX - 26, floor - 48, 52, 44)
  context.fillStyle = puzzle.unlocked ? '#17252a' : '#90c5ed'
  context.font = '600 20px "Space Grotesk", sans-serif'
  context.fillText(puzzle.unlocked ? '✓' : '▤', rewardX, floor - 19)
  context.fillStyle = 'rgba(237,240,233,.62)'
  context.font = '8px "Space Grotesk", sans-serif'
  context.fillText(puzzle.unlocked ? 'RECOVERED' : 'SEALED', rewardX, floor - 5)

  if (puzzle.messageTime > 0 && puzzle.message) {
    context.fillStyle = '#edf0e9'
    context.font = '500 11px "Space Grotesk", sans-serif'
    context.fillText(puzzle.message, clueX, floor - 108)
  }
  if (game.nearHouseInteraction) {
    const targetSwitch = BASEMENT_SWITCHES.find(
      (item) => `switch-${item.id}` === game.nearHouseInteraction.id,
    )
    const target = targetSwitch ? game.width * targetSwitch.xRatio : stairsX
    context.fillStyle = '#edf0e9'
    context.font = '500 10px "Space Grotesk", sans-serif'
    context.fillText(`E  ·  ${game.nearHouseInteraction.label.toUpperCase()}`, target, floor - 98)
  }
}

function refreshLogoTarget(game, homepageRef) {
  const image = homepageRef.current?.querySelector('.brand-lockup img')
  if (!(image instanceof HTMLImageElement) || !image.complete || !image.naturalWidth) return
  const bounds = image.getBoundingClientRect()
  if (!bounds.width || !bounds.height) return
  const target = {
    image,
    left: bounds.left + game.cameraX,
    top: bounds.top,
    width: bounds.width,
    height: bounds.height,
  }
  game.logoSlot = target
  game.logoTarget = target
}

function refreshMenuTargets(game, homepageRef) {
  const menu = homepageRef.current?.querySelector('.main-menu')
  if (!menu) {
    game.menuItems = []
    game.menuPlatforms = []
    return
  }

  const menuBounds = menu.getBoundingClientRect()
  const toWorldX = (x) => x + game.cameraX
  const elements = Array.from(menu.querySelectorAll('button'))
  const buttonBounds = elements.map((element) => element.getBoundingClientRect())
  game.menuPlatforms = getMenuPlatforms(menuBounds, buttonBounds, game.cameraX)
  game.menuItems = elements.flatMap((element, index) => {
    const bounds = buttonBounds[index]
    if (!bounds.width || !bounds.height) return []
    const style = window.getComputedStyle(element)
    const labelElement = element.querySelector('.sandbox-menu-label')
    if (!labelElement) throw new Error('Sandbox menu button is missing its text label')
    const textRect = labelElement.getBoundingClientRect()
    return [{
      id: `menu-${index}`,
      element,
      label: element.textContent.trim(),
      x: toWorldX(bounds.left),
      y: bounds.top,
      width: bounds.width,
      height: bounds.height,
      textX: toWorldX(textRect.left + textRect.width / 2),
      textY: textRect.top + textRect.height / 2,
      textWidth: textRect.width,
      textHeight: textRect.height,
      textBounds: {
        left: toWorldX(textRect.left),
        right: toWorldX(textRect.right),
        top: textRect.top,
        bottom: textRect.bottom,
      },
      rebuiltAt: Number(element.dataset.sandboxRebuiltAt),
      fontSize: Number.parseFloat(style.fontSize) || 14,
      fontWeight: style.fontWeight,
      fontFamily: style.fontFamily,
      color: style.color,
      broken: element.dataset.sandboxBroken === 'true',
    }]
  })
}

function createLogoShards(logo) {
  const columns = 6
  const rows = 4
  const sourceWidth = logo.image.naturalWidth / columns
  const sourceHeight = logo.image.naturalHeight / rows
  const width = logo.width / columns
  const height = logo.height / rows
  const cosine = Math.cos(logo.rotation)
  const sine = Math.sin(logo.rotation)
  const shards = []

  for (let row = 0; row < rows; row += 1) {
    for (let column = 0; column < columns; column += 1) {
      for (let triangle = 0; triangle < 2; triangle += 1) {
        const localX = (column + 0.5) * width - logo.width / 2
        const localY = (row + 0.5) * height - logo.height / 2
        shards.push({
          image: logo.image,
          sourceX: column * sourceWidth,
          sourceY: row * sourceHeight,
          sourceWidth,
          sourceHeight,
          width,
          height,
          triangle,
          x: logo.x + localX * cosine - localY * sine,
          y: logo.y + localX * sine + localY * cosine,
          vx: logo.vx + logo.direction * (45 + Math.random() * 165) + (Math.random() - 0.5) * 70,
          vy: logo.vy - 55 - Math.random() * 220,
          rotation: logo.rotation,
          spin: (Math.random() - 0.5) * 9,
          life: 1.7 + Math.random() * 0.55,
          maxLife: 2.25,
        })
      }
    }
  }
  return shards
}

function pushLogo(game, direction = game.lastMoveDirection || 1) {
  if (
    game.logoBroken
    || game.waveState === 'compliment'
    || game.waveState === 'merging'
    || !game.logoTarget
    || game.time - game.logoRebuiltAt < 0.8
  ) return false
  const logo = game.logoTarget
  game.logoSlot = logo
  game.logoBroken = true
  game.logoTarget = null
  if (!game.computerHintShown) {
    game.computerHintShown = true
    game.computerHintUntil = game.time + 7
  }
  game.homepageRef.current?.classList.add('sandbox-logo-broken')
  game.logoFall = {
    image: logo.image,
    x: logo.left + logo.width / 2,
    y: logo.top + logo.height / 2,
    width: logo.width,
    height: logo.height,
    vx: direction * 90,
    vy: -35,
    rotation: 0,
    direction,
    time: 0,
    phase: 'falling',
    shards: [],
  }
  if (game.waveState === 'rebuilding') {
    const piece = game.rebuildPieces.find((candidate) => candidate.id === 'website-logo')
    if (piece) {
      piece.complete = false
      piece.progress = 0
      game.homepageRef.current?.querySelector('.brand-lockup')
        ?.setAttribute('data-sandbox-restored', 'false')
      interruptBuilder(game)
    }
  }
  return true
}

function checkLogoCollision(game) {
  if (game.logoBroken || !game.logoTarget) return
  const logo = game.logoTarget
  const playerLeft = game.player.x - PLAYER_WIDTH / 2
  const playerRight = game.player.x + PLAYER_WIDTH / 2
  const playerTop = game.player.y - PLAYER_HEIGHT
  const logoRight = logo.left + logo.width
  const logoBottom = logo.top + logo.height
  if (
    playerRight <= logo.left
    || playerLeft >= logoRight
    || game.player.y <= logo.top
    || playerTop >= logoBottom
  ) return

  pushLogo(game)
}

function computerScaleFor(slot) {
  return Math.min(1.15, Math.max(0.72, slot.width / 250)) * 0.5
}

function isNearComputer(game) {
  const slot = game.logoSlot
  if (!slot) return false
  const centerX = slot.left + slot.width / 2
  const centerY = slot.top + slot.height / 2
  const scale = computerScaleFor(slot)
  const playerTop = game.player.y - PLAYER_HEIGHT
  const computerTop = centerY - 42 * scale
  const computerBottom = centerY + 67 * scale
  return Math.abs(game.player.x - centerX) <= 136 * scale + 24
    && game.player.y >= computerTop - 48
    && playerTop <= computerBottom + 48
}

function isNearGalleryPortal(game) {
  return Boolean(
    game.galleryPortal
    && Math.abs(game.player.x - game.galleryPortal.x) <= 72
    && Math.abs(game.player.y - groundAt(game)) <= 32
  )
}

function isNearSquashPortal(game) {
  return Boolean(
    game.squashPortal
    && Math.abs(game.player.x - game.squashPortal.x) <= 72
    && Math.abs(game.player.y - groundAt(game)) <= 32
  )
}

function squashFloorAt(game) {
  return game.squashCourt?.floorY ?? game.height * 0.84
}

function galleryFloorAt(game) {
  return game.galleryLayout?.floorY ?? game.height * 0.88
}

function getGalleryColumnExhibits(game, column) {
  return game.galleryLayout.exhibits
    .filter((exhibit) => exhibit.column === column)
    .sort((left, right) => left.row - right.row)
}

function selectGalleryExhibit(game) {
  const layout = game.galleryLayout
  if (!layout?.exhibits.length) {
    game.gallerySelectedExhibit = null
    return null
  }
  const columns = [...new Set(layout.exhibits.map((exhibit) => exhibit.column))]
  const column = columns.reduce((nearest, candidate) => {
    const center = getGalleryColumnExhibits(game, candidate)[0]
    const nearestCenter = getGalleryColumnExhibits(game, nearest)[0]
    return Math.abs(game.player.x - (center.x + center.width / 2))
      < Math.abs(game.player.x - (nearestCenter.x + nearestCenter.width / 2))
      ? candidate
      : nearest
  }, columns[0])
  const exhibits = getGalleryColumnExhibits(game, column)
  const row = Math.max(0, Math.min(exhibits.length - 1, game.gallerySelectedRow ?? exhibits.length - 1))
  game.gallerySelectedColumn = column
  game.gallerySelectedRow = row
  game.gallerySelectedExhibit = exhibits[row]
  return game.gallerySelectedExhibit
}

function moveGallerySelection(game, direction) {
  const exhibit = selectGalleryExhibit(game)
  if (!exhibit) return
  const exhibits = getGalleryColumnExhibits(game, exhibit.column)
  game.gallerySelectedRow = (game.gallerySelectedRow + direction + exhibits.length) % exhibits.length
  game.gallerySelectedExhibit = exhibits[game.gallerySelectedRow]
}

function isNearGalleryProject(game) {
  const exhibit = selectGalleryExhibit(game)
  return Boolean(
    exhibit
    && Math.abs(game.player.x - (exhibit.x + exhibit.width / 2)) <= exhibit.width * 0.62
    && Math.abs(game.player.y - galleryFloorAt(game)) <= 32
  )
}

function isNearGalleryExit(game) {
  return Boolean(
    game.galleryLayout
    && Math.abs(game.player.x - game.galleryLayout.exitX) <= 58
    && Math.abs(game.player.y - galleryFloorAt(game)) <= 32
  )
}

function openGalleryExhibit(game, exhibit, setGalleryCanvasOpen) {
  if (!exhibit) return false
  const src = exhibit.kind === 'project'
    ? game.galleryProjectPaths[exhibit.projectIndex]
    : null
  if (exhibit.kind === 'project' && !src) return false
  game.gallerySelectedColumn = exhibit.column
  game.gallerySelectedRow = exhibit.row
  game.gallerySelectedExhibit = exhibit
  game.galleryActiveProject = {
    ...exhibit,
    src,
    drawingKey: exhibit.kind === 'blank-canvas' ? BLANK_CANVAS_DRAWING_KEY : src,
  }
  game.galleryCanvasReturnFocus = document.activeElement instanceof HTMLElement
    ? document.activeElement
    : game.canvasRef.current
  game.galleryCanvasOpen = true
  game.keys.clear()
  game.pointerDown = false
  setGalleryCanvasOpen(true)
  return true
}

function enterGalleryRoom(game, setGalleryOpen, setNearGalleryPortal) {
  if (!isNearGalleryPortal(game)) return false
  game.galleryReturnLocation = {
    x: game.player.x,
    y: game.player.y,
    velocityY: game.player.velocityY,
    grounded: game.player.grounded,
  }
  game.galleryLayout = createGalleryLayout(
    game.galleryProjectPaths.length,
    game.width,
    game.height,
  )
  game.player.x = game.width * 0.5
  game.player.y = galleryFloorAt(game)
  game.player.velocityY = 0
  game.player.grounded = true
  game.player.boosting = false
  game.paintbrushOwned = true
  game.playerOutfit = 'painter'
  game.weapon = PAINTBRUSH_WEAPON.id
  game.unlockedWeapons.add(PAINTBRUSH_WEAPON.id)
  game.printedWeapons.add(PAINTBRUSH_WEAPON.id)
  game.gallerySelectedRow = Math.max(0, game.galleryLayout.rows - 1)
  selectGalleryExhibit(game)
  game.cameraX = 0
  game.cameraXRef.current = 0
  game.galleryPortal = null
  game.galleryOpen = true
  game.galleryCanvasOpen = false
  game.galleryCanvasReturnFocus = null
  game.housePanelOpen = false
  game.nearGalleryPortal = false
  game.galleryNearProject = false
  game.galleryNearExit = false
  game.keys.clear()
  game.jumpRequested = false
  game.pointerDown = false
  setNearGalleryPortal(false)
  setGalleryOpen(true)
  window.requestAnimationFrame(() => game.canvasRef.current?.focus())
  return true
}

function exitGalleryRoom(
  game,
  setGalleryOpen,
  setNearGalleryPortal,
  setGalleryCanvasOpen,
  canvasRef,
) {
  if (!game.galleryOpen) return
  const returnLocation = game.galleryReturnLocation
  game.galleryPortal = null
  game.galleryOpen = false
  game.galleryCanvasOpen = false
  game.galleryCanvasReturnFocus = null
  game.housePanelOpen = false
  game.nearGalleryPortal = false
  game.galleryNearProject = false
  game.galleryNearExit = false
  game.galleryActiveProject = null
  game.galleryLayout = null
  game.keys.clear()
  game.jumpRequested = false
  game.pointerDown = false
  restoreSandboxPlayer(game, returnLocation)
  game.galleryReturnLocation = null
  setNearGalleryPortal(false)
  setGalleryCanvasOpen(false)
  setGalleryOpen(false)
  window.requestAnimationFrame(() => canvasRef.current?.focus())
}

function restoreSandboxPlayer(game, returnLocation) {
  if (returnLocation) {
    game.player.x = returnLocation.x
    game.player.y = returnLocation.y
    game.player.velocityY = returnLocation.velocityY
    game.player.grounded = returnLocation.grounded
  }
  syncHomepageCamera(game, game.homepageRef, game.cameraXRef)
  refreshLogoTarget(game, game.homepageRef)
  refreshMenuTargets(game, game.homepageRef)
  game.player.grounded = hasGroundSupport(game)
  if (game.player.grounded) game.player.velocityY = 0
}

function isNearSquashExit(game) {
  return Boolean(
    game.squashCourt
    && Math.abs(game.player.x - game.squashCourt.exitX) <= 58
    && Math.abs(game.player.y - squashFloorAt(game)) <= 32
  )
}

function enterSquashRoom(game, setSquashRoomOpen, setNearSquashPortal) {
  if (!isNearSquashPortal(game)) return false
  game.squashReturnLocation = {
    x: game.player.x,
    y: game.player.y,
    velocityY: game.player.velocityY,
    grounded: game.player.grounded,
  }
  game.squashCourt = createSquashCourt(game.width, game.height)
  game.player.x = game.squashCourt.left + Math.min(120, game.width * 0.1)
  game.player.y = game.squashCourt.floorY
  game.player.velocityY = 0
  game.player.grounded = true
  game.player.boosting = false
  game.squashBall = {
    x: Math.min(game.squashCourt.right - 20, game.player.x + 112),
    y: game.squashCourt.floorY - 92,
    vx: -150,
    vy: -115,
    radius: 10,
  }
  game.fireCooldown = 0
  game.attackTime = 0
  game.squashRacketOwned = true
  game.playerOutfit = 'squash'
  game.weapon = SQUASH_RACKET_WEAPON.id
  game.unlockedWeapons.add(SQUASH_RACKET_WEAPON.id)
  game.printedWeapons.add(SQUASH_RACKET_WEAPON.id)
  game.squashPortal = null
  game.nearSquashPortal = false
  game.squashNearExit = false
  game.squashRoomOpen = true
  game.keys.clear()
  game.jumpRequested = false
  game.pointerDown = false
  setNearSquashPortal(false)
  setSquashRoomOpen(true)
  window.requestAnimationFrame(() => game.canvasRef.current?.focus())
  return true
}

function exitSquashRoom(
  game,
  setSquashRoomOpen,
  setNearSquashPortal,
  canvasRef,
) {
  if (!game.squashRoomOpen) return
  game.squashRoomOpen = false
  game.squashNearExit = false
  game.squashCourt = null
  game.squashBall = null
  game.keys.clear()
  game.jumpRequested = false
  game.pointerDown = false
  restoreSandboxPlayer(game, game.squashReturnLocation)
  game.squashReturnLocation = null
  game.nearSquashPortal = false
  setNearSquashPortal(false)
  setSquashRoomOpen(false)
  window.requestAnimationFrame(() => canvasRef.current?.focus())
}

function updateGalleryRoom(game, delta) {
  if (game.galleryCanvasOpen) {
    game.keys.clear()
    game.pointerDown = false
    return
  }

  game.time += delta
  const direction = Number(game.keys.has('arrowright') || game.keys.has('d'))
    - Number(game.keys.has('arrowleft') || game.keys.has('a'))
  if (direction) game.lastMoveDirection = direction
  game.player.x = Math.max(
    PLAYER_WIDTH / 2,
    Math.min(game.width - PLAYER_WIDTH / 2, game.player.x + direction * PLAYER_SPEED * delta),
  )

  if (game.jumpRequested && game.player.grounded) {
    game.player.velocityY = -650
    game.player.grounded = false
  }
  game.jumpRequested = false
  if (!game.player.grounded) {
    game.player.velocityY += GRAVITY * delta
    game.player.y += game.player.velocityY * delta
    if (game.player.y >= galleryFloorAt(game)) {
      game.player.y = galleryFloorAt(game)
      game.player.velocityY = 0
      game.player.grounded = true
    }
    if (game.player.y < PLAYER_HEIGHT) {
      game.player.y = PLAYER_HEIGHT
      game.player.velocityY = Math.max(0, game.player.velocityY)
    }
  } else {
    game.player.y = galleryFloorAt(game)
  }
  game.player.boosting = false
  game.cameraX = 0
  game.cameraXRef.current = 0

  const nearProject = isNearGalleryProject(game)
  game.galleryNearProject = nearProject
  game.galleryNearExit = isNearGalleryExit(game)
}

function swingSquashBall(game) {
  const weapon = WEAPONS[SQUASH_RACKET_WEAPON.id]
  if (!weapon || game.fireCooldown > 0) return
  game.fireCooldown = weapon.cooldown
  game.attackTime = 0.28
  if (!game.squashRoomOpen || !game.squashBall) return

  const ball = hitSquashBall(
    game.squashBall,
    { x: game.player.x + 7, y: game.player.y - 42 },
    { x: game.pointer.x, y: game.pointer.y },
    weapon.speed,
    128,
  )
  if (ball) {
    game.squashBall = ball
  }
}

function updateSquashRoom(game, delta, setNearSquashPortal) {
  game.time += delta
  game.fireCooldown = Math.max(0, game.fireCooldown - delta)
  game.attackTime = Math.max(0, game.attackTime - delta)
  const court = game.squashCourt
  const direction = Number(game.keys.has('arrowright') || game.keys.has('d'))
    - Number(game.keys.has('arrowleft') || game.keys.has('a'))
  if (direction) game.lastMoveDirection = direction
  game.player.x = Math.max(
    court.left + PLAYER_WIDTH / 2,
    Math.min(court.right - PLAYER_WIDTH / 2, game.player.x + direction * PLAYER_SPEED * delta),
  )

  if (game.jumpRequested && game.player.grounded) {
    game.player.velocityY = -650
    game.player.grounded = false
  }
  game.jumpRequested = false
  if (!game.player.grounded) {
    game.player.velocityY += GRAVITY * delta
    game.player.y += game.player.velocityY * delta
    if (game.player.y >= court.floorY) {
      game.player.y = court.floorY
      game.player.velocityY = 0
      game.player.grounded = true
    }
    if (game.player.y < court.ceiling + PLAYER_HEIGHT) {
      game.player.y = court.ceiling + PLAYER_HEIGHT
      game.player.velocityY = Math.max(0, game.player.velocityY)
    }
  } else {
    game.player.y = court.floorY
  }

  game.player.boosting = false
  if (game.squashBall) game.squashBall = updateSquashBall(game.squashBall, court, delta)
  game.cameraX = 0
  game.cameraXRef.current = 0
  const nearExit = isNearSquashExit(game)
  game.squashNearExit = nearExit
  if (nearExit !== game.nearSquashPortal) {
    game.nearSquashPortal = nearExit
    setNearSquashPortal(nearExit)
  }
}

function interactWithComputer(game) {
  if (!game.logoBroken) {
    const slot = game.logoSlot
    const nearLogo = slot
      && Math.abs(game.player.x - (slot.left + slot.width / 2)) <= Math.max(72, slot.width * 0.42)
      && Math.abs(game.player.y - groundAt(game)) < 28
    if (!nearLogo) return false
    return pushLogo(game)
  }
  if (!isNearComputer(game)) return false
  game.openHousePanel?.({
    id: 'desktop',
    kicker: 'DREAM DESKTOP · ONLINE',
    title: 'Dream Desktop',
    description: 'The computer is connected to the printer. Create tools and equipment from recovered filament.',
  })
  return true
}

function checkMenuItemCollision(game, previousPlayerX, previousPlayerY) {
  if (game.insideHouse || game.waveState === 'compliment' || game.waveState === 'merging') return
  const playerLeft = game.player.x - PLAYER_WIDTH / 2
  const playerRight = game.player.x + PLAYER_WIDTH / 2
  const playerTop = game.player.y - PLAYER_HEIGHT
  const previousPlayerBounds = {
    left: previousPlayerX - PLAYER_WIDTH / 2,
    right: previousPlayerX + PLAYER_WIDTH / 2,
    top: previousPlayerY - PLAYER_HEIGHT,
    bottom: previousPlayerY,
  }
  const playerBounds = {
    left: playerLeft,
    right: playerRight,
    top: playerTop,
    bottom: game.player.y,
  }
  if (game.waveState === 'rebuilding') {
    const piece = game.rebuildPieces.find((candidate) => (
      candidate.kind === 'menu'
      && !candidate.complete
      && candidate.progress > 0
      && playerRight > candidate.x - candidate.width / 2
      && playerLeft < candidate.x + candidate.width / 2
      && game.player.y > candidate.y - candidate.height / 2
      && playerTop < candidate.y + candidate.height / 2
    ))
    if (piece) {
      piece.progress = 0
      addBurst(game, piece.x, piece.y, '#ffb27e', 14)
      interruptBuilder(game)
    }
  }
  for (const item of game.menuItems) {
    if (
      item.broken
      || (Number.isFinite(item.rebuiltAt) && game.time - item.rebuiltAt < 0.8)
      || !shouldBreakMenuItemOnContact(previousPlayerBounds, playerBounds, item.textBounds)
    ) continue

    breakMenuItem(game, item)
  }
}

function updateLogoFall(game, delta) {
  const logo = game.logoFall
  if (!logo) return
  if (logo.phase === 'falling') {
    logo.time += delta
    logo.vy += GRAVITY * 0.78 * delta
    logo.x += logo.vx * delta
    logo.y += logo.vy * delta
    logo.rotation += logo.direction * 2.5 * delta
    const floor = groundAt(game) - logo.height * 0.42
    if (logo.y >= floor || logo.time >= 1.25) {
      logo.y = Math.min(logo.y, floor)
      logo.phase = 'shattered'
      logo.shards = createLogoShards(logo)
      addBurst(game, logo.x, logo.y, '#8df3dc', 18)
    }
    return
  }

  const floor = groundAt(game)
  for (const shard of logo.shards) {
    shard.x += shard.vx * delta
    shard.y += shard.vy * delta
    shard.vy += GRAVITY * delta
    shard.rotation += shard.spin * delta
    if (shard.y > floor + 35) {
      shard.y = floor + 35
      shard.vy *= -0.2
      shard.vx *= 0.72
    }
    shard.life -= delta
  }
  logo.shards = logo.shards.filter((shard) => shard.life > 0)
}

function drawLogoFall(game, context) {
  const logo = game.logoFall
  if (!logo) return
  if (logo.phase === 'falling') {
    context.save()
    context.translate(logo.x - game.cameraX, logo.y)
    context.rotate(logo.rotation)
    context.drawImage(logo.image, -logo.width / 2, -logo.height / 2, logo.width, logo.height)
    context.restore()
    return
  }

  for (const shard of logo.shards) {
    context.save()
    context.globalAlpha = Math.min(1, shard.life / 0.35)
    context.translate(shard.x - game.cameraX, shard.y)
    context.rotate(shard.rotation)
    context.beginPath()
    if (shard.triangle === 0) {
      context.moveTo(-shard.width / 2, -shard.height / 2)
      context.lineTo(shard.width / 2, -shard.height / 2)
      context.lineTo(shard.width / 2, shard.height / 2)
    } else {
      context.moveTo(-shard.width / 2, -shard.height / 2)
      context.lineTo(-shard.width / 2, shard.height / 2)
      context.lineTo(shard.width / 2, shard.height / 2)
    }
    context.closePath()
    context.clip()
    context.drawImage(
      shard.image,
      shard.sourceX,
      shard.sourceY,
      shard.sourceWidth,
      shard.sourceHeight,
      -shard.width / 2,
      -shard.height / 2,
      shard.width,
      shard.height,
    )
    context.restore()
  }
}

function createMenuShards(item) {
  return Array.from({ length: 30 }, () => ({
    x: item.x + (Math.random() - 0.5) * item.width,
    y: item.y + (Math.random() - 0.5) * item.height,
    vx: item.vx * 0.35 + (Math.random() - 0.5) * 240,
    vy: item.vy * 0.25 - Math.random() * 170,
    size: 1.5 + Math.random() * 3,
    rotation: Math.random() * Math.PI,
    spin: (Math.random() - 0.5) * 10,
    life: 1.3 + Math.random() * 0.6,
    color: Math.random() > 0.45 ? '#edf0e9' : '#aebdb9',
  }))
}

function updateMenuFalls(game, delta) {
  if (game.insideHouse) return
  const floor = groundAt(game)
  for (const item of game.menuFalls) {
    if (item.phase === 'falling') {
      item.time += delta
      item.vy += GRAVITY * 0.78 * delta
      item.x += item.vx * delta
      item.y += item.vy * delta
      item.rotation += item.direction * 2.5 * delta

      const hitEnemy = game.enemies.find((enemy) => {
        if (enemy.hp <= 0) return false
        const enemyY = enemyCenterY(game, enemy)
        return (
          item.x - item.width * 0.4 < enemy.x + enemy.radius
          && item.x + item.width * 0.4 > enemy.x - enemy.radius
          && item.y - item.height * 0.4 < enemyY + enemy.radius
          && item.y + item.height * 0.4 > enemyY - enemy.radius
        )
      })
      if (hitEnemy) {
        hitEnemy.hp = 0
        addModelShatter(game, hitEnemy.x, floor - 43, '#ff9a83')
        addBurst(game, hitEnemy.x, floor - 43, '#ff9a83', 16)
        spawnDrop(game, { id: `menu-${item.id}-enemy-${hitEnemy.id}` }, {
          x: hitEnemy.x,
          y: floor - 43,
          color: '#ff9a83',
        })
        game.score += 100
        item.phase = 'shattered'
        item.shards = createMenuShards(item)
        addBurst(game, item.x, item.y, '#edf0e9', 18)
      } else if (item.y >= floor - item.height * 0.42 || item.time >= 1.25) {
        item.y = Math.min(item.y, floor - item.height * 0.42)
        item.phase = 'shattered'
        item.shards = createMenuShards(item)
        addBurst(game, item.x, item.y, '#edf0e9', 18)
      }
      continue
    }

    for (const shard of item.shards) {
      shard.x += shard.vx * delta
      shard.y += shard.vy * delta
      shard.vy += GRAVITY * delta
      shard.rotation += shard.spin * delta
      if (shard.y > floor + 35) {
        shard.y = floor + 35
        shard.vy *= -0.2
        shard.vx *= 0.72
      }
      shard.life -= delta
    }
    item.shards = item.shards.filter((shard) => shard.life > 0)
  }
  game.menuFalls = game.menuFalls.filter((item) => (
    item.phase === 'falling' || item.shards.length > 0
  ))
}

function drawHomepageOverlay(game, context) {
  if (game.insideHouse) return
  if (game.logoBroken && game.logoSlot) {
    const slot = game.logoSlot
    const centerX = slot.left + slot.width / 2 - game.cameraX
    const centerY = slot.top + slot.height / 2
    const scale = computerScaleFor(slot)
    const alertRemaining = game.computerAlertUntil - game.time
    const alertActive = alertRemaining > 0 && !game.housePanelOpen
    const alertStrength = alertActive ? Math.min(1, alertRemaining) : 0
    const glowPulse = alertActive && !game.reduceMotion
      ? (Math.sin(game.time * 4.4) + 1) * 0.5
      : (alertActive ? 0.65 : 0)
    const vibration = alertActive && !game.reduceMotion
      ? Math.sin(game.time * 42) * 1.2 * scale * alertStrength
      : 0
    const vibrationTilt = alertActive && !game.reduceMotion
      ? Math.sin(game.time * 38) * 0.018 * alertStrength
      : 0
    context.save()
    context.translate(centerX + vibration, centerY + vibration * 0.45)
    context.rotate(vibrationTilt)
    context.scale(scale, scale)
    context.shadowColor = alertActive ? 'rgba(141,243,220,.62)' : 'rgba(141,243,220,.22)'
    context.shadowBlur = alertActive ? 18 + glowPulse * 10 * alertStrength : 18
    context.fillStyle = '#303536'
    context.strokeStyle = '#8df3dc'
    context.lineWidth = 1.5
    context.fillRect(-84, -42, 168, 82)
    context.strokeRect(-84, -42, 168, 82)
    context.shadowBlur = 0
    context.fillStyle = '#07131d'
    context.fillRect(-74, -33, 148, 61)
    context.shadowColor = 'rgba(141,243,220,.72)'
    context.shadowBlur = alertActive ? 7 * glowPulse * alertStrength : 0
    context.strokeStyle = alertActive ? `rgba(141,243,220,${0.55 + glowPulse * 0.3})` : 'rgba(141,243,220,.48)'
    context.strokeRect(-74, -33, 148, 61)
    context.shadowBlur = 0
    context.fillStyle = '#8df3dc'
    context.font = '600 10px "Space Grotesk", sans-serif'
    context.textAlign = 'center'
    context.textBaseline = 'middle'
    context.fillText('DREAM DESKTOP', 0, -12)
    context.font = '500 7px "Space Grotesk", sans-serif'
    context.fillStyle = 'rgba(237,240,233,.72)'
    context.fillText('3D PRINTER · READY', 0, 5)
    context.fillStyle = '#89918d'
    context.fillRect(-16, 40, 32, 11)
    context.fillRect(-43, 51, 86, 5)
    context.fillStyle = '#aab2ab'
    context.fillRect(-59, 58, 118, 9)
    context.fillStyle = '#46514e'
    for (let key = 0; key < 12; key += 1) context.fillRect(-53 + key * 9, 60, 5, 2)
    context.fillStyle = '#202b2b'
    context.fillRect(91, -21, 45, 62)
    context.strokeStyle = '#90c5ed'
    context.strokeRect(91, -21, 45, 62)
    context.fillStyle = '#90c5ed'
    context.fillRect(97, -13, 33, 4)
    context.fillRect(101, -5, 25, 3)
    context.fillStyle = '#8df3dc'
    context.fillRect(104, 18, 20, 5)
    context.restore()

    const hintRemaining = game.computerHintUntil - game.time
    if (hintRemaining > 0) {
      const hintTop = Math.max(20, centerY - 68)
      context.save()
      context.globalAlpha = Math.min(1, hintRemaining)
      context.fillStyle = 'rgba(7,19,28,.94)'
      context.strokeStyle = 'rgba(141,243,220,.76)'
      context.lineWidth = 1
      context.fillRect(centerX - 76, hintTop, 152, 24)
      context.strokeRect(centerX - 76, hintTop, 152, 24)
      context.fillStyle = '#8df3dc'
      context.font = '600 10px "Space Grotesk", sans-serif'
      context.textAlign = 'center'
      context.textBaseline = 'middle'
      context.fillText('E  ·  INTERACT', centerX, hintTop + 12)
      context.restore()
    }
  }

  if (game.logoTarget && !game.logoBroken) {
    const logo = game.logoTarget
    context.drawImage(
      logo.image,
      logo.left - game.cameraX,
      logo.top,
      logo.width,
      logo.height,
    )
  }

  if (game.waveState === 'rebuilding') {
    const piece = game.rebuildPieces.find((candidate) => !candidate.complete)
    if (piece) {
      const x = piece.x - game.cameraX
      context.save()
      context.globalAlpha = 0.3 + piece.progress * 0.7
      if (piece.kind === 'logo') {
        const revealWidth = piece.width * piece.progress
        context.beginPath()
        context.rect(x - piece.width / 2, piece.y - piece.height / 2, revealWidth, piece.height)
        context.clip()
        context.drawImage(piece.image, x - piece.width / 2, piece.y - piece.height / 2, piece.width, piece.height)
      } else {
        context.fillStyle = '#edf0e9'
        context.font = `${piece.fontWeight || '600'} ${piece.fontSize || 14}px ${piece.fontFamily || '"Space Grotesk", sans-serif'}`
        context.textAlign = 'center'
        context.textBaseline = 'middle'
        context.save()
        context.beginPath()
        context.rect(x - piece.width / 2, piece.y - piece.height / 2, piece.width * piece.progress, piece.height)
        context.clip()
        context.fillText(piece.label, x, piece.y)
        context.restore()
      }
      context.globalAlpha = 0.9
      context.fillStyle = '#8df3dc'
      context.fillRect(x - piece.width / 2, piece.y + piece.height / 2 + 5, piece.width * piece.progress, 2)
      context.restore()
    }
  }
}

function drawMenuFalls(game, context) {
  if (game.insideHouse) return
  for (const item of game.menuFalls) {
    if (item.phase === 'falling') {
      context.save()
      context.translate(item.x - game.cameraX, item.y)
      context.rotate(item.rotation)
      context.fillStyle = item.color || '#edf0e9'
      context.font = `${item.fontWeight} ${item.fontSize}px ${item.fontFamily}`
      context.textAlign = 'center'
      context.textBaseline = 'middle'
      context.fillText(item.label, 0, 0)
      context.restore()
      continue
    }

    for (const shard of item.shards) {
      context.save()
      context.globalAlpha = Math.min(1, shard.life / 0.35)
      context.translate(shard.x - game.cameraX, shard.y)
      context.rotate(shard.rotation)
      context.fillStyle = shard.color
      context.fillRect(-shard.size / 2, -shard.size / 2, shard.size, shard.size)
      context.restore()
    }
  }
}

function drawSandboxPortal(game, context, portal, nearby, prompt) {
  if (!portal || game.insideHouse) return

  const x = Math.round(portal.x - game.cameraX)
  const floor = groundAt(game)
  const top = floor - 150
  const pulse = game.reduceMotion ? 0.6 : (Math.sin(game.time * 2.6) + 1) * 0.5

  context.save()
  context.shadowColor = '#d94eac'
  context.shadowBlur = 14 + pulse * 10
  context.fillStyle = '#34235e'
  context.fillRect(x - 48, top + 18, 16, 132)
  context.fillRect(x + 32, top + 18, 16, 132)
  context.fillRect(x - 32, top + 2, 64, 16)
  context.fillRect(x - 48, top + 18, 16, 16)
  context.fillRect(x + 32, top + 18, 16, 16)
  context.shadowBlur = 0
  context.fillStyle = '#15152c'
  context.fillRect(x - 32, top + 18, 64, 116)
  for (let row = 0; row < 9; row += 1) {
    const drift = game.reduceMotion ? row % 2 : (row + Math.floor(game.time * 5)) % 3
    const width = 20 + ((row + 1) % 3) * 8
    context.fillStyle = row % 2 === 0 ? '#d94eac' : '#8df3dc'
    context.globalAlpha = 0.42 + pulse * 0.48
    context.fillRect(x - width / 2 + (drift - 1) * 8, top + 26 + row * 12, width, 6)
  }
  context.globalAlpha = 1
  context.fillStyle = '#8df3dc'
  context.fillRect(x - 48, floor - 8, 96, 8)
  context.fillStyle = '#f4c1e2'
  context.fillRect(x - 32, top + 2, 16, 6)
  context.fillRect(x + 16, top + 2, 16, 6)
  context.restore()

  if (nearby) {
    context.fillStyle = 'rgba(7,19,28,.94)'
    context.fillRect(x - 108, top - 28, 216, 20)
    context.fillStyle = '#f4c1e2'
    context.font = '600 10px "Space Grotesk", sans-serif'
    context.textAlign = 'center'
    context.textBaseline = 'middle'
    context.fillText(prompt, x, top - 18)
  }
}

function drawPlayer(context, game, aim) {
  const player = game.player
  const screenX = game.insideHouse ? game.insideHouse.playerX : player.x - game.cameraX
  const groundY = player.y
  const moveDirection = Number(game.keys.has('arrowright') || game.keys.has('d'))
    - Number(game.keys.has('arrowleft') || game.keys.has('a'))
  const walking = moveDirection !== 0 && player.grounded && !player.boosting
  const walkCycle = walking ? Math.sin(game.time * 10.5) : 0
  context.save()
  context.translate(screenX, groundY)
  if (player.invulnerable > 0 && Math.floor(game.time * 14) % 2 === 0) context.globalAlpha = 0.45

  if (game.jetpackOwned) {
    context.fillStyle = '#738c89'
    context.fillRect(-23, -49, 9, 28)
    context.fillRect(-13, -45, 23, 27)
    context.fillStyle = '#a8b9ad'
    context.fillRect(-21, -45, 5, 18)
    context.fillRect(-9, -41, 14, 5)
    if (player.boosting) {
      const flame = context.createLinearGradient(0, -20, 0, 1)
      flame.addColorStop(0, '#fff0b0')
      flame.addColorStop(0.45, '#ffb27e')
      flame.addColorStop(1, 'rgba(141,243,220,0)')
      context.fillStyle = flame
      drawPolygon(context, [[-22, -20], [-14, -20], [-18 + Math.sin(game.time * 32) * 3, 2]], flame)
      drawPolygon(context, [[-7, -18], [0, -18], [-4 + Math.sin(game.time * 29) * 3, 3]], flame)
    }
  }

  context.fillStyle = 'rgba(0,0,0,.32)'
  context.beginPath()
  context.ellipse(0, 3, 24, 6, 0, 0, Math.PI * 2)
  context.fill()

  context.fillStyle = '#202327'
  context.save()
  context.translate(-4, -22)
  context.rotate(walkCycle * 0.42)
  context.translate(4, 22)
  drawPolygon(context, [[-8, -23], [-1, -23], [-2, -7], [-9, -6]], '#202327')
  drawPolygon(context, [[-9, -7], [-2, -7], [-1, -2], [-15, -2]], '#111518')
  context.fillStyle = '#8e684d'
  context.fillRect(-12, -5, 9, 1.5)
  context.fillStyle = '#a58a69'
  context.fillRect(-8, -10, 2, 4)
  context.restore()

  context.fillStyle = '#292a2b'
  context.save()
  context.translate(4, -22)
  context.rotate(-walkCycle * 0.42)
  context.translate(-4, 22)
  drawPolygon(context, [[1, -23], [8, -23], [10, -6], [3, -7]], '#292a2b')
  drawPolygon(context, [[3, -7], [10, -7], [16, -2], [2, -2]], '#111518')
  context.fillStyle = '#8e684d'
  context.fillRect(5, -5, 8, 1.5)
  context.fillStyle = '#a58a69'
  context.fillRect(6, -10, 2, 4)
  context.restore()

  context.strokeStyle = '#9a684a'
  context.lineWidth = 4
  context.lineCap = 'round'
  context.save()
  context.translate(-9, -42)
  context.rotate(-walkCycle * 0.28)
  context.translate(9, 42)
  context.beginPath()
  context.moveTo(-9, -42)
  context.lineTo(-12, -30)
  context.stroke()
  context.fillStyle = '#ae7957'
  context.beginPath()
  context.arc(-12, -28, 2.6, 0, Math.PI * 2)
  context.fill()
  context.restore()

  context.save()
  context.translate(9, -42)
  if (game.greetingActive) {
    context.rotate(0.55 + Math.sin(game.time * 7) * 0.4)
    context.beginPath()
    context.moveTo(0, 0)
    context.lineTo(0, -12)
    context.lineTo(0, -19)
  } else {
    context.beginPath()
    context.moveTo(0, 0)
    context.lineTo(4, 2)
  }
  context.stroke()
  context.fillStyle = '#ae7957'
  context.beginPath()
  context.arc(game.greetingActive ? 0 : 5, game.greetingActive ? -19 : 2, 2.6, 0, Math.PI * 2)
  context.fill()
  context.restore()

  context.save()
  context.translate(-9, -42)
  context.rotate(-walkCycle * 0.28)
  context.translate(9, 42)
  drawPolygon(context, [[-9, -46], [-13, -44], [-15, -39], [-14, -32], [-11, -30], [-9, -39], [-7, -42]], '#141922')
  context.restore()
  drawPolygon(context, [[8, -46], [12, -44], [15, -41], [14, -38], [11, -38], [8, -41]], '#141922')
  drawPolygon(context, [[-8, -48], [7, -48], [12, -44], [11, -21], [7, -19], [-7, -19], [-11, -22], [-12, -43]], '#141922')
  drawPolygon(context, [[-6, -47], [6, -47], [4, -43], [0, -41], [-4, -43]], '#0d1218')

  context.strokeStyle = '#53657c'
  context.lineWidth = 2.2
  context.beginPath()
  context.moveTo(-2, -45)
  context.bezierCurveTo(3, -43, -3, -40, 2, -37)
  context.bezierCurveTo(6, -34, -3, -32, 1, -29)
  context.bezierCurveTo(5, -26, -2, -23, 1, -20)
  context.stroke()
  context.strokeStyle = '#b6c0ce'
  context.lineWidth = 1.5
  context.beginPath()
  context.moveTo(1, -45)
  context.bezierCurveTo(6, -42, -1, -40, 4, -37)
  context.bezierCurveTo(7, -34, 0, -32, 4, -29)
  context.bezierCurveTo(7, -26, 2, -23, 4, -20)
  context.moveTo(-5, -43)
  context.bezierCurveTo(-1, -40, -7, -38, -3, -35)
  context.bezierCurveTo(0, -32, -6, -30, -3, -27)
  context.stroke()

  context.strokeStyle = '#74849a'
  context.lineWidth = 1
  context.beginPath()
  context.moveTo(-11, -43)
  context.bezierCurveTo(-8, -41, -13, -37, -10, -34)
  context.moveTo(10, -43)
  context.bezierCurveTo(7, -41, 12, -39, 10, -38)
  context.stroke()

  context.strokeStyle = 'rgba(180,192,207,.45)'
  context.lineWidth = 1
  context.beginPath()
  context.moveTo(-8, -20)
  context.lineTo(-9, -39)
  context.moveTo(8, -20)
  context.lineTo(8, -39)
  context.stroke()

  context.fillStyle = '#d5d7d7'
  context.font = '700 5px "Space Grotesk", sans-serif'
  context.textAlign = 'center'
  context.fillText('G', -7, -38)
  context.fillStyle = '#8df3dc'
  context.fillRect(-5.5, -42, 1.4, 1.4)

  if (game.playerOutfit === 'painter') {
    drawPolygon(context, [[-13, -45], [-8, -49], [8, -49], [13, -44], [11, -21], [7, -18], [-8, -19], [-13, -23]], '#eee6d4')
    drawPolygon(context, [[-12, -43], [-16, -41], [-16, -32], [-12, -29], [-9, -34]], '#eee6d4')
    drawPolygon(context, [[10, -43], [14, -41], [16, -33], [12, -30], [9, -35]], '#eee6d4')
    drawPolygon(context, [[-5, -48], [5, -48], [3, -43], [0, -41], [-3, -43]], '#c9b9a2')
    context.fillStyle = '#d94eac'
    context.fillRect(-8, -36, 3, 3)
    context.fillStyle = '#168d85'
    context.fillRect(4, -31, 3, 3)
    context.fillStyle = '#e38732'
    context.fillRect(-3, -24, 3, 2)
    context.fillStyle = '#b59a74'
    context.fillRect(-3, -40, 1.4, 17)
  } else if (game.playerOutfit === 'squash') {
    drawPolygon(context, [[-13, -45], [-8, -49], [8, -49], [13, -44], [11, -21], [7, -18], [-8, -19], [-13, -23]], '#f1eee0')
    drawPolygon(context, [[-12, -43], [-16, -41], [-16, -32], [-12, -29], [-9, -34]], '#f1eee0')
    drawPolygon(context, [[10, -43], [14, -41], [16, -33], [12, -30], [9, -35]], '#f1eee0')
    drawPolygon(context, [[-8, -24], [8, -24], [10, -5], [2, -3], [-1, -8], [-4, -3], [-11, -5]], '#477f74')
    context.fillStyle = '#d4a84e'
    context.fillRect(-10, -25, 20, 3)
    context.fillStyle = '#d86f58'
    context.fillRect(-2, -42, 4, 14)
  }

  drawPolygon(context, [
    [-8, -48], [-13, -51], [-15, -56], [-13, -62], [-15, -67],
    [-11, -72], [-7, -71], [-4, -75], [1, -72], [5, -74],
    [10, -70], [10, -65], [14, -61], [13, -55], [10, -50], [5, -47],
  ], '#211816')
  drawPolygon(context, [[-12, -66], [-10, -71], [-6, -72], [-3, -68], [-7, -64]], '#38241d')
  drawPolygon(context, [[-4, -73], [1, -72], [4, -69], [0, -67], [-4, -69]], '#30201b')
  drawPolygon(context, [[4, -71], [9, -69], [10, -65], [6, -64], [3, -67]], '#38241d')

  drawPolygon(context, [[-7, -57], [-5, -59], [-4, -55], [-6, -52]], '#ae7957')
  drawPolygon(context, [[6, -57], [8, -59], [8, -54], [6, -52]], '#84563e')
  drawPolygon(context, [
    [-6, -62], [-2, -65], [4, -63], [7, -59], [8, -54],
    [6, -49], [2, -46], [-2, -48], [-6, -52], [-7, -58],
  ], '#986344')
  drawPolygon(context, [[-5, -61], [-2, -64], [2, -62], [0, -57], [-5, -57]], '#b07a58')
  drawPolygon(context, [[2, -62], [6, -59], [6, -56], [1, -57]], '#80543d')
  drawPolygon(context, [[-6, -56], [-2, -54], [-3, -50], [-6, -52]], '#aa7552')
  drawPolygon(context, [[2, -54], [7, -55], [5, -50], [2, -49]], '#86583e')
  drawPolygon(context, [[-2, -50], [2, -49], [3, -47], [-1, -47]], '#b07b58')

  drawPolygon(context, [[-5, -59], [-2, -60], [0, -59], [-2, -58]], '#38241e')
  drawPolygon(context, [[1, -59], [4, -60], [6, -59], [4, -58]], '#38241e')
  drawPolygon(context, [[-5, -57], [-2, -58], [0, -57], [-2, -55.7]], '#f0dfc9')
  drawPolygon(context, [[1, -57], [4, -58], [6, -57], [4, -55.7]], '#f0dfc9')
  context.fillStyle = '#241b19'
  context.beginPath()
  context.arc(-2, -56.7, 0.75, 0, Math.PI * 2)
  context.arc(4, -56.7, 0.75, 0, Math.PI * 2)
  context.fill()
  drawPolygon(context, [[-5.5, -60], [-2, -61], [0, -60], [-1, -59]], '#38241e')
  drawPolygon(context, [[1, -60], [4, -61], [6.5, -60], [5, -59]], '#38241e')
  drawPolygon(context, [[-0.5, -56], [1.5, -56], [2, -52], [0, -51], [-1, -52]], '#86563e')
  drawPolygon(context, [[-1.5, -49.7], [0.5, -49], [2.5, -49.7], [1.5, -48.9], [-0.5, -48.9]], '#693b37')

  const heldWeapon = WEAPONS[game.weapon]
  if (game.playerOutfit === 'squash') {
    context.fillStyle = '#477f74'
    context.fillRect(-10, -67, 20, 4)
    context.fillStyle = '#f1eee0'
    context.fillRect(-11, -64, 22, 2)
  }
  if (heldWeapon?.id === SQUASH_RACKET_WEAPON.id) {
    context.save()
    context.translate(7, -42)
    const swing = game.attackTime > 0
      ? (1 - game.attackTime / 0.28) * 1.25 - 0.55
      : -0.48
    context.rotate(Math.atan2(aim.y, aim.x) + swing)
    context.strokeStyle = '#9b6946'
    context.lineWidth = 3
    context.beginPath()
    context.moveTo(0, 0)
    context.lineTo(24, 0)
    context.stroke()
    context.strokeStyle = '#d7e2d4'
    context.lineWidth = 2
    context.beginPath()
    context.ellipse(32, 0, 9, 6, 0, 0, Math.PI * 2)
    context.stroke()
    context.strokeStyle = 'rgba(215,226,212,.65)'
    context.lineWidth = 0.8
    context.beginPath()
    context.moveTo(25, -4)
    context.lineTo(39, 4)
    context.moveTo(25, 4)
    context.lineTo(39, -4)
    context.moveTo(32, -6)
    context.lineTo(32, 6)
    context.stroke()
    context.restore()
  } else if (heldWeapon?.mode === 'melee') {
    context.save()
    context.translate(7, -42)
    const swing = game.attackTime > 0
      ? (1 - game.attackTime / 0.28) * 1.25 - 0.55
      : -0.48
    context.rotate(Math.atan2(aim.y, aim.x) + swing)
    context.fillStyle = '#b8875a'
    context.fillRect(0, -2.5, 32, 5)
    context.fillStyle = '#4c3630'
    context.fillRect(0, -3, 8, 6)
    context.fillStyle = '#d5d1c3'
    context.fillRect(29, -6, 12, 12)
    context.fillStyle = '#a6aaa8'
    context.fillRect(34, -5, 2, 10)
    context.restore()
  } else if (heldWeapon?.id === PAINTBRUSH_WEAPON.id) {
    context.save()
    context.translate(7, -42)
    context.rotate(Math.atan2(aim.y, aim.x))
    context.strokeStyle = '#9b6946'
    context.lineWidth = 3
    context.beginPath()
    context.moveTo(1, 0)
    context.lineTo(31, 0)
    context.stroke()
    drawPolygon(context, [[28, -2], [39, -5], [38, 2], [29, 2]], '#d7c7a8')
    context.fillStyle = '#e34f9d'
    context.fillRect(35, -3, 4, 2)
    context.restore()

    context.fillStyle = '#d7c7a8'
    context.beginPath()
    context.ellipse(-14, -34, 8, 5, -0.5, 0, Math.PI * 2)
    context.fill()
    for (const [color, x, y] of [
      ['#e34f9d', -18, -36],
      ['#168d85', -13, -37],
      ['#e38732', -10, -33],
    ]) {
      context.fillStyle = color
      context.beginPath()
      context.arc(x, y, 1.6, 0, Math.PI * 2)
      context.fill()
    }
  } else if (heldWeapon?.mode === 'ranged') {
    context.save()
    context.translate(7, -42)
    context.rotate(Math.atan2(aim.y, aim.x))
    context.fillStyle = '#cad7c9'
    context.fillRect(0, -3, 25, 6)
    context.fillStyle = '#8df3dc'
    context.fillRect(7, -5, 8, 2)
    context.fillStyle = '#18252c'
    context.fillRect(6, 2, 5, 9)
    if (game.pointerDown && game.fireCooldown > 0.045) {
      context.fillStyle = '#fff0b0'
      context.shadowColor = '#ffb27e'
      context.shadowBlur = 15
      context.beginPath()
      context.arc(25, 0, 5 + Math.random() * 3, 0, Math.PI * 2)
      context.fill()
    }
    context.restore()
  }
  if (game.greetingActive) {
    const bubbleWidth = Math.min(156, game.width - 20)
    const bubbleScreenLeft = Math.max(
      10,
      Math.min(game.width - bubbleWidth - 10, screenX + 54),
    )
    const bubbleLeft = bubbleScreenLeft - screenX
    const bubbleTop = -130
    const bubbleHeight = 38
    context.fillStyle = '#f2efe6'
    context.strokeStyle = '#263d3f'
    context.lineWidth = 1.5
    context.beginPath()
    context.moveTo(bubbleLeft + 1, bubbleTop + 12)
    context.lineTo(bubbleLeft - 12, bubbleTop + 19)
    context.lineTo(bubbleLeft + 1, bubbleTop + 26)
    context.closePath()
    context.fill()
    context.stroke()
    context.beginPath()
    context.roundRect(bubbleLeft, bubbleTop, bubbleWidth, bubbleHeight, 7)
    context.fill()
    context.stroke()
    context.fillStyle = '#172c35'
    context.font = `700 ${Math.min(12, bubbleWidth * 0.08)}px "Space Grotesk", sans-serif`
    context.textAlign = 'center'
    context.textBaseline = 'middle'
    context.fillText('hi, move me!', bubbleLeft + bubbleWidth / 2, bubbleTop + bubbleHeight / 2, bubbleWidth - 16)
  }
  context.restore()
}

function drawBuilder(game, context) {
  const builder = game.builder
  if (!builder) return

  const characterGame = {
    ...game,
    player: {
      ...game.player,
      x: builder.x,
      y: builder.y,
      grounded: true,
      boosting: false,
      invulnerable: 0,
    },
    insideHouse: null,
    jetpackOwned: builder.jetpackOwned,
    weapon: builder.weapon,
    attackTime: game.builderState === 'shoving' ? 0.16 : 0,
    pointerDown: false,
    fireCooldown: 0,
    keys: new Set(builder.movingDirection > 0
      ? ['arrowright']
      : builder.movingDirection < 0
        ? ['arrowleft']
        : []),
  }
  const aim = game.waveState === 'rebuilding'
    ? { x: builder.facing || 1, y: -0.15 }
    : { x: Math.sign(game.player.x - builder.x) || builder.facing || 1, y: 0 }
  const screenX = builder.x - game.cameraX
  context.save()
  context.globalAlpha = builder.mergeOpacity ?? 1
  context.fillStyle = 'rgba(141,243,220,.15)'
  context.beginPath()
  context.ellipse(screenX, builder.y - 38, 29, 43, 0, 0, Math.PI * 2)
  context.fill()
  drawPlayer(context, characterGame, aim)
  if (game.waveState === 'rebuilding' && game.builderState === 'working') {
    context.globalAlpha = 0.8
    context.fillStyle = '#8df3dc'
    context.font = '600 8px "Space Grotesk", sans-serif'
    context.textAlign = 'center'
    context.fillText('CLEANING + REBUILDING', screenX, builder.y - 88)
  }
  context.restore()
}

function wrapText(context, text, maxWidth) {
  const lines = []
  let line = ''
  for (const word of text.split(/\s+/)) {
    const candidate = line ? `${line} ${word}` : word
    if (line && context.measureText(candidate).width > maxWidth) {
      lines.push(line)
      line = word
    } else {
      line = candidate
    }
  }
  if (line) lines.push(line)
  return lines
}

function drawEndingBubble(game, context, x, groundY, scale) {
  const mouthX = x + 2 * scale
  const mouthY = groundY - 52 * scale
  const fontSize = Math.max(14, Math.min(18, game.width / 48))
  const bubbleWidth = Math.max(180, Math.min(480, game.width - 32))
  const padding = 18
  const lineHeight = fontSize * 1.4
  context.save()
  context.font = `500 ${fontSize}px "Space Grotesk", sans-serif`
  const lines = wrapText(context, ENDING_DIALOGUE, bubbleWidth - padding * 2)
  const bubbleHeight = lines.length * lineHeight + padding * 2
  const bubbleX = (game.width - bubbleWidth) / 2
  const bubbleY = Math.max(16, groundY - 78 * scale - bubbleHeight - 18)
  const bubbleBottom = bubbleY + bubbleHeight
  const tailX = Math.max(bubbleX + 30, Math.min(bubbleX + bubbleWidth - 30, mouthX))

  if (mouthY > bubbleBottom) {
    context.beginPath()
    context.moveTo(tailX - 12, bubbleBottom - 2)
    context.lineTo(mouthX, mouthY - 8)
    context.lineTo(tailX + 12, bubbleBottom - 2)
    context.closePath()
    context.fillStyle = 'rgba(7,19,29,.96)'
    context.fill()
    context.strokeStyle = 'rgba(141,243,220,.78)'
    context.stroke()
  }

  context.shadowColor = '#8df3dc'
  context.shadowBlur = 20
  context.fillStyle = 'rgba(7,19,29,.96)'
  context.strokeStyle = 'rgba(141,243,220,.78)'
  context.lineWidth = 1.5
  context.beginPath()
  context.roundRect(bubbleX, bubbleY, bubbleWidth, bubbleHeight, 12)
  context.fill()
  context.stroke()
  context.shadowBlur = 0
  context.fillStyle = '#edf0e9'
  context.textAlign = 'center'
  context.textBaseline = 'middle'
  lines.forEach((line, index) => {
    context.fillText(line, game.width / 2, bubbleY + padding + lineHeight * (index + 0.5))
  })
  context.restore()
}

function drawEndingScene(game, context) {
  const ending = game.ending
  const isExiting = game.waveState === 'ending-exit'
  const progress = Math.max(0, Math.min(1, ending?.progress || 0))
  const easedProgress = 1 - (1 - progress) ** 3
  const finalScale = Math.min(8, Math.max(3.6, game.height * 0.72 / 75))
  const scale = 1 + (finalScale - 1) * easedProgress
  const centerX = game.width / 2
  const x = isExiting
    ? centerX + (game.width + scale * 30 - centerX) * Math.min(1, ending.time / 1.8)
    : ending.startX + (centerX - ending.startX) * easedProgress
  const groundY = game.height * 0.97
  const opacity = isExiting ? Math.max(0, 1 - ending.time / 1.8) : 1

  context.fillStyle = 'rgba(3, 9, 14, .68)'
  context.fillRect(0, 0, game.width, game.height)
  if (game.waveState === 'ending-dialogue') {
    drawEndingBubble(game, context, x, groundY, scale)
  }

  const characterGame = {
    ...game,
    player: {
      ...game.player,
      x: 0,
      y: 0,
      grounded: true,
      boosting: false,
      invulnerable: 0,
    },
    insideHouse: null,
    cameraX: 0,
    pointerDown: false,
    fireCooldown: 0,
    attackTime: 0,
    keys: game.waveState === 'ending-approach' || isExiting
      ? new Set(['arrowright'])
      : new Set(),
  }

  context.save()
  context.globalAlpha = opacity
  context.fillStyle = 'rgba(141,243,220,.18)'
  context.beginPath()
  context.ellipse(x, groundY - 28 * scale, 32 * scale, 13 * scale, 0, 0, Math.PI * 2)
  context.fill()
  context.translate(x, groundY)
  context.scale(scale, scale)
  drawPlayer(context, characterGame, { x: 1, y: 0 })
  context.restore()
}

function drawGalleryFrame(context, frame) {
  const { kind, x, y, width, height, image, caption, selected } = frame
  context.save()
  if (selected) {
    context.shadowColor = '#8df3dc'
    context.shadowBlur = 18
    context.fillStyle = 'rgba(141,243,220,.22)'
    context.fillRect(x - 5, y - 5, width + 10, height + 10)
    context.shadowBlur = 0
  }
  context.fillStyle = 'rgba(0,0,0,.48)'
  context.fillRect(x + 8, y + 8, width, height)
  context.fillStyle = selected ? '#8df3dc' : '#37243b'
  context.fillRect(x - 6, y - 6, width + 12, height + 12)
  context.fillStyle = '#a67b55'
  context.fillRect(x - 3, y - 3, width + 6, height + 6)
  context.fillStyle = '#e4c58f'
  context.fillRect(x, y, width, height)
  context.fillStyle = '#4e394b'
  context.fillRect(x + 7, y + 7, width - 14, height - 34)
  const imageX = x + 12
  const imageY = y + 12
  const imageWidth = width - 24
  const imageHeight = height - 32

  if (image?.complete && image.naturalWidth > 0) {
    const cropScale = Math.max(imageWidth / image.naturalWidth, imageHeight / image.naturalHeight)
    const sourceWidth = imageWidth / cropScale
    const sourceHeight = imageHeight / cropScale
    context.drawImage(
      image,
      (image.naturalWidth - sourceWidth) / 2,
      (image.naturalHeight - sourceHeight) / 2,
      sourceWidth,
      sourceHeight,
      imageX,
      imageY,
      imageWidth,
      imageHeight,
    )
  } else if (kind === 'blank-canvas') {
    context.fillStyle = '#fff'
    context.fillRect(imageX, imageY, imageWidth, imageHeight)
  } else {
    context.fillStyle = '#201c31'
    context.fillRect(imageX, imageY, imageWidth, imageHeight)
    context.fillStyle = '#d5c4e7'
    context.font = '600 9px "Space Grotesk", sans-serif'
    context.textAlign = 'center'
    context.textBaseline = 'middle'
    context.fillText(
      image?.complete ? 'IMAGE UNAVAILABLE' : 'LOADING PROJECT',
      x + width / 2,
      imageY + imageHeight / 2,
      imageWidth - 8,
    )
  }

  context.fillStyle = selected ? '#0d3d3c' : '#34283b'
  context.font = `600 ${Math.max(7, Math.min(9, width * 0.055))}px "Space Grotesk", sans-serif`
  context.textAlign = 'center'
  context.textBaseline = 'middle'
  context.fillText(caption, x + width / 2, y + height - 12, width - 8)
  context.restore()
}

function drawGalleryExitPortal(game, context) {
  const x = Math.round(game.galleryLayout.exitX)
  const floor = galleryFloorAt(game)
  const top = floor - 112
  const pulse = game.reduceMotion ? 0.6 : (Math.sin(game.time * 2.6) + 1) * 0.5

  context.save()
  context.shadowColor = '#d94eac'
  context.shadowBlur = 16 + pulse * 12
  context.fillStyle = '#77548f'
  context.fillRect(x - 34, top + 14, 10, 98)
  context.fillRect(x + 24, top + 14, 10, 98)
  context.fillRect(x - 32, top, 64, 14)
  context.shadowBlur = 0
  context.fillStyle = '#101426'
  context.fillRect(x - 24, top + 14, 48, 84)
  for (let row = 0; row < 6; row += 1) {
    const drift = game.reduceMotion ? row % 2 : (row + Math.floor(game.time * 5)) % 3
    context.globalAlpha = 0.5 + pulse * 0.4
    context.fillStyle = row % 2 === 0 ? '#d94eac' : '#8df3dc'
    context.fillRect(x - 14 + (drift - 1) * 6, top + 20 + row * 12, 28, 5)
  }
  context.globalAlpha = 1
  context.fillStyle = '#f4c1e2'
  context.fillRect(x - 30, top + 2, 12, 6)
  context.fillRect(x + 18, top + 2, 12, 6)
  context.restore()
}

function getGalleryImage(game, src) {
  if (!src) return null
  let image = game.galleryImageCache.get(src)
  if (image) return image

  image = new Image()
  image.decoding = 'async'
  const onError = () => {
    image.removeEventListener('load', onLoad)
    console.error(`Could not load finished project image: ${src}`)
  }
  const onLoad = () => image.removeEventListener('error', onError)
  image.addEventListener('error', onError, { once: true })
  image.addEventListener('load', onLoad, { once: true })
  image.src = src
  game.galleryImageCache.set(src, image)
  return image
}

function drawGalleryRoom(game, context) {
  const floor = galleryFloorAt(game)
  const layout = game.galleryLayout
  const wall = context.createLinearGradient(0, 0, 0, floor)
  wall.addColorStop(0, '#efe4d0')
  wall.addColorStop(0.72, '#ddc8a9')
  wall.addColorStop(1, '#c2a887')
  context.fillStyle = wall
  context.fillRect(0, 0, game.width, floor)
  context.fillStyle = 'rgba(99,70,49,.16)'
  context.fillRect(0, 0, game.width, 42)

  const windowWidth = Math.min(180, game.width * 0.34)
  context.fillStyle = '#8b674b'
  context.fillRect(22, 58, windowWidth, 112)
  context.fillStyle = '#b7d2ca'
  context.fillRect(28, 64, windowWidth - 12, 100)
  context.fillStyle = 'rgba(255,248,221,.44)'
  context.fillRect(34, 70, Math.max(12, (windowWidth - 24) * 0.4), 88)
  context.fillStyle = '#8b674b'
  context.fillRect(28 + (windowWidth - 12) / 2 - 2, 64, 4, 100)
  context.fillRect(28, 111, windowWidth - 12, 4)

  context.fillStyle = '#76543e'
  context.fillRect(0, floor - 9, game.width, 11)
  context.fillStyle = '#8f684d'
  context.fillRect(0, floor, game.width, game.height - floor)
  for (let x = 0; x < game.width; x += 72) {
    context.fillStyle = '#704f3c'
    context.fillRect(x, floor + 10, 2, game.height - floor - 10)
    context.fillRect(x + 2, floor + 46, 70, 2)
  }

  context.fillStyle = '#49362d'
  context.font = `700 ${Math.min(13, Math.max(9, game.width * 0.016))}px "Space Grotesk", sans-serif`
  context.textAlign = 'left'
  context.textBaseline = 'middle'
  context.fillText('GEOTUNE ATELIER', 24, 20, Math.max(80, game.width * 0.42))
  context.fillStyle = '#72533d'
  context.font = `600 ${Math.min(9, Math.max(7, game.width * 0.011))}px "Space Grotesk", sans-serif`
  context.textAlign = 'right'
  context.fillText(
    `${layout.visibleProjectCount} WORKS · 1 CANVAS`,
    game.width - 24,
    20,
    Math.max(54, game.width * 0.32),
  )
  context.fillStyle = '#72533d'
  context.font = '600 8px "Space Grotesk", sans-serif'
  context.textAlign = 'left'
  context.fillText('← → WALK  ·  ↑ ↓ SELECT  ·  E / CLICK TO PAINT OR ITERATE  ·  ESC TO EXIT', 24, 38, game.width - 48)

  const selectedExhibit = selectGalleryExhibit(game)
  for (const exhibit of layout.exhibits) {
    const centerX = exhibit.x + exhibit.width / 2
    const footY = floor - 2
    context.strokeStyle = '#76543e'
    context.lineWidth = Math.max(2, exhibit.width * 0.035)
    context.lineCap = 'round'
    context.beginPath()
    context.moveTo(centerX, exhibit.y + exhibit.height - 2)
    context.lineTo(exhibit.x + exhibit.width * 0.14, footY)
    context.moveTo(centerX, exhibit.y + exhibit.height - 2)
    context.lineTo(exhibit.x + exhibit.width * 0.86, footY)
    context.moveTo(centerX, exhibit.y + exhibit.height * 0.55)
    context.lineTo(centerX, footY)
    context.stroke()
    context.fillStyle = '#9b704d'
    context.fillRect(exhibit.x - 3, exhibit.y + exhibit.height - 3, exhibit.width + 6, 4)

    const src = exhibit.kind === 'project'
      ? game.galleryProjectPaths[exhibit.projectIndex]
      : null
    const drawingKey = exhibit.kind === 'blank-canvas' ? BLANK_CANVAS_DRAWING_KEY : src
    const image = game.galleryIterationImages.get(drawingKey)
      || (src ? getGalleryImage(game, src) : null)
    drawGalleryFrame(context, {
      ...exhibit,
      image,
      caption: exhibit.kind === 'blank-canvas'
        ? 'YOUR CANVAS'
        : `PROJECT ${String(exhibit.projectIndex + 1).padStart(2, '0')}`,
      selected: exhibit === selectedExhibit,
    })
  }

  if (game.galleryLoadStatus === 'error') {
    context.fillStyle = '#ffb27e'
    context.font = '600 11px "Space Grotesk", sans-serif'
    context.textAlign = 'center'
    context.fillText('PROJECT ARCHIVE COULD NOT BE LOADED', game.width / 2, game.height * 0.54)
  } else if (game.galleryLoadStatus === 'loading') {
    context.fillStyle = '#d8c8ed'
    context.font = '600 11px "Space Grotesk", sans-serif'
    context.textAlign = 'center'
    context.fillText('LOADING FINISHED PROJECTS…', game.width / 2, game.height * 0.54)
  } else if (layout.exhibits.length === 0) {
    context.fillStyle = '#d8c8ed'
    context.font = '600 11px "Space Grotesk", sans-serif'
    context.textAlign = 'center'
    context.fillText('NO FINISHED PROJECTS IN THE ARCHIVE YET', game.width / 2, game.height * 0.54)
  }

  drawGalleryExitPortal(game, context)
  if (game.galleryNearExit) {
    const x = Math.min(game.width - 95, layout.exitX + 130)
    context.fillStyle = 'rgba(7,19,28,.94)'
    context.fillRect(x - 86, floor - 23, 172, 20)
    context.fillStyle = '#f4c1e2'
    context.font = '600 10px "Space Grotesk", sans-serif'
    context.textAlign = 'center'
    context.textBaseline = 'middle'
    context.fillText('E  ·  RETURN TO THE FIELD', x, floor - 13, 164)
  }

  const aim = { x: game.lastMoveDirection || 1, y: 0 }
  drawPlayer(context, game, aim)
}

function drawSquashBall(context, ball) {
  context.save()
  context.shadowColor = SQUASH_BALL_COLOR
  context.shadowBlur = 12
  context.fillStyle = SQUASH_BALL_COLOR
  context.beginPath()
  context.arc(ball.x, ball.y, ball.radius, 0, Math.PI * 2)
  context.fill()
  context.shadowBlur = 0
  context.strokeStyle = '#6f724d'
  context.lineWidth = 1.5
  context.beginPath()
  context.arc(ball.x, ball.y, ball.radius * 0.62, -0.8, 1.3)
  context.stroke()
  context.restore()
}

function drawSquashRoom(game, context) {
  const court = game.squashCourt
  const wall = context.createLinearGradient(0, 0, 0, court.floorY)
  wall.addColorStop(0, '#28454d')
  wall.addColorStop(1, '#172c35')
  context.fillStyle = wall
  context.fillRect(0, 0, game.width, court.floorY)
  context.fillStyle = '#18292f'
  context.fillRect(0, court.floorY, game.width, game.height - court.floorY)
  context.fillStyle = '#263d3f'
  context.fillRect(court.left, court.floorY, court.right - court.left, game.height - court.floorY)

  context.strokeStyle = 'rgba(225,237,218,.72)'
  context.lineWidth = 2
  context.beginPath()
  context.moveTo(court.left, court.ceiling)
  context.lineTo(court.left, court.floorY)
  context.lineTo(court.right, court.floorY)
  context.lineTo(court.right, court.ceiling)
  context.moveTo(court.left, game.height * 0.28)
  context.lineTo(court.right, game.height * 0.28)
  context.moveTo(court.left, court.floorY - 112)
  context.lineTo(court.right, court.floorY - 112)
  context.moveTo(game.width / 2, court.floorY - 112)
  context.lineTo(game.width / 2, court.floorY)
  context.stroke()

  context.fillStyle = '#d86f58'
  context.fillRect(court.left + 2, game.height * 0.28 - 3, court.right - court.left - 4, 5)
  context.fillStyle = 'rgba(8,19,23,.68)'
  context.fillRect(court.exitX - 25, court.floorY - 112, 50, 112)
  context.fillStyle = '#f2edaa'
  context.fillRect(court.exitX - 25, court.floorY - 112, 4, 112)
  context.fillRect(court.exitX + 21, court.floorY - 112, 4, 112)
  context.fillRect(court.exitX - 25, court.floorY - 112, 50, 4)
  context.fillStyle = '#d9c99c'
  context.font = '700 11px "Space Grotesk", sans-serif'
  context.textAlign = 'center'
  context.textBaseline = 'middle'
  context.fillText('COURT 01', game.width / 2, 24)
  context.fillStyle = '#c9d7c8'
  context.font = '600 9px "Space Grotesk", sans-serif'
  context.textAlign = 'left'
  context.fillText('← → MOVE  ·  CLICK / TOUCH TO SWING  ·  SPACE JUMP  ·  E AT PORTAL / ESC EXIT', 18, 44, game.width - 36)

  if (game.squashBall) drawSquashBall(context, game.squashBall)
  if (game.squashNearExit) {
    context.fillStyle = 'rgba(7,19,28,.94)'
    context.fillRect(court.exitX + 35, court.floorY - 33, 176, 20)
    context.fillStyle = '#f4c1e2'
    context.font = '600 10px "Space Grotesk", sans-serif'
    context.textAlign = 'left'
    context.fillText('E  ·  RETURN TO THE FIELD', court.exitX + 44, court.floorY - 23, 164)
  }

  const aim = {
    x: game.pointer.x - game.player.x,
    y: game.pointer.y - (game.player.y - 42),
  }
  drawPlayer(context, game, aim)
}

function drawGame(game, context) {
  context.clearRect(0, 0, game.width, game.height)
  if (game.galleryOpen) {
    drawGalleryRoom(game, context)
    return
  }
  if (game.squashRoomOpen) {
    drawSquashRoom(game, context)
    return
  }
  if (['ending-approach', 'ending-dialogue', 'ending-exit'].includes(game.waveState)) {
    drawEndingScene(game, context)
    return
  }
  drawHomepageOverlay(game, context)
  drawSandboxPortal(
    game,
    context,
    game.galleryPortal,
    game.nearGalleryPortal,
    'E  ·  ENTER THE PROJECT GALLERY',
  )
  drawSandboxPortal(
    game,
    context,
    game.squashPortal,
    game.nearSquashPortal,
    'E  ·  ENTER THE SQUASH COURT',
  )
  drawLogoFall(game, context)
  drawMenuFalls(game, context)

  if (!game.insideHouse) {
    for (const enemy of game.enemies) {
      drawSlopEnemy(game, context, enemy, game.loadedEnemyModels.has(enemy.modelUrl))
    }

    for (const item of game.items) {
      context.save()
      context.translate(item.x - game.cameraX, item.y + Math.sin(game.time * 3 + item.phase) * 3)
      context.rotate(game.time * 0.9)
      const color = item.color || '#8df3dc'
      context.shadowColor = color
      context.shadowBlur = 14
      context.fillStyle = '#d8ded9'
      context.fillRect(-8, -6, 16, 12)
      context.fillStyle = color
      context.fillRect(-7, -5, 14, 10)
      context.strokeStyle = '#edf0e9'
      context.lineWidth = 1.4
      context.beginPath()
      context.ellipse(0, 0, 3, 5, 0, 0, Math.PI * 2)
      context.stroke()
      context.fillStyle = '#18252c'
      context.beginPath()
      context.ellipse(0, 0, 1.1, 2.5, 0, 0, Math.PI * 2)
      context.fill()
      context.restore()
    }

    for (const bullet of game.bullets) {
      if (bullet.kind === 'squash-ball') {
        drawSquashBall(context, { ...bullet, x: bullet.x - game.cameraX })
        continue
      }
      if (bullet.color) {
        context.fillStyle = bullet.color
        context.shadowColor = bullet.color
        context.shadowBlur = 12
        context.beginPath()
        context.ellipse(
          bullet.x - game.cameraX,
          bullet.y,
          bullet.radius * 1.2,
          bullet.radius * 0.85,
          Math.atan2(bullet.vy, bullet.vx),
          0,
          Math.PI * 2,
        )
        context.fill()
        context.shadowBlur = 0
        continue
      }
      context.strokeStyle = bullet.damage > 1 ? '#ffd48c' : '#fff0b0'
      context.lineWidth = bullet.radius > 3 ? 5 : 3
      context.shadowColor = bullet.damage > 1 ? '#ffd48c' : '#ffb27e'
      context.shadowBlur = 12
      context.beginPath()
      context.moveTo(bullet.x - game.cameraX - bullet.vx * 0.018, bullet.y - bullet.vy * 0.018)
      context.lineTo(bullet.x - game.cameraX, bullet.y)
      context.stroke()
    }
    context.shadowBlur = 0

    for (const particle of game.particles) {
      context.globalAlpha = Math.max(0, particle.life / particle.maxLife)
      context.fillStyle = particle.color
      if (particle.shard) {
        context.save()
        context.translate(particle.x - game.cameraX, particle.y)
        context.rotate(particle.rotation)
        drawPolygon(context, [[-particle.size * 0.6, -particle.size * 0.45], [particle.size * 0.7, -particle.size * 0.2], [particle.size * 0.25, particle.size * 0.7]], particle.color)
        context.restore()
      } else {
        context.fillRect(particle.x - game.cameraX, particle.y, particle.size, particle.size)
      }
    }
    context.globalAlpha = 1
  }

  const playerScreenX = game.insideHouse ? game.insideHouse.playerX : game.player.x - game.cameraX
  const dx = game.pointer.x - playerScreenX
  const dy = game.pointer.y - (game.player.y - 44)
  const magnitude = Math.hypot(dx, dy) || 1
  const aim = { x: dx / magnitude, y: dy / magnitude }
  drawPlayer(context, game, aim)
  drawBuilder(game, context)

  context.strokeStyle = '#dff5dd'
  context.lineWidth = 1.2
  context.beginPath()
  context.arc(game.pointer.x, game.pointer.y, 8, 0, Math.PI * 2)
  context.moveTo(game.pointer.x - 13, game.pointer.y)
  context.lineTo(game.pointer.x - 4, game.pointer.y)
  context.moveTo(game.pointer.x + 4, game.pointer.y)
  context.lineTo(game.pointer.x + 13, game.pointer.y)
  context.moveTo(game.pointer.x, game.pointer.y - 13)
  context.lineTo(game.pointer.x, game.pointer.y - 4)
  context.moveTo(game.pointer.x, game.pointer.y + 4)
  context.lineTo(game.pointer.x, game.pointer.y + 13)
  context.stroke()

  if (game.hitFlash > 0) {
    context.fillStyle = `rgba(255,113,103,${game.hitFlash * 0.22})`
    context.fillRect(0, 0, game.width, game.height)
  }

  if (game.angryMessageTime > 0) {
    context.save()
    context.globalAlpha = Math.min(1, game.angryMessageTime * 2.5)
    context.fillStyle = game.currentDialogue === BUILDER_COMPLIMENT_DIALOGUE ? '#8df3dc' : '#ff4354'
    context.shadowColor = '#ff253c'
    context.shadowBlur = 22
    context.font = `700 ${Math.max(13, Math.min(25, game.width / 39))}px "Space Grotesk", sans-serif`
    context.textAlign = 'center'
    context.textBaseline = 'middle'
    const shake = game.reduceMotion ? 0 : Math.sin(game.time * 38) * 2
    context.fillText(
      game.currentDialogue || INVASION_DIALOGUE[game.dialogueIndex],
      game.width / 2 + shake,
      game.height * 0.24,
      game.width - 32,
    )
    context.restore()
  }
}

function fireBullet(game) {
  const weapon = getWeaponStats(game)
  if (!weapon) return
  const paintbrush = weapon.id === PAINTBRUSH_WEAPON.id
  const squashRacket = weapon.id === SQUASH_RACKET_WEAPON.id
  const paintColor = paintbrush ? getPaintColor(game.paintColorIndex) : null
  if (paintbrush) game.paintColorIndex += 1
  const playerWorldX = game.insideHouse
    ? game.cameraX + game.insideHouse.playerX
    : game.player.x
  const muzzle = { x: playerWorldX + 8, y: game.player.y - 42 }
  const aimAngle = Math.atan2(game.pointer.y - muzzle.y, game.pointer.x + game.cameraX - muzzle.x)
  for (const spread of weapon.spread) {
    const angle = aimAngle + spread
    game.bullets.push({
      x: muzzle.x,
      y: muzzle.y,
      previousX: muzzle.x,
      previousY: muzzle.y,
      vx: Math.cos(angle) * weapon.speed,
      vy: Math.sin(angle) * weapon.speed,
      damage: weapon.damage,
      radius: weapon.radius,
      life: 1.1,
      color: squashRacket ? SQUASH_BALL_COLOR : paintColor,
      ...(squashRacket ? { kind: 'squash-ball' } : {}),
    })
  }
  game.fireCooldown = weapon.cooldown
}

function attackWithBat(game, setHud) {
  const weapon = WEAPONS[game.weapon]
  if (!weapon || weapon.mode !== 'melee' || game.attackCooldown > 0 || game.insideHouse) return

  game.attackCooldown = weapon.cooldown
  game.attackTime = 0.28
  const playerScreenX = game.player.x - game.cameraX
  const direction = Math.sign(game.pointer.x - playerScreenX) || game.lastMoveDirection
  const nearestEnemy = game.enemies
    .filter((enemy) => enemy.hp > 0
      && (enemy.x - game.player.x) * direction >= -12
      && Math.abs(enemy.x - game.player.x) <= weapon.range
      && Math.abs(enemyCenterY(game, enemy) - (game.player.y - PLAYER_HEIGHT / 2)) <= 86)
    .sort((left, right) => Math.abs(left.x - game.player.x) - Math.abs(right.x - game.player.x))[0]

  if (nearestEnemy) {
    nearestEnemy.hp -= weapon.damage
    nearestEnemy.knockbackX = direction * 320
    addBurst(game, nearestEnemy.x, enemyCenterY(game, nearestEnemy), '#8df3dc', 12)
    if (nearestEnemy.hp <= 0) {
      addModelShatter(game, nearestEnemy.x, enemyCenterY(game, nearestEnemy), '#ff9a83')
      spawnDrop(game, { id: `bat-${nearestEnemy.id}` }, {
        x: nearestEnemy.x,
        y: enemyCenterY(game, nearestEnemy),
      })
      game.score += 50
    }
    setHudSnapshot(game, setHud)
    return
  }

  const nearestModel = [...game.targetsRef.current.entries()]
    .map(([id, target]) => ({
      id,
      target,
      distance: target.x - playerScreenX,
    }))
    .filter(({ target, distance }) => (
      distance * direction >= -8
      && Math.abs(distance) <= weapon.range + target.radius
      && Math.abs(target.y - (game.player.y - PLAYER_HEIGHT * 0.55)) <= Math.min(game.height * 0.4, 260)
    ))
    .sort((left, right) => Math.abs(left.distance) - Math.abs(right.distance))[0]

  if (!nearestModel) return
  const hitPosition = nearestModel.target.hit()
  if (!hitPosition) return
  const worldHitPosition = { ...hitPosition, x: hitPosition.x + game.cameraX }
  addModelShatter(game, worldHitPosition.x, worldHitPosition.y, worldHitPosition.color)
  addBurst(game, worldHitPosition.x, worldHitPosition.y, worldHitPosition.color, 12)
  game.score += 100
  registerDestroyedModel(game, setHud)
  spawnDrop(game, { id: nearestModel.id }, worldHitPosition)
}

function printWeapon(game, weaponId) {
  const design = WEAPONS[weaponId]
  if (!design || !game.unlockedWeapons.has(weaponId)) return false

  if (!game.printedWeapons.has(weaponId)) {
    if (game.inventory.filament < design.cost) return false
    game.inventory.filament -= design.cost
    game.printedWeapons.add(weaponId)
  }

  game.weapon = weaponId
  if (weaponId === SQUASH_RACKET_WEAPON.id) game.playerOutfit = 'squash'
  if (weaponId === PAINTBRUSH_WEAPON.id) game.playerOutfit = 'painter'
  syncDesktopAvailability(game)
  return true
}

function printEquipment(game, equipmentId) {
  const design = PRINTABLE_EQUIPMENT.find((item) => item.id === equipmentId)
  if (!design || game.jetpackOwned || game.inventory.filament < design.cost) return false
  game.inventory.filament -= design.cost
  game.jetpackOwned = true
  syncDesktopAvailability(game)
  return true
}

function useEnergy(game) {
  if (game.inventory.energy <= 0 || game.player.lives >= MAX_LIVES) return
  game.inventory.energy -= 1
  game.player.lives = Math.min(MAX_LIVES, game.player.lives + 1)
}

function SandboxGame({ onExit, targetsRef, homepageRef, cameraXRef, sandboxWaveActiveRef, sceneColor }) {
  const canvasRef = useRef(null)
  const gameRef = useRef(null)
  const sceneColorRef = useRef(sceneColor)
  sceneColorRef.current = sceneColor
  const [hud, setHud] = useState({
    lives: MAX_LIVES,
    energy: 0,
    filament: 0,
    blueprints: 0,
    score: 0,
    jetpackOwned: false,
    paintbrushOwned: false,
    squashRacketOwned: false,
    waveNumber: 0,
    waveState: 'inactive',
    dialogue: '',
    modelsDestroyed: 0,
    modelsUntilInvasion: 0,
    invasionStarted: false,
    weapon: 'Unarmed',
    activeWeapon: 'none',
    unlockedWeaponIds: ['bat'],
    printedWeaponIds: [],
    newlyUnlockedWeapon: null,
    discoveredEnemies: [],
    shields: 0,
  })
  const [housePanel, setHousePanel] = useState(null)
  const [galleryOpen, setGalleryOpen] = useState(false)
  const [galleryCanvasOpen, setGalleryCanvasOpen] = useState(false)
  const [nearGalleryPortal, setNearGalleryPortal] = useState(false)
  const [squashRoomOpen, setSquashRoomOpen] = useState(false)
  const [nearSquashPortal, setNearSquashPortal] = useState(false)
  const [enemyLayer, setEnemyLayer] = useState({ width: 0, height: 0, enemies: [] })
  const [wavePromptDismissed, setWavePromptDismissed] = useState(false)
  const [gameUiVisible, setGameUiVisible] = useState(false)
  const housePanelRef = useRef(null)
  const houseTriggerRef = useRef(null)
  const galleryProjectsRef = useRef({ paths: [], loadStatus: 'loading' })
  const [filmPaused, setFilmPaused] = useState(false)
  const markMonsterModelLoaded = useCallback((url) => {
    gameRef.current?.loadedEnemyModels.add(url)
  }, [])

  useEffect(() => {
    const controller = new AbortController()
    const loadGalleryProjects = async () => {
      try {
        const response = await fetch('/projects.json', { signal: controller.signal })
        if (!response.ok) throw new Error(`Project archive request failed (${response.status}).`)
        const paths = await response.json()
        if (!Array.isArray(paths) || !paths.every((path) => typeof path === 'string' && path.length > 0)) {
          throw new TypeError('The project archive returned an invalid image list.')
        }
        galleryProjectsRef.current = { paths, loadStatus: 'ready' }
        const game = gameRef.current
        if (!game) return
        game.galleryProjectPaths = paths
        game.galleryLoadStatus = 'ready'
        if (game.galleryOpen && game.galleryLayout?.projectCount !== paths.length) {
          const previousLayout = game.galleryLayout
          game.galleryLayout = createGalleryLayout(
            paths.length,
            game.width,
            game.height,
            Math.random,
            previousLayout?.projectCount ? previousLayout.projectOrder : undefined,
            previousLayout?.projectCount ? previousLayout.canvasSlot : undefined,
          )
          game.gallerySelectedRow = Math.max(0, game.galleryLayout.rows - 1)
          selectGalleryExhibit(game)
          game.player.y = galleryFloorAt(game)
          game.cameraX = 0
        }
      } catch (error) {
        if (error.name === 'AbortError') return
        console.error('Could not load the finished-project gallery.', error)
        galleryProjectsRef.current = { paths: [], loadStatus: 'error' }
        if (gameRef.current) gameRef.current.galleryLoadStatus = 'error'
      }
    }

    loadGalleryProjects()
    return () => controller.abort()
  }, [])

  useEffect(() => {
    const canvas = canvasRef.current
    const context = canvas.getContext('2d')
    if (!context) throw new Error('The Sandbox canvas could not be initialized.')

    const game = {
      targetsRef,
      homepageRef,
      cameraXRef,
      sandboxWaveActiveRef,
      player: { x: window.innerWidth * 1.5, y: 0, velocityY: 0, grounded: true, lives: MAX_LIVES, invulnerable: 0, ramCooldown: 0, boosting: false },
      cameraX: 0,
      sceneColor: sceneColorRef.current,
      homeWidth: window.innerWidth,
      homeOffset: window.innerWidth,
      worldEnd: window.innerWidth * SANDBOX_WORLD_WIDTH_MULTIPLIER,
      insideHouse: null,
      insideBasement: false,
      nearHouse: null,
      nearHouseInteraction: null,
      galleryPortal: null,
      nearGalleryPortal: false,
      squashPortal: null,
      nearSquashPortal: false,
      galleryOpen: false,
      galleryCanvasOpen: false,
      squashRoomOpen: false,
      squashCourt: null,
      squashBall: null,
      squashReturnLocation: null,
      squashNearExit: false,
      squashRacketOwned: false,
      playerOutfit: 'default',
      galleryNearProject: false,
      galleryNearExit: false,
      galleryLayout: null,
      galleryProjectPaths: galleryProjectsRef.current.paths,
      galleryImageCache: new Map(),
      galleryIterations: new Map(),
      galleryIterationImages: new Map(),
      galleryIterationRevision: new Map(),
      galleryActiveProject: null,
      paintbrushOwned: false,
      paintColorIndex: 0,
      gallerySelectedExhibit: null,
      gallerySelectedRow: 0,
      galleryLoadStatus: galleryProjectsRef.current.loadStatus,
      galleryCanvasReturnFocus: null,
      galleryReturnLocation: null,
      canvasRef,
      housePanelOpen: false,
      openHousePanel: (interaction) => {
        if (interaction.id === 'desktop') game.computerAlertUntil = 0
        houseTriggerRef.current = document.activeElement instanceof HTMLElement
          ? document.activeElement
          : canvasRef.current
        housePanelRef.current = interaction
        game.housePanelOpen = true
        setFilmPaused(false)
        setHousePanel(interaction)
      },
      nearJetpack: false,
      jetpackOwned: false,
      lastMoveDirection: 1,
      logoTarget: null,
      logoSlot: null,
      logoBroken: false,
      logoRebuiltAt: Number.NEGATIVE_INFINITY,
      logoFall: null,
      computerHintShown: false,
      computerHintUntil: 0,
      computerAlertUntil: 0,
      menuItems: [],
      menuPlatforms: [],
      menuFalls: [],
      rebuildPieces: [],
      builder: null,
      builderState: 'working',
      builderInterrupted: false,
      builderTimer: 0,
      builderActionTime: 0,
      currentDialogue: '',
      ending: null,
      bullets: [],
      items: [],
      particles: [],
      enemies: [],
      loadedEnemyModels: new Set(),
      nextEnemyId: 0,
      enemyVisualTime: 0,
      enemySpawnTimer: 0,
      modelsDestroyed: 0,
      modelsUntilInvasion: MODEL_TRIGGER_MIN + Math.floor(Math.random() * (MODEL_TRIGGER_MAX - MODEL_TRIGGER_MIN + 1)),
      invasionStarted: false,
      waveNumber: 0,
      waveState: 'inactive',
      waveSpawnRemaining: 0,
      angryMessageTime: 0,
      dialogueIndex: 0,
      weapon: 'none',
      unlockedWeapons: new Set(['bat']),
      printedWeapons: new Set(),
      newlyUnlockedWeapon: null,
      discoveredEnemies: new Set(),
      attackCooldown: 0,
      attackTime: 0,
      dead: false,
      basementPuzzle: { progress: 0, unlocked: false, message: '', messageTime: 0 },
      inventory: { filament: 0, energy: 0, blueprints: 0, shields: 0 },
      keys: new Set(),
      jumpRequested: false,
      jumpsUsed: 0,
      pointer: { x: window.innerWidth * 0.72, y: window.innerHeight * 0.43 },
      pointerDown: false,
      fireCooldown: 0,
      time: 0,
      greetingActive: true,
      score: 0,
      width: window.innerWidth,
      height: window.innerHeight,
      hudTime: 0,
      lastFrame: 0,
      hitFlash: 0,
      reduceMotion: window.matchMedia('(prefers-reduced-motion: reduce)').matches,
    }
    game.availableDesktopItemIds = getDesktopAvailability(game)
    game.player.y = groundAt(game)
    sandboxWaveActiveRef.current = false
    syncHomepageCamera(game, homepageRef, cameraXRef)
    refreshLogoTarget(game, homepageRef)
    refreshMenuTargets(game, homepageRef)
    gameRef.current = game
    setEnemyLayer({ width: game.width, height: game.height, enemies: [] })
    setHudSnapshot(game, setHud)
    canvas.focus()

    const resize = () => {
      const bounds = canvas.getBoundingClientRect()
      const pixelRatio = Math.min(window.devicePixelRatio || 1, 2)
      if (game.galleryOpen) {
        const playerRatio = game.player.x / Math.max(1, game.width)
        game.width = bounds.width
        game.height = bounds.height
        game.homeWidth = bounds.width
        game.homeOffset = bounds.width
        game.worldEnd = game.homeWidth * SANDBOX_WORLD_WIDTH_MULTIPLIER
        canvas.width = Math.max(1, Math.round(bounds.width * pixelRatio))
        canvas.height = Math.max(1, Math.round(bounds.height * pixelRatio))
        context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0)
        game.pointer.x = Math.min(game.pointer.x, game.width)
        game.pointer.y = Math.min(game.pointer.y, game.height)
        game.galleryLayout = createGalleryLayout(
          game.galleryProjectPaths.length,
          game.width,
          game.height,
          Math.random,
          game.galleryLayout?.projectOrder,
          game.galleryLayout?.canvasSlot,
        )
        game.player.x = Math.max(
          PLAYER_WIDTH / 2,
          Math.min(game.width - PLAYER_WIDTH / 2, playerRatio * game.width),
        )
        if (game.player.grounded) game.player.y = galleryFloorAt(game)
        game.gallerySelectedRow = Math.min(
          game.gallerySelectedRow,
          Math.max(0, game.galleryLayout.rows - 1),
        )
        selectGalleryExhibit(game)
        game.cameraX = 0
        game.cameraXRef.current = 0
        const nearProject = isNearGalleryProject(game)
        const nearExit = isNearGalleryExit(game)
        game.galleryNearProject = nearProject
        game.galleryNearExit = nearExit
        return
      }
      if (game.squashRoomOpen) {
        const oldWidth = Math.max(1, game.width)
        const oldHeight = Math.max(1, game.height)
        const returnPagePosition = game.squashReturnLocation
          ? (game.squashReturnLocation.x - game.homeOffset) / Math.max(1, game.homeWidth)
          : null
        const playerRatio = game.player.x / oldWidth
        const ballXRatio = game.squashBall?.x / oldWidth
        const ballYRatio = game.squashBall?.y / oldHeight
        game.width = bounds.width
        game.height = bounds.height
        game.homeWidth = bounds.width
        game.homeOffset = bounds.width
        game.worldEnd = game.homeWidth * SANDBOX_WORLD_WIDTH_MULTIPLIER
        if (game.squashReturnLocation && returnPagePosition !== null) {
          game.squashReturnLocation.x = game.homeOffset + returnPagePosition * game.homeWidth
          game.squashReturnLocation.y = groundAt(game)
          game.squashReturnLocation.velocityY = 0
          game.squashReturnLocation.grounded = true
        }
        canvas.width = Math.max(1, Math.round(bounds.width * pixelRatio))
        canvas.height = Math.max(1, Math.round(bounds.height * pixelRatio))
        context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0)
        game.squashCourt = createSquashCourt(game.width, game.height)
        game.player.x = Math.max(
          game.squashCourt.left + PLAYER_WIDTH / 2,
          Math.min(game.squashCourt.right - PLAYER_WIDTH / 2, playerRatio * game.width),
        )
        if (game.player.grounded) game.player.y = game.squashCourt.floorY
        if (game.squashBall) {
          game.squashBall.x = game.squashCourt.left
            + ballXRatio * (game.squashCourt.right - game.squashCourt.left)
          game.squashBall.y = game.squashCourt.ceiling
            + ballYRatio * (game.squashCourt.floorY - game.squashCourt.ceiling)
        }
        game.pointer.x = Math.min(game.pointer.x, game.width)
        game.pointer.y = Math.min(game.pointer.y, game.height)
        game.cameraX = 0
        game.cameraXRef.current = 0
        game.squashNearExit = isNearSquashExit(game)
        return
      }
      const playerPagePosition = (game.player.x - game.homeOffset) / game.homeWidth
      game.width = bounds.width
      game.height = bounds.height
      game.homeWidth = bounds.width
      game.homeOffset = bounds.width
      game.worldEnd = game.homeWidth * SANDBOX_WORLD_WIDTH_MULTIPLIER
      game.player.x = game.homeOffset + playerPagePosition * game.homeWidth
      game.player.x = Math.max(
        PLAYER_WIDTH / 2,
        Math.min(game.worldEnd - PLAYER_WIDTH / 2, game.player.x),
      )
      canvas.width = Math.max(1, Math.round(bounds.width * pixelRatio))
      canvas.height = Math.max(1, Math.round(bounds.height * pixelRatio))
      context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0)
      game.pointer.x = Math.min(game.pointer.x, game.width)
      game.pointer.y = Math.min(game.pointer.y, game.height)
      if (game.player.grounded) {
        game.player.y = groundAt(game)
      }
      syncHomepageCamera(game, homepageRef, cameraXRef)
      refreshLogoTarget(game, homepageRef)
      refreshMenuTargets(game, homepageRef)
    }

    const onKeyDown = (event) => {
      const key = event.key.toLowerCase()
      if (['arrowleft', 'arrowright', 'arrowup', 'arrowdown', 'a', 'd', 'e', 's', 'w', ' '].includes(key)) {
        setGameUiVisible(true)
      }
      if (game.squashRoomOpen) {
        if (key === 'escape' || (key === 'e' && game.squashNearExit)) {
          event.preventDefault()
          exitSquashRoom(game, setSquashRoomOpen, setNearSquashPortal, canvasRef)
          return
        }
        if (['arrowleft', 'arrowright', 'a', 'd', 'arrowup', 'w', ' '].includes(key)) {
          event.preventDefault()
          if ((key === 'arrowup' || key === 'w' || key === ' ') && !game.keys.has(key)) {
            game.jumpRequested = true
          }
          game.keys.add(key)
        }
        return
      }
      if (game.galleryOpen) {
        if (game.galleryCanvasOpen) {
          if (key === 'escape') {
            event.preventDefault()
            game.galleryCanvasOpen = false
            const returnFocus = game.galleryCanvasReturnFocus
            game.galleryCanvasReturnFocus = null
            game.galleryActiveProject = null
            game.keys.clear()
            setGalleryCanvasOpen(false)
            window.requestAnimationFrame(() => {
              if (returnFocus?.isConnected) returnFocus.focus()
              else canvas.focus()
            })
          }
          return
        }
        if (key === 'escape') {
          event.preventDefault()
          exitGalleryRoom(
            game,
            setGalleryOpen,
            setNearGalleryPortal,
            setGalleryCanvasOpen,
            canvasRef,
          )
          return
        }
        if (key === 'e') {
          event.preventDefault()
          if (!event.repeat && game.galleryNearProject) {
            openGalleryExhibit(game, game.gallerySelectedExhibit, setGalleryCanvasOpen)
          } else if (!event.repeat && game.galleryNearExit) {
            exitGalleryRoom(
              game,
              setGalleryOpen,
              setNearGalleryPortal,
              setGalleryCanvasOpen,
              canvasRef,
            )
          }
          return
        }
        if (key === 'arrowup' || key === 'w') {
          event.preventDefault()
          if (!event.repeat) moveGallerySelection(game, -1)
          return
        }
        if (key === 'arrowdown' || key === 's') {
          event.preventDefault()
          if (!event.repeat) moveGallerySelection(game, 1)
          return
        }
        if (['arrowleft', 'arrowright', 'a', 'd', ' '].includes(key)) {
          event.preventDefault()
          if (key === ' ' && !game.keys.has(key)) {
            game.jumpRequested = true
          }
          game.keys.add(key)
        }
        return
      }
      if (key === 'escape') {
        event.preventDefault()
        if (housePanelRef.current) {
          housePanelRef.current = null
          game.housePanelOpen = false
          setHousePanel(null)
          if (houseTriggerRef.current?.isConnected) houseTriggerRef.current.focus()
          else canvas.focus()
        } else {
          onExit()
        }
        return
      }
      if (housePanelRef.current) return
      const target = event.target instanceof Element ? event.target : null
      if (target?.closest('input, select, textarea, [contenteditable="true"]')) return
      if (key === ' ' && target?.closest('button')) return
      if (
        key === 'e'
        && ['rebuild-intro', 'rebuilding', 'compliment', 'merging'].includes(game.waveState)
      ) return
      if (key === 'arrowdown' || key === 's') {
        event.preventDefault()
        if (!event.repeat) {
          const halfWidth = PLAYER_WIDTH * 0.4
          const platform = game.menuPlatforms.find((candidate) => (
            game.player.x + halfWidth > candidate.x
            && game.player.x - halfWidth < candidate.x + candidate.width
            && Math.abs(game.player.y - candidate.y) <= 10
          ))
          if (platform) {
            game.player.y = platform.y + 3
            game.player.velocityY = 0
            game.player.grounded = false
          }
        }
        return
      }
      if (['arrowleft', 'arrowright', 'arrowup', ' ', 'a', 'd', 'e', 'w'].includes(key)) event.preventDefault()
      if (key === 'e') {
        if (!event.repeat) {
          if (!enterGalleryRoom(
            game,
            setGalleryOpen,
            setNearGalleryPortal,
          ) && !enterSquashRoom(
            game,
            setSquashRoomOpen,
            setNearSquashPortal,
          )) {
            if (!interactWithComputer(game)) useEnergy(game)
          }
          setHudSnapshot(game, setHud)
        }
        return
      }
      if ((key === 'arrowup' || key === ' ' || key === 'w') && !game.keys.has(key)) game.jumpRequested = true
      game.keys.add(key)
    }
    const onKeyUp = (event) => game.keys.delete(event.key.toLowerCase())
    const onBlur = () => {
      game.keys.clear()
      game.pointerDown = false
    }
    const onPointerMove = (event) => {
      game.pointer.x = Math.max(0, Math.min(game.width, event.clientX))
      game.pointer.y = Math.max(0, Math.min(game.height, event.clientY))
    }
    const isGameControl = (target) => target instanceof Element
      && target.closest('.sandbox-top-ui, .sandbox-touch-controls, .sandbox-use-item, .sandbox-house-modal, .sandbox-gallery-action, .sandbox-squash-action, .gallery-canvas-overlay, .brand-home-button, .main-menu')
    const onPointerDown = (event) => {
      if (event.button !== 0 || isGameControl(event.target)) return
      setGameUiVisible(true)
      onPointerMove(event)
      if (game.squashRoomOpen) {
        event.preventDefault()
        const court = game.squashCourt
        if (
          Math.abs(game.pointer.x - court.exitX) <= 36
          && game.pointer.y >= court.floorY - 112
          && game.pointer.y <= court.floorY
        ) {
          exitSquashRoom(game, setSquashRoomOpen, setNearSquashPortal, canvasRef)
          return
        }
        swingSquashBall(game)
        return
      }
      if (game.galleryOpen) {
        event.preventDefault()
        const exhibit = game.galleryLayout?.exhibits.find((candidate) => (
          game.pointer.x >= candidate.x
          && game.pointer.x <= candidate.x + candidate.width
          && game.pointer.y >= candidate.y
          && game.pointer.y <= candidate.y + candidate.height
        ))
        if (exhibit) {
          canvas.focus()
          game.gallerySelectedColumn = exhibit.column
          game.gallerySelectedRow = exhibit.row
          openGalleryExhibit(game, exhibit, setGalleryCanvasOpen)
          return
        }
        const floor = galleryFloorAt(game)
        if (
          Math.abs(game.pointer.x - game.galleryLayout.exitX) <= 36
          && game.pointer.y >= floor - 112
          && game.pointer.y <= floor
        ) {
          exitGalleryRoom(
            game,
            setGalleryOpen,
            setNearGalleryPortal,
            setGalleryCanvasOpen,
            canvasRef,
          )
        }
        return
      }
      if (game.weapon === 'bat') {
        attackWithBat(game, setHud)
        return
      }
      if (game.weapon === 'none') return
      game.pointerDown = true
      game.fireCooldown = 0
    }
    const onPointerUp = () => { game.pointerDown = false }
    const onPointerCancel = () => { game.pointerDown = false }
    const onVisibilityChange = () => {
      if (document.hidden) {
        game.keys.clear()
        game.pointerDown = false
      }
      game.lastFrame = 0
    }

    const update = (delta) => {
      if (game.dead) return
      if (game.galleryOpen) {
        updateGalleryRoom(game, delta)
        return
      }
      if (game.squashRoomOpen) {
        updateSquashRoom(game, delta, setNearSquashPortal)
        return
      }
      if (game.housePanelOpen) {
        game.keys.clear()
        game.pointerDown = false
        return
      }
      if (['ending-approach', 'ending-dialogue', 'ending-exit'].includes(game.waveState)) {
        game.time += delta
        updateEnding(game, delta, setHud, onExit)
        return
      }
      const previousPlayerX = game.player.x
      const previousPlayerY = game.player.y
      game.time += delta
      game.fireCooldown = Math.max(0, game.fireCooldown - delta)
      game.player.invulnerable = Math.max(0, game.player.invulnerable - delta)
      game.player.ramCooldown = Math.max(0, game.player.ramCooldown - delta)
      game.attackCooldown = Math.max(0, game.attackCooldown - delta)
      game.attackTime = Math.max(0, game.attackTime - delta)
      game.hitFlash = Math.max(0, game.hitFlash - delta)
      game.basementPuzzle.messageTime = Math.max(0, game.basementPuzzle.messageTime - delta)
      game.angryMessageTime = Math.max(0, game.angryMessageTime - delta)
      if (game.waveState === 'warning' && game.angryMessageTime <= 0) {
        if (game.dialogueIndex < INVASION_DIALOGUE.length - 1) {
          game.dialogueIndex += 1
          game.angryMessageTime = 2.8
        } else {
          startWave(game, 1)
        }
      }
      if (game.waveState === 'rebuild-intro' && game.angryMessageTime <= 0) {
        startBuilder(game)
        setHudSnapshot(game, setHud)
      }

      const direction = game.waveState === 'merging'
        ? 0
        : Number(game.keys.has('arrowright') || game.keys.has('d'))
        - Number(game.keys.has('arrowleft') || game.keys.has('a'))
      if (
        game.greetingActive
        && (direction !== 0
          || game.jumpRequested
          || game.keys.has('arrowdown')
          || game.keys.has('s'))
      ) {
        game.greetingActive = false
      }
      if (direction) game.lastMoveDirection = direction
      const nextX = Math.max(
        PLAYER_WIDTH / 2,
        Math.min(
          game.worldEnd - PLAYER_WIDTH / 2,
          game.player.x + direction * PLAYER_SPEED * delta,
        ),
      )
      game.player.x = nextX
      if (game.player.grounded && !hasGroundSupport(game)) game.player.grounded = false
      syncHomepageCamera(game, homepageRef, cameraXRef)
      const nextNearGalleryPortal = isNearGalleryPortal(game)
      if (nextNearGalleryPortal !== game.nearGalleryPortal) {
        game.nearGalleryPortal = nextNearGalleryPortal
        setNearGalleryPortal(nextNearGalleryPortal)
      }
      const nextNearSquashPortal = isNearSquashPortal(game)
      if (nextNearSquashPortal !== game.nearSquashPortal) {
        game.nearSquashPortal = nextNearSquashPortal
        setNearSquashPortal(nextNearSquashPortal)
      }

      if (game.waveState === 'active' && game.waveSpawnRemaining > 0) {
        game.enemySpawnTimer -= delta
        if (game.enemySpawnTimer <= 0) {
          if (game.enemies.length < ENEMY_LIMIT && spawnPrintedEnemy(game)) {
            game.waveSpawnRemaining -= 1
          }
          game.enemySpawnTimer = Math.max(0.5, 1.4 - game.waveNumber * 0.045) + Math.random() * 0.3
        }
      }

      if (game.player.grounded) game.jumpsUsed = 0
      if (game.jumpRequested) {
        if (game.player.grounded) {
          game.player.velocityY = -650
          game.player.grounded = false
          game.jumpsUsed = 1
        } else if (game.jumpsUsed === 1) {
          game.player.velocityY = -650
          game.jumpsUsed = 2
        }
      }
      game.jumpRequested = false
      if (!game.player.grounded) {
        const previousFeetY = game.player.y
        game.player.velocityY += GRAVITY * delta
        game.player.boosting = game.jetpackOwned
          && (game.keys.has('arrowup') || game.keys.has(' ') || game.keys.has('w'))
        if (game.player.boosting) {
          game.player.velocityY = Math.max(
            -JETPACK_MAX_SPEED,
            game.player.velocityY - JETPACK_THRUST * delta,
          )
        }
        game.player.y += game.player.velocityY * delta

        const floor = groundAt(game)
        const halfWidth = PLAYER_WIDTH * 0.4
        const landing = game.player.velocityY >= 0
          ? game.menuPlatforms
              .filter((platform) => (
                game.player.x + halfWidth > platform.x
                && game.player.x - halfWidth < platform.x + platform.width
                && previousFeetY <= platform.y
                && game.player.y >= platform.y
              ))
              .sort((left, right) => left.y - right.y)[0]
          : null
        if (landing) {
          game.player.y = landing.y
          game.player.velocityY = 0
          game.player.grounded = true
        } else if (game.player.y >= floor) {
          game.player.y = floor
          game.player.velocityY = 0
          game.player.grounded = true
        }
        if (game.player.y < PLAYER_HEIGHT) {
          game.player.y = PLAYER_HEIGHT
          game.player.velocityY = Math.max(0, game.player.velocityY)
        }
      } else {
        game.player.boosting = false
      }

      updateBuilder(game, delta, setHud)
      checkLogoCollision(game)
      checkMenuItemCollision(game, previousPlayerX, previousPlayerY)
      updateLogoFall(game, delta)
      updateMenuFalls(game, delta)

      if (!game.insideHouse) {
        if (!game.player.grounded && game.player.ramCooldown <= 0) {
          const playerScreenX = game.player.x - game.cameraX
          const playerScreenY = game.player.y - 40
          for (const target of game.targetsRef.current.values()) {
            if (typeof target.push !== 'function') continue
            if (Math.hypot(target.x - playerScreenX, target.y - playerScreenY) > target.radius + 29) continue
            const direction = Math.sign(target.x - playerScreenX) || game.lastMoveDirection
            if (!target.push(direction, 6)) continue
            game.player.ramCooldown = 0.42
            game.player.velocityY = -340
            addBurst(game, game.player.x, game.player.y - 38, '#8df3dc', 10)
            break
          }
        }

        for (const enemy of game.enemies) {
          enemy.ramCooldown = Math.max(0, enemy.ramCooldown - delta)
          const towardPlayer = Math.sign(game.player.x - enemy.x)
          enemy.x += (towardPlayer * enemy.speed + enemy.knockbackX) * delta
          enemy.knockbackX *= Math.pow(0.16, delta)
          if (enemy.flying) {
            const targetY = Math.min(
              groundAt(game) - 15,
              Math.max(
                PLAYER_HEIGHT + 15,
                game.player.y - 4 + Math.sin(game.time * 2.2 + enemy.phase) * 25,
              ),
            )
            const verticalDifference = targetY - enemy.y
            enemy.y += Math.sign(verticalDifference)
              * Math.min(Math.abs(verticalDifference), enemy.speed * 1.6 * delta)
          }
          const horizontalContact = Math.abs(game.player.x - enemy.x) <= PLAYER_WIDTH * 0.5 + 20
          const playerCenterY = game.player.y - PLAYER_HEIGHT / 2
          const verticalContact = Math.abs(playerCenterY - enemyCenterY(game, enemy))
            <= PLAYER_HEIGHT / 2 + enemy.radius
          if (!horizontalContact || !verticalContact) continue

          if (!game.player.grounded && game.player.ramCooldown <= 0 && enemy.ramCooldown <= 0) {
            const pushDirection = Math.sign(enemy.x - game.player.x) || game.lastMoveDirection
            enemy.hp -= 1
            enemy.knockbackX = pushDirection * 320
            enemy.ramCooldown = 0.7
            game.player.ramCooldown = 0.42
            game.player.velocityY = -390
            addBurst(game, enemy.x, enemyCenterY(game, enemy), '#8df3dc', 12)
            if (enemy.hp <= 0) {
              addModelShatter(game, enemy.x, enemyCenterY(game, enemy), '#ff9a83')
              spawnDrop(game, { id: `ram-printer-${enemy.id}` }, {
                x: enemy.x,
                y: enemyCenterY(game, enemy),
                color: '#ff9a83',
              })
            }
            continue
          }
          if (game.player.invulnerable > 0) continue
          if (game.inventory.shields > 0) {
            game.inventory.shields -= 1
            game.player.invulnerable = 1.2
            enemy.x -= towardPlayer * 52
            addBurst(game, game.player.x, game.player.y - 34, '#90c5ed', 14)
            setHudSnapshot(game, setHud)
            continue
          }

          game.player.lives = Math.max(0, game.player.lives - 1)
          game.player.invulnerable = 1.2
          game.hitFlash = 0.35
          enemy.x -= towardPlayer * 52
          addBurst(game, game.player.x, game.player.y - 34, '#ff6b68', 16)
          setHudSnapshot(game, setHud)
          if (!game.player.lives) {
            game.dead = true
            onExit()
            return
          }
        }
      }

      if (game.pointerDown && game.fireCooldown <= 0) fireBullet(game)
      for (const bullet of game.bullets) {
        bullet.previousX = bullet.x
        bullet.previousY = bullet.y
        bullet.x += bullet.vx * delta
        bullet.y += bullet.vy * delta
        bullet.life -= delta
        if (!game.insideHouse) {
          for (const [targetId, target] of game.targetsRef.current) {
            const targetPosition = { x: target.x, y: target.y }
            const bulletPosition = { x: bullet.x - game.cameraX, y: bullet.y }
            const previousPosition = { x: bullet.previousX - game.cameraX, y: bullet.previousY }
            if (distanceToSegmentSquared(targetPosition, bulletPosition, previousPosition) <= (target.radius + bullet.radius) ** 2) {
              const hitPosition = target.hit()
              if (!hitPosition) continue
              const worldHitPosition = { ...hitPosition, x: hitPosition.x + game.cameraX }
              addModelShatter(game, worldHitPosition.x, worldHitPosition.y, worldHitPosition.color)
              addBurst(game, worldHitPosition.x, worldHitPosition.y, worldHitPosition.color, 12)
              game.score += 100
              registerDestroyedModel(game, setHud)
              spawnDrop(game, { id: targetId }, worldHitPosition)
              bullet.life = 0
              break
            }
          }
          if (bullet.life > 0 && game.waveState === 'rebuilding') {
            const bulletPosition = { x: bullet.x - game.cameraX, y: bullet.y }
            const previousPosition = { x: bullet.previousX - game.cameraX, y: bullet.previousY }
            const workInProgress = game.rebuildPieces.find((piece) => (
              !piece.complete
              && piece.progress > 0
              && distanceToSegmentSquared(
                { x: piece.x - game.cameraX, y: piece.y },
                bulletPosition,
                previousPosition,
              ) <= (Math.hypot(piece.width, piece.height) * 0.42 + bullet.radius) ** 2
            ))
            if (workInProgress) {
              workInProgress.progress = 0
              addBurst(game, workInProgress.x, workInProgress.y, '#ffb27e', 14)
              interruptBuilder(game)
              bullet.life = 0
            } else {
              const rebuiltItem = game.menuItems.find((item) => (
                !item.broken
                && item.element.dataset.sandboxRestored === 'true'
                && distanceToSegmentSquared(
                  { x: item.x + item.width / 2 - game.cameraX, y: item.y + item.height / 2 },
                  bulletPosition,
                  previousPosition,
                ) <= (Math.hypot(item.width, item.height) * 0.42 + bullet.radius) ** 2
              ))
              if (rebuiltItem) {
                breakMenuItem(game, rebuiltItem)
                addBurst(game, rebuiltItem.x + rebuiltItem.width / 2, rebuiltItem.y + rebuiltItem.height / 2, '#ffb27e', 14)
                bullet.life = 0
              }
            }
          }
          if (bullet.life > 0) {
            for (const enemy of game.enemies) {
              if (enemy.hp <= 0) continue
              const center = { x: enemy.x - game.cameraX, y: enemyCenterY(game, enemy) }
              const bulletPosition = { x: bullet.x - game.cameraX, y: bullet.y }
              const previousPosition = { x: bullet.previousX - game.cameraX, y: bullet.previousY }
              if (distanceToSegmentSquared(center, bulletPosition, previousPosition) > (enemy.radius + bullet.radius) ** 2) continue

              enemy.hp -= bullet.damage
              bullet.life = 0
              addBurst(game, enemy.x, enemyCenterY(game, enemy), bullet.color || '#ff9a83', 10)
              if (enemy.hp <= 0) {
                addModelShatter(game, enemy.x, enemyCenterY(game, enemy), bullet.color || '#ff9a83')
                spawnDrop(game, { id: `printer-${enemy.id}` }, {
                  x: enemy.x,
                  y: enemyCenterY(game, enemy),
                  color: bullet.color || '#ff9a83',
                })
              }
              break
            }
          }
        }
      }
      game.enemies = game.enemies.filter((enemy) => (
        enemy.hp > 0 && (game.waveState === 'active' || Math.abs(enemy.x - game.player.x) <= game.width * 2.4)
      ))
      if (game.waveState === 'active' && game.waveSpawnRemaining === 0 && game.enemies.length === 0) {
        grantWaveSupply(game)
        const nextDesign = PRINT_DESIGNS.find((design) => design.unlockWave === game.waveNumber)
        game.newlyUnlockedWeapon = nextDesign?.id || null
        if (nextDesign) game.unlockedWeapons.add(nextDesign.id)
        syncDesktopAvailability(game)
        game.keys.clear()
        game.pointerDown = false
        if (game.waveNumber === MAX_WAVES) {
          beginWebsiteRebuild(game, setHud)
        } else {
          game.waveState = 'intermission'
          sandboxWaveActiveRef.current = false
          setHudSnapshot(game, setHud)
        }
      }
      if (game.invasionStarted && game.time - game.enemyVisualTime >= 0.05) {
        game.enemyVisualTime = game.time
        setEnemyLayer({
          width: game.width,
          height: game.height,
          enemies: game.enemies.map((enemy) => ({
            id: enemy.id,
            modelUrl: enemy.modelUrl,
            x: enemy.x - game.cameraX,
            y: enemy.flying ? enemy.y - 31 : groundAt(game) - 27,
            facing: Math.sign(game.player.x - enemy.x),
            flying: enemy.flying,
            phase: enemy.phase,
          })),
        })
      }
      game.bullets = game.bullets.filter((bullet) => (
        bullet.life > 0
        && bullet.x - game.cameraX >= -40
        && bullet.x - game.cameraX <= game.width + 40
        && bullet.y >= -40
        && bullet.y <= game.height + 40
      ))

      for (const item of game.items) {
        item.life -= delta
        item.vy += 760 * delta
        const previousBottom = item.y + 9
        item.y += item.vy * delta
        const landing = game.menuPlatforms
          .filter((platform) => (
            item.x + 9 > platform.x
            && item.x - 9 < platform.x + platform.width
            && item.vy >= 0
            && previousBottom <= platform.y
            && item.y + 9 >= platform.y
          ))
          .sort((left, right) => left.y - right.y)[0]
        if (landing) {
          item.y = landing.y - 9
          item.vy *= -0.18
          if (Math.abs(item.vy) < 24) item.vy = 0
        } else if (item.y > groundAt(game) - 12) {
          item.y = groundAt(game) - 12
          item.vy *= -0.22
          if (Math.abs(item.vy) < 24) item.vy = 0
        }
      }
      game.items = game.items.filter((item) => {
        if (item.life <= 0) return false
        if (game.insideHouse) return true
        if (Math.hypot(item.x - game.player.x, item.y - (game.player.y - 38)) > 34) return true
        game.inventory.filament += 1
        syncDesktopAvailability(game)
        game.score += 10
        addBurst(game, item.x, item.y, item.color || '#8df3dc', 9)
        return false
      })

      for (const particle of game.particles) {
        particle.x += particle.vx * delta
        particle.y += particle.vy * delta
        particle.vy += 430 * delta
        if (particle.shard) particle.rotation += particle.spin * delta
        particle.life -= delta
      }
      game.particles = game.particles.filter((particle) => particle.life > 0).slice(-180)

      if (game.time - game.hudTime > 0.16) {
        game.hudTime = game.time
        setHudSnapshot(game, setHud)
      }
    }

    const render = (time) => {
      const delta = Math.min(0.035, Math.max(0, (time - game.lastFrame) / 1000 || 0))
      game.lastFrame = time
      game.sceneColor = sceneColorRef.current
      update(delta)
      if (game.dead) return
      drawGame(game, context)
      game.frame = window.requestAnimationFrame(render)
    }

    const resizeObserver = new ResizeObserver(resize)
    resizeObserver.observe(canvas)
    resize()
    game.frame = window.requestAnimationFrame(render)
    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('keyup', onKeyUp)
    window.addEventListener('blur', onBlur)
    window.addEventListener('pointermove', onPointerMove)
    window.addEventListener('pointerdown', onPointerDown)
    window.addEventListener('pointerup', onPointerUp)
    window.addEventListener('pointercancel', onPointerCancel)
    document.addEventListener('visibilitychange', onVisibilityChange)

    return () => {
      window.cancelAnimationFrame(game.frame)
      resizeObserver.disconnect()
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('keyup', onKeyUp)
      window.removeEventListener('blur', onBlur)
      window.removeEventListener('pointermove', onPointerMove)
      window.removeEventListener('pointerdown', onPointerDown)
      window.removeEventListener('pointerup', onPointerUp)
      window.removeEventListener('pointercancel', onPointerCancel)
      document.removeEventListener('visibilitychange', onVisibilityChange)
      sandboxWaveActiveRef.current = false
      cameraXRef.current = 0
      homepageRef.current?.classList.remove('sandbox-logo-broken', 'sandbox-rebuilding')
      homepageRef.current?.querySelectorAll('[data-sandbox-broken], [data-sandbox-restored], [data-sandbox-rebuilt-at]').forEach((item) => {
        item.removeAttribute('data-sandbox-broken')
        item.removeAttribute('data-sandbox-restored')
        item.removeAttribute('data-sandbox-rebuilt-at')
      })
      if (homepageRef.current) homepageRef.current.style.transform = ''
      gameRef.current = null
    }
  }, [
    onExit,
    targetsRef,
    homepageRef,
    cameraXRef,
    sandboxWaveActiveRef,
    setGalleryOpen,
    setNearGalleryPortal,
    setSquashRoomOpen,
    setNearSquashPortal,
  ])

  const pressControl = (key) => (event) => {
    event.preventDefault()
    setGameUiVisible(true)
    const game = gameRef.current
    if (game && !game.keys.has(key)) {
      if (key === ' ') game.jumpRequested = true
      game.keys.add(key)
    }
  }
  const releaseControl = (key) => (event) => {
    event.preventDefault()
    gameRef.current?.keys.delete(key)
  }
  const interactWithTouch = () => {
    const game = gameRef.current
    if (!game) return
    if (!enterGalleryRoom(
      game,
      setGalleryOpen,
      setNearGalleryPortal,
    ) && !enterSquashRoom(
      game,
      setSquashRoomOpen,
      setNearSquashPortal,
    )) {
      interactWithComputer(game)
    }
    setHudSnapshot(game, setHud)
  }
  const closeHousePanel = () => {
    housePanelRef.current = null
    if (gameRef.current) gameRef.current.housePanelOpen = false
    setHousePanel(null)
    if (houseTriggerRef.current?.isConnected) houseTriggerRef.current.focus()
    else canvasRef.current?.focus()
  }
  const closeGalleryCanvas = () => {
    const game = gameRef.current
    if (!game?.galleryCanvasOpen) return
    const returnFocus = game.galleryCanvasReturnFocus
    game.galleryCanvasOpen = false
    game.galleryCanvasReturnFocus = null
    game.galleryActiveProject = null
    game.keys.clear()
    setGalleryCanvasOpen(false)
    window.requestAnimationFrame(() => {
      if (returnFocus?.isConnected) returnFocus.focus()
      else canvasRef.current?.focus()
    })
  }
  const saveGalleryDrawing = (data) => {
    const game = gameRef.current
    const drawingKey = game?.galleryActiveProject?.drawingKey
    if (!game || !drawingKey) return
    const image = new Image()
    const revision = (game.galleryIterationRevision.get(drawingKey) || 0) + 1
    game.galleryIterationRevision.set(drawingKey, revision)
    image.onload = () => {
      image.onload = null
      image.onerror = null
      if (gameRef.current === game && game.galleryIterationRevision.get(drawingKey) === revision) {
        game.galleryIterationImages.set(drawingKey, image)
      }
    }
    image.onerror = () => {
      image.onload = null
      image.onerror = null
      console.error('Could not display the gallery drawing in its frame.')
    }
    image.src = data
    game.galleryIterations.set(drawingKey, data)
  }
  const deferNextWave = () => {
    setWavePromptDismissed(true)
    canvasRef.current?.focus()
  }
  const printDesign = (weaponId) => {
    const game = gameRef.current
    if (!game || !printWeapon(game, weaponId)) return
    addBurst(game, game.insideHouse?.playerX ?? game.player.x, game.player.y - 40, '#8df3dc', 12)
    setHudSnapshot(game, setHud)
  }
  const printEquipmentDesign = (equipmentId) => {
    const game = gameRef.current
    if (!game || !printEquipment(game, equipmentId)) return
    addBurst(game, game.player.x, game.player.y - 40, '#90c5ed', 14)
    setHudSnapshot(game, setHud)
  }
  const startNextWave = () => {
    const game = gameRef.current
    if (!game || game.waveState !== 'intermission' || game.waveNumber >= MAX_WAVES) return
    setWavePromptDismissed(false)
    housePanelRef.current = null
    houseTriggerRef.current = null
    game.housePanelOpen = false
    game.keys.clear()
    game.pointerDown = false
    setHousePanel(null)
    startWave(game, game.waveNumber + 1)
    setHudSnapshot(game, setHud)
    canvasRef.current?.focus()
  }
  const attackWithTouch = () => {
    const game = gameRef.current
    if (!game) return
    if (game.squashRoomOpen) {
      if (game.squashBall) {
        game.pointer.x = game.squashBall.x + (game.lastMoveDirection || 1) * 200
        game.pointer.y = game.squashBall.y
      }
      swingSquashBall(game)
    } else if (game.weapon === 'bat') attackWithBat(game, setHud)
    else if (WEAPONS[game.weapon]?.mode === 'ranged') {
      game.pointerDown = true
      game.fireCooldown = 0
    }
  }
  const isEnding = ['ending-approach', 'ending-dialogue', 'ending-exit'].includes(hud.waveState)

  return (
    <section
      className={`sandbox-game${gameUiVisible ? '' : ' sandbox-game-intro'}${isEnding ? ' sandbox-game-ending' : ''}${galleryOpen ? ' sandbox-game-gallery' : ''}${squashRoomOpen ? ' sandbox-game-squash-room' : ''}`}
      aria-label="GeoTune Sandbox"
    >
      <canvas
        ref={canvasRef}
        className="sandbox-game-canvas"
        role="img"
        aria-label="A 2D game over the homepage. On entering, the character waves and says, hi, move me!, until you start moving. Move with the left and right arrow keys and jump with W, up arrow or space. Use E near the Wave 2 portal to enter a screen-sized project gallery. Use E near the Wave 3 portal to enter a squash court, where you can click or touch to hit the bouncing ball; Escape returns to the field. Use the mouse to swing or shoot in the field. After wave ten, a copy of your character rebuilds the website; you can break pieces while it works. The character then walks toward the camera, says goodbye, and returns to the homepage."
        tabIndex={0}
      />
      <p className="sandbox-sr-only" aria-live="assertive" aria-atomic="true">{hud.dialogue}</p>
      {hud.waveState === 'intermission' && !wavePromptDismissed && !galleryOpen && !squashRoomOpen && (
        <section className="sandbox-wave-prompt" role="group" aria-labelledby="sandbox-wave-prompt-title" aria-describedby="sandbox-wave-prompt-description" aria-live="polite">
          <p className="sandbox-wave-prompt-kicker">
            {hud.waveNumber === 0 ? 'A NEW LOOP' : `WAVE ${hud.waveNumber} COMPLETE`}
          </p>
          <h2 id="sandbox-wave-prompt-title">
            {hud.waveNumber === 0 ? 'Ready to start Wave 1 again?' : `Are you ready for Wave ${hud.waveNumber + 1}?`}
          </h2>
          <p id="sandbox-wave-prompt-description">
            {hud.waveNumber === 0
              ? 'The website is back. Start another run whenever you are ready.'
              : 'Choose when you are ready. Starting the next wave is up to you.'}
          </p>
          <div className="sandbox-wave-prompt-actions">
            <button className="sandbox-wave-defer" type="button" onClick={deferNextWave}>NOT YET</button>
            <button className="sandbox-wave-launch" type="button" onClick={startNextWave}>
              YES · START WAVE {hud.waveNumber + 1}
            </button>
          </div>
        </section>
      )}
      {hud.invasionStarted && !galleryOpen && !squashRoomOpen && (
        <Canvas
          className="sandbox-enemy-canvas"
          orthographic
          dpr={[1, 1.5]}
          gl={{ antialias: true, alpha: true, powerPreference: 'low-power' }}
          camera={{ position: [0, 0, 300], near: 0.1, far: 800 }}
          onCreated={({ gl }) => gl.setClearColor(0x000000, 0)}
          aria-hidden="true"
        >
          <ambientLight intensity={1.7} />
          <directionalLight position={[0, 80, 140]} intensity={1.5} color="#c4d9e3" />
          <pointLight position={[0, 0, 90]} intensity={1.3} distance={320} color="#8b67bb" />
          <MonsterLayer enemyLayer={enemyLayer} onLoaded={markMonsterModelLoaded} />
        </Canvas>
      )}
      <div className="sandbox-top-ui">
        <div className="sandbox-lives" role="img" aria-label={`${hud.lives} of ${MAX_LIVES} lives remaining`}>
          {Array.from({ length: MAX_LIVES }, (_, index) => (
            <span className={`sandbox-heart${index >= hud.lives ? ' is-lost' : ''}`} key={index} aria-hidden="true">♥</span>
          ))}
        </div>
        <button className="sandbox-exit" type="button" onClick={onExit}>Exit Sandbox <span aria-hidden="true">↗</span></button>
      </div>
      {nearGalleryPortal && (
        <button
          className="sandbox-gallery-action"
          type="button"
          onClick={() => {
            const game = gameRef.current
            if (game) enterGalleryRoom(game, setGalleryOpen, setNearGalleryPortal)
          }}
        >
          ENTER PROJECT GALLERY <kbd>E</kbd>
        </button>
      )}
      {nearSquashPortal && (
        <button
          className="sandbox-squash-action"
          type="button"
          onClick={() => {
            const game = gameRef.current
            if (game && enterSquashRoom(game, setSquashRoomOpen, setNearSquashPortal)) {
              setHudSnapshot(game, setHud)
            }
          }}
        >
          ENTER SQUASH COURT <kbd>E</kbd>
        </button>
      )}

      {!galleryOpen && !squashRoomOpen && <div className="sandbox-controls-hint" aria-label="Game controls">
        <span><kbd>←</kbd><kbd>→</kbd> move</span>
        <span><kbd>W</kbd> / <kbd>↑</kbd> / <kbd>SPACE</kbd> {hud.jetpackOwned ? 'jump · double jump · hold to boost' : 'jump · double jump'}</span>
        <span>jump into models to shove</span>
        <span><kbd>MOUSE</kbd> {hud.weapon === 'Unarmed' ? 'no weapon equipped' : hud.activeWeapon === 'squash-racket' ? 'hit the squash ball' : hud.weapon === 'Printed bat' ? 'swing bat' : 'aim & fire'}</span>
        <span><kbd>E</kbd> interact · use cell</span>
        <span><kbd>↓</kbd> / <kbd>S</kbd> drop through platforms</span>
      </div>}


      <div className="sandbox-touch-controls" aria-label="Touch controls">
        <div className="sandbox-move-pad">
          <button type="button" aria-label="Move left" onPointerDown={pressControl('arrowleft')} onPointerUp={releaseControl('arrowleft')} onPointerCancel={releaseControl('arrowleft')} onPointerLeave={releaseControl('arrowleft')}>←</button>
          <button type="button" aria-label="Move right" onPointerDown={pressControl('arrowright')} onPointerUp={releaseControl('arrowright')} onPointerCancel={releaseControl('arrowright')} onPointerLeave={releaseControl('arrowright')}>→</button>
        </div>
        <div className="sandbox-action-pad">
          <button type="button" aria-label={hud.jetpackOwned ? 'Jump, double jump, or hold to use jetpack' : 'Jump or double jump'} onPointerDown={pressControl(' ')} onPointerUp={releaseControl(' ')} onPointerCancel={releaseControl(' ')} onPointerLeave={releaseControl(' ')}>{hud.jetpackOwned ? 'BOOST' : 'JUMP'}</button>
          {!galleryOpen && <button
            type="button"
            disabled={hud.activeWeapon === 'none'}
            aria-label={squashRoomOpen ? 'Hit the squash ball' : hud.activeWeapon === 'bat' ? 'Swing the bat' : hud.activeWeapon === 'none' ? 'No weapon equipped' : 'Fire'}
            onPointerDown={attackWithTouch}
            onPointerUp={() => { if (gameRef.current) gameRef.current.pointerDown = false }}
            onPointerCancel={() => { if (gameRef.current) gameRef.current.pointerDown = false }}
          >{squashRoomOpen ? 'HIT BALL' : hud.activeWeapon === 'bat' ? 'SWING' : hud.activeWeapon === 'none' ? 'NO WEAPON' : 'FIRE'}</button>}
        </div>
      </div>

      <button
        className="sandbox-use-item"
        type="button"
        onClick={interactWithTouch}
        aria-label="Interact"
      >
        INTERACT <kbd>E</kbd>
      </button>
      <div className="sandbox-score" aria-live="off">
        <span className="sandbox-wave-status">
          {hud.waveState === 'rebuild-intro' || hud.waveState === 'rebuilding'
            ? 'REBUILDING THE WEBSITE'
            : hud.waveState === 'compliment' || hud.waveState === 'merging'
              ? 'THE CYCLE CONTINUES'
              : hud.invasionStarted
                ? (hud.waveNumber > 0 ? `WAVE ${hud.waveNumber}` : 'INVASION INCOMING')
                : `MODELS DESTROYED ${hud.modelsDestroyed}/${hud.modelsUntilInvasion}`}
        </span>
          {hud.activeWeapon === 'none' && (
            <span className="sandbox-objective">UNARMED · PUSH THE LOGO TO REVEAL DREAM DESKTOP</span>
          )}
        <span className="sandbox-weapon-status">WEAPON · {hud.weapon}{hud.shields > 0 ? ` · SHIELDS ${hud.shields}` : ''}</span>
        <span>SCORE</span>
        <strong>{hud.score.toString().padStart(5, '0')}</strong>
        <span className="sandbox-filament-count">FILAMENT · {hud.filament}</span>
        {hud.blueprints > 0 && <span className="sandbox-blueprint-count">BLUEPRINTS · {hud.blueprints}</span>}
      </div>
      {housePanel && (
        housePanel.id === 'desktop' ? (
          <DreamDesktop
            gameData={hud}
            onPrint={printDesign}
            onPrintEquipment={printEquipmentDesign}
            onClose={closeHousePanel}
            onStartWave={startNextWave}
          />
        ) : (
        <div className="sandbox-house-modal" onClick={closeHousePanel}>
          <section
            className="sandbox-house-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="sandbox-house-title"
            aria-describedby="sandbox-house-description"
            onClick={(event) => event.stopPropagation()}
            onKeyDown={(event) => {
              if (event.key !== 'Tab') return
              const controls = event.currentTarget.querySelectorAll('button:not([disabled])')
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
            }}
          >
            <button className="sandbox-house-close" type="button" onClick={closeHousePanel} autoFocus aria-label="Close interaction">×</button>
            <p className="sandbox-house-kicker">{housePanel.kicker}</p>
            <h2 id="sandbox-house-title">{housePanel.title}</h2>
            <p id="sandbox-house-description">{housePanel.description}</p>
            {housePanel.id === 'film' && (
              <>
                <div className={`sandbox-film-stage${filmPaused ? ' is-paused' : ''}`} role="img" aria-label="Animated loop of a 3D printer making a small Benchy">
                  <div className="sandbox-film-printer">
                    <span className="sandbox-film-rail" />
                    <span className="sandbox-film-nozzle" />
                    <span className="sandbox-film-bed" />
                    <span className="sandbox-film-boat" />
                  </div>
                  <span className="sandbox-film-caption">PRINT CYCLE 001 · 00:24</span>
                </div>
                <button className="sandbox-film-toggle" type="button" onClick={() => setFilmPaused((paused) => !paused)}>
                  {filmPaused ? 'Play loop' : 'Pause loop'}
                </button>
              </>
            )}
            {housePanel.id === 'note' && (
              <blockquote className="sandbox-field-note">
                “Nothing is ever finished. Every prototype is just a new way to begin.”
              </blockquote>
            )}
            {housePanel.id === 'image' && (
              <figure className="sandbox-project-image">
                <img src="/Projects/publicprojectsproject-01.jpg" alt="A compact 3D-printed speaker prototype" />
                <figcaption>Workshop prototype · printed speaker enclosure</figcaption>
              </figure>
            )}
            {housePanel.id === 'blueprint' && (
              <div className="sandbox-blueprint" role="img" aria-label="Recovered technical blueprint for a modular adaptive print nozzle">
                <svg viewBox="0 0 560 220" aria-hidden="true">
                  <defs>
                    <pattern id="blueprint-grid" width="20" height="20" patternUnits="userSpaceOnUse">
                      <path d="M 20 0 L 0 0 0 20" fill="none" stroke="currentColor" strokeOpacity=".18" strokeWidth="1" />
                    </pattern>
                  </defs>
                  <rect width="560" height="220" fill="url(#blueprint-grid)" />
                  <g fill="none" stroke="currentColor" strokeWidth="2">
                    <path d="M170 45h150l28 34v60l-28 34H170l-28-34V79z" />
                    <path d="M170 45v128m150-128v128M142 79h206M142 139h206" strokeDasharray="5 5" />
                    <circle cx="245" cy="109" r="38" />
                    <circle cx="245" cy="109" r="16" />
                    <path d="M245 71v-26m0 128v-26M207 109h-65m141 0h65" />
                    <path d="M390 71h105M390 109h78M390 147h93" strokeOpacity=".72" />
                  </g>
                  <g fill="currentColor" fontFamily="monospace" fontSize="10">
                    <text x="390" y="60">ADAPTIVE NOZZLE</text>
                    <text x="390" y="98">REV. 01 / 3:1</text>
                    <text x="390" y="136">GEOTUNE LAB</text>
                    <text x="24" y="197">RECOVERED FROM SUBLEVEL 01</text>
                  </g>
                </svg>
              </div>
            )}
          </section>
        </div>
        )
      )}
      {galleryCanvasOpen && (
        <GalleryCanvas
          project={gameRef.current?.galleryActiveProject || null}
          initialDrawing={
            gameRef.current?.galleryActiveProject
              ? gameRef.current.galleryIterations.get(gameRef.current.galleryActiveProject.drawingKey) || ''
              : ''
          }
          onDrawingChange={saveGalleryDrawing}
          onExit={closeGalleryCanvas}
        />
      )}
    </section>
  )
}

export default SandboxGame
