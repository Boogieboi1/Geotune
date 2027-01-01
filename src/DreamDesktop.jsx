import { useState } from 'react'
import { ENEMY_WAVES } from './enemy-waves.js'
import { getAvailableDesktopItemIds } from './desktop-availability.js'
import { PAINTBRUSH_WEAPON } from './paint-weapon.js'
import { SQUASH_RACKET_WEAPON } from './squash-room.js'

export const PRINT_DESIGNS = [
  {
    id: 'bat',
    title: 'Workshop bat',
    label: 'Printed bat',
    unlockWave: 0,
    cost: 0,
    mode: 'melee',
    damage: 2,
    cooldown: 0.42,
    range: 88,
    description: 'A sturdy first prototype. Swing it at close range.',
  },
  {
    id: 'rapid',
    title: 'Rapid-fire nozzle',
    label: 'Rapid-fire',
    unlockWave: 1,
    cost: 5,
    mode: 'ranged',
    damage: 1,
    cooldown: 0.085,
    speed: 980,
    radius: 2.5,
    spread: [0],
    description: 'A fast, compact printer-built blaster.',
  },
  {
    id: 'spread',
    title: 'Scattershot',
    label: 'Scattershot',
    unlockWave: 2,
    cost: 10,
    mode: 'ranged',
    damage: 1,
    cooldown: 0.36,
    speed: 900,
    radius: 2.5,
    spread: [-0.2, 0, 0.2],
    description: 'Three printed pellets fan out in a wide arc.',
  },
  {
    id: 'heavy',
    title: 'Heavy slug',
    label: 'Heavy slug',
    unlockWave: 3,
    cost: 16,
    mode: 'ranged',
    damage: 2,
    cooldown: 0.4,
    speed: 720,
    radius: 5,
    spread: [0],
    description: 'A slow, weighty shot that hits twice as hard.',
  },
]

export const PRINTABLE_EQUIPMENT = [
  {
    id: 'jetpack',
    title: 'Personal jetpack',
    cost: 8,
    description: 'A wearable lift module. Hold jump while airborne to boost higher.',
  },
]

const ENEMY_VARIANT_COUNT = ENEMY_WAVES.reduce((count, wave) => count + wave.variants.length, 0)
const DESKTOP_WEAPONS = [...PRINT_DESIGNS, PAINTBRUSH_WEAPON, SQUASH_RACKET_WEAPON]

const DESKTOP_TABS = [
  { id: 'printer', label: 'Print' },
  { id: 'creatures', label: 'Creatures' },
  { id: 'world', label: 'World' },
]

function DreamDesktop({ gameData, onPrint, onPrintEquipment, onStartWave, onClose }) {
  const [activeTab, setActiveTab] = useState('printer')
  const [expandedWaveId, setExpandedWaveId] = useState(null)
  const availableItemIds = new Set(
    getAvailableDesktopItemIds(gameData, DESKTOP_WEAPONS, PRINTABLE_EQUIPMENT)
  )
  const printedWeaponIds = new Set(gameData.printedWeaponIds)
  const discoveredEnemies = new Set(gameData.discoveredEnemies)

  return (
    <div className="sandbox-house-modal sandbox-desktop-modal" onClick={onClose}>
      <section
        className="sandbox-house-dialog sandbox-desktop"
        role="dialog"
        aria-modal="true"
        aria-labelledby="sandbox-desktop-title"
        onClick={(event) => event.stopPropagation()}
        onKeyDown={(event) => {
          if (event.key !== 'Tab') return
          const controls = event.currentTarget.querySelectorAll('button:not([disabled]), summary')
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
        <header className="sandbox-desktop-header">
          <h2 id="sandbox-desktop-title">Dream Desktop</h2>
          <span className="sandbox-filament-balance" aria-live="polite">
            <span className="sandbox-filament-icon" aria-hidden="true" />
            {gameData.filament} FILAMENT
          </span>
        </header>

        <div className="sandbox-desktop-tabs" role="tablist" aria-label="Dream Desktop sections">
          {DESKTOP_TABS.map((tab, index) => (
            <button
              key={tab.id}
              id={`sandbox-desktop-tab-${tab.id}`}
              type="button"
              role="tab"
              aria-selected={activeTab === tab.id}
              aria-controls={activeTab === tab.id ? `sandbox-desktop-panel-${tab.id}` : undefined}
              tabIndex={activeTab === tab.id ? 0 : -1}
              onClick={() => setActiveTab(tab.id)}
              onKeyDown={(event) => {
                if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return
                event.preventDefault()
                const nextIndex = event.key === 'Home'
                  ? 0
                  : event.key === 'End'
                    ? DESKTOP_TABS.length - 1
                    : (index + (event.key === 'ArrowRight' ? 1 : DESKTOP_TABS.length - 1)) % DESKTOP_TABS.length
                const nextTab = DESKTOP_TABS[nextIndex]
                setActiveTab(nextTab.id)
                event.currentTarget.parentElement
                  ?.querySelector(`#sandbox-desktop-tab-${nextTab.id}`)
                  ?.focus()
              }}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div
          className="sandbox-desktop-panel"
          id={`sandbox-desktop-panel-${activeTab}`}
          role="tabpanel"
          aria-labelledby={`sandbox-desktop-tab-${activeTab}`}
          tabIndex={0}
        >
          {activeTab === 'printer' && (
            <>
              <div className="sandbox-print-designs">
                {DESKTOP_WEAPONS.filter((design) => (
                  availableItemIds.has(design.id)
                )).map((design) => {
                  const printed = printedWeaponIds.has(design.id)
                  const label = printed
                    ? 'EQUIP'
                    : design.cost === 0
                      ? 'PRINT FREE'
                      : `PRINT · ${design.cost}`
                  return (
                    <article className="sandbox-print-card" key={design.id}>
                      <div className="sandbox-print-copy">
                        <span className="sandbox-print-type">{design.mode === 'melee' ? 'MELEE' : 'RANGED'}</span>
                        <h3>{design.title}</h3>
                      </div>
                      <button
                        type="button"
                        onClick={() => onPrint(design.id)}
                        aria-label={`${label}: ${design.title}`}
                      >
                        {label}
                      </button>
                    </article>
                  )
                })}
                {PRINTABLE_EQUIPMENT.filter((item) => (
                  availableItemIds.has(item.id)
                )).map((item) => {
                  const label = `PRINT · ${item.cost}`
                  return (
                    <article className="sandbox-print-card" key={item.id}>
                      <div className="sandbox-print-copy">
                        <span className="sandbox-print-type">EQUIPMENT</span>
                        <h3>{item.title}</h3>
                      </div>
                      <button
                        type="button"
                        onClick={() => onPrintEquipment(item.id)}
                        aria-label={`${label}: ${item.title}`}
                      >
                        {label}
                      </button>
                    </article>
                  )
                })}
              </div>
              {gameData.waveState === 'intermission' && (
                <section className="sandbox-desktop-start sandbox-wave-confirm" aria-labelledby="sandbox-wave-confirm-title">
                  <div className="sandbox-wave-confirm-copy">
                    <h3 id="sandbox-wave-confirm-title">Are you ready for the next wave?</h3>
                  </div>
                  <div className="sandbox-wave-confirm-actions">
                    <button className="sandbox-wave-defer" type="button" onClick={onClose}>NOT YET</button>
                    <button className="sandbox-wave-launch" type="button" onClick={onStartWave}>
                      YES · START WAVE {gameData.waveNumber + 1}
                    </button>
                  </div>
                </section>
              )}
            </>
          )}

          {activeTab === 'creatures' && (
            <div className="sandbox-creature-archive">
              {ENEMY_WAVES.map((wave) => {
                const recovered = wave.variants.filter((variant) => discoveredEnemies.has(variant.id)).length
                return (
                  <article
                    className="sandbox-wave-card"
                    key={wave.id}
                    style={{ '--wave-accent': wave.color }}
                  >
                    <button
                      className="sandbox-wave-toggle"
                      type="button"
                      aria-expanded={expandedWaveId === wave.id}
                      aria-controls={expandedWaveId === wave.id ? `sandbox-wave-details-${wave.id}` : undefined}
                      onClick={() => setExpandedWaveId(expandedWaveId === wave.id ? null : wave.id)}
                    >
                      <span className="sandbox-creature-mark" aria-hidden="true">{String(wave.number).padStart(2, '0')}</span>
                      <span className="sandbox-wave-summary">
                        <span className="sandbox-print-type">{recovered}/{wave.variants.length} FOUND</span>
                        <strong>{wave.title}</strong>
                      </span>
                    </button>
                    {expandedWaveId === wave.id && (
                      <div className="sandbox-wave-details" id={`sandbox-wave-details-${wave.id}`}>
                        <p>{wave.story}</p>
                        <ul className="sandbox-creature-roster">
                          {wave.variants.map((variant) => {
                            const discovered = discoveredEnemies.has(variant.id)
                            return (
                              <li className={discovered ? 'is-discovered' : ''} key={variant.id}>
                                <span aria-hidden="true">{discovered ? '◈' : '○'}</span>
                                {variant.name}
                              </li>
                            )
                          })}
                        </ul>
                      </div>
                    )}
                  </article>
                )
              })}
            </div>
          )}

          {activeTab === 'world' && (
            <div className="sandbox-world-record">
              <h3>The Unfinished World</h3>
              <dl>
                <div><dt>Current wave</dt><dd>{gameData.waveNumber || 'Not started'}</dd></div>
                <div><dt>Models broken</dt><dd>{gameData.modelsDestroyed}</dd></div>
                <div><dt>Field notes</dt><dd>{discoveredEnemies.size} / {ENEMY_VARIANT_COUNT} recovered</dd></div>
                <div><dt>World span</dt><dd>3× homepage width</dd></div>
              </dl>
            </div>
          )}
        </div>

        <div className="sandbox-desktop-footer">
          {gameData.activeWeapon !== 'none' && (
            <span>{DESKTOP_WEAPONS.find((item) => item.id === gameData.activeWeapon)?.label} equipped</span>
          )}
          <button className="sandbox-film-toggle" type="button" onClick={onClose} autoFocus>Return to game</button>
        </div>
      </section>
    </div>
  )
}

export default DreamDesktop
