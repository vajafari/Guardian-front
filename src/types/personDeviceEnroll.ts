import { PRODUCER_SUPREMA, type DeviceFullInfo, type DeviceType, type Producer } from './device';

export { PRODUCER_SUPREMA };

/** ProducerEnumeration (flags): the device makers the backend knows. */
export type EnrollProducer = Producer;
export const PRODUCER_ZK = 1;
export const PRODUCER_VIRDI = 4;
export const PRODUCER_TIMY = 8;
/** A template of producer "All" is used by every producer that has none of its own (backend resync fallback). */
export const PRODUCER_ALL = 32767;

/** SdkVersionEnumeration: only Suprema has two SDKs; every other producer is SDK 1. */
export type SdkVersion = 1 | 2;

/**
 * Row from PersonDeviceEnrollData/GetDeviceEnrollDataById: the person's hardware settings.
 * deviceId null = the general row of one producer + SDK (used on all its devices); otherwise the row of one device.
 */
export interface PersonDeviceEnroll {
  id: string;
  personId: string;
  deviceId: string | null;
  producerNumber: EnrollProducer;
  sdkVersion: SdkVersion;
  isDisabledOnHardware: boolean | null;
  devicePassword: string | null;
  privilege: number | null;
  verificationStyle: number | null;
  rfCardNumber: string | null;
}

/** Body of SaveGeneral / Add / Update (the same DtoPersonDeviceEnrollData). */
export type PersonDeviceEnrollPayload = PersonDeviceEnroll;

/** Row from PersonDeviceEnrollData/GetVisibleImagesById (a DtoPersonTemplate of type VisibleLight). */
export interface PersonVisibleLightImage {
  id: string;
  producerNumber: EnrollProducer | typeof PRODUCER_ALL;
  templateIndex: number;
  /** The image bytes, base64. */
  templateData: string | null;
  insertedAt: string;
  updatedAt: string | null;
}

/** The producer + SDK of a device, from its device type. */
export function deviceProfile(device: DeviceFullInfo | undefined, deviceTypes: readonly DeviceType[]) {
  const type = deviceTypes.find((deviceType) => deviceType.id === device?.deviceTypeId);
  return type ? { producer: type.producerNumber, sdkVersion: type.sdkVersion } : null;
}

/** The enumeration a producer + SDK uses for one field; the labels are i18n keys `persons.device.<kind>.<scheme>.<value>`. */
export type EnrollScheme = 'zk' | 'suprema1' | 'suprema2' | 'virdi' | 'timy';

export function enrollScheme(producer: number, sdkVersion: number): EnrollScheme | null {
  switch (producer) {
    case PRODUCER_ZK: return 'zk';
    case PRODUCER_SUPREMA: return sdkVersion === 2 ? 'suprema2' : 'suprema1';
    case PRODUCER_VIRDI: return 'virdi';
    case PRODUCER_TIMY: return 'timy';
    default: return null;
  }
}

/** The verification styles the backend accepts (PersonComponent.LogicalValidationVerificationStyleAndPrivilege). Virdi uses flags. */
export const VERIFICATION_STYLES: Record<Exclude<EnrollScheme, 'virdi'>, readonly number[]> = {
  zk: [0, 128, 129, 130, 131, 132, 133, 134, 135, 136, 137, 138, 139, 140, 141, 142, 143, 144, 145, 146, 147, 148, 300, 301, 302, 303, 304],
  suprema1: [0, 1, 2, 3, 4, 5],
  suprema2: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 512, 513, 514, 515, 516],
  timy: [0],
};

/** VirdiVerificationStyleEnumeration flags; IsAndOperation (1) = every chosen method is needed together. */
export const VIRDI_AND_OPERATION = 1;
export const VIRDI_METHOD_FLAGS = [2, 4, 8, 16, 32] as const;

export const PRIVILEGES: Record<EnrollScheme, readonly number[]> = {
  zk: [0, 2, 14],
  suprema1: [0, 1],
  suprema2: [0, 1, 2, 3],
  virdi: [0, 1],
  timy: [0, 1, 2, 3],
};

export type PersonDeviceEnrollErrorCode =
  | 'producer-not-licensed'
  | 'producer-invalid'
  | 'verification-style-invalid'
  | 'privilege-invalid'
  | 'device-required'
  | 'device-not-allowed'
  | 'device-not-found'
  | 'person-not-found'
  | 'forbidden'
  | 'network-error'
  | 'unknown';

export class PersonDeviceEnrollError extends Error {
  code: PersonDeviceEnrollErrorCode;

  constructor(code: PersonDeviceEnrollErrorCode) {
    super(code);
    this.code = code;
    this.name = 'PersonDeviceEnrollError';
  }
}
