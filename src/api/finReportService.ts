import { httpClient } from './httpClient';
import { FIN_REPORT_ENDPOINTS } from './config';
import type { ChargeIssueReportData, FundsSummary, PartyLedgerSummary, StatementSummary } from '../types/finReport';

export async function getStatementSummary(params: Record<string, string>): Promise<StatementSummary> {
  const { data } = await httpClient.get<StatementSummary>(FIN_REPORT_ENDPOINTS.statementSummary, {
    params: { Pa: JSON.stringify(params) },
  });
  return data;
}

export async function getMyStatementSummary(params: Record<string, string>): Promise<StatementSummary> {
  const { data } = await httpClient.get<StatementSummary>(FIN_REPORT_ENDPOINTS.myStatementSummary, {
    params: { Pa: JSON.stringify(params) },
  });
  return data;
}

export async function getFundsReport(params: Record<string, string>): Promise<FundsSummary> {
  const { data } = await httpClient.get<FundsSummary>(FIN_REPORT_ENDPOINTS.funds, {
    params: { Pa: JSON.stringify(params) },
  });
  return data;
}

export async function getPartyLedgerSummary(params: Record<string, string>): Promise<PartyLedgerSummary> {
  const { data } = await httpClient.get<PartyLedgerSummary>(FIN_REPORT_ENDPOINTS.partyLedgerSummary, {
    params: { Pa: JSON.stringify(params) },
  });
  return data;
}

export async function getChargeIssueReport(id: string): Promise<ChargeIssueReportData> {
  const { data } = await httpClient.get<ChargeIssueReportData>(FIN_REPORT_ENDPOINTS.chargeIssueReport(id));
  return data;
}
