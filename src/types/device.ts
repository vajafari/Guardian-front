import type { InstallPlace, InstallPlaceTitles } from './building';

/** DeviceConnectionModeEnumeration: 1 Standalone, 2 Push. */
export type ConnectionMode = 1 | 2;
/** A standalone board never asks the server while somebody passes, so the car rules of a parking door are not checked. */
export const STANDALONE_CONNECTION: ConnectionMode = 1;
export const PUSH_CONNECTION: ConnectionMode = 2;

/** TimeZonesEnumeration raw numeric values (e.g. 330 = Tehran, UTC+03:30). */
export type TimeZone = number;

/** ProducerEnumeration: 1 ZK, 2 Suprema, 4 Virdi, 8 Timy, 16 Guardian, 32 other. */
export const DEVICE_PRODUCERS = [1, 2, 4, 8, 16, 32] as const;
export type Producer = typeof DEVICE_PRODUCERS[number];
export const PRODUCER_ZK: Producer = 1;
export const PRODUCER_SUPREMA: Producer = 2;
export const PRODUCER_VIRDI: Producer = 4;
export const PRODUCER_TIMY: Producer = 8;
export const PRODUCER_GUARDIAN: Producer = 16;
/** The simple readers: an antenna, a card reader, a QR reader, a keypad, or several of them in one device. */
export const PRODUCER_OTHER: Producer = 32;

/** Every device is one of two kinds. A Guardian `board` has the doors. Every other device is a `reader`, which is chosen for a door. */
export type DeviceKind = 'board' | 'reader';

export function deviceKindOf(producer: number): DeviceKind {
  return producer === PRODUCER_GUARDIAN ? 'board' : 'reader';
}

/**
 * A simple reader is wired to a board and the server never connects to it. It has no IP address, port or password, and nothing to
 * configure. Every other device has them.
 */
export function hasNetworkAddress(producer: number | undefined): boolean {
  return producer !== PRODUCER_OTHER;
}

/** Read-only catalog row from GET /api/core/DeviceType/GetAllDeviceTypes. */
export interface DeviceType {
  id: string;
  title: string;
  producerNumber: Producer;
  /** SdkVersionEnumeration: 2 only for Suprema's second SDK. */
  sdkVersion: 1 | 2;
  /** Whether people are stored on the device. When they are not, the sync leaves it out and a person has no settings for it. */
  hasUserStorage: boolean;
}

/** The fields of the device itself, without the titles that come from other tables. */
export interface Device extends InstallPlace {
  id: string;
  deviceNumber: number;
  deviceTypeId: string;
  title: string;
  isActive: boolean;
  serialNumber: string | null;
  devicePassword: string | null;
  connectionMode: ConnectionMode;
  deviceIp: string | null;
  /** The yes/no settings of the device as JSON text; read and written by utils/deviceSettings.ts. */
  deviceSettingInJson: string | null;
  tcpPort: number;
  connectTimeout: number;
  timeZone: TimeZone;
  deviceDescription: string | null;
}

/** A device with its display titles: GridViewData (mapped) and POST /api/core/Device/GetFullInfoByIds. */
export interface DeviceFullInfo extends Device, InstallPlaceTitles {
  deviceTypeTitle: string;
  producerNumber: Producer;
  /** `DeviceType.hasUserStorage` of its type. */
  hasUserStorage: boolean;
  /** `floorActualNumber` of its floor: the floors of a building are listed in this order. */
  buildingFloorActualNumber: number | null;
  /** The door whose reader this device is; empty for a board, and for a reader that no door has chosen. */
  doorId: string | null;
  doorTitle: string | null;
}

/** Row of GET /api/core/Device/GetAllWithoutPassword. */
export type DeviceListItem = Omit<DeviceFullInfo, 'devicePassword' | 'deviceIp' | 'deviceSettingInJson'>;

/** Body of POST /api/core/Device/Save/{editMode}. ConnectionType is always 1 (Ethernet, the enum's only value). */
export interface DevicePayload extends Device {
  connectionType: 1;
  /** NOT NULL in the database: "{}" when nothing is set. */
  deviceSettingInJson: string;
}

export type DeviceErrorCode =
  | 'missing-fields'
  | 'number-invalid'
  | 'title-invalid'
  | 'ip-invalid'
  | 'tcp-port-invalid'
  | 'connect-timeout-invalid'
  | 'serial-number-too-long'
  | 'device-password-too-long'
  | 'description-too-long'
  | 'device-type-not-found'
  | 'device-type-not-licensed'
  | 'building-not-found'
  | 'floor-not-in-building'
  | 'not-found'
  | 'connection-mode-invalid'
  | 'serial-number-must-be-unique'
  | 'device-number-already-exists'
  | 'device-limit-reached'
  | 'type-or-building-cannot-change'
  | 'not-in-place-of-camera'
  | 'has-doors-or-ports'
  | 'in-use'
  | 'network-error'
  | 'unknown';

export class DeviceError extends Error {
  code: DeviceErrorCode;

  constructor(code: DeviceErrorCode) {
    super(code);
    this.code = code;
    this.name = 'DeviceError';
  }
}
