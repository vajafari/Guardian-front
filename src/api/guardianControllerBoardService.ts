import { AxiosError } from 'axios';
import { httpClient } from './httpClient';
import { GUARDIAN_CONTROLLER_BOARD_ENDPOINTS } from './config';
import { extractErrorCodes } from './errorCodes';
import {
  GuardianControllerBoardError,
  type GuardianControllerBoardModel,
  type PersonAndDeviceOperationResult,
} from '../types/guardianControllerBoard';

const COMMUNICATION_STATUS_SYNC_IS_NOT_ACTIVE = 23010;
const GUARDIAN_CONTROLLER_STATUS_DOOR_MAIN_LOCK_RELAY_IS_REQUIRED = 36080;
const COMMUNICATION_STATUS_NOT_SUPPORT = 10000005;

export async function getGuardianControllerBoardModels(): Promise<GuardianControllerBoardModel[]> {
  const { data } = await httpClient.get<GuardianControllerBoardModel[]>(GUARDIAN_CONTROLLER_BOARD_ENDPOINTS.getModels);
  return data;
}

function mapGuardianControllerBoardError(err: unknown): GuardianControllerBoardError {
  if (!(err instanceof AxiosError)) return new GuardianControllerBoardError('unknown');
  if (!err.response) return new GuardianControllerBoardError('network-error');
  const errorCodes = extractErrorCodes(err.response.data);
  const additionalInfo = (err.response.data as { additionalInfo?: unknown } | null)?.additionalInfo;
  const details = typeof additionalInfo === 'string' ? additionalInfo : null;
  if (errorCodes.includes(COMMUNICATION_STATUS_SYNC_IS_NOT_ACTIVE)) return new GuardianControllerBoardError('sync-not-active');
  if (errorCodes.includes(GUARDIAN_CONTROLLER_STATUS_DOOR_MAIN_LOCK_RELAY_IS_REQUIRED)) return new GuardianControllerBoardError('main-lock-relay-required', details);
  if (errorCodes.includes(COMMUNICATION_STATUS_NOT_SUPPORT)) return new GuardianControllerBoardError('not-supported');
  return new GuardianControllerBoardError('unknown', details);
}

export async function sendGuardianControllerHardwareConfig(deviceId: string): Promise<void> {
  try {
    await httpClient.post(GUARDIAN_CONTROLLER_BOARD_ENDPOINTS.sendHardwareConfig(deviceId));
  } catch (err) {
    throw mapGuardianControllerBoardError(err);
  }
}

export async function fullSyncGuardianControllerBoard(deviceId: string): Promise<PersonAndDeviceOperationResult[]> {
  try {
    const { data } = await httpClient.post<PersonAndDeviceOperationResult[]>(GUARDIAN_CONTROLLER_BOARD_ENDPOINTS.fullSync(deviceId));
    return data ?? [];
  } catch (err) {
    throw mapGuardianControllerBoardError(err);
  }
}

/** Opens a door for one passage: it locks again by itself after its own open delay. */
export async function openGuardianControllerDoor(doorId: string): Promise<void> {
  try {
    await httpClient.post(GUARDIAN_CONTROLLER_BOARD_ENDPOINTS.openDoor(doorId));
  } catch (err) {
    throw mapGuardianControllerBoardError(err);
  }
}

export async function openGuardianControllerDoorPermanent(doorId: string): Promise<void> {
  try {
    await httpClient.post(GUARDIAN_CONTROLLER_BOARD_ENDPOINTS.openDoorPermanent(doorId));
  } catch (err) {
    throw mapGuardianControllerBoardError(err);
  }
}

/** Despite the name, "close permanent" is what returns a door from permanent-open (or permanent-lock) back to normal operation. */
export async function returnGuardianControllerDoorToNormal(doorId: string): Promise<void> {
  try {
    await httpClient.post(GUARDIAN_CONTROLLER_BOARD_ENDPOINTS.closeDoorPermanent(doorId));
  } catch (err) {
    throw mapGuardianControllerBoardError(err);
  }
}

export async function lockGuardianControllerDoorPermanent(doorId: string): Promise<void> {
  try {
    await httpClient.post(GUARDIAN_CONTROLLER_BOARD_ENDPOINTS.lockDoorPermanent(doorId));
  } catch (err) {
    throw mapGuardianControllerBoardError(err);
  }
}
