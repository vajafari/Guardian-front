import type { InstallPlaceTitles } from '../types/building';

/** «Building · floor» on one line; the building alone while the floor is not known. */
export function installPlaceTitle({ buildingTitle, buildingFloorTitle }: InstallPlaceTitles): string {
  return [buildingTitle, buildingFloorTitle].filter(Boolean).join(' · ');
}
