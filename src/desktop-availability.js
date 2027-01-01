export function getAvailableDesktopItemIds(gameData, designs, equipment) {
  const unlockedWeaponIds = new Set(gameData.unlockedWeaponIds)
  const printedWeaponIds = new Set(gameData.printedWeaponIds)
  const availableWeapons = designs
    .filter((design) => (
      unlockedWeaponIds.has(design.id)
      && gameData.activeWeapon !== design.id
      && (printedWeaponIds.has(design.id) || gameData.filament >= design.cost)
    ))
    .map((design) => design.id)
  const availableEquipment = equipment
    .filter((item) => !gameData.jetpackOwned && gameData.filament >= item.cost)
    .map((item) => item.id)

  return [...availableWeapons, ...availableEquipment]
}
