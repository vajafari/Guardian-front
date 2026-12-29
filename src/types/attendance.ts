/**
 * Rows of the traffic reports (GridViewData: PascalCase, "" for an empty value). The building of a traffic is the building of the reader
 * or camera that read it.
 */

/** Who passed and with what. */
interface PassengerGridRow {
  PersonId: string;
  FirstName: string;
  LastName: string;
  NationalId: string;
  RfCardNumber: string;
  CarTitle: string;
  PlateString: string;
  ParkPlaceGroupTitle: string;
  BuildingTitle: string;
}

/** One traffic: when, and the device or the camera that read it. */
interface PassGridRow extends PassengerGridRow {
  AttendanceDateTime: string;
  DeviceId: string;
  DeviceTitle: string;
  DoorTitle: string;
  CameraId: string;
  CameraTitle: string;
  AttendanceSource: number;
}

export interface AttendanceGridRow extends PassGridRow {
  Id: string;
  PersonCurrentNumberOnDevice: number | '';
  DeviceTypeTitle: string;
  /** '' = read by a plate camera, or typed by hand. */
  VerificationStyle: number | '';
  IoType: number;
}

export interface InvalidAttendanceGridRow extends PassGridRow {
  Id: string;
  PersonCurrentNumberOnDevice: number | '';
  DeviceTypeTitle: string;
  VerificationStyle: number | '';
  IoType: number | '';
  /** Why it was refused: a code of `data/refusalReasons`. */
  ValidateResult: number;
  /** Typed by the users of the report. */
  AttendanceDescription: string;
}

/** A car that is in a parking now: its entrance. */
export interface CarInParkingGridRow extends PassGridRow {
  /** Id of the pair of entrance and exit. */
  Id: number;
  /** Id of the entrance. */
  AttendanceId: string;
  ParkingTitle: string;
}

/** A pair of entrance and exit of a car in one parking; either of them may be missing. */
export interface ParkingAttendanceGridRow extends PassengerGridRow {
  Id: number;
  PersonCurrentNumberOnDevice: number | '';
  ParkingTitle: string;
  EntranceAttendanceId: string;
  EntranceAttendanceDateTime: string;
  EntranceDeviceId: string;
  EntranceDeviceTitle: string;
  EntranceDoorTitle: string;
  EntranceCameraId: string;
  EntranceCameraTitle: string;
  EntranceAttendanceSource: number | '';
  ExitAttendanceId: string;
  ExitAttendanceDateTime: string;
  ExitDeviceId: string;
  ExitDeviceTitle: string;
  ExitDoorTitle: string;
  ExitCameraId: string;
  ExitCameraTitle: string;
  ExitAttendanceSource: number | '';
}

/** An event that a board or a reader reported (DeviceLog/GridViewData). */
export interface DeviceLogGridRow {
  Id: string;
  LogDateTime: string;
  /** `data/deviceEvents`. */
  LogType: number;
  DeviceNumber: number;
  DeviceTitle: string;
  DoorTitle: string;
  /** The building of the door. */
  BuildingTitle: string;
  ProducerNumber: number;
  SdkVersion: number;
  PersonId: string;
  PersonNumberOnDevice: number | '';
  FirstName: string;
  LastName: string;
  /** Typed by the users of the report. */
  Description: string;
}
