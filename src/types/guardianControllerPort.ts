/** GuardianControllerGpioTypeEnumeration: what is connected to an IO port. */
export type GpioType = 1 | 2 | 3 | 4 | 5 | 6; // 1 DoorContact, 2 FireDetector, 3 GlassBreak, 4 ExitButton, 5 SmokeDetector, 6 AuxOutput
export const GPIO_TYPE_OPTIONS: readonly GpioType[] = [1, 2, 3, 4, 5, 6];
/** The contact and the exit button of a door. Only an IO port of these types has a door, and it always has one; the others belong to the whole board. */
export const DOOR_GPIO_TYPES: readonly GpioType[] = [1, 4];

/** GuardianControllerIoDirectionEnumeration: a detector or a button sends its signal to the board, and the auxiliary output gets one from it. */
export type IoDirection = 1 | 2; // 1 Input, 2 Output

/** The direction of an IO port follows from its type, so it is never chosen. The server works it out in the same way. */
export function ioDirectionOf(gpioType: GpioType): IoDirection {
  return gpioType === 6 ? 2 : 1;
}

/** GuardianControllerContactTypeEnumeration — shared by IoPort and Relay (Wiegand has no contact type). */
export type ContactType = 1 | 2; // 1 NormallyOpen, 2 NormallyClosed
export const CONTACT_TYPE_OPTIONS: readonly ContactType[] = [1, 2];

/** GuardianControllerRelayTypeEnumeration. */
export type RelayType = 1 | 2 | 3; // 1 MainLock, 2 AlarmBuzzer, 3 AuxDevice
export const RELAY_TYPE_OPTIONS: readonly RelayType[] = [1, 2, 3];

/** GuardianControllerWiegandDataTypeEnumeration. */
export type WiegandDataType = 1 | 2; // 1 CardNumber, 2 UserId

// ---------------------------------------------------------------------------
// IoPort
// ---------------------------------------------------------------------------

/** GET GuardianControllerIoPort/GetById response — camelCase, matches DtoGuardianControllerIoPort. */
export interface IoPort {
  id: string;
  deviceId: string;
  doorId: string | null;
  ioNumber: number;
  title: string;
  gpioType: GpioType;
  ioDirection: IoDirection;
  contactType: ContactType;
  description: string | null;
  isActive: boolean;
}

/** GET GuardianControllerIoPort/GetAll/{deviceId} item and GridViewData row (camelCase for GetAll, PascalCase for GridView — same field set, two call sites use each). */
export interface IoPortFullInfo extends IoPort {
  deviceNumber: number;
  deviceTitle: string;
  buildingId: string;
  buildingTitle: string;
  doorNumber: number | null;
  doorTitle: string | null;
}

/** GuardianControllerIoPort/GridViewData row — PascalCase, matches DtoGuardianControllerIoPortFullInfo. */
export interface IoPortGridRow {
  Id: string;
  IoNumber: number;
  Title: string;
  GpioType: GpioType;
  IoDirection: IoDirection;
  ContactType: ContactType;
  IsActive: boolean;
  DeviceNumber: number;
  DeviceTitle: string;
  DoorNumber: number | null;
  DoorTitle: string | null;
}

/** POST GuardianControllerIoPort/Save/{editMode} body — matches GuardianControllerIoPortSaveModel. */
export interface IoPortSavePayload {
  id: string;
  deviceId: string;
  doorId: string | null;
  ioNumber: number;
  title: string;
  gpioType: GpioType;
  contactType: ContactType;
  description: string | null;
  isActive: boolean;
}

export type IoPortErrorCode =
  | 'title-invalid'
  | 'gpio-type-invalid'
  | 'contact-type-invalid'
  | 'number-invalid'
  | 'number-out-of-board-model'
  | 'number-duplicate'
  | 'door-required'
  | 'door-wrong-board'
  | 'gpio-type-must-be-unique-per-door'
  | 'gpio-type-can-not-have-door'
  | 'not-found'
  | 'network-error'
  | 'unknown';

export class IoPortError extends Error {
  code: IoPortErrorCode;
  constructor(code: IoPortErrorCode) {
    super(code);
    this.code = code;
    this.name = 'IoPortError';
  }
}

// ---------------------------------------------------------------------------
// Relay
// ---------------------------------------------------------------------------

/** GET GuardianControllerRelay/GetById response — camelCase, matches DtoGuardianControllerRelay. */
export interface Relay {
  id: string;
  deviceId: string;
  doorId: string;
  relayNumber: number;
  title: string;
  relayType: RelayType;
  contactType: ContactType;
  /** How many seconds the relay stays on. Null means as long as the lock of its door stays open (`doorUnlockDuration`). */
  activationDuration: number | null;
  description: string | null;
  isActive: boolean;
}

export interface RelayFullInfo extends Relay {
  deviceNumber: number;
  deviceTitle: string;
  buildingId: string;
  buildingTitle: string;
  doorNumber: number | null;
  doorTitle: string | null;
}

/** GuardianControllerRelay/GridViewData row — PascalCase, matches DtoGuardianControllerRelayFullInfo. */
export interface RelayGridRow {
  Id: string;
  RelayNumber: number;
  Title: string;
  RelayType: RelayType;
  ContactType: ContactType;
  ActivationDuration: number | null;
  IsActive: boolean;
  DeviceNumber: number;
  DeviceTitle: string;
  DoorNumber: number | null;
  DoorTitle: string | null;
}

/** POST GuardianControllerRelay/Save/{editMode} body — matches GuardianControllerRelaySaveModel. */
export interface RelaySavePayload {
  id: string;
  deviceId: string;
  doorId: string;
  relayNumber: number;
  title: string;
  relayType: RelayType;
  contactType: ContactType;
  /** How many seconds the relay stays on. Null means as long as the lock of its door stays open (`doorUnlockDuration`). */
  activationDuration: number | null;
  description: string | null;
  isActive: boolean;
}

export type RelayErrorCode =
  | 'title-invalid'
  | 'relay-type-invalid'
  | 'contact-type-invalid'
  | 'number-invalid'
  | 'number-out-of-board-model'
  | 'number-duplicate'
  | 'door-required'
  | 'door-wrong-board'
  | 'relay-type-must-be-unique-per-door'
  | 'activation-duration-invalid'
  | 'not-found'
  | 'network-error'
  | 'unknown';

export class RelayError extends Error {
  code: RelayErrorCode;
  constructor(code: RelayErrorCode) {
    super(code);
    this.code = code;
    this.name = 'RelayError';
  }
}

// ---------------------------------------------------------------------------
// Wiegand
// ---------------------------------------------------------------------------

/** GET GuardianControllerWiegand/GetById response — camelCase, matches DtoGuardianControllerWiegand. */
export interface Wiegand {
  id: string;
  deviceId: string;
  doorId: string;
  wiegandNumber: number;
  title: string;
  wiegandDataType: WiegandDataType;
  description: string | null;
  isActive: boolean;
}

export interface WiegandFullInfo extends Wiegand {
  deviceNumber: number;
  deviceTitle: string;
  buildingId: string;
  buildingTitle: string;
  doorNumber: number | null;
  doorTitle: string | null;
}

/** GuardianControllerWiegand/GridViewData row — PascalCase, matches DtoGuardianControllerWiegandFullInfo. */
export interface WiegandGridRow {
  Id: string;
  WiegandNumber: number;
  Title: string;
  WiegandDataType: WiegandDataType;
  IsActive: boolean;
  DeviceNumber: number;
  DeviceTitle: string;
  DoorNumber: number | null;
  DoorTitle: string | null;
}

/** POST GuardianControllerWiegand/Save/{editMode} body — matches GuardianControllerWiegandSaveModel. */
export interface WiegandSavePayload {
  id: string;
  deviceId: string;
  doorId: string;
  wiegandNumber: number;
  title: string;
  wiegandDataType: WiegandDataType;
  description: string | null;
  isActive: boolean;
}

export type WiegandErrorCode =
  | 'title-invalid'
  | 'data-type-invalid'
  | 'number-invalid'
  | 'number-out-of-board-model'
  | 'number-duplicate'
  | 'door-required'
  | 'door-wrong-board'
  | 'door-can-have-only-one-wiegand'
  | 'not-found'
  | 'network-error'
  | 'unknown';

export class WiegandError extends Error {
  code: WiegandErrorCode;
  constructor(code: WiegandErrorCode) {
    super(code);
    this.code = code;
    this.name = 'WiegandError';
  }
}
