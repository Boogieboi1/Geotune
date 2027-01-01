import assert from 'node:assert/strict'
import test from 'node:test'
import { getAvailableDesktopItemIds } from './desktop-availability.js'

const designs = [
  { id: 'bat', cost: 0 },
  { id: 'rapid', cost: 5 },
  { id: 'scatter', cost: 10 },
]
const equipment = [{ id: 'jetpack', cost: 8 }]

test('only exposes newly unlocked items when their costs are covered', () => {
  const gameData = {
    unlockedWeaponIds: ['bat', 'rapid', 'scatter'],
    printedWeaponIds: [],
    activeWeapon: 'none',
    filament: 4,
    jetpackOwned: false,
  }

  assert.deepEqual(getAvailableDesktopItemIds(gameData, designs, equipment), ['bat'])

  gameData.filament = 5
  assert.deepEqual(getAvailableDesktopItemIds(gameData, designs, equipment), ['bat', 'rapid'])

  gameData.filament = 8
  assert.deepEqual(getAvailableDesktopItemIds(gameData, designs, equipment), ['bat', 'rapid', 'jetpack'])
})

test('keeps printed weapons available without filament but excludes the equipped weapon', () => {
  const gameData = {
    unlockedWeaponIds: ['bat', 'rapid'],
    printedWeaponIds: ['rapid'],
    activeWeapon: 'rapid',
    filament: 0,
    jetpackOwned: true,
  }

  assert.deepEqual(getAvailableDesktopItemIds(gameData, designs, equipment), ['bat'])

  gameData.activeWeapon = 'bat'
  assert.deepEqual(getAvailableDesktopItemIds(gameData, designs, equipment), ['rapid'])
})
