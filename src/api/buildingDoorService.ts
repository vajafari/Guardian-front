import { AxiosError } from 'axios';
import { httpClient } from './httpClient';
import { BUILDING_DOOR_ENDPOINTS } from './config';
import { extractErrorCodes } from './errorCodes';
import {
  BuildingDoorError,
  type BuildingDoor,
  type BuildingDoorErrorCode,
  type BuildingDoorFullInfo,
  type BuildingDoorSavePayload,
  type DoorIoType,
  type DoorUsage,
} from '../types/buildingDoor';

const GENERAL_OBJECT_HAS_FOREIGN_KEY_CONSTRAINT = 10;
/** The board or the reader that was chosen for the door is not in the database, or the user may not see it. */
const DEVICE_STATUS_DEVICE_NOT_FOUND = 13507;
const DEVICE_STATUS_DOOR_MUST_HAVE_TITLE = 13509;
const DEVICE_STATUS_DOOR_NUMBER_IS_NOT_VALID = 13510;
const DEVICE_STATUS_DEVICE_DOOR_NOT_FOUND = 13519;
const DEVICE_STATUS_DOOR_NUMBER_MUST_BE_UNIQUE = 13539;
const DEVICE_STATUS_DEVICE_DOOR_READER_IS_NOT_VALID = 13542;
const CAMERA_STATUS_CAMERA_NOT_FOUND = 13600;
const PARKING_STATUS_PARKING_NOT_FOUND = 21001;
const CALENDAR_STATUS_CALENDAR_NOT_FOUND = 32008;
const GUARDIAN_CONTROLLER_STATUS_ACCESS_GROUP_NOT_FOUND = 32022;
const ELEVATOR_STATUS_ELEVATOR_NOT_FOUND = 33500;
const GUARDIAN_CONTROLLER_STATUS_DOOR_HELD_TIMEOUT_IS_NOT_VALID = 36030;
const GUARDIAN_CONTROLLER_STATUS_DOOR_CONFLICTING_FEATURES_ARE_ENABLED = 36043;
const GUARDIAN_CONTROLLER_STATUS_DOOR_CALENDAR_OPEN_AND_CLOSE_CODES_MUST_BE_DIFFERENT = 36044;
const GUARDIAN_CONTROLLER_STATUS_DOOR_CALENDAR_CLOSE_ACCESS_GROUP_IS_REQUIRED = 36046;
const GUARDIAN_CONTROLLER_STATUS_MASTER_ACCESS_PRIMER_RESET_PERIOD_IS_NOT_VALID = 36049;
const GUARDIAN_CONTROLLER_STATUS_MASTER_ACCESS_PRIMER_RESET_TIME_IS_NOT_VALID = 36050;
const GUARDIAN_CONTROLLER_STATUS_DOOR_CALENDAR_MODE_IS_NOT_VALID = 36071;
const GUARDIAN_CONTROLLER_STATUS_DOOR_IS_USED_IN_ACCESS_LEVEL = 36081;
const GUARDIAN_CONTROLLER_STATUS_DEVICE_IS_NOT_GUARDIAN_CONTROLLER = 36205;
const BUILDING_DOOR_STATUS_DOOR_USAGE_IS_NOT_VALID = 36218;
const GUARDIAN_CONTROLLER_STATUS_DOOR_IS_CONNECTED_TO_PORT = 36235;
const GUARDIAN_CONTROLLER_STATUS_DOOR_NUMBER_IS_OUT_OF_BOARD_MODEL = 36239;
const GUARDIAN_CONTROLLER_STATUS_DOOR_CALENDAR_OPEN_ACCESS_GROUP_IS_NOT_ALLOWED = 36244;
const GUARDIAN_CONTROLLER_STATUS_DOOR_CALENDAR_CAN_NOT_BE_SPACE_CALENDAR = 36256;
const BUILDING_DOOR_STATUS_IO_TYPE_IS_NOT_VALID = 36263;
const BUILDING_DOOR_STATUS_ELEVATOR_IS_REQUIRED = 36264;
const BUILDING_DOOR_STATUS_PARKING_IS_REQUIRED = 36265;
const BUILDING_DOOR_STATUS_READER_CAMERA_IS_ONLY_FOR_PARKING_DOOR = 36266;
const BUILDING_DOOR_STATUS_READER_CAMERA_IS_NOT_PLATE_RECOGNITION = 36267;
const BUILDING_DOOR_STATUS_READER_CAMERA_IS_USED_BY_ANOTHER_DOOR = 36268;
const BUILDING_DOOR_STATUS_READER_DEVICE_CAN_NOT_BE_BOARD = 36269;
const BUILDING_DOOR_STATUS_READER_DEVICE_AND_CAMERA_ARE_NOT_IN_SAME_PLACE = 36272;
const BUILDING_DOOR_STATUS_READER_DEVICE_IS_USED_BY_ANOTHER_DOOR = 36273;
const BUILDING_DOOR_STATUS_ELEVATOR_DOOR_NEEDS_SEPARATE_BOARD = 36276;

/** By priority: the first code of the answer that is listed here names the error. */
const CODE_TO_ERROR: Array<[number, BuildingDoorErrorCode]> = [
  [GUARDIAN_CONTROLLER_STATUS_DOOR_CONFLICTING_FEATURES_ARE_ENABLED, 'conflicting-features'],
  [GUARDIAN_CONTROLLER_STATUS_DOOR_CALENDAR_OPEN_AND_CLOSE_CODES_MUST_BE_DIFFERENT, 'open-close-same-calendar'],
  [GUARDIAN_CONTROLLER_STATUS_DOOR_CALENDAR_CLOSE_ACCESS_GROUP_IS_REQUIRED, 'close-needs-access-group'],
  [GUARDIAN_CONTROLLER_STATUS_DOOR_CALENDAR_OPEN_ACCESS_GROUP_IS_NOT_ALLOWED, 'open-can-not-have-access-group'],
  [GUARDIAN_CONTROLLER_STATUS_DOOR_CALENDAR_CAN_NOT_BE_SPACE_CALENDAR, 'space-calendar-not-allowed'],
  [GUARDIAN_CONTROLLER_STATUS_DOOR_CALENDAR_MODE_IS_NOT_VALID, 'calendar-mode-invalid'],
  [GUARDIAN_CONTROLLER_STATUS_MASTER_ACCESS_PRIMER_RESET_PERIOD_IS_NOT_VALID, 'master-access-primer-reset-period-invalid'],
  [GUARDIAN_CONTROLLER_STATUS_MASTER_ACCESS_PRIMER_RESET_TIME_IS_NOT_VALID, 'master-access-primer-reset-time-invalid'],
  [GUARDIAN_CONTROLLER_STATUS_ACCESS_GROUP_NOT_FOUND, 'access-group-not-found'],
  [CALENDAR_STATUS_CALENDAR_NOT_FOUND, 'calendar-not-found'],
  [GUARDIAN_CONTROLLER_STATUS_DEVICE_IS_NOT_GUARDIAN_CONTROLLER, 'device-not-board'],
  [DEVICE_STATUS_DEVICE_NOT_FOUND, 'board-or-reader-not-found'],
  [GUARDIAN_CONTROLLER_STATUS_DOOR_NUMBER_IS_OUT_OF_BOARD_MODEL, 'door-number-out-of-board-model'],
  [DEVICE_STATUS_DOOR_NUMBER_MUST_BE_UNIQUE, 'door-number-duplicate'],
  [DEVICE_STATUS_DOOR_NUMBER_IS_NOT_VALID, 'door-number-invalid'],
  [DEVICE_STATUS_DOOR_MUST_HAVE_TITLE, 'title-invalid'],
  [BUILDING_DOOR_STATUS_IO_TYPE_IS_NOT_VALID, 'io-type-invalid'],
  [BUILDING_DOOR_STATUS_DOOR_USAGE_IS_NOT_VALID, 'usage-invalid'],
  [BUILDING_DOOR_STATUS_ELEVATOR_DOOR_NEEDS_SEPARATE_BOARD, 'elevator-needs-separate-board'],
  [BUILDING_DOOR_STATUS_ELEVATOR_IS_REQUIRED, 'elevator-required'],
  [ELEVATOR_STATUS_ELEVATOR_NOT_FOUND, 'elevator-not-found'],
  [BUILDING_DOOR_STATUS_PARKING_IS_REQUIRED, 'parking-required'],
  [PARKING_STATUS_PARKING_NOT_FOUND, 'parking-not-found'],
  [GUARDIAN_CONTROLLER_STATUS_DOOR_HELD_TIMEOUT_IS_NOT_VALID, 'held-timeout-invalid'],
  [BUILDING_DOOR_STATUS_READER_CAMERA_IS_ONLY_FOR_PARKING_DOOR, 'camera-only-for-parking'],
  [BUILDING_DOOR_STATUS_READER_CAMERA_IS_NOT_PLATE_RECOGNITION, 'camera-not-plate-recognition'],
  [BUILDING_DOOR_STATUS_READER_CAMERA_IS_USED_BY_ANOTHER_DOOR, 'camera-used-by-another-door'],
  [BUILDING_DOOR_STATUS_READER_DEVICE_AND_CAMERA_ARE_NOT_IN_SAME_PLACE, 'readers-not-in-same-place'],
  [CAMERA_STATUS_CAMERA_NOT_FOUND, 'camera-not-found'],
  [BUILDING_DOOR_STATUS_READER_DEVICE_CAN_NOT_BE_BOARD, 'reader-is-board'],
  [BUILDING_DOOR_STATUS_READER_DEVICE_IS_USED_BY_ANOTHER_DOOR, 'reader-used-by-another-door'],
  [DEVICE_STATUS_DEVICE_DOOR_READER_IS_NOT_VALID, 'reader-required'],
  [GUARDIAN_CONTROLLER_STATUS_DOOR_IS_USED_IN_ACCESS_LEVEL, 'used-in-access-level'],
  [GUARDIAN_CONTROLLER_STATUS_DOOR_IS_CONNECTED_TO_PORT, 'connected-to-port'],
  [GENERAL_OBJECT_HAS_FOREIGN_KEY_CONSTRAINT, 'in-use'],
  [DEVICE_STATUS_DEVICE_DOOR_NOT_FOUND, 'not-found'],
];

/** Row of GET BuildingDoor/GridViewData: PascalCase, "" for an empty value. */
export interface BuildingDoorGridRow {
  Id: string;
  DoorNumber: number;
  Title: string;
  DeviceId: string;
  DeviceTitle: string;
  IoType: DoorIoType;
  DoorUsage: DoorUsage;
  ElevatorId: string;
  ElevatorTitle: string;
  ParkingId: string;
  ParkingTitle: string;
  ReaderDeviceId: string;
  ReaderDeviceTitle: string;
  ReaderCameraId: string;
  ReaderCameraTitle: string;
  /** The building and floor of its reader, or of its camera when it has no reader: a door has no place of its own. */
  BuildingId: string;
  BuildingTitle: string;
  BuildingFloorId: string;
  BuildingFloorTitle: string;
  DoorUnlockDuration: number;
  IsActive: boolean;
}

function mapBuildingDoorError(err: unknown): BuildingDoorError {
  if (!(err instanceof AxiosError)) return new BuildingDoorError('unknown');
  if (!err.response) return new BuildingDoorError('network-error');
  const codes = extractErrorCodes(err.response.data);
  return new BuildingDoorError(CODE_TO_ERROR.find(([code]) => codes.includes(code))?.[1] ?? 'unknown');
}

/** By board title and door number. */
async function searchBuildingDoors(filter: { ids?: string[]; deviceIds?: string[] }): Promise<BuildingDoorFullInfo[]> {
  const { data } = await httpClient.post<BuildingDoorFullInfo[]>(BUILDING_DOOR_ENDPOINTS.searchFullInfo, { filter });
  return data.sort((first, second) => first.deviceTitle.localeCompare(second.deviceTitle) || first.doorNumber - second.doorNumber);
}

/** The doors of some boards. */
export async function searchBuildingDoorsByBoards(deviceIds: string[]): Promise<BuildingDoorFullInfo[]> {
  return deviceIds.length === 0 ? [] : searchBuildingDoors({ deviceIds });
}

/**
 * Every door the user may see. One call: it needs neither the device list nor its menu, so the access level form and the door access
 * report can both read it.
 */
export async function searchAllBuildingDoors(): Promise<BuildingDoorFullInfo[]> {
  return searchBuildingDoors({});
}

/** Reads a door for its form, with its lists and the titles of what it points to. Null when it does not exist or the user may not see it. */
export async function getBuildingDoorById(id: string): Promise<BuildingDoor | null> {
  const [{ data: door }, [titles]] = await Promise.all([
    httpClient.get<BuildingDoor | ''>(BUILDING_DOOR_ENDPOINTS.getById(id)),
    // GetById answers only the ids of the reader, camera, elevator and parking. Their titles are read here, because the form shows
    // them also when the user may not see those records and so does not have them in the lists.
    searchBuildingDoors({ ids: [id] }),
  ]);
  if (!door || !titles) return null;
  return {
    ...door,
    deviceTitle: titles.deviceTitle,
    elevatorTitle: titles.elevatorTitle,
    parkingTitle: titles.parkingTitle,
    readerDeviceTitle: titles.readerDeviceTitle,
    readerDeviceTypeTitle: titles.readerDeviceTypeTitle,
    readerCameraTitle: titles.readerCameraTitle,
    buildingId: titles.buildingId,
    buildingTitle: titles.buildingTitle,
    buildingFloorId: titles.buildingFloorId,
    buildingFloorTitle: titles.buildingFloorTitle,
  };
}

/** Saves the door. The answer is the device results of the people who pass it (`httpClient` shows them), not the door itself. */
export async function saveBuildingDoor(payload: BuildingDoorSavePayload, isEdit: boolean): Promise<void> {
  try {
    await httpClient.post(BUILDING_DOOR_ENDPOINTS.save(isEdit ? 1 : 0), payload);
  } catch (err) {
    throw mapBuildingDoorError(err);
  }
}

/** Deletes the door. Its reader and camera are not deleted and can then be chosen for another door. */
export async function deleteBuildingDoor(id: string): Promise<void> {
  try {
    await httpClient.post(BUILDING_DOOR_ENDPOINTS.delete(id));
  } catch (err) {
    throw mapBuildingDoorError(err);
  }
}
