/** Per-person-per-device sync result returned by several device-dispatching actions (e.g. TempPermission's Send/Delete). */
export interface DtoPersonAndDeviceOperationResult {
  personId: string;
  personNumberOnDevice: number;
  firstName: string | null;
  lastName: string | null;
  deviceId: string | null;
  deviceTitle: string | null;
  /** OperationResultEnumeration numeric code — 0 means success. */
  operationResult: number;
}
