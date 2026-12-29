/** The report that a traffic or an event is opened from. Each has its own endpoints for the files, open to whoever may open that report. */
export type EventSourceKind = 'attendance' | 'invalidAttendance' | 'parkingAttendance' | 'deviceEvent' | MonitoringSourceKind;

/** A traffic of the monitoring page: a passage that was let in, or a refused one. */
export type MonitoringSourceKind = 'monitoringAttendance' | 'monitoringInvalidAttendance';

/** A photo or a movie of a traffic or an event. */
export interface EventFileInfo {
  fileName: string;
  /** The picture that came with the event itself (the reader's or the plate camera's); it is listed first. */
  isMain: boolean;
}

/** One traffic or event for the details dialog. What it does not have is left out, or is empty, and is not shown. */
export interface EventDetails {
  kind: EventSourceKind;
  /** Id of the traffic (of the entrance or the exit of a parking pair) or of the device event. */
  id: string;
  dateTime: string;
  /** Whose personal photo is shown. */
  personId?: string;
  /** Number and name. */
  person?: string;
  position?: string;
  /** The user number that the device reported with an event. */
  personNumberOnDevice?: number | '';
  nationalId?: string;
  cardNumber?: string;
  building?: string;
  device?: string;
  deviceType?: string;
  producer?: { number: number; sdkVersion: number };
  door?: string;
  camera?: string;
  car?: string;
  plate?: string;
  parking?: string;
  parkPlaceGroup?: string;
  /** `attendanceReports.ioTypes`. */
  ioType?: number | '';
  /** `attendanceReports.verificationStyles`; 0 = unknown, not shown. */
  verificationStyle?: number | '';
  /** `attendanceReports.sources`. */
  source?: number | '';
  /** `data/deviceEvents`. */
  eventType?: number;
  /** `data/refusalReasons`. */
  refusalReason?: number;
  description?: string;
}

export type EventDetailsErrorCode = 'not-found' | 'network-error' | 'unknown';

export class EventDetailsError extends Error {
  code: EventDetailsErrorCode;

  constructor(code: EventDetailsErrorCode) {
    super(code);
    this.code = code;
    this.name = 'EventDetailsError';
  }
}
