import i18n from '../i18n';
import type { Building } from '../types/building';
import type { BuildingFloor, BuildingFloorFullInfo, BuildingFullInfo } from '../types/buildingFloor';
import type { BuildingSpaceFullInfo } from '../types/buildingSpace';
import type { BuildingUnit } from '../types/buildingUnit';

/** Order in which the building screens list buildings (alphabetical), floors (by floor number) and units (by number). */

const collator = () => new Intl.Collator(i18n.resolvedLanguage, { numeric: true, sensitivity: 'base' });

export function sortBuildings<T extends Pick<Building, 'title' | 'buildingNumber'>>(buildings: readonly T[]): T[] {
  const { compare } = collator();
  return [...buildings].sort((a, b) => compare(a.title, b.title) || a.buildingNumber - b.buildingNumber);
}

export function sortFloors<T extends Pick<BuildingFloor, 'title' | 'floorActualNumber' | 'floorHardwareNumber'>>(floors: readonly T[]): T[] {
  const { compare } = collator();
  return [...floors].sort((a, b) => a.floorActualNumber - b.floorActualNumber
    || a.floorHardwareNumber - b.floorHardwareNumber || compare(a.title, b.title));
}

export function sortUnits<T extends Pick<BuildingUnit, 'title'>>(units: readonly T[]): T[] {
  return [...units].sort((a, b) => a.title - b.title);
}

/** Spaces of one kind together (parking, storage, ...), then by space number, numbers compared as numbers. */
export function sortSpaces<T extends Pick<BuildingSpaceFullInfo, 'spaceType' | 'spaceNumber'>>(spaces: readonly T[]): T[] {
  const { compare } = collator();
  return [...spaces].sort((a, b) => a.spaceType - b.spaceType || compare(a.spaceNumber, b.spaceNumber));
}

export function sortFloorUnits(floor: BuildingFloorFullInfo): BuildingFloorFullInfo {
  return { ...floor, unitsFullInfo: sortUnits(floor.unitsFullInfo ?? []) };
}

export function sortBuildingTree(building: BuildingFullInfo): BuildingFullInfo {
  return { ...building, floorsFullInfo: sortFloors(building.floorsFullInfo ?? []).map(sortFloorUnits) };
}
