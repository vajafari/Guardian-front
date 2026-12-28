import type { InstallPlace, InstallPlaceTitles } from '../types/building';

/** «Building · floor» on one line; the building alone while the floor is not known. */
export function installPlaceTitle({ buildingTitle, buildingFloorTitle }: InstallPlaceTitles): string {
  return [buildingTitle, buildingFloorTitle].filter(Boolean).join(' · ');
}

/**
 * The place that a new reader device starts with: the place of the plate camera of its door, because both readers of a door are in one
 * place, otherwise the building of the board.
 */
export function newReaderPlace(
  camera: InstallPlace | undefined,
  board: Pick<InstallPlace, 'buildingId'> | undefined,
): InstallPlace | undefined {
  if (camera) return { buildingId: camera.buildingId, buildingFloorId: camera.buildingFloorId };
  return board && { buildingId: board.buildingId, buildingFloorId: null };
}
