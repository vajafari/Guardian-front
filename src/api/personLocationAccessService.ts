import { httpClient } from './httpClient';
import { PERSON_LOCATION_ACCESS_REPORT_ENDPOINTS } from './config';
import type { PersonLocationAccessFullInfo, PersonLocationAccessReportFilter } from '../types/personLocationAccess';

export async function getPersonLocationAccessReport(filter: PersonLocationAccessReportFilter): Promise<PersonLocationAccessFullInfo[]> {
  const { data } = await httpClient.post<PersonLocationAccessFullInfo[]>(PERSON_LOCATION_ACCESS_REPORT_ENDPOINTS.report, filter);
  return data;
}
