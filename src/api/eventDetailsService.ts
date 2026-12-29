import { AxiosError } from 'axios';
import { httpClient } from './httpClient';
import { ATTENDANCE_ENDPOINTS, DEVICE_LOG_ENDPOINTS } from './config';
import { extractErrorCodes } from './errorCodes';
import { EventDetailsError, type EventDetails, type EventFileInfo, type EventSourceKind } from '../types/eventDetails';
import { ALLOWED_TRAFFIC, REFUSED_TRAFFIC } from '../types/trafficMonitoring';
import { getPersonImage } from './personService';

const ATTENDANCE_STATUS_ATTENDANCE_NOT_FOUND = 12509;
const DEVICE_STATUS_DEVICE_LOG_NOT_FOUND = 13543;

const FILE_ENDPOINTS: Record<EventSourceKind, { filesInfo: (id: string) => string; file: (id: string, fileNameInBase64: string) => string }> = {
  attendance: { filesInfo: ATTENDANCE_ENDPOINTS.filesInfo, file: ATTENDANCE_ENDPOINTS.file },
  invalidAttendance: { filesInfo: ATTENDANCE_ENDPOINTS.invalidFilesInfo, file: ATTENDANCE_ENDPOINTS.invalidFile },
  parkingAttendance: { filesInfo: ATTENDANCE_ENDPOINTS.parkingFilesInfo, file: ATTENDANCE_ENDPOINTS.parkingFile },
  deviceEvent: { filesInfo: DEVICE_LOG_ENDPOINTS.filesInfo, file: DEVICE_LOG_ENDPOINTS.file },
  monitoringAttendance: {
    filesInfo: (id) => ATTENDANCE_ENDPOINTS.monitoringFilesInfo(ALLOWED_TRAFFIC, id),
    file: (id, fileNameInBase64) => ATTENDANCE_ENDPOINTS.monitoringFile(ALLOWED_TRAFFIC, id, fileNameInBase64),
  },
  monitoringInvalidAttendance: {
    filesInfo: (id) => ATTENDANCE_ENDPOINTS.monitoringFilesInfo(REFUSED_TRAFFIC, id),
    file: (id, fileNameInBase64) => ATTENDANCE_ENDPOINTS.monitoringFile(REFUSED_TRAFFIC, id, fileNameInBase64),
  },
};

/** The names of the photos and movies of one traffic or event, the one that came with it first. */
export async function listEventFiles(kind: EventSourceKind, id: string): Promise<EventFileInfo[]> {
  const { data } = await httpClient.get<EventFileInfo[]>(FILE_ENDPOINTS[kind].filesInfo(id));
  return data;
}

/** The photo of its person; null when there is none, or the person was not recognised. */
export async function getEventPersonPhoto({ kind, id, personId }: Pick<EventDetails, 'kind' | 'id' | 'personId'>): Promise<Blob | null> {
  if (!personId) return null;
  if (kind !== 'monitoringAttendance' && kind !== 'monitoringInvalidAttendance') return getPersonImage(personId);
  // Whoever sees a traffic on the monitoring page sees the face too, also of a person that is not in their own lists.
  const { data, status } = await httpClient.get<Blob>(
    ATTENDANCE_ENDPOINTS.monitoringPersonImage(kind === 'monitoringAttendance' ? ALLOWED_TRAFFIC : REFUSED_TRAFFIC, id), { responseType: 'blob' });
  return status === 204 || !data || data.size === 0 ? null : data;
}

/** One of its photos or movies. A movie may be large, so the call has no time limit. */
export async function getEventFile(kind: EventSourceKind, id: string, fileName: string): Promise<Blob> {
  const { data } = await httpClient.get<Blob>(FILE_ENDPOINTS[kind].file(id, encodeURIComponent(btoa(fileName))), { responseType: 'blob', timeout: 0 });
  return data;
}

/** Saves the users' own text on a refused traffic or a device event; an empty text clears it. */
export async function saveEventDescription(kind: 'invalidAttendance' | 'deviceEvent', id: string, description: string): Promise<void> {
  try {
    if (kind === 'invalidAttendance') {
      await httpClient.post(ATTENDANCE_ENDPOINTS.saveInvalidDescription, { invalidAttendanceId: id, description });
    } else {
      await httpClient.post(DEVICE_LOG_ENDPOINTS.saveDescription, { id, description });
    }
  } catch (err) {
    if (!(err instanceof AxiosError)) throw new EventDetailsError('unknown');
    if (!err.response) throw new EventDetailsError('network-error');
    const codes = extractErrorCodes(err.response.data);
    const isNotFound = codes.includes(ATTENDANCE_STATUS_ATTENDANCE_NOT_FOUND) || codes.includes(DEVICE_STATUS_DEVICE_LOG_NOT_FOUND);
    throw new EventDetailsError(isNotFound ? 'not-found' : 'unknown');
  }
}
