export interface GuardianControllerBoardCapacity {
  doorCount: number;
  relayCount: number;
  ioPortCount: number;
  wiegandCount: number;
}

export interface GuardianControllerBoardModel extends GuardianControllerBoardCapacity {
  deviceTypeId: string;
  deviceTypeNumber: number;
  title: string;
}

/** Item of GuardianControllerBoard/FullSync response (camelCase) — matches DtoPersonAndDeviceOperationResult; operationResult 0 = Successful. */
export interface PersonAndDeviceOperationResult {
  personId: string;
  personNumberOnDevice: number;
  firstName: string | null;
  lastName: string | null;
  deviceId: string | null;
  deviceTitle: string | null;
  operationResult: number;
}

export type GuardianControllerBoardErrorCode =
  | 'sync-not-active'
  | 'door-settings-required'
  | 'main-lock-relay-required'
  | 'not-supported'
  | 'network-error'
  | 'unknown';

export class GuardianControllerBoardError extends Error {
  code: GuardianControllerBoardErrorCode;
  /** Backend's additionalInfo — for the two door-config errors it's the offending door numbers; otherwise a raw technical message. */
  details: string | null;
  constructor(code: GuardianControllerBoardErrorCode, details: string | null = null) {
    super(code);
    this.code = code;
    this.details = details;
    this.name = 'GuardianControllerBoardError';
  }
}
