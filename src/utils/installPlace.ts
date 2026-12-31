import type { InstallPlaceTitles } from '../types/building';

/** «Building · floor» on one line; the building alone while the floor is not known. */
export function installPlaceTitle({ buildingTitle, buildingFloorTitle }: InstallPlaceTitles): string {
  return [buildingTitle, buildingFloorTitle].filter(Boolean).join(' · ');
}

/** The same for a row of a grid. */
export function rowPlaceTitle({ BuildingTitle, BuildingFloorTitle }: { BuildingTitle: string; BuildingFloorTitle: string }): string {
  return installPlaceTitle({ buildingTitle: BuildingTitle, buildingFloorTitle: BuildingFloorTitle });
}
