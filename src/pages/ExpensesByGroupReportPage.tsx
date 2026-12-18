import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { searchAccountingEntities, searchFunds } from '../api/finReferenceDataService';
import { FIN_REPORT_ENDPOINTS } from '../api/config';
import type { FinAccountingEntity, FinFund } from '../types/finReferenceData';
import type { ExpenseGroupByMode, ExpenseGroupRow } from '../types/finReport';
import { Card, FormItem } from '../components/ui';
import { GridView } from '../components/GridView';
import { DateInput } from '../components/DateInput';
import { NativeSelect } from '../components/NativeSelect';
import { SearchableSelect } from '../components/SearchableSelect';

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
          <SearchableSelect
            id="expenseGroupAccountingEntity"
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
        <FormItem label={t('finReports.expenseGroup.fields.groupBy')} htmlFor="expenseGroupGroupBy">
          <NativeSelect id="expenseGroupGroupBy" value={groupBy} onChange={(event) => setGroupBy(Number(event.target.value) as ExpenseGroupByMode)}>
            {GROUP_BY_MODES.map((mode) => (
              <option key={mode} value={mode}>
                {t(`finReports.expenseGroup.groupByModes.${mode}`)}
              </option>
            ))}
          </NativeSelect>
        </FormItem>
        <FormItem label={t('finReports.expenseGroup.fields.fund')} htmlFor="expenseGroupFund">
          <SearchableSelect
            id="expenseGroupFund"
            value={fundId}
            onChange={(value) => setFundId(value)}
          >
            <option value="">—</option>
            {funds.map((fund) => (
              <option key={fund.id} value={fund.id}>
                {fund.title}
              </option>
            ))}
          </SearchableSelect>
        </FormItem>
      </div>

      <div className="grid grid-cols-2 gap-3 mb-4">
        <FormItem label={t('finReports.statement.fields.dateFrom')} htmlFor="expenseGroupDateFrom">
          <DateInput id="expenseGroupDateFrom" value={dateFrom} onChange={setDateFrom} />
        </FormItem>
        <FormItem label={t('finReports.statement.fields.dateTo')} htmlFor="expenseGroupDateTo">
          <DateInput id="expenseGroupDateTo" value={dateTo} onChange={setDateTo} />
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
            { propertyName: 'GroupStartDate', dataType: 'date', header: t('finReports.expenseGroup.fields.groupStartDate') },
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
