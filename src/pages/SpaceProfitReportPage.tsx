import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { searchAccountingEntities } from '../api/finReferenceDataService';
import { FIN_REPORT_ENDPOINTS } from '../api/config';
import type { FinAccountingEntity } from '../types/finReferenceData';
import type { SpaceProfitRow } from '../types/finReport';
import { Card, FormItem } from '../components/ui';
import { GridView } from '../components/GridView';

export function SpaceProfitReportPage() {
  const { t } = useTranslation();
  const [accountingEntities, setAccountingEntities] = useState<FinAccountingEntity[]>([]);
  const [accountingEntityId, setAccountingEntityId] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');

  useEffect(() => {
    searchAccountingEntities().then(setAccountingEntities);
  }, []);

  const extraParams: Record<string, string> = {
    accountingEntityId,
    ...(dateFrom ? { dateFrom } : {}),
    ...(dateTo ? { dateTo } : {}),
  };

  return (
    <Card>
      <h1 className="mb-4">{t('finReports.spaceProfit.title')}</h1>

      <div className="grid grid-cols-3 gap-3 mb-4">
        <FormItem label={t('finReports.fields.accountingEntity')} htmlFor="spaceProfitAccountingEntity">
          <select
            id="spaceProfitAccountingEntity"
            className="input"
            value={accountingEntityId}
            onChange={(event) => setAccountingEntityId(event.target.value)}
          >
            <option value="">—</option>
            {accountingEntities.map((entity) => (
              <option key={entity.id} value={entity.id}>
                {entity.title}
              </option>
            ))}
          </select>
        </FormItem>
        <FormItem label={t('finReports.statement.fields.dateFrom')} htmlFor="spaceProfitDateFrom">
          <input id="spaceProfitDateFrom" type="date" className="input" value={dateFrom} onChange={(event) => setDateFrom(event.target.value)} />
        </FormItem>
        <FormItem label={t('finReports.statement.fields.dateTo')} htmlFor="spaceProfitDateTo">
          <input id="spaceProfitDateTo" type="date" className="input" value={dateTo} onChange={(event) => setDateTo(event.target.value)} />
        </FormItem>
      </div>

      {accountingEntityId ? (
        <GridView<SpaceProfitRow>
          dataUrl={FIN_REPORT_ENDPOINTS.spaceProfitGridView}
          rowKey={(row) => row.BuildingSpaceId}
          emptyText={t('finReports.spaceProfit.empty')}
          extraParams={extraParams}
          columns={[
            { propertyName: 'BuildingSpaceTitle', header: t('finReports.spaceProfit.fields.space') },
            { propertyName: 'IncomeAmount', header: t('finReports.spaceProfit.fields.income'), render: (row) => row.IncomeAmount.toLocaleString() },
            { propertyName: 'ExpenseAmount', header: t('finReports.spaceProfit.fields.expense'), render: (row) => row.ExpenseAmount.toLocaleString() },
            { propertyName: 'NetAmount', header: t('finReports.spaceProfit.fields.net'), render: (row) => row.NetAmount.toLocaleString() },
          ]}
        />
      ) : (
        <p className="text-gray-500 dark:text-gray-400">{t('finReports.selectAccountingEntity')}</p>
      )}
    </Card>
  );
}
