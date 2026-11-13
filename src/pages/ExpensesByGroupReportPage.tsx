import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { searchAccountingEntities, searchFunds } from '../api/finReferenceDataService';
import { FIN_REPORT_ENDPOINTS } from '../api/config';
import type { FinAccountingEntity, FinFund } from '../types/finReferenceData';
import type { ExpenseGroupByMode, ExpenseGroupRow } from '../types/finReport';
import { Card, FormItem } from '../components/ui';
import { GridView } from '../components/GridView';

const GROUP_BY_MODES: ExpenseGroupByMode[] = [1, 2, 3, 4];

export function ExpensesByGroupReportPage() {
  const { t } = useTranslation();
  const [accountingEntities, setAccountingEntities] = useState<FinAccountingEntity[]>([]);
  const [accountingEntityId, setAccountingEntityId] = useState('');
  const [groupBy, setGroupBy] = useState<ExpenseGroupByMode>(1);
  const [funds, setFunds] = useState<FinFund[]>([]);
  const [fundId, setFundId] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');

  useEffect(() => {
    searchAccountingEntities().then(setAccountingEntities);
    searchFunds().then(setFunds);
  }, []);

  const extraParams: Record<string, string> = {
    accountingEntityId,
    groupBy: String(groupBy),
    ...(fundId ? { fundId } : {}),
    ...(dateFrom ? { dateFrom } : {}),
    ...(dateTo ? { dateTo } : {}),
  };

  return (
    <Card>
      <h1 className="mb-4">{t('finReports.expenseGroup.title')}</h1>

      <div className="grid grid-cols-3 gap-3 mb-4">
        <FormItem label={t('finReports.fields.accountingEntity')} htmlFor="expenseGroupAccountingEntity">
          <select
            id="expenseGroupAccountingEntity"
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
        <FormItem label={t('finReports.expenseGroup.fields.groupBy')} htmlFor="expenseGroupGroupBy">
          <select id="expenseGroupGroupBy" className="input" value={groupBy} onChange={(event) => setGroupBy(Number(event.target.value) as ExpenseGroupByMode)}>
            {GROUP_BY_MODES.map((mode) => (
              <option key={mode} value={mode}>
                {t(`finReports.expenseGroup.groupByModes.${mode}`)}
              </option>
            ))}
          </select>
        </FormItem>
        <FormItem label={t('finReports.expenseGroup.fields.fund')} htmlFor="expenseGroupFund">
          <select id="expenseGroupFund" className="input" value={fundId} onChange={(event) => setFundId(event.target.value)}>
            <option value="">—</option>
            {funds.map((fund) => (
              <option key={fund.id} value={fund.id}>
                {fund.title}
              </option>
            ))}
          </select>
        </FormItem>
      </div>

      <div className="grid grid-cols-2 gap-3 mb-4">
        <FormItem label={t('finReports.statement.fields.dateFrom')} htmlFor="expenseGroupDateFrom">
          <input id="expenseGroupDateFrom" type="date" className="input" value={dateFrom} onChange={(event) => setDateFrom(event.target.value)} />
        </FormItem>
        <FormItem label={t('finReports.statement.fields.dateTo')} htmlFor="expenseGroupDateTo">
          <input id="expenseGroupDateTo" type="date" className="input" value={dateTo} onChange={(event) => setDateTo(event.target.value)} />
        </FormItem>
      </div>

      {accountingEntityId ? (
        <GridView<ExpenseGroupRow>
          dataUrl={FIN_REPORT_ENDPOINTS.expenseGroupGridView}
          rowKey={(row) => row.GroupId ?? row.GroupTitle}
          emptyText={t('finReports.expenseGroup.empty')}
          extraParams={extraParams}
          columns={[
            { propertyName: 'GroupTitle', header: t('finReports.expenseGroup.fields.group') },
            { propertyName: 'GroupStartDate', header: t('finReports.expenseGroup.fields.groupStartDate'), render: (row) => row.GroupStartDate ?? '—' },
            { propertyName: 'Amount', header: t('finReports.expenseGroup.fields.amount'), render: (row) => row.Amount.toLocaleString() },
            { propertyName: 'LineCount', header: t('finReports.expenseGroup.fields.lineCount') },
          ]}
        />
      ) : (
        <p className="text-gray-500 dark:text-gray-400">{t('finReports.selectAccountingEntity')}</p>
      )}
    </Card>
  );
}
