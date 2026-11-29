import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { searchAccountingEntities, searchAccountingEntityBuildings, searchFunds } from '../api/finReferenceDataService';
import { FIN_REPORT_ENDPOINTS } from '../api/config';
import type { FinAccountingEntity, FinAccountingEntityBuilding, FinFund } from '../types/finReferenceData';
import type { TrialBalanceRow } from '../types/finReport';
import { Card, FormItem } from '../components/ui';
import { GridView } from '../components/GridView';

export function TrialBalanceReportPage() {
  const { t } = useTranslation();
  const [accountingEntities, setAccountingEntities] = useState<FinAccountingEntity[]>([]);
  const [accountingEntityId, setAccountingEntityId] = useState('');
  const [funds, setFunds] = useState<FinFund[]>([]);
  const [fundId, setFundId] = useState('');
  const [buildings, setBuildings] = useState<FinAccountingEntityBuilding[]>([]);
  const [buildingId, setBuildingId] = useState('');
  const [asOfDate, setAsOfDate] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [excludeClosingEntries, setExcludeClosingEntries] = useState(false);

  useEffect(() => {
    searchAccountingEntities().then(setAccountingEntities);
    searchFunds().then(setFunds);
  }, []);

  const handleAccountingEntityChange = (newAccountingEntityId: string) => {
    setAccountingEntityId(newAccountingEntityId);
    setBuildingId('');
    if (!newAccountingEntityId) {
      setBuildings([]);
      return;
    }
    searchAccountingEntityBuildings(newAccountingEntityId).then(setBuildings);
  };

  const extraParams: Record<string, string> = {
    accountingEntityId,
    ...(asOfDate ? { asOfDate } : {}),
    ...(dateFrom ? { dateFrom } : {}),
    ...(excludeClosingEntries ? { excludeClosingEntries: 'true' } : {}),
    ...(fundId ? { fundId } : {}),
    ...(buildingId ? { buildingId } : {}),
  };

  return (
    <Card>
      <h1 className="mb-4">{t('finReports.trialBalance.title')}</h1>

      <div className="grid grid-cols-3 gap-3 mb-4">
        <FormItem label={t('finReports.fields.accountingEntity')} htmlFor="trialBalanceAccountingEntity">
          <select
            id="trialBalanceAccountingEntity"
            className="input"
            value={accountingEntityId}
            onChange={(event) => handleAccountingEntityChange(event.target.value)}
          >
            <option value="">—</option>
            {accountingEntities.map((entity) => (
              <option key={entity.id} value={entity.id}>
                {entity.title}
              </option>
            ))}
          </select>
        </FormItem>
        <FormItem label={t('finReports.trialBalance.fields.asOfDate')} htmlFor="trialBalanceAsOfDate">
          <input id="trialBalanceAsOfDate" type="date" className="input" value={asOfDate} onChange={(event) => setAsOfDate(event.target.value)} />
        </FormItem>
        <FormItem label={t('finReports.trialBalance.fields.dateFrom')} htmlFor="trialBalanceDateFrom">
          <input id="trialBalanceDateFrom" type="date" className="input" value={dateFrom} onChange={(event) => setDateFrom(event.target.value)} />
        </FormItem>
        <FormItem label={t('finReports.trialBalance.fields.fund')} htmlFor="trialBalanceFund">
          <select id="trialBalanceFund" className="input" value={fundId} onChange={(event) => setFundId(event.target.value)}>
            <option value="">—</option>
            {funds.map((fund) => (
              <option key={fund.id} value={fund.id}>
                {fund.title}
              </option>
            ))}
          </select>
        </FormItem>
        <FormItem label={t('finReports.trialBalance.fields.building')} htmlFor="trialBalanceBuilding">
          <select
            id="trialBalanceBuilding"
            className="input"
            value={buildingId}
            onChange={(event) => setBuildingId(event.target.value)}
            disabled={!accountingEntityId}
          >
            <option value="">—</option>
            {buildings.map((building) => (
              <option key={building.buildingId} value={building.buildingId}>
                {building.buildingTitle}
              </option>
            ))}
          </select>
        </FormItem>
        <FormItem label={t('finReports.trialBalance.fields.excludeClosingEntries')} htmlFor="trialBalanceExcludeClosingEntries">
          <label className="flex items-center gap-2 text-sm h-full">
            <input
              id="trialBalanceExcludeClosingEntries"
              type="checkbox"
              checked={excludeClosingEntries}
              onChange={(event) => setExcludeClosingEntries(event.target.checked)}
            />
          </label>
        </FormItem>
      </div>

      {accountingEntityId ? (
        <GridView<TrialBalanceRow>
          dataUrl={FIN_REPORT_ENDPOINTS.trialBalanceGridView}
          rowKey={(row) => row.AccountId}
          emptyText={t('finReports.trialBalance.empty')}
          extraParams={extraParams}
          columns={[
            { propertyName: 'AccountCode', header: t('finReports.trialBalance.fields.accountCode') },
            { propertyName: 'AccountTitle', header: t('finReports.trialBalance.fields.account') },
            {
              propertyName: 'AccountType',
              header: t('finReports.trialBalance.fields.accountType'),
              render: (row) => t(`finReports.trialBalance.accountTypes.${row.AccountType}`),
            },
            { propertyName: 'DebitTotal', header: t('finReports.trialBalance.fields.debitTotal'), render: (row) => row.DebitTotal.toLocaleString() },
            { propertyName: 'CreditTotal', header: t('finReports.trialBalance.fields.creditTotal'), render: (row) => row.CreditTotal.toLocaleString() },
            {
              propertyName: 'DebitBalance',
              header: t('finReports.trialBalance.fields.debitBalance'),
              render: (row) => row.DebitBalance.toLocaleString(),
            },
            {
              propertyName: 'CreditBalance',
              header: t('finReports.trialBalance.fields.creditBalance'),
              render: (row) => row.CreditBalance.toLocaleString(),
            },
          ]}
        />
      ) : (
        <p className="text-gray-500 dark:text-gray-400">{t('finReports.selectAccountingEntity')}</p>
      )}
    </Card>
  );
}
