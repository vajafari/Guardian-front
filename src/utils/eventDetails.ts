import type { TFunction } from 'i18next';
import { REFUSAL_REASONS } from '../data/refusalReasons';
import type {
  AttendanceGridRow,
  CarInParkingGridRow,
  DeviceLogGridRow,
  InvalidAttendanceGridRow,
  ParkingAttendanceGridRow,
} from '../types/attendance';
import type { EventDetails, MonitoringSourceKind } from '../types/eventDetails';
import { REFUSED_TRAFFIC, type Traffic } from '../types/trafficMonitoring';

const ENTRY = 1;
const EXIT = 2;

/** Why a passage was refused, as text; an unlisted code is shown as its number. */
export function refusalReasonText(t: TFunction, code: number): string {
  return t(`refusalReasons.${REFUSAL_REASONS.includes(code) ? code : 'other'}`, { code });
}

const personText = (number: number | '', firstName: string, lastName: string) =>
  [number || '', [firstName, lastName].filter(Boolean).join(' ')].filter(Boolean).join(' - ');

/** What the four traffic reports have under the same names. */
function passDetails(row: AttendanceGridRow | InvalidAttendanceGridRow | CarInParkingGridRow | ParkingAttendanceGridRow, personNumber: number | '') {
  return {
    personId: row.PersonId,
    person: personText(personNumber, row.FirstName, row.LastName),
    nationalId: row.NationalId,
    cardNumber: row.RfCardNumber,
    building: row.BuildingTitle,
    car: row.CarTitle,
    plate: row.PlateString,
    parkPlaceGroup: row.ParkPlaceGroupTitle,
  };
}

export function attendanceDetails(row: AttendanceGridRow): EventDetails {
  return {
    kind: 'attendance',
    id: row.Id,
    dateTime: row.AttendanceDateTime,
    ...passDetails(row, row.PersonCurrentNumberOnDevice),
    device: row.DeviceTitle,
    deviceType: row.DeviceTypeTitle,
    door: row.DoorTitle,
    camera: row.CameraTitle,
    ioType: row.IoType,
    verificationStyle: row.VerificationStyle,
    source: row.AttendanceSource,
  };
}

export function invalidAttendanceDetails(row: InvalidAttendanceGridRow): EventDetails {
  return {
    kind: 'invalidAttendance',
    id: row.Id,
    dateTime: row.AttendanceDateTime,
    ...passDetails(row, row.PersonCurrentNumberOnDevice),
    device: row.DeviceTitle,
    deviceType: row.DeviceTypeTitle,
    door: row.DoorTitle,
    camera: row.CameraTitle,
    ioType: row.IoType,
    verificationStyle: row.VerificationStyle,
    source: row.AttendanceSource,
    refusalReason: row.ValidateResult,
    description: row.AttendanceDescription,
  };
}

export function carInParkingDetails(row: CarInParkingGridRow): EventDetails {
  return {
    kind: 'parkingAttendance',
    id: row.AttendanceId,
    dateTime: row.AttendanceDateTime,
    ...passDetails(row, ''),
    parking: row.ParkingTitle,
    device: row.DeviceTitle,
    door: row.DoorTitle,
    camera: row.CameraTitle,
    ioType: ENTRY,
    source: row.AttendanceSource,
  };
}

/** The entrance or the exit of a parking pair; null when the pair has none, or it was typed by hand (no device and no camera). */
export function parkingAttendanceDetails(row: ParkingAttendanceGridRow, side: 'entrance' | 'exit'): EventDetails | null {
  const pass = side === 'entrance'
    ? {
        id: row.EntranceAttendanceId, dateTime: row.EntranceAttendanceDateTime, isRead: !!(row.EntranceDeviceId || row.EntranceCameraId),
        device: row.EntranceDeviceTitle, door: row.EntranceDoorTitle, camera: row.EntranceCameraTitle, source: row.EntranceAttendanceSource,
      }
    : {
        id: row.ExitAttendanceId, dateTime: row.ExitAttendanceDateTime, isRead: !!(row.ExitDeviceId || row.ExitCameraId),
        device: row.ExitDeviceTitle, door: row.ExitDoorTitle, camera: row.ExitCameraTitle, source: row.ExitAttendanceSource,
      };
  const { isRead, ...details } = pass;
  if (!details.id || !isRead) return null;
  return {
    kind: 'parkingAttendance',
    ...passDetails(row, row.PersonCurrentNumberOnDevice),
    parking: row.ParkingTitle,
    ...details,
    ioType: side === 'entrance' ? ENTRY : EXIT,
  };
}

export function deviceEventDetails(row: DeviceLogGridRow): EventDetails {
  return {
    kind: 'deviceEvent',
    id: row.Id,
    dateTime: row.LogDateTime,
    eventType: row.LogType,
    personId: row.PersonId,
    person: [row.FirstName, row.LastName].filter(Boolean).join(' '),
    personNumberOnDevice: row.PersonNumberOnDevice,
    building: row.BuildingTitle,
    door: row.DoorTitle,
    device: `${row.DeviceNumber} - ${row.DeviceTitle}`,
    producer: { number: row.ProducerNumber, sdkVersion: row.SdkVersion },
    description: row.Description,
  };
}

export function monitoringTrafficKind({ result }: Traffic): MonitoringSourceKind {
  return result === REFUSED_TRAFFIC ? 'monitoringInvalidAttendance' : 'monitoringAttendance';
}

export function monitoringTrafficDetails(traffic: Traffic): EventDetails {
  return {
    kind: monitoringTrafficKind(traffic),
    id: traffic.id,
    dateTime: traffic.dateTime,
    personId: traffic.personId,
    person: personText(traffic.personNumber, traffic.fullName, ''),
    position: traffic.position,
    cardNumber: traffic.cardNumber,
    building: traffic.building,
    door: traffic.door,
    device: traffic.device,
    camera: traffic.camera,
    car: traffic.car,
    plate: traffic.plate,
    ioType: traffic.ioType,
    verificationStyle: traffic.verificationStyle,
    source: traffic.source,
    refusalReason: traffic.refusalReason === '' ? undefined : traffic.refusalReason,
  };
}
