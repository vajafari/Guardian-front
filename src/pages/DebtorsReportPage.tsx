import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { searchAccountingEntities } from '../api/finReferenceDataService';
import { FIN_REPORT_ENDPOINTS } from '../api/config';
import type { FinAccountingEntity } from '../types/finReferenceData';
import type { DebtorGridRow, DebtorMode } from '../types/finReport';
import { Card, FormItem } from '../components/ui';
import { GridView } from '../components/GridView';
import { DateInput } from '../components/DateInput';
import { NativeSelect } from '../components/NativeSelect';
import { SearchableSelect } from '../components/SearchableSelect';

const DEBTOR_MODES: DebtorMode[] = [1, 2, 3];

export function DebtorsReportPage() {
  const { t } = useTranslation();
  const [accountingEntities, setAccountingEntities] = useState<FinAccountingEntity[]>([]);
  const [accountingEntityId, setAccountingEntityId] = useState('');
  const [debtorMode, setDebtorMode] = useState<DebtorMode>(1);
  const [asOfDate, setAsOfDate] = useState('');

  useEffect(() => {
    searchAccountingEntities().then(setAccountingEntities);
  }, []);

  const extraParams: Record<string, string> = {
    accountingEntityId,
    debtorMode: String(debtorMode),
    ...(asOfDate ? { asOfDate } : {}),
  };

  return (
    <Card>
      <h1 className="mb-4">{t('finReports.debtors.title')}</h1>

      <div className="grid grid-cols-3 gap-3 mb-4">
        <FormItem label={t('finReports.fields.accountingEntity')} htmlFor="debtorsReportAccountingEntity">
          <SearchableSelect
            id="debtorsReportAccountingEntity"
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
        <FormItem label={t('finReports.debtors.fields.debtorMode')} htmlFor="debtorsReportMode">
          <NativeSelect
            id="debtorsReportMode"
           
            value={debtorMode}
            onChange={(event) => setDebtorMode(Number(event.target.value) as DebtorMode)}
          >
            {DEBTOR_MODES.map((mode) => (
              <option key={mode} value={mode}>
                {t(`finReports.debtors.debtorModes.${mode}`)}
              </option>
            ))}
          </NativeSelect>
        </FormItem>
        <FormItem label={t('finReports.debtors.fields.asOfDate')} htmlFor="debtorsReportAsOfDate">
          <DateInput
            id="debtorsReportAsOfDate"
            value={asOfDate}
            onChange={setAsOfDate}
          />
        </FormItem>
      </div>

      {accountingEntityId ? (
        <GridView<DebtorGridRow>
          dataUrl={FIN_REPORT_ENDPOINTS.debtorGridView}
          rowKey={(row) => row.PartyId}
          emptyText={t('finReports.debtors.empty')}
          extraParams={extraParams}
          columns={[
            {
              propertyName: 'PartyDisplayName',
              header: t('finReports.debtors.fields.party'),
            },
            {
              propertyName: 'BuildingUnitTitle',
              header: t('finReports.debtors.fields.target'),
              render: (row) => row.BuildingUnitTitle || row.BuildingSpaceTitle || '—',
            },
            {
              propertyName: 'OpenAmount',
              header: t('finReports.debtors.fields.openAmount'),
              render: (row) => row.OpenAmount.toLocaleString(),
            },
            {
              propertyName: 'OverdueAmount',
              header: t('finReports.debtors.fields.overdueAmount'),
              render: (row) => row.OverdueAmount.toLocaleString(),
            },
            {
              propertyName: 'OldestDueDate',
              dataType: 'date',
              header: t('finReports.debtors.fields.oldestDueDate'),
            },
            {
              propertyName: 'OpenChargeMonths',
              header: t('finReports.debtors.fields.openChargeMonths'),
            },
          ]}
        />
      ) : (
        <p className="text-gray-500 dark:text-gray-400">{t('finReports.selectAccountingEntity')}</p>
      )}
    </Card>
  );
}
