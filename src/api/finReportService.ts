import { httpClient } from './httpClient';
import { FIN_REPORT_ENDPOINTS } from './config';
import { downloadBlob, openPrintView } from '../utils/reportExport';
import type { AnnualReportData, ChargeIssueReportData, FundsSummary, PartyLedgerSummary, StatementSummary } from '../types/finReport';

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

export async function getAnnualReport(fiscalYearId: string): Promise<AnnualReportData> {
  const { data } = await httpClient.get<AnnualReportData>(FIN_REPORT_ENDPOINTS.annual, {
    params: { Pa: JSON.stringify({ fiscalYearId }) },
  });
  return data;
}

export async function openAnnualPrintView(fiscalYearId: string): Promise<void> {
  const { data } = await httpClient.get<string>(FIN_REPORT_ENDPOINTS.annualPrint, {
    params: { Pa: JSON.stringify({ fiscalYearId }) },
    responseType: 'text',
  });
  openPrintView(data);
}

export async function downloadAnnualExcel(fiscalYearId: string, filename: string): Promise<void> {
  const { data } = await httpClient.get<Blob>(FIN_REPORT_ENDPOINTS.annualExcel, {
    params: { Pa: JSON.stringify({ fiscalYearId }) },
    responseType: 'blob',
  });
  downloadBlob(data, filename);
}
