import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { searchAccountingEntities } from '../api/finReferenceDataService';
import { searchActiveParties } from '../api/partyService';
import { getPartyLedgerSummary } from '../api/finReportService';
import { FIN_REPORT_ENDPOINTS } from '../api/config';
import type { FinAccountingEntity } from '../types/finReferenceData';
import type { PartyFullInfo } from '../types/party';
import type { PartyLedgerRow, PartyLedgerSummary } from '../types/finReport';
import { Alert, Card, FormItem } from '../components/ui';
import { GridView } from '../components/GridView';
import { DateInput } from '../components/DateInput';
import { SearchableSelect } from '../components/SearchableSelect';

export function PartyLedgerReportPage() {
  const { t } = useTranslation();
  const [accountingEntities, setAccountingEntities] = useState<FinAccountingEntity[]>([]);
  const [accountingEntityId, setAccountingEntityId] = useState('');
  const [parties, setParties] = useState<PartyFullInfo[]>([]);
  const [partyId, setPartyId] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [summary, setSummary] = useState<PartyLedgerSummary | null>(null);
  const [summaryError, setSummaryError] = useState(false);

  useEffect(() => {
    searchAccountingEntities().then(setAccountingEntities);
    searchActiveParties().then(setParties);
  }, []);

  const isReady = Boolean(accountingEntityId && partyId);
  const extraParams: Record<string, string> = {
    accountingEntityId,
    partyId,
    ...(dateFrom ? { dateFrom } : {}),
    ...(dateTo ? { dateTo } : {}),
  };

  useEffect(() => {
    if (!isReady) {
      setSummary(null);
      return;
    }
    setSummaryError(false);
    getPartyLedgerSummary({ accountingEntityId, partyId })
      .then(setSummary)
      .catch(() => setSummaryError(true));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isReady, accountingEntityId, partyId]);

  return (
    <Card>
      <h1 className="mb-4">{t('finReports.partyLedger.title')}</h1>

      <div className="grid grid-cols-4 gap-3 mb-4">
        <FormItem label={t('finReports.fields.accountingEntity')} htmlFor="partyLedgerAccountingEntity">
          <SearchableSelect
            id="partyLedgerAccountingEntity"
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
        <FormItem label={t('finReports.partyLedger.fields.party')} htmlFor="partyLedgerParty">
          <SearchableSelect
            id="partyLedgerParty"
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
        <FormItem label={t('finReports.statement.fields.dateFrom')} htmlFor="partyLedgerDateFrom">
          <DateInput id="partyLedgerDateFrom" value={dateFrom} onChange={setDateFrom} />
        </FormItem>
        <FormItem label={t('finReports.statement.fields.dateTo')} htmlFor="partyLedgerDateTo">
          <DateInput id="partyLedgerDateTo" value={dateTo} onChange={setDateTo} />
        </FormItem>
      </div>

      {summaryError && (
        <Alert type="danger" className="mb-4">
          {t('finReports.loadError')}
        </Alert>
      )}

      {isReady && summary && (
        <>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-6">
            {(
              [
                ['balance', summary.balance],
                ['openInvoiceAmount', summary.openInvoiceAmount],
                ['unsettledPaymentAmount', summary.unsettledPaymentAmount],
                ['pendingChequeAmount', summary.pendingChequeAmount],
              ] as const
            ).map(([key, value]) => (
              <div key={key} className="border border-gray-200 dark:border-gray-700 rounded-lg p-3">
                <div className="text-xs text-gray-500 dark:text-gray-400">{t(`finReports.partyLedger.summary.${key}`)}</div>
                <div className="text-lg font-semibold mt-1">{value.toLocaleString()}</div>
              </div>
            ))}
          </div>

          {summary.openInvoices.length > 0 && (
            <div className="mb-4 text-sm">
              <div className="font-semibold mb-1">{t('finReports.partyLedger.openInvoices')}</div>
              <ul className="space-y-1">
                {summary.openInvoices.map((invoice) => (
                  <li key={invoice.id} className="flex items-center justify-between text-gray-600 dark:text-gray-300">
                    <span>{invoice.documentNumber}</span>
                    <span>{invoice.openAmount.toLocaleString()}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {summary.unsettledPayments.length > 0 && (
            <div className="mb-4 text-sm">
              <div className="font-semibold mb-1">{t('finReports.partyLedger.unsettledPayments')}</div>
              <ul className="space-y-1">
                {summary.unsettledPayments.map((payment) => (
                  <li key={payment.id} className="flex items-center justify-between text-gray-600 dark:text-gray-300">
                    <span>{payment.documentNumber}</span>
                    <span>{payment.unsettledAmount.toLocaleString()}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {summary.pendingCheques.length > 0 && (
            <div className="mb-4 text-sm">
              <div className="font-semibold mb-1">{t('finReports.partyLedger.pendingCheques')}</div>
              <ul className="space-y-1">
                {summary.pendingCheques.map((cheque) => (
                  <li key={cheque.id} className="flex items-center justify-between text-gray-600 dark:text-gray-300">
                    <span>{cheque.chequeNumber}</span>
                    <span>{cheque.amount.toLocaleString()}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </>
      )}

      {isReady ? (
        <GridView<PartyLedgerRow>
          dataUrl={FIN_REPORT_ENDPOINTS.partyLedgerGridView}
          rowKey={(row) => row.JournalLineId}
          emptyText={t('finReports.partyLedger.empty')}
          extraParams={extraParams}
          columns={[
            { propertyName: 'EntryDate', dataType: 'date', header: t('finReports.statement.fields.entryDate') },
            { propertyName: 'SourceDocumentNumber', header: t('finReports.statement.fields.sourceDocument') },
            { propertyName: 'AccountTitle', header: t('finReports.partyLedger.fields.account') },
            { propertyName: 'Description', header: t('finReports.statement.fields.description') },
            { propertyName: 'Debit', header: t('finReports.statement.fields.debit'), render: (row) => row.Debit.toLocaleString() },
            { propertyName: 'Credit', header: t('finReports.statement.fields.credit'), render: (row) => row.Credit.toLocaleString() },
            { propertyName: 'Balance', header: t('finReports.statement.fields.balance'), render: (row) => row.Balance.toLocaleString() },
          ]}
        />
      ) : (
        <p className="text-gray-500 dark:text-gray-400">{t('finReports.statement.selectTarget')}</p>
      )}
    </Card>
  );
}
