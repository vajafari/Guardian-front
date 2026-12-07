/** GuardianControllerGpioTypeEnumeration — IoPort's role. DoorContact/ExitButton need a DoorId; the rest don't. AuxOutput is the only output value. */
export type GpioType = 1 | 2 | 3 | 4 | 5 | 6; // 1 DoorContact, 2 FireDetector, 3 GlassBreak, 4 ExitButton, 5 SmokeDetector, 6 AuxOutput

/** GuardianControllerContactTypeEnumeration — shared by IoPort and Relay (Wiegand has no contact type). */
export type ContactType = 1 | 2; // 1 NormallyOpen, 2 NormallyClosed

/** GuardianControllerRelayTypeEnumeration. */
export type RelayType = 1 | 2 | 3; // 1 MainLock, 2 AlarmBuzzer, 3 AuxDevice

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
  contactType: ContactType;
  description: string | null;
  isActive: boolean;
}

/** GET GuardianControllerIoPort/GetAll/{deviceId} item and GridViewData row (camelCase for GetAll, PascalCase for GridView — same field set, two call sites use each). */
export interface IoPortFullInfo extends IoPort {
  deviceNumber: number;
  deviceTitle: string;
  locationId: string;
  locationTitle: string;
  doorNumber: number | null;
  doorTitle: string | null;
}

/** GuardianControllerIoPort/GridViewData row — PascalCase, matches DtoGuardianControllerIoPortFullInfo. */
export interface IoPortGridRow {
  Id: string;
  IoNumber: number;
  Title: string;
  GpioType: GpioType;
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
  description: string | null;
  isActive: boolean;
}

export interface RelayFullInfo extends Relay {
  deviceNumber: number;
  deviceTitle: string;
  locationId: string;
  locationTitle: string;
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
  locationId: string;
  locationTitle: string;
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
