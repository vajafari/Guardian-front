import { DEVICE_PRODUCERS, PRODUCER_SUPREMA, type DeviceType } from './device';

/**
 * The licence of this installation and how much of it is in use (GeneralInfo/GetApplicationInfo, backend ApplicationEmbeddedInfo).
 * Read when the app starts, without a token, and again when the licence tab of the settings opens.
 */
export interface ApplicationInfo {
  /** ModuleEnumeration flags: the licensed modules. */
  modules: number;
  serialNumber: number;
  customerNumber: string | null;
  customerName: string | null;
  /** When the licence was issued (an instant); null = the server runs without a licence file (development only). */
  licenseIssueDate: string | null;
  /** Last day of the licence (a date without time); null = the licence does not end. */
  expireDate: string | null;
  /** Most persons the licence allows. */
  personCount: number;
  /** Active persons now. */
  usedPersonCount: number;
  /** Most active devices the licence allows. */
  deviceCount: number;
  /** Active devices now. */
  usedDeviceCount: number;
  /** Most devices, active and inactive together, the licence allows. */
  totalDeviceCount: number;
  /** All devices now, active and inactive. */
  usedTotalDeviceCount: number;
  /** Licensed Suprema SDK versions (SdkVersionEnumeration: 1, 2). */
  supremaProducerVersions: number[];
  /** AccountingModeEnumeration: 1 simple, 2 advanced. */
  accountingMode: number;
  /** ProducerEnumeration flags of the licensed device producers; absent while the backend does not send it. */
  activeProducers?: number;
  /** Without the address of the company server the licence is updated only with a file. */
  isLicenseServerAddressSet: boolean;
}

/** ModuleEnumeration flags, in the order they are listed; labels in applicationInfo.modules.<flag>. */
export const APPLICATION_MODULES = [1, 2, 4, 8, 16, 64, 256] as const;
export const MODULE_ACCOUNTING = 2;
export const MODULE_VISITOR = 8;
export const MODULE_ELEVATOR = 16;
export const MODULE_PARKING = 256;

/** ProducerEnumeration flags; labels in applicationInfo.producers.<flag>. */
export const APPLICATION_PRODUCERS = DEVICE_PRODUCERS;

export function hasFlag(flags: number, flag: number): boolean {
  return (flags & flag) === flag;
}

export function matchesDeviceLicence(
  type: Pick<DeviceType, 'producerNumber' | 'sdkVersion'>,
  activeProducers: number | null,
  supremaVersions?: readonly number[],
): boolean {
  if (!DEVICE_PRODUCERS.includes(type.producerNumber)) return false;
  if (activeProducers !== null && !hasFlag(activeProducers, type.producerNumber)) return false;
  return type.producerNumber !== PRODUCER_SUPREMA || supremaVersions === undefined || supremaVersions.includes(type.sdkVersion);
}
