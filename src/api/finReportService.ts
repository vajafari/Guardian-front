import { httpClient } from './httpClient';
import { FIN_REPORT_ENDPOINTS } from './config';
import type { StatementSummary } from '../types/finReport';

export async function getStatementSummary(params: Record<string, string>): Promise<StatementSummary> {
  const { data } = await httpClient.get<StatementSummary>(FIN_REPORT_ENDPOINTS.statementSummary, {
    params: { Pa: JSON.stringify(params) },
  });
  return data;
}
