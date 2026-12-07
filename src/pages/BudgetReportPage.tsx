import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { searchAccountingEntities } from '../api/finReferenceDataService';
import { FIN_REPORT_ENDPOINTS } from '../api/config';
import type { FinAccountingEntity } from '../types/finReferenceData';
import type { BudgetRow } from '../types/finReport';
import { Card, FormItem } from '../components/ui';
import { GridView } from '../components/GridView';

export function BudgetReportPage() {
  const { t } = useTranslation();
  const [accountingEntities, setAccountingEntities] = useState<FinAccountingEntity[]>([]);
  const [accountingEntityId, setAccountingEntityId] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');

  useEffect(() => {
    searchAccountingEntities().then(setAccountingEntities);
  }, []);

  const isReady = Boolean(accountingEntityId && dateFrom && dateTo);
  const extraParams: Record<string, string> = { accountingEntityId, dateFrom, dateTo };

  return (
    <Card>
      <h1 className="mb-4">{t('finReports.budget.title')}</h1>

      <div className="grid grid-cols-3 gap-3 mb-4">
        <FormItem label={t('finReports.fields.accountingEntity')} htmlFor="budgetAccountingEntity">
          <select
            id="budgetAccountingEntity"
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
        <FormItem label={t('finReports.statement.fields.dateFrom')} htmlFor="budgetDateFrom">
          <input id="budgetDateFrom" type="date" className="input" value={dateFrom} onChange={(event) => setDateFrom(event.target.value)} required />
        </FormItem>
        <FormItem label={t('finReports.statement.fields.dateTo')} htmlFor="budgetDateTo">
          <input id="budgetDateTo" type="date" className="input" value={dateTo} onChange={(event) => setDateTo(event.target.value)} required />
        </FormItem>
      </div>

      {isReady ? (
        <GridView<BudgetRow>
          dataUrl={FIN_REPORT_ENDPOINTS.budgetGridView}
          rowKey={(row) => row.ChargeComponentId}
          emptyText={t('finReports.budget.empty')}
          extraParams={extraParams}
          columns={[
            { propertyName: 'ComponentTitle', header: t('finReports.budget.fields.component') },
            { propertyName: 'CostCategoryTitle', header: t('finReports.budget.fields.costCategory') },
            { propertyName: 'FundTitle', header: t('finReports.budget.fields.fund') },
            { propertyName: 'BudgetAmount', header: t('finReports.budget.fields.budgetAmount'), render: (row) => row.BudgetAmount.toLocaleString() },
            { propertyName: 'IssuedAmount', header: t('finReports.budget.fields.issuedAmount'), render: (row) => row.IssuedAmount.toLocaleString() },
            { propertyName: 'ActualAmount', header: t('finReports.budget.fields.actualAmount'), render: (row) => row.ActualAmount.toLocaleString() },
            { propertyName: 'Difference', header: t('finReports.budget.fields.difference'), render: (row) => row.Difference.toLocaleString() },
          ]}
        />
      ) : (
        <p className="text-gray-500 dark:text-gray-400">{t('finReports.budget.selectDateRange')}</p>
      )}
    </Card>
  );
}
