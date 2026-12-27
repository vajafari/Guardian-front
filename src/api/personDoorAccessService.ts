import { httpClient } from './httpClient';
import { PERSON_DOOR_ACCESS_REPORT_ENDPOINTS } from './config';
import type { PersonDoorAccess, PersonDoorAccessReportFilter } from '../types/personDoorAccess';

export async function getPersonDoorAccessReport(filter: PersonDoorAccessReportFilter): Promise<PersonDoorAccess[]> {
  const { data } = await httpClient.post<PersonDoorAccess[]>(PERSON_DOOR_ACCESS_REPORT_ENDPOINTS.report, filter);
  return data;
}
