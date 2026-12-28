import { AxiosError } from 'axios';
import { httpClient } from './httpClient';
import { ELEVATOR_ENDPOINTS } from './config';
import { extractErrorCodes } from './errorCodes';
import { ElevatorError, type Elevator, type ElevatorFloorState, type ElevatorFullInfo, type ElevatorPayload } from '../types/elevator';

/** Deleting: another record points to the elevator. Only a door does (its floors in the units, spaces and access groups go with it). */
const RECORD_IS_IN_USE = 10;
const BUILDING_STATUS_BUILDING_NOT_FOUND = 4500;
const ELEVATOR_STATUS_NOT_FOUND = 33500;
const ELEVATOR_STATUS_NUMBER_IS_NOT_VALID = 33501;
const ELEVATOR_STATUS_TITLE_IS_NOT_VALID = 33502;
const ELEVATOR_STATUS_FLOORS_IS_NOT_VALID = 33503;
const ELEVATOR_STATUS_FLOOR_TITLE_IS_NOT_VALID = 33504;
const ELEVATOR_STATUS_FLOOR_NUMBER_MUST_BE_UNIQUE = 33505;
const GUARDIAN_CONTROLLER_STATUS_ELEVATOR_HAS_NO_ACTIVE_DOOR = 36270;

/**
 * GridViewData rows come back PascalCase (unlike every other endpoint in this
 * app, which is camelCase) and use "" instead of null for empty nvarchar
 * fields — this maps that shape to the rest of the app's convention.
 */
export interface ElevatorGridRow {
  Id: string;
  Title: string;
  BuildingId: string;
  FloorCount: number;
  BuildingTitle: string;
}

export function mapElevatorGridRow(row: ElevatorGridRow): ElevatorFullInfo {
  return {
    id: row.Id,
    title: row.Title,
    buildingId: row.BuildingId,
    floorCount: row.FloorCount,
    elevatorFloors: [],
    buildingTitle: row.BuildingTitle,
  };
}

function mapElevatorError(err: unknown): ElevatorError {
  if (!(err instanceof AxiosError)) {
    return new ElevatorError('unknown');
  }
  if (!err.response) {
    return new ElevatorError('network-error');
  }
  const errorCodes = extractErrorCodes(err.response.data);
  if (errorCodes.includes(ELEVATOR_STATUS_NOT_FOUND)) {
    return new ElevatorError('not-found');
  }
  if (errorCodes.includes(ELEVATOR_STATUS_NUMBER_IS_NOT_VALID)) {
    return new ElevatorError('number-invalid');
  }
  if (errorCodes.includes(ELEVATOR_STATUS_TITLE_IS_NOT_VALID)) {
    return new ElevatorError('title-invalid');
  }
  if (errorCodes.includes(ELEVATOR_STATUS_FLOORS_IS_NOT_VALID)) {
    return new ElevatorError('floors-invalid');
  }
  if (errorCodes.includes(ELEVATOR_STATUS_FLOOR_TITLE_IS_NOT_VALID)) {
    return new ElevatorError('floor-title-invalid');
  }
  if (errorCodes.includes(ELEVATOR_STATUS_FLOOR_NUMBER_MUST_BE_UNIQUE)) {
    return new ElevatorError('floor-number-must-be-unique');
  }
  if (errorCodes.includes(BUILDING_STATUS_BUILDING_NOT_FOUND)) {
    return new ElevatorError('building-not-found');
  }
  if (errorCodes.includes(GUARDIAN_CONTROLLER_STATUS_ELEVATOR_HAS_NO_ACTIVE_DOOR)) {
    return new ElevatorError('no-active-door');
  }
  if (errorCodes.includes(RECORD_IS_IN_USE)) {
    return new ElevatorError('in-use');
  }
  return new ElevatorError('unknown');
}

/**
 * Every elevator the user may see, with its floors (in no order: `toElevatorFloorGroups` sorts them). Open to the menus of the forms that
 * choose an elevator or its floors: door, unit, space and access group.
 */
export async function listElevators(): Promise<ElevatorFullInfo[]> {
  const { data } = await httpClient.get<ElevatorFullInfo[]>(ELEVATOR_ENDPOINTS.getAll);
  return data;
}

/** POST /api/core/Elevator/Search with IncludeElevatorFloors — used for the detail/edit load. */
export async function getElevatorById(id: string): Promise<Elevator | null> {
  const { data } = await httpClient.post<Elevator[]>(ELEVATOR_ENDPOINTS.search, {
    filter: { ids: [id] },
    includeElevatorFloors: true,
  });
  return data[0] ?? null;
}

/**
 * POST /api/core/Elevator/SearchFullInfo with IncludeElevatorFloors — the elevator with the title of its building.
 * Needs only the elevator menu, unlike Building/Search (buildings menu), so view-only elevator users can open the detail page.
 */
export async function getElevatorFullInfoById(id: string): Promise<ElevatorFullInfo | null> {
  const { data } = await httpClient.post<ElevatorFullInfo[]>(ELEVATOR_ENDPOINTS.searchFullInfo, {
    filter: { ids: [id] },
    includeElevatorFloors: true,
  });
  return data[0] ?? null;
}

export async function saveElevator(payload: ElevatorPayload, isEdit: boolean): Promise<void> {
  if (!payload.title.trim() || payload.floorCount <= 0 || !payload.buildingId) {
    throw new ElevatorError('missing-fields');
  }
  if (payload.elevatorFloors.length === 0 || payload.elevatorFloors.length > payload.floorCount) {
    throw new ElevatorError('floors-invalid');
  }

  try {
    await httpClient.post(ELEVATOR_ENDPOINTS.save(isEdit ? 1 : 0), payload);
  } catch (err) {
    throw mapElevatorError(err);
  }
}

export async function deleteElevator(id: string): Promise<void> {
  try {
    await httpClient.post(ELEVATOR_ENDPOINTS.delete(id));
  } catch (err) {
    throw mapElevatorError(err);
  }
}

/**
 * Sends a command to every active door of the elevator: the chosen floors become free, locked or normal. The boards keep it until the
 * next command; nothing is stored on the server, so the present state of a floor cannot be read.
 */
export async function setElevatorFloorState(elevatorId: string, elevatorFloorIds: string[], state: ElevatorFloorState): Promise<void> {
  try {
    await httpClient.post(ELEVATOR_ENDPOINTS.setFloorState, { elevatorId, elevatorFloorIds, state });
  } catch (err) {
    throw mapElevatorError(err);
  }
}

/** Floor-centric full replacement of the building units this ElevatorFloor is given to. */
export async function saveElevatorFloorBuildingUnits(elevatorFloorId: string, buildingUnitIds: string[]): Promise<void> {
  try {
    await httpClient.post(ELEVATOR_ENDPOINTS.saveElevatorFloorBuildingUnits, { elevatorFloorId, buildingUnitIds });
  } catch (err) {
    throw mapElevatorError(err);
  }
}

/** Floor-centric full replacement of the building spaces this ElevatorFloor is given to. */
export async function saveElevatorFloorBuildingSpaces(elevatorFloorId: string, buildingSpaceIds: string[]): Promise<void> {
  try {
    await httpClient.post(ELEVATOR_ENDPOINTS.saveElevatorFloorBuildingSpaces, { elevatorFloorId, buildingSpaceIds });
  } catch (err) {
    throw mapElevatorError(err);
  }
}
