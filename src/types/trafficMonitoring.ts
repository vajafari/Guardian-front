import type { GridColumnLayout } from '../utils/gridProfile';

/** MonitoringEventTypeEnumeration of a traffic: 1 = the person was let in, 2 = refused. */
export type TrafficResult = 1 | 2;
export const ALLOWED_TRAFFIC: TrafficResult = 1;
export const REFUSED_TRAFFIC: TrafficResult = 2;
export const TRAFFIC_RESULTS: readonly TrafficResult[] = [ALLOWED_TRAFFIC, REFUSED_TRAFFIC];

/** AttendanceSourceEnumeration: 1 device, 2 plate camera, 3 typed by hand, 4 device that asks the server. */
export const TRAFFIC_SOURCES: readonly number[] = [1, 2, 3, 4];
export const PLATE_CAMERA_SOURCE = 2;

/** IoTypeEnumeration of a pass through an exit door. The others: 0 no direction, 1 entry, 3 a door that works both ways. */
export const EXIT_DIRECTION = 2;

interface TrafficMessageData {
  attendance: {
    id: string;
    attendanceDateTime: string;
    /** A plate camera gives the same one to all its readings of a car that stands in front of it. */
    attendanceUniqueId: string | null;
    doorUsage: number;
    attendanceSource: number;
    /** The direction of the door. 0 or null = the door has none, or the device that reported the traffic is the reader of no door. */
    ioType: number | null;
    plateString: string | null;
    /** Only of a passage that was let in. */
    verificationStyle?: number | null;
    /** Only of a refused one: `refusalReasons`. */
    validateResult?: number;
    /** Only of a refused one. */
    rfCardNumber?: string | null;
  };
  /** Always there; without an id and names when nobody was recognised. */
  personInfo: {
    personId: string | null;
    personNumberOnDevice: number | null;
    firstName: string | null;
    lastName: string | null;
    positionTitle: string | null;
  };
  cameraInfo: { cameraId: string; cameraTitle: string } | null;
  /** The device that reported it: the board, or a reader with its own log. */
  deviceInfo: { deviceId: string; deviceTitle: string } | null;
  doorInfo: { doorId: string; doorTitle: string; readerDeviceId: string | null } | null;
  buildingInfo: { buildingId: string; buildingTitle: string } | null;
  carInfo: { title: string; plateString: string; tagNumber: string | null } | null;
}

/** One traffic as `Attendance/GetLatestRecordsForMonitoring` answers it and as the live hub sends it (`transferIoEvent`). */
export interface TrafficMessage {
  eventType: number;
  validAttendanceEventData: TrafficMessageData | null;
  invalidAttendanceEventData: TrafficMessageData | null;
}

/**
 * One traffic of the monitoring page, flat: its fields are the columns of the table and the lines of a card. `''` = it has no such value.
 */
export interface Traffic {
  id: string;
  result: TrafficResult;
  /** The moment of the passage as UTC ISO text, so live and stored ones sort together. */
  dateTime: string;
  uniqueId: string;
  personId: string;
  fullName: string;
  personNumber: number | '';
  position: string;
  /** `attendanceReports.ioTypes`. */
  ioType: number | '';
  /** `refusalReasons`. */
  refusalReason: number | '';
  /** `attendanceReports.verificationStyles`; 0 = unknown. */
  verificationStyle: number | '';
  cardNumber: string;
  /** `buildingDoors.usages`. */
  usage: number;
  /** `attendanceReports.sources`. */
  source: number;
  buildingId: string;
  building: string;
  doorId: string;
  door: string;
  readerDeviceId: string;
  deviceId: string;
  device: string;
  cameraId: string;
  camera: string;
  plate: string;
  car: string;
  carTag: string;
}

/** Which traffics the page shows. An empty list = that filter is not used. */
export interface TrafficFilters {
  buildingIds: string[];
  doorIds: string[];
  /** Boards and readers: a traffic counts for the device that reported it and for the reader of its door. */
  deviceIds: string[];
  usages: number[];
  sources: number[];
  ioTypes: number[];
  results: number[];
}

export type TrafficView = 'cards' | 'table';
export const TRAFFIC_VIEWS: readonly TrafficView[] = ['cards', 'table'];

export type TrafficCardSize = 'small' | 'medium' | 'large';
export const TRAFFIC_CARD_SIZES: readonly TrafficCardSize[] = ['small', 'medium', 'large'];

/** How many of the last traffics the page keeps; the backend gives at most 100. */
export const TRAFFIC_COUNTS: readonly number[] = [10, 20, 30, 50, 75, 100];

/** The user's own view of the page, kept in their profile. */
export interface TrafficMonitoringSettings {
  view: TrafficView;
  cardSize: TrafficCardSize;
  count: number;
  isFilterBarOpen: boolean;
  filters: TrafficFilters;
  /** Which fields are shown, and in which order; the cards and the table share it. Empty = the page's own choice. */
  fields: GridColumnLayout;
}

/** The connection that brings the traffics at the moment they happen. */
export type LiveTrafficStatus = 'connecting' | 'live' | 'offline';
