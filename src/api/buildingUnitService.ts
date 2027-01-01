import { AxiosError } from 'axios';
import { httpClient } from './httpClient';
import { BUILDING_UNIT_ENDPOINTS } from './config';
import { extractErrorCodes } from './errorCodes';
import {
  BuildingUnitError, type BuildingUnit, type BuildingUnitFullInfo, type BuildingUnitPayload, type UnitType,
} from '../types/buildingUnit';
import { sortUnits } from '../utils/buildingOrder';

/** Delete of a unit still used by a contract, space, reservation, membership or financial document. */
const GENERAL_OBJECT_HAS_FOREIGN_KEY_CONSTRAINT = 10;
const BUILDING_STATUS_BUILDING_UNIT_NOT_FOUND = 4506;
const BUILDING_STATUS_BUILDING_UNIT_TITLE_IS_NOT_VALID = 4507;
const GUARDIAN_CONTROLLER_STATUS_ACCESS_LEVEL_NOT_FOUND_IN_DATABASE = 36000;
/** Also returned when the elevator floor exists but is outside the current user's access. */
const ELEVATOR_STATUS_NOT_FOUND_OR_NO_ACCESS = 33500;

/**
 * A row of GET /api/core/BuildingUnit/GridView: PascalCase, "" instead of null for empty text. It has the unit's own
 * columns, the title and number of its floor and building and the title of its access level, but not its elevator-floor map.
 */
export interface BuildingUnitGridRow {
  Id: string;
  BuildingId: string;
  BuildingTitle: string;
  BuildingNumber: number;
  BuildingFloorId: string;
  FloorTitle: string;
  FloorActualNumber: number;
  Title: string;
  Description: string;
  TelephoneNumbers: string;
  PostalCode: string;
  IsEmpty: boolean;
  UnitType: number;
  BuildingArea: number;
  ResidancePersons: number;
  AccessLevelId: string | null;
  AccessLevelTitle: string;
  VisitorAccessLevelId: string | null;
  VisitorAccessLevelTitle: string;
  IsVisitorCarAllowed: boolean;
}

/** The elevator floors stay empty: a form or dialog that needs them loads the unit with GetById. */
export function mapBuildingUnitGridRow(row: BuildingUnitGridRow): BuildingUnitFullInfo {
  return {
    id: row.Id,
    buildingFloorId: row.BuildingFloorId,
    title: Number(row.Title),
    description: row.Description || null,
    telephoneNumbers: row.TelephoneNumbers || null,
    postalCode: row.PostalCode || null,
    isEmpty: row.IsEmpty,
    unitType: row.UnitType as UnitType,
    buildingArea: row.BuildingArea,
    residancePersons: row.ResidancePersons,
    accessLevelId: row.AccessLevelId || null,
    accessLevelTitle: row.AccessLevelTitle || null,
    visitorAccessLevelId: row.VisitorAccessLevelId || null,
    visitorAccessLevelTitle: row.VisitorAccessLevelTitle || null,
    isVisitorCarAllowed: row.IsVisitorCarAllowed,
    buildingUnitElevatorFloors: [],
    buildingUnitElevatorFloorsFullInfo: [],
    buildingUnitVisitorElevatorFloors: [],
    buildingUnitVisitorElevatorFloorsFullInfo: [],
    buildingId: row.BuildingId,
    buildingTitle: row.BuildingTitle,
    buildingNumber: row.BuildingNumber,
    floorTitle: row.FloorTitle,
    floorActualNumber: row.FloorActualNumber,
  };
}

/**
 * GET /api/core/BuildingUnit/GetById/{id} — the unit with its elevator-floor map.
 * The units nested in BuildingFloor/GetById come without this map, so a form must load the unit here before saving:
 * Update replaces the map with the list it is sent.
 */
export async function getBuildingUnitById(id: string): Promise<BuildingUnit> {
  try {
    const { data } = await httpClient.get<BuildingUnit | null>(BUILDING_UNIT_ENDPOINTS.getById(id));
    if (!data) throw new BuildingUnitError('not-found');
    return data;
  } catch (err) {
    throw err instanceof BuildingUnitError ? err : mapBuildingUnitError(err, 'load-failed');
  }
}

/** POST /api/core/BuildingUnit/Search — all units of a building, regardless of floor. */
export async function searchBuildingUnitsByBuilding(buildingId: string): Promise<BuildingUnit[]> {
  const { data } = await httpClient.post<BuildingUnit[]>(BUILDING_UNIT_ENDPOINTS.search, {
    filter: { buildingIds: [buildingId] },
  });
  return sortUnits(data);
}

function mapBuildingUnitError(err: unknown, fallback: 'unknown' | 'load-failed' = 'unknown'): BuildingUnitError {
  if (!(err instanceof AxiosError)) {
    return new BuildingUnitError('unknown');
  }
  if (!err.response) {
    return new BuildingUnitError('network-error');
  }
  const errorCodes = extractErrorCodes(err.response.data);
  if (errorCodes.includes(BUILDING_STATUS_BUILDING_UNIT_NOT_FOUND)) {
    return new BuildingUnitError('not-found');
  }
  if (errorCodes.includes(BUILDING_STATUS_BUILDING_UNIT_TITLE_IS_NOT_VALID)) {
    return new BuildingUnitError('missing-fields');
  }
  if (errorCodes.includes(GUARDIAN_CONTROLLER_STATUS_ACCESS_LEVEL_NOT_FOUND_IN_DATABASE)) {
    return new BuildingUnitError('access-level-not-found');
  }
  if (errorCodes.includes(ELEVATOR_STATUS_NOT_FOUND_OR_NO_ACCESS)) {
    return new BuildingUnitError('elevator-floor-not-found');
  }
  if (errorCodes.includes(GENERAL_OBJECT_HAS_FOREIGN_KEY_CONSTRAINT)) {
    return new BuildingUnitError('in-use');
  }
  return new BuildingUnitError(fallback);
}

export async function addBuildingUnit(payload: BuildingUnitPayload): Promise<void> {
  if (payload.title <= 0 || payload.buildingArea <= 0) {
    throw new BuildingUnitError('missing-fields');
  }

  try {
    await httpClient.post(BUILDING_UNIT_ENDPOINTS.add, payload);
  } catch (err) {
    throw mapBuildingUnitError(err);
  }
}

export async function updateBuildingUnit(payload: BuildingUnitPayload): Promise<void> {
  if (payload.title <= 0 || payload.buildingArea <= 0) {
    throw new BuildingUnitError('missing-fields');
  }

  try {
    await httpClient.post(BUILDING_UNIT_ENDPOINTS.update, payload);
  } catch (err) {
    throw mapBuildingUnitError(err);
  }
}

export async function deleteBuildingUnit(id: string): Promise<void> {
  try {
    await httpClient.post(BUILDING_UNIT_ENDPOINTS.delete(id));
  } catch (err) {
    throw mapBuildingUnitError(err);
  }
}
