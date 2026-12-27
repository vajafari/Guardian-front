import type { Building } from '../types/building';
import type { BuildingFloorFullInfo, BuildingFullInfo } from '../types/buildingFloor';
import type { BuildingSpaceFullInfo } from '../types/buildingSpace';
import type { BuildingUnit } from '../types/buildingUnit';
import { sortSpaces } from './buildingOrder';
import { matchesSearchTokens } from './searchText';

/** The text each kind of node is searched by. */
export interface BuildingTreeLabels {
  building: (building: Building) => string;
  floor: (floor: BuildingFloorFullInfo) => string;
  unit: (unit: BuildingUnit) => string;
  space: (space: BuildingSpaceFullInfo) => string;
}

/** What a node shows. `open`: something below it matched the search itself, so the search opens it. */
export interface UnitView {
  unit: BuildingUnit;
  /** The spaces the unit owns. */
  spaces: BuildingSpaceFullInfo[];
  selfHit: boolean;
  open: boolean;
}

export interface FloorView {
  floor: BuildingFloorFullInfo;
  units: UnitView[];
  /** The spaces of the building on this floor (the ones a unit owns are under that unit). */
  spaces: BuildingSpaceFullInfo[];
  selfHit: boolean;
  open: boolean;
}

export interface BuildingView {
  floors: FloorView[];
  /** Spaces of the building that have neither a floor nor an owner unit. */
  looseSpaces: BuildingSpaceFullInfo[];
  selfHit: boolean;
  open: boolean;
}

/**
 * The tree of one building as it is shown: a space owned by a unit is under that unit, any other space under its floor.
 * Without a search everything is shown. With one, a node is shown when its own text matches (and then everything below it) or
 * when something below it matches (and then only the branches that lead to a match).
 */
export function buildBuildingView(building: Building, details: BuildingFullInfo, tokens: readonly string[], labels: BuildingTreeLabels): BuildingView | null {
  const isSearching = tokens.length > 0;
  // The text of a node is built only when there is a search.
  const hits = (text: () => string) => isSearching && matchesSearchTokens(text(), tokens);
  const spaceHits = (spaces: readonly BuildingSpaceFullInfo[]) => spaces.filter((space) => hits(() => labels.space(space)));

  const buildingSelf = hits(() => labels.building(building));
  const buildingAll = !isSearching || buildingSelf;

  const floors = (details.floorsFullInfo ?? []).flatMap((floor): FloorView[] => {
    const floorSelf = hits(() => labels.floor(floor));
    const floorAll = buildingAll || floorSelf;

    const units = (floor.unitsFullInfo ?? []).flatMap((unit): UnitView[] => {
      const unitSelf = hits(() => labels.unit(unit));
      const unitAll = floorAll || unitSelf;
      const owned = unit.spacesFullInfo ?? [];
      const matched = spaceHits(owned);
      const spaces = unitAll ? owned : matched;
      return unitAll || spaces.length > 0 ? [{ unit, spaces: sortSpaces(spaces), selfHit: unitSelf, open: matched.length > 0 }] : [];
    });

    const own = (floor.spacesFullInfo ?? []).filter((space) => !space.ownerBuildingUnitId);
    const ownMatched = spaceHits(own);
    const spaces = floorAll ? own : ownMatched;
    const open = units.some((unit) => unit.selfHit || unit.open) || ownMatched.length > 0;
    return floorAll || units.length > 0 || spaces.length > 0 ? [{ floor, units, spaces: sortSpaces(spaces), selfHit: floorSelf, open }] : [];
  });

  const loose = (details.spacesFullInfo ?? []).filter((space) => !space.ownerBuildingUnitId && !space.buildingFloorId);
  const looseMatched = spaceHits(loose);
  const looseSpaces = buildingAll ? loose : looseMatched;
  const open = floors.some((floor) => floor.selfHit || floor.open) || looseMatched.length > 0;

  if (!buildingAll && floors.length === 0 && looseSpaces.length === 0) return null;
  return { floors, looseSpaces: sortSpaces(looseSpaces), selfHit: buildingSelf, open };
}
