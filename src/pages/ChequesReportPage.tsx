import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { searchAccountingEntities } from '../api/finReferenceDataService';
import { searchActiveParties } from '../api/partyService';
import { FIN_REPORT_ENDPOINTS } from '../api/config';
import type { FinAccountingEntity } from '../types/finReferenceData';
import type { PartyFullInfo } from '../types/party';
import type { ChequeReportRow } from '../types/finReport';
import { Card, FormItem } from '../components/ui';
import { GridView } from '../components/GridView';
import { DateInput } from '../components/DateInput';
import { NativeSelect } from '../components/NativeSelect';
import { SearchableSelect } from '../components/SearchableSelect';

const CHEQUE_STATUSES = [1, 2, 3, 4, 5, 6] as const;

export function ChequesReportPage() {
  const { t } = useTranslation();
  const [accountingEntities, setAccountingEntities] = useState<FinAccountingEntity[]>([]);
  const [accountingEntityId, setAccountingEntityId] = useState('');
  const [parties, setParties] = useState<PartyFullInfo[]>([]);
  const [partyId, setPartyId] = useState('');
  const [chequeDirection, setChequeDirection] = useState('');
  const [selectedStatuses, setSelectedStatuses] = useState<number[]>([]);
  const [dueWithinDays, setDueWithinDays] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');

  useEffect(() => {
    searchAccountingEntities().then(setAccountingEntities);
    searchActiveParties().then(setParties);
  }, []);

  const toggleStatus = (status: number) => {
    setSelectedStatuses((current) => (current.includes(status) ? current.filter((s) => s !== status) : [...current, status]));
  };

  const extraParams: Record<string, string> = {
    accountingEntityId,
    ...(chequeDirection ? { chequeDirection } : {}),
    ...(selectedStatuses.length > 0 ? { chequeStatuses: selectedStatuses.join(',') } : {}),
    ...(dueWithinDays ? { dueWithinDays } : {}),
    ...(partyId ? { partyId } : {}),
    ...(dateFrom ? { dateFrom } : {}),
    ...(dateTo ? { dateTo } : {}),
  };

  return (
    <Card>
      <h1 className="mb-4">{t('finReports.chequesReport.title')}</h1>

      <div className="grid grid-cols-3 gap-3 mb-4">
        <FormItem label={t('finReports.fields.accountingEntity')} htmlFor="chequesReportAccountingEntity">
          <SearchableSelect
            id="chequesReportAccountingEntity"
            value={accountingEntityId}
            onChange={(value) => setAccountingEntityId(value)}
          >
            <option value="">—</option>
            {accountingEntities.map((entity) => (
              <option key={entity.id} value={entity.id}>
                {entity.title}
              </option>
            ))}
          </SearchableSelect>
        </FormItem>
        <FormItem label={t('cheques.fields.chequeDirection')} htmlFor="chequesReportDirection">
          <NativeSelect id="chequesReportDirection" value={chequeDirection} onChange={(event) => setChequeDirection(event.target.value)}>
            <option value="">—</option>
            <option value="1">{t('cheques.directions.1')}</option>
            <option value="2">{t('cheques.directions.2')}</option>
          </NativeSelect>
        </FormItem>
        <FormItem label={t('finReports.chequesReport.fields.party')} htmlFor="chequesReportParty">
          <SearchableSelect
            id="chequesReportParty"
            value={partyId}
            onChange={(value) => setPartyId(value)}
          >
            <option value="">—</option>
            {parties.map((party) => (
              <option key={party.id} value={party.id}>
                {party.displayName}
              </option>
            ))}
          </SearchableSelect>
        </FormItem>
      </div>

      <div className="grid grid-cols-3 gap-3 mb-4">
        <FormItem label={t('finReports.chequesReport.fields.dueWithinDays')} htmlFor="chequesReportDueWithinDays">
          <input
            id="chequesReportDueWithinDays"
            type="number"
            className="input"
            value={dueWithinDays}
            onChange={(event) => setDueWithinDays(event.target.value)}
          />
        </FormItem>
        <FormItem label={t('finReports.statement.fields.dateFrom')} htmlFor="chequesReportDateFrom">
          <DateInput id="chequesReportDateFrom" value={dateFrom} onChange={setDateFrom} />
        </FormItem>
        <FormItem label={t('finReports.statement.fields.dateTo')} htmlFor="chequesReportDateTo">
          <DateInput id="chequesReportDateTo" value={dateTo} onChange={setDateTo} />
        </FormItem>
      </div>

      <FormItem label={t('cheques.fields.status')} htmlFor="chequesReportStatuses">
        <div className="flex flex-wrap items-center gap-4">
          {CHEQUE_STATUSES.map((status) => (
            <label key={status} className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={selectedStatuses.includes(status)} onChange={() => toggleStatus(status)} />
              {t(`cheques.chequeStatuses.${status}`)}
            </label>
          ))}
        </div>
      </FormItem>

      <div className="mt-4">
        {accountingEntityId ? (
          <GridView<ChequeReportRow>
            dataUrl={FIN_REPORT_ENDPOINTS.chequeGridView}
            rowKey={(row) => row.ChequeId}
            emptyText={t('finReports.chequesReport.empty')}
            extraParams={extraParams}
            columns={[
              { propertyName: 'ChequeNumber', header: t('cheques.fields.chequeNumber') },
              { propertyName: 'PartyDisplayName', header: t('finReports.chequesReport.fields.party') },
              { propertyName: 'BankName', header: t('cheques.fields.bankName'), render: (row) => row.BankName ?? '—' },
              { propertyName: 'DueDate', dataType: 'date', header: t('cheques.fields.dueDate') },
              { propertyName: 'DaysToDue', header: t('finReports.chequesReport.fields.daysToDue') },
              { propertyName: 'Amount', header: t('cheques.fields.amount'), render: (row) => row.Amount.toLocaleString() },
              { propertyName: 'ClearedAmount', header: t('finReports.chequesReport.fields.clearedAmount'), render: (row) => row.ClearedAmount?.toLocaleString() ?? '—' },
              { propertyName: 'Status', header: t('cheques.fields.status'), render: (row) => t(`cheques.chequeStatuses.${row.Status}`) },
              { propertyName: 'SourceDocumentNumber', header: t('finReports.chequesReport.fields.sourceDocument') },
            ]}
          />
        ) : (
          <p className="text-gray-500 dark:text-gray-400">{t('finReports.selectAccountingEntity')}</p>
        )}
      </div>
    </Card>
  );
}
