import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { searchAccountingEntities, searchChartOfAccounts } from '../api/finReferenceDataService';
import { FIN_REPORT_ENDPOINTS } from '../api/config';
import type { FinAccount, FinAccountingEntity } from '../types/finReferenceData';
import type { LedgerRow } from '../types/finReport';
import { Card, FormItem } from '../components/ui';
import { GridView } from '../components/GridView';
import { DateInput } from '../components/DateInput';
import { SearchableSelect } from '../components/SearchableSelect';

export function LedgerReportPage() {
  const { t } = useTranslation();
  const [accountingEntities, setAccountingEntities] = useState<FinAccountingEntity[]>([]);
  const [accountingEntityId, setAccountingEntityId] = useState('');
  const [accounts, setAccounts] = useState<FinAccount[]>([]);
  const [accountId, setAccountId] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');

  useEffect(() => {
    searchAccountingEntities().then(setAccountingEntities);
    searchChartOfAccounts().then(setAccounts);
  }, []);

  const isReady = Boolean(accountingEntityId && accountId);
  const extraParams: Record<string, string> = {
    accountingEntityId,
    accountId,
    ...(dateFrom ? { dateFrom } : {}),
    ...(dateTo ? { dateTo } : {}),
  };

  return (
    <Card>
      <h1 className="mb-4">{t('finReports.ledger.title')}</h1>

      <div className="grid grid-cols-4 gap-3 mb-4">
        <FormItem label={t('finReports.fields.accountingEntity')} htmlFor="ledgerAccountingEntity">
          <SearchableSelect
            id="ledgerAccountingEntity"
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
        <FormItem label={t('finReports.ledger.fields.account')} htmlFor="ledgerAccount">
          <SearchableSelect
            id="ledgerAccount"
            value={accountId}
            onChange={(value) => setAccountId(value)}
          >
            <option value="">—</option>
            {accounts.map((account) => (
              <option key={account.id} value={account.id}>
                {account.code} — {account.title}
              </option>
            ))}
          </SearchableSelect>
        </FormItem>
        <FormItem label={t('finReports.ledger.fields.dateFrom')} htmlFor="ledgerDateFrom">
          <DateInput id="ledgerDateFrom" value={dateFrom} onChange={setDateFrom} />
        </FormItem>
        <FormItem label={t('finReports.ledger.fields.dateTo')} htmlFor="ledgerDateTo">
          <DateInput id="ledgerDateTo" value={dateTo} onChange={setDateTo} />
        </FormItem>
      </div>

      {isReady ? (
        <GridView<LedgerRow>
          dataUrl={FIN_REPORT_ENDPOINTS.ledgerGridView}
          rowKey={(row) => row.JournalLineId}
          emptyText={t('finReports.ledger.empty')}
          extraParams={extraParams}
          columns={[
            { propertyName: 'EntryDate', dataType: 'date', header: t('finReports.ledger.fields.entryDate') },
            { propertyName: 'SourceDocumentNumber', header: t('finReports.ledger.fields.sourceDocument') },
            { propertyName: 'Description', header: t('finReports.ledger.fields.description') },
            { propertyName: 'PartyDisplayName', header: t('finReports.ledger.fields.party'), render: (row) => row.PartyDisplayName || '—' },
            {
              propertyName: 'BuildingUnitTitle',
              header: t('finReports.ledger.fields.target'),
              render: (row) => row.BuildingUnitTitle || row.BuildingSpaceTitle || '—',
            },
            { propertyName: 'Debit', header: t('finReports.ledger.fields.debit'), render: (row) => row.Debit.toLocaleString() },
            { propertyName: 'Credit', header: t('finReports.ledger.fields.credit'), render: (row) => row.Credit.toLocaleString() },
            { propertyName: 'Balance', header: t('finReports.ledger.fields.balance'), render: (row) => row.Balance.toLocaleString() },
          ]}
        />
      ) : (
        <p className="text-gray-500 dark:text-gray-400">{t('finReports.ledger.selectAccount')}</p>
      )}
    </Card>
  );
}
