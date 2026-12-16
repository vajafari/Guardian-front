import type { Building } from '../types/building';
import type { BuildingFloor } from '../types/buildingFloor';
import type { SpaceType } from '../types/buildingSpace';
import type { Elevator } from '../types/elevator';
import type { Location } from '../types/location';
import { getLocationSubtreeIds } from './locationHierarchy';
import { matchesSearchTokens, toSearchTokens } from './searchText';

/** What a kind of space may enter: the entrances, the parking and the elevators of its own building. */
export type SpaceAccessPart = 'entrances' | 'parking' | 'elevators';

/** The access a space gets by its type. A type that is not listed gets none by itself. */
export const SPACE_DEFAULT_ACCESS: Partial<Record<SpaceType, readonly SpaceAccessPart[]>> = {
  1: ['entrances', 'parking', 'elevators'], // parking
  2: ['entrances', 'elevators'], // storage room
};

export interface SpaceDefaultAccess {
  parts: readonly SpaceAccessPart[];
  /** Control-access zones (locations) to give: the zones found for each part. */
  locationIds: string[];
  /** The floors of the building's elevators that stop at the floor of the space. */
  elevatorFloorIds: string[];
  /** How many zones were found for each part (elevators: the elevators of the building), to tell what is missing. */
  found: Record<SpaceAccessPart, number>;
}

// The locations have no kind: a zone of the building is told by the words in its title (the way the location tree is named).
const ENTRANCE_WORD = toSearchTokens('ورودی');
const PARKING_WORD = toSearchTokens('پارکینگ');

const compactTitle = (title: string) => toSearchTokens(title).join('');

/** Whether the words of `phrase` stand in `text` whole, in order, side by side («برج ۱» is in «پارکینگ برج ۱», not in «پارکینگ برج ۱۰»). */
function containsWords(text: string, phrase: readonly string[]): boolean {
  const words = toSearchTokens(text);
  for (let start = 0; start + phrase.length <= words.length; start++) {
    if (phrase.every((word, index) => words[start + index] === word)) return true;
  }
  return false;
}

/**
 * The zones that belong to a building: the location named like the building and everything under it, or, when the locations have
 * no such group, every location whose title names the building as whole words (e.g. «پارکینگ بلوک A» for the building «بلوک A»,
 * but not «پارکینگ بلوک AB»).
 */
function buildingLocations(building: Pick<Building, 'title'>, locations: readonly Location[]): Location[] {
  const buildingTitle = compactTitle(building.title);
  if (!buildingTitle) return [];
  const group = locations.find((location) => compactTitle(location.title) === buildingTitle);
  if (group) {
    const ids = getLocationSubtreeIds([...locations], group.id);
    ids.delete(group.id);
    return locations.filter((location) => ids.has(location.id));
  }
  const buildingWords = toSearchTokens(building.title);
  return locations.filter((location) => containsWords(location.title, buildingWords));
}

/** A zone found by its title, with the zones under it (access to a parking is access to everything in it). */
function withSubtree(found: readonly Location[], locations: readonly Location[]): string[] {
  const ids = new Set<string>();
  for (const location of found) {
    for (const id of getLocationSubtreeIds([...locations], location.id)) ids.add(id);
  }
  return [...ids];
}

/**
 * The access a new space gets: by its type (`SPACE_DEFAULT_ACCESS`), the entrances, the parking and the elevators of its building.
 * Entrances and parking are the building's zones titled «ورودی…» / «پارکینگ…»; elevators are the building's elevators, with their zone
 * and — when the space is on a floor — each elevator's floor that stops there. `null` when the type has no rule or no building is chosen.
 */
export function spaceDefaultAccess({ spaceType, building, floor, locations, elevators }: {
  spaceType: SpaceType;
  building: Pick<Building, 'id' | 'title'> | undefined;
  floor: Pick<BuildingFloor, 'floorActualNumber'> | undefined;
  locations: readonly Location[];
  elevators: readonly Elevator[];
}): SpaceDefaultAccess | null {
  const parts = SPACE_DEFAULT_ACCESS[spaceType];
  if (!parts || !building) return null;

  const ofBuilding = buildingLocations(building, locations);
  const entrances = parts.includes('entrances') ? ofBuilding.filter((location) => matchesSearchTokens(location.title, ENTRANCE_WORD)) : [];
  const parking = parts.includes('parking') ? ofBuilding.filter((location) => matchesSearchTokens(location.title, PARKING_WORD)) : [];
  const buildingElevators = parts.includes('elevators') ? elevators.filter((elevator) => elevator.buildingId === building.id) : [];

  // Only zones the location list holds: when it could not be read, a zone the user cannot see is not given.
  const knownLocationIds = new Set(locations.map((location) => location.id));
  const elevatorZones = new Set(buildingElevators.map((elevator) => elevator.locationId).filter((id) => id && knownLocationIds.has(id)));
  const locationIds = new Set([...withSubtree(entrances, locations), ...withSubtree(parking, locations), ...elevatorZones]);
  const elevatorFloorIds = floor
    ? buildingElevators.flatMap((elevator) => elevator.elevatorFloors
      .filter((elevatorFloor) => elevatorFloor.actualFloorNumber === floor.floorActualNumber)
      .map((elevatorFloor) => elevatorFloor.id))
    : [];

  return {
    parts,
    locationIds: [...locationIds],
    elevatorFloorIds,
    found: { entrances: entrances.length, parking: parking.length, elevators: buildingElevators.length },
  };
}

/** `current` with the ids of `extra` added (each once). */
export const withIds = (current: readonly string[], extra: readonly string[]) => [...new Set([...current, ...extra])];
