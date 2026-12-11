/**
 * The licence settings of this installation (GeneralInfo/GetApplicationInfo, backend ApplicationEmbeddedInfo).
 * Read once when the app starts, without a token.
 */
export interface ApplicationInfo {
  /** ModuleEnumeration flags: the licensed modules. */
  modules: number;
  serialNumber: number;
  customerName: string | null;
  /** Last day of the licence (a date without time); null = the licence does not end. */
  expireDate: string | null;
  /** Most persons the licence allows. */
  personCount: number;
  /** Most active devices the licence allows. */
  deviceCount: number;
  /** Most devices, active and inactive together, the licence allows. */
  totalDeviceCount: number;
  /** Licensed Suprema SDK versions (SdkVersionEnumeration: 1, 2). */
  supremaProducerVersions: number[];
  /** AccountingModeEnumeration: 1 simple, 2 advanced. */
  accountingMode: number;
  /** ProducerEnumeration flags of the licensed device producers; absent while the backend does not send it. */
  activeProducers?: number;
}

/** ModuleEnumeration flags, in the order they are listed; labels in applicationInfo.modules.<flag>. */
export const APPLICATION_MODULES = [1, 2, 4, 8, 16, 32, 64, 256] as const;

/** ProducerEnumeration flags (Zk, Suprema, Virdi, Timy, PouyaFanavaran, Guardian); labels in applicationInfo.producers.<flag>. */
export const APPLICATION_PRODUCERS = [1, 2, 4, 8, 16, 32] as const;

export function hasFlag(flags: number, flag: number): boolean {
  return (flags & flag) === flag;
}
