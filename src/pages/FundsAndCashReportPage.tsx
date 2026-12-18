import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { searchAccountingEntities } from '../api/finReferenceDataService';
import { getFundsReport } from '../api/finReportService';
import type { FinAccountingEntity } from '../types/finReferenceData';
import type { FundsSummary } from '../types/finReport';
import { Alert, Card, FormItem } from '../components/ui';
import { DateInput } from '../components/DateInput';
import { SearchableSelect } from '../components/SearchableSelect';
import { formatMoney } from '../utils/money';

export function FundsAndCashReportPage() {
  const { t } = useTranslation();
  const [accountingEntities, setAccountingEntities] = useState<FinAccountingEntity[]>([]);
  const [accountingEntityId, setAccountingEntityId] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [summary, setSummary] = useState<FundsSummary | null>(null);
  const [hasError, setHasError] = useState(false);

  useEffect(() => {
    searchAccountingEntities().then(setAccountingEntities);
  }, []);

  useEffect(() => {
    if (!accountingEntityId) {
      setSummary(null);
      return;
    }
    setHasError(false);
    const params: Record<string, string> = {
      accountingEntityId,
      ...(dateFrom ? { dateFrom } : {}),
      ...(dateTo ? { dateTo } : {}),
    };
    getFundsReport(params)
      .then(setSummary)
      .catch(() => setHasError(true));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [accountingEntityId, dateFrom, dateTo]);

  return (
    <Card>
      <h1 className="mb-4">{t('finReports.fundsAndCash.title')}</h1>

      <div className="grid grid-cols-3 gap-3 mb-4">
        <FormItem label={t('finReports.fields.accountingEntity')} htmlFor="fundsAndCashAccountingEntity">
          <SearchableSelect
            id="fundsAndCashAccountingEntity"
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
        <FormItem label={t('finReports.statement.fields.dateFrom')} htmlFor="fundsAndCashDateFrom">
          <DateInput id="fundsAndCashDateFrom" value={dateFrom} onChange={setDateFrom} />
        </FormItem>
        <FormItem label={t('finReports.statement.fields.dateTo')} htmlFor="fundsAndCashDateTo">
          <DateInput id="fundsAndCashDateTo" value={dateTo} onChange={setDateTo} />
        </FormItem>
      </div>

      {hasError && (
        <Alert type="danger" className="mb-4">
          {t('finReports.loadError')}
        </Alert>
      )}

      {!accountingEntityId ? (
        <p className="text-gray-500 dark:text-gray-400">{t('finReports.selectAccountingEntity')}</p>
      ) : summary ? (
        <>
          {summary.difference !== 0 && (
            <Alert type="warning" className="mb-4">
              {t('finReports.fundsAndCash.reconciliationWarning', { difference: formatMoney(summary.difference) })}
            </Alert>
          )}

          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-6">
            {(
              [
                ['fundsTotal', summary.fundsTotal],
                ['assetsTotal', summary.assetsTotal],
                ['liabilitiesTotal', summary.liabilitiesTotal],
                ['untaggedFundAmount', summary.untaggedFundAmount],
              ] as const
            ).map(([key, value]) => (
              <div key={key} className="border border-gray-200 dark:border-gray-700 rounded-lg p-3">
                <div className="text-xs text-gray-500 dark:text-gray-400">{t(`finReports.fundsAndCash.summary.${key}`)}</div>
                <div className="text-lg font-semibold mt-1">{formatMoney(value)}</div>
              </div>
            ))}
          </div>

          <h4 className="mb-3">{t('finReports.fundsAndCash.fundsTitle')}</h4>
          <div className="overflow-x-auto mb-6">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-gray-200 dark:border-gray-700 text-start">
                  <th className="py-2 px-3 text-start font-semibold text-gray-500 dark:text-gray-400">{t('finReports.fundsAndCash.fields.fund')}</th>
                  <th className="py-2 px-3 text-start font-semibold text-gray-500 dark:text-gray-400">{t('finReports.fundsAndCash.fields.fundType')}</th>
                  <th className="py-2 px-3 text-start font-semibold text-gray-500 dark:text-gray-400">{t('finReports.fundsAndCash.fields.openingBalance')}</th>
                  <th className="py-2 px-3 text-start font-semibold text-gray-500 dark:text-gray-400">{t('finReports.fundsAndCash.fields.inflow')}</th>
                  <th className="py-2 px-3 text-start font-semibold text-gray-500 dark:text-gray-400">{t('finReports.fundsAndCash.fields.outflow')}</th>
                  <th className="py-2 px-3 text-start font-semibold text-gray-500 dark:text-gray-400">{t('finReports.fundsAndCash.fields.closingBalance')}</th>
                </tr>
              </thead>
              <tbody>
                {summary.funds.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-6 text-center text-gray-500 dark:text-gray-400">
                      {t('finReports.fundsAndCash.empty')}
                    </td>
                  </tr>
                ) : (
                  summary.funds.map((fund) => (
                    <tr key={fund.fundId} className="border-b border-gray-100 dark:border-gray-800 last:border-0">
                      <td className="py-2 px-3">{fund.fundTitle}</td>
                      <td className="py-2 px-3">{t(`finReports.fundsAndCash.fundTypes.${fund.fundType}`)}</td>
                      <td className="py-2 px-3">{formatMoney(fund.openingBalance)}</td>
                      <td className="py-2 px-3">{formatMoney(fund.inflow)}</td>
                      <td className="py-2 px-3">{formatMoney(fund.outflow)}</td>
                      <td className="py-2 px-3">{formatMoney(fund.closingBalance)}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          <h4 className="mb-3">{t('finReports.fundsAndCash.cashAccountsTitle')}</h4>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-gray-200 dark:border-gray-700 text-start">
                  <th className="py-2 px-3 text-start font-semibold text-gray-500 dark:text-gray-400">{t('finReports.fundsAndCash.fields.cashAccount')}</th>
                  <th className="py-2 px-3 text-start font-semibold text-gray-500 dark:text-gray-400">{t('finReports.fundsAndCash.fields.cashAccountType')}</th>
                  <th className="py-2 px-3 text-start font-semibold text-gray-500 dark:text-gray-400">{t('finReports.fundsAndCash.fields.balance')}</th>
                </tr>
              </thead>
              <tbody>
                {summary.cashAccounts.length === 0 ? (
                  <tr>
                    <td colSpan={3} className="py-6 text-center text-gray-500 dark:text-gray-400">
                      {t('finReports.fundsAndCash.empty')}
                    </td>
                  </tr>
                ) : (
                  summary.cashAccounts.map((account) => (
                    <tr key={account.cashAccountId} className="border-b border-gray-100 dark:border-gray-800 last:border-0">
                      <td className="py-2 px-3">{account.title}</td>
                      <td className="py-2 px-3">{t(`finReports.fundsAndCash.cashAccountTypes.${account.cashAccountType}`)}</td>
                      <td className="py-2 px-3">{formatMoney(account.balance)}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </>
      ) : null}
    </Card>
  );
}
