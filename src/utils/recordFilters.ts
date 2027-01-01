import type { Building, InstallPlace, InstallPlaceTitles } from '../types/building';
import type { BuildingDoorFullInfo } from '../types/buildingDoor';
import type { BuildingFullInfo } from '../types/buildingFloor';
import { acceptsVisitors, type SpaceType } from '../types/buildingSpace';
import type { DeviceFullInfo } from '../types/device';
import type { GridViewColumnFilter } from '../types/gridView';
import type { ParkingFullInfo } from '../types/parking';
import type { ParkPlaceGroupFullInfo } from '../types/parkPlaceGroup';
import type { VisitorFormPlace } from '../types/visitorForm';
import { recordFilter } from './gridViewFilters';

const COMMERCIAL_SPACE: SpaceType = 3;

/**
 * The list filters of the columns that show a building, a floor, a unit, a door, a device or a parking, made from the records that a service
 * returns. A page whose own records already have the ids and the titles, for example the cameras page, calls `recordFilter` with them.
 */

export function buildingFilter(buildings: readonly Pick<Building, 'id' | 'title'>[]): GridViewColumnFilter {
  return recordFilter(buildings, 'id', ['title'], ({ title }) => title, 'BuildingId');
}

/** The buildings that some records are in, such as the elevators or the parkings of the user. */
export function buildingOfFilter(records: readonly (Pick<InstallPlace, 'buildingId'> & Pick<InstallPlaceTitles, 'buildingTitle'>)[]): GridViewColumnFilter {
  return recordFilter(records, 'buildingId', ['buildingTitle'], ({ buildingTitle }) => buildingTitle, 'BuildingId');
}

/**
 * A list filter for a column that shows the titles of several records of a row, such as the buildings of a survey. The backend knows
 * `propertyName` as a condition of its own: the row has at least one of the chosen records.
 */
export function anyOfFilter(filter: GridViewColumnFilter, propertyName: string): GridViewColumnFilter {
  return filter.type === 'multiSelect' ? { ...filter, propertyName, operator: 'filterValueReplacement' } : filter;
}

/** The floors by building and floor number. The building is named only when there are several of them. */
export function floorFilter(buildings: readonly BuildingFullInfo[]): GridViewColumnFilter {
  const floors = buildings.flatMap(({ floorsFullInfo }) => floorsFullInfo);
  return recordFilter(floors, 'id', ['buildingTitle', 'floorActualNumber'],
    ({ buildingTitle, title }) => (buildings.length > 1 ? `${buildingTitle} · ${title}` : title), 'BuildingFloorId');
}

interface UnitOrSpace {
  id: string;
  /** The title of a unit is its number. */
  title: string | number;
  buildingTitle: string;
  floorTitle: string | null;
}

/** The units of the buildings, each with its building and floor. */
const unitsOf = (buildings: readonly BuildingFullInfo[]): UnitOrSpace[] =>
  buildings.flatMap(({ floorsFullInfo }) => floorsFullInfo.flatMap(({ buildingTitle, title: floorTitle, unitsFullInfo }) =>
    unitsFullInfo.map(({ id, title }) => ({ id, title, buildingTitle, floorTitle }))));

/** Units or spaces by building and title. Two floors can have the same number, so the floor is named too. */
function unitOrSpaceFilter(records: readonly UnitOrSpace[], buildings: readonly BuildingFullInfo[], propertyName: string): GridViewColumnFilter {
  return recordFilter(records, 'id', ['buildingTitle', 'title'], ({ buildingTitle, floorTitle, title }) =>
    [buildings.length > 1 && buildingTitle, floorTitle, title].filter(Boolean).join(' · '), propertyName);
}

/** The units, for the unit that owns a space. */
export function ownerUnitFilter(buildings: readonly BuildingFullInfo[]): GridViewColumnFilter {
  return unitOrSpaceFilter(unitsOf(buildings), buildings, 'OwnerBuildingUnitId');
}

/** The units and the shops, for the place that answers a survey. A shop is a commercial space; the buildings are read with their spaces. */
export function surveyPlaceFilter(buildings: readonly BuildingFullInfo[]): GridViewColumnFilter {
  const shops = buildings.flatMap(({ spacesFullInfo = [] }) => spacesFullInfo.filter(({ spaceType }) => spaceType === COMMERCIAL_SPACE)
    .map(({ id, title, buildingTitle, buildingFloorTitle }) => ({ id, title, buildingTitle, floorTitle: buildingFloorTitle })));
  return unitOrSpaceFilter([...unitsOf(buildings), ...shops], buildings, 'PlaceId');
}

/** The units and the spaces a guest can go to. The buildings are read with their units and spaces. */
export function visitorPlaceFilter(buildings: readonly BuildingFullInfo[]): GridViewColumnFilter {
  const spaces = buildings.flatMap(({ spacesFullInfo = [] }) => spacesFullInfo.filter(({ spaceType }) => acceptsVisitors(spaceType))
    .map(({ id, title, buildingTitle, buildingFloorTitle }) => ({ id, title, buildingTitle, floorTitle: buildingFloorTitle })));
  return unitOrSpaceFilter([...unitsOf(buildings), ...spaces], buildings, 'PlaceId');
}

/** The resident's own units and spaces. A resident cannot read the buildings, so the places themselves are the choices. */
export function visitorPlaceOfFilter(places: readonly VisitorFormPlace[]): GridViewColumnFilter {
  const records = places.map(({ buildingUnitId, buildingSpaceId, title, buildingTitle, buildingFloorTitle }) =>
    ({ id: buildingUnitId ?? buildingSpaceId, title, buildingTitle, buildingFloorTitle }));
  return recordFilter(records, 'id', ['buildingTitle', 'title'], ({ buildingTitle, buildingFloorTitle, title }) =>
    [buildingTitle, buildingFloorTitle, title].filter(Boolean).join(' · '), 'PlaceId');
}

export function doorFilter(doors: readonly BuildingDoorFullInfo[]): GridViewColumnFilter {
  return recordFilter(doors, 'id', ['title', 'buildingTitle'], ({ title, buildingTitle }) => `${title} — ${buildingTitle}`, 'DoorId');
}

export function deviceFilter(devices: readonly Pick<DeviceFullInfo, 'id' | 'title' | 'buildingTitle'>[]): GridViewColumnFilter {
  return recordFilter(devices, 'id', ['title', 'buildingTitle'], ({ title, buildingTitle }) => `${title} — ${buildingTitle}`, 'DeviceId');
}

/** The park place groups of the guests' cars, each with its parking: two parkings can have groups of the same name. */
export function parkPlaceGroupFilter(groups: readonly ParkPlaceGroupFullInfo[]): GridViewColumnFilter {
  return recordFilter(groups, 'id', ['title', 'parkingTitle'], ({ title, parkingTitle }) => `${title} — ${parkingTitle}`, 'ParkPlaceGroupId');
}

export function parkingFilter(parkings: readonly ParkingFullInfo[]): GridViewColumnFilter {
  return recordFilter(parkings, 'id', ['title', 'buildingTitle'], ({ title, buildingTitle }) => `${title} — ${buildingTitle}`, 'ParkingId');
}
