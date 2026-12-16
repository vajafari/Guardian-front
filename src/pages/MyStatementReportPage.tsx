import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { searchAccountingEntities } from '../api/finReferenceDataService';
import { getMyStatementSummary } from '../api/finReportService';
import { FIN_REPORT_ENDPOINTS } from '../api/config';
import type { FinAccountingEntity } from '../types/finReferenceData';
import type { StatementGridRow, StatementSummary } from '../types/finReport';
import { Card, FormItem } from '../components/ui';
import { GridView } from '../components/GridView';
import { DateInput } from '../components/DateInput';
import { SearchableSelect } from '../components/SearchableSelect';

export function MyStatementReportPage() {
  const { t } = useTranslation();
  const [accountingEntities, setAccountingEntities] = useState<FinAccountingEntity[]>([]);
  const [accountingEntityId, setAccountingEntityId] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [summary, setSummary] = useState<StatementSummary | null>(null);
  const [summaryError, setSummaryError] = useState(false);

  useEffect(() => {
    searchAccountingEntities().then(setAccountingEntities);
  }, []);

  const extraParams: Record<string, string> = {
    accountingEntityId,
    ...(dateFrom ? { dateFrom } : {}),
    ...(dateTo ? { dateTo } : {}),
  };

  useEffect(() => {
    if (!accountingEntityId) {
      setSummary(null);
      return;
    }
    setSummaryError(false);
    getMyStatementSummary(extraParams)
      .then(setSummary)
      .catch(() => setSummaryError(true));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [accountingEntityId, dateFrom, dateTo]);

  const hasDepositRows = summary !== null && summary.depositHeldAmount !== 0;

  return (
    <Card>
      <h1 className="mb-4">{t('finReports.myStatement.title')}</h1>

      <div className="grid grid-cols-3 gap-3 mb-4">
        <FormItem label={t('finReports.fields.accountingEntity')} htmlFor="myStatementAccountingEntity">
          <SearchableSelect
            id="myStatementAccountingEntity"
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
        <FormItem label={t('finReports.statement.fields.dateFrom')} htmlFor="myStatementDateFrom">
          <DateInput id="myStatementDateFrom" value={dateFrom} onChange={setDateFrom} />
        </FormItem>
        <FormItem label={t('finReports.statement.fields.dateTo')} htmlFor="myStatementDateTo">
          <DateInput id="myStatementDateTo" value={dateTo} onChange={setDateTo} />
        </FormItem>
      </div>

      {summaryError && <p className="text-red-500 mb-4">{t('finReports.loadError')}</p>}

      {accountingEntityId && summary && (
        <div className="grid grid-cols-3 md:grid-cols-6 gap-3 mb-4">
          {(
            [
              ['openAmount', summary.openAmount],
              ['overdueAmount', summary.overdueAmount],
              ['notDueAmount', summary.notDueAmount],
              ['creditAmount', summary.creditAmount],
              ['depositHeldAmount', summary.depositHeldAmount],
              ['pendingChequeAmount', summary.pendingChequeAmount],
            ] as const
          ).map(([key, value]) => (
            <div key={key} className="border border-gray-200 dark:border-gray-700 rounded-lg p-3">
              <div className="text-xs text-gray-500 dark:text-gray-400">{t(`finReports.statement.summary.${key}`)}</div>
              <div className="text-lg font-semibold mt-1">{value.toLocaleString()}</div>
            </div>
          ))}
        </div>
      )}

      {accountingEntityId ? (
        <GridView<StatementGridRow>
          dataUrl={FIN_REPORT_ENDPOINTS.myStatementGridView}
          rowKey={(row) => row.JournalLineId}
          emptyText={t('finReports.statement.empty')}
          extraParams={extraParams}
          columns={[
            { propertyName: 'EntryDate', dataType: 'date', header: t('finReports.statement.fields.entryDate') },
            { propertyName: 'SourceDocumentNumber', header: t('finReports.statement.fields.sourceDocument') },
            { propertyName: 'RowGroup', header: t('finReports.statement.fields.rowGroup'), render: (row) => t(`finReports.statement.rowGroups.${row.RowGroup}`) },
            { propertyName: 'Description', header: t('finReports.statement.fields.description') },
            { propertyName: 'Debit', header: t('finReports.statement.fields.debit'), render: (row) => row.Debit.toLocaleString() },
            { propertyName: 'Credit', header: t('finReports.statement.fields.credit'), render: (row) => row.Credit.toLocaleString() },
            { propertyName: 'Balance', header: t('finReports.statement.fields.balance'), render: (row) => row.Balance.toLocaleString() },
            ...(hasDepositRows
              ? [
                  {
                    propertyName: 'DepositBalance',
                    header: t('finReports.statement.fields.depositBalance'),
                    render: (row: StatementGridRow) => row.DepositBalance.toLocaleString(),
                  },
                ]
              : []),
          ]}
        />
      ) : (
        <p className="text-gray-500 dark:text-gray-400">{t('finReports.selectAccountingEntity')}</p>
      )}
    </Card>
  );
}
