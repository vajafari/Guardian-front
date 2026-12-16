import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { searchAccountingEntities, searchFiscalYears } from '../api/finReferenceDataService';
import { downloadAnnualExcel, getAnnualReport, openAnnualPrintView } from '../api/finReportService';
import type { FinAccountingEntity, FinFiscalYear } from '../types/finReferenceData';
import type { AnnualFundRow, AnnualReportData } from '../types/finReport';
import { Alert, Button, Card, FormItem } from '../components/ui';
import { HiOutlinePrinter, HiOutlineDownload } from 'react-icons/hi';
import { useDateFormat } from '../hooks/useDateFormat';
import { SearchableSelect } from '../components/SearchableSelect';

function FundCard({ fund, t }: { fund: AnnualFundRow; t: (key: string, options?: Record<string, unknown>) => string }) {
  const hasTransfers = fund.transfersIn !== 0 || fund.transfersOut !== 0;
  return (
    <div className="border border-gray-200 dark:border-gray-700 rounded-lg p-4 mb-4">
      <div className="flex items-center justify-between mb-3">
        <h4 className="m-0">{fund.fundTitle}</h4>
        <span className="text-sm text-gray-500 dark:text-gray-400">{t(`finReports.fundsAndCash.fundTypes.${fund.fundType}`)}</span>
      </div>
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-3 text-sm">
        <div>
          <div className="text-xs text-gray-500 dark:text-gray-400">{t('finReports.annual.fields.openingBalance')}</div>
          <div className="font-semibold">{fund.openingBalance.toLocaleString()}</div>
        </div>
        <div>
          <div className="text-xs text-gray-500 dark:text-gray-400">{t('finReports.annual.fields.totalIncome')}</div>
          <div className="font-semibold">{fund.totalIncome.toLocaleString()}</div>
        </div>
        <div>
          <div className="text-xs text-gray-500 dark:text-gray-400">{t('finReports.annual.fields.totalExpense')}</div>
          <div className="font-semibold">{fund.totalExpense.toLocaleString()}</div>
        </div>
        <div>
          <div className="text-xs text-gray-500 dark:text-gray-400">{t('finReports.annual.fields.closingBalance')}</div>
          <div className="font-semibold">{fund.closingBalance.toLocaleString()}</div>
        </div>
      </div>

      {hasTransfers && (
        <div className="grid grid-cols-2 gap-3 mb-3 text-sm">
          <div>
            <div className="text-xs text-gray-500 dark:text-gray-400">{t('finReports.annual.fields.transfersIn')}</div>
            <div className="font-semibold">{fund.transfersIn.toLocaleString()}</div>
          </div>
          <div>
            <div className="text-xs text-gray-500 dark:text-gray-400">{t('finReports.annual.fields.transfersOut')}</div>
            <div className="font-semibold">{fund.transfersOut.toLocaleString()}</div>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
        <div>
          <div className="font-semibold mb-1">{t('finReports.annual.incomesTitle')}</div>
          <ul className="space-y-1">
            {fund.incomes.map((row, index) => (
              <li key={index} className="flex items-center justify-between text-gray-600 dark:text-gray-300">
                <span>{row.title}</span>
                <span>{row.amount.toLocaleString()}</span>
              </li>
            ))}
          </ul>
        </div>
        <div>
          <div className="font-semibold mb-1">{t('finReports.annual.expensesTitle')}</div>
          <ul className="space-y-1">
            {fund.expenses.map((row, index) => (
              <li key={index} className="flex items-center justify-between text-gray-600 dark:text-gray-300">
                <span>{row.title}</span>
                <span>{row.amount.toLocaleString()}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}

export function AnnualReportPage() {
  const { t } = useTranslation();
  const { formatDate } = useDateFormat();
  const [accountingEntities, setAccountingEntities] = useState<FinAccountingEntity[]>([]);
  const [accountingEntityId, setAccountingEntityId] = useState('');
  const [fiscalYears, setFiscalYears] = useState<FinFiscalYear[]>([]);
  const [fiscalYearId, setFiscalYearId] = useState('');
  const [report, setReport] = useState<AnnualReportData | null>(null);
  const [hasError, setHasError] = useState(false);
  const [isPrinting, setIsPrinting] = useState(false);
  const [isExporting, setIsExporting] = useState(false);

  useEffect(() => {
    searchAccountingEntities().then(setAccountingEntities);
  }, []);

  const handleAccountingEntityChange = (newAccountingEntityId: string) => {
    setAccountingEntityId(newAccountingEntityId);
    setFiscalYearId('');
    setReport(null);
    setHasError(false);
    if (!newAccountingEntityId) {
      setFiscalYears([]);
      return;
    }
    searchFiscalYears(newAccountingEntityId).then(setFiscalYears);
  };

  const handleFiscalYearChange = (newFiscalYearId: string) => {
    setFiscalYearId(newFiscalYearId);
    setReport(null);
    setHasError(false);
    if (!newFiscalYearId) return;
    getAnnualReport(newFiscalYearId)
      .then(setReport)
      .catch(() => setHasError(true));
  };

  const handlePrint = async () => {
    setIsPrinting(true);
    try {
      await openAnnualPrintView(fiscalYearId);
    } catch {
      setHasError(true);
    } finally {
      setIsPrinting(false);
    }
  };

  const handleExcel = async () => {
    setIsExporting(true);
    try {
      await downloadAnnualExcel(fiscalYearId, `fin-annual-${fiscalYearId}.xlsx`);
    } catch {
      setHasError(true);
    } finally {
      setIsExporting(false);
    }
  };

  const funds = report ? (report.untaggedFund ? [...report.funds, report.untaggedFund] : report.funds) : [];

  return (
    <Card>
      <div className="flex items-center justify-between mb-4">
        <h1 className="m-0">{t('finReports.annual.title')}</h1>
        {report && (
          <div className="flex items-center gap-2">
            <Button size="sm" icon={<HiOutlinePrinter />} loading={isPrinting} onClick={handlePrint}>
              {t('finReports.annual.print')}
            </Button>
            <Button size="sm" icon={<HiOutlineDownload />} loading={isExporting} onClick={handleExcel}>
              {t('finReports.annual.excel')}
            </Button>
          </div>
        )}
      </div>

      <div className="grid grid-cols-2 gap-3 mb-4">
        <FormItem label={t('finReports.fields.accountingEntity')} htmlFor="annualAccountingEntity">
          <SearchableSelect
            id="annualAccountingEntity"
            value={accountingEntityId}
            onChange={(value) => handleAccountingEntityChange(value)}
          >
            <option value="">—</option>
            {accountingEntities.map((entity) => (
              <option key={entity.id} value={entity.id}>
                {entity.title}
              </option>
            ))}
          </SearchableSelect>
        </FormItem>
        <FormItem label={t('finReports.annual.fields.fiscalYear')} htmlFor="annualFiscalYear">
          <SearchableSelect
            id="annualFiscalYear"
            value={fiscalYearId}
            onChange={(value) => handleFiscalYearChange(value)}
            disabled={!accountingEntityId}
          >
            <option value="">—</option>
            {fiscalYears.map((year) => (
              <option key={year.id} value={year.id}>
                {year.title}
              </option>
            ))}
          </SearchableSelect>
        </FormItem>
      </div>

      {hasError && (
        <Alert type="danger" className="mb-4">
          {t('finReports.loadError')}
        </Alert>
      )}

      {!fiscalYearId ? (
        <p className="text-gray-500 dark:text-gray-400">{t('finReports.annual.selectFiscalYear')}</p>
      ) : report ? (
        <>
          <div className="grid grid-cols-2 md:grid-cols-5 gap-3 mb-6">
            <div className="border border-gray-200 dark:border-gray-700 rounded-lg p-3">
              <div className="text-xs text-gray-500 dark:text-gray-400">{t('finReports.annual.fields.accountingEntity')}</div>
              <div className="text-lg font-semibold mt-1">{report.accountingEntityTitle}</div>
            </div>
            <div className="border border-gray-200 dark:border-gray-700 rounded-lg p-3">
              <div className="text-xs text-gray-500 dark:text-gray-400">{t('finReports.annual.fields.dateRange')}</div>
              <div className="text-lg font-semibold mt-1">
                {formatDate(report.fiscalYear.startDate)} — {formatDate(report.fiscalYear.endDate)}
              </div>
            </div>
            <div className="border border-gray-200 dark:border-gray-700 rounded-lg p-3">
              <div className="text-xs text-gray-500 dark:text-gray-400">{t('finReports.annual.fields.status')}</div>
              <div className="text-lg font-semibold mt-1">{t(`finReports.annual.statuses.${report.fiscalYear.status}`)}</div>
            </div>
            <div className="border border-gray-200 dark:border-gray-700 rounded-lg p-3">
              <div className="text-xs text-gray-500 dark:text-gray-400">{t('finReports.annual.fields.reserveBalance')}</div>
              <div className="text-lg font-semibold mt-1">{report.reserveBalance.toLocaleString()}</div>
            </div>
            <div className="border border-gray-200 dark:border-gray-700 rounded-lg p-3">
              <div className="text-xs text-gray-500 dark:text-gray-400">{t('finReports.annual.fields.debtorsTotal')}</div>
              <div className="text-lg font-semibold mt-1">{report.debtorsTotal.toLocaleString()}</div>
            </div>
          </div>

          <h4 className="mb-3">{t('finReports.annual.fundsTitle')}</h4>
          {funds.length === 0 ? (
            <p className="text-gray-500 dark:text-gray-400 mb-6">{t('finReports.annual.empty')}</p>
          ) : (
            funds.map((fund) => <FundCard key={fund.fundId || 'untagged'} fund={fund} t={t} />)
          )}

          <h4 className="mb-3">{t('finReports.budget.title')}</h4>
          <div className="overflow-x-auto mb-6">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-gray-200 dark:border-gray-700 text-start">
                  <th className="py-2 px-3 text-start font-semibold text-gray-500 dark:text-gray-400">{t('finReports.budget.fields.component')}</th>
                  <th className="py-2 px-3 text-start font-semibold text-gray-500 dark:text-gray-400">{t('finReports.budget.fields.costCategory')}</th>
                  <th className="py-2 px-3 text-start font-semibold text-gray-500 dark:text-gray-400">{t('finReports.budget.fields.fund')}</th>
                  <th className="py-2 px-3 text-start font-semibold text-gray-500 dark:text-gray-400">{t('finReports.budget.fields.budgetAmount')}</th>
                  <th className="py-2 px-3 text-start font-semibold text-gray-500 dark:text-gray-400">{t('finReports.budget.fields.issuedAmount')}</th>
                  <th className="py-2 px-3 text-start font-semibold text-gray-500 dark:text-gray-400">{t('finReports.budget.fields.actualAmount')}</th>
                  <th className="py-2 px-3 text-start font-semibold text-gray-500 dark:text-gray-400">{t('finReports.budget.fields.difference')}</th>
                </tr>
              </thead>
              <tbody>
                {report.budget.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-6 text-center text-gray-500 dark:text-gray-400">
                      {t('finReports.budget.empty')}
                    </td>
                  </tr>
                ) : (
                  report.budget.map((row) => (
                    <tr key={row.chargeComponentId} className="border-b border-gray-100 dark:border-gray-800 last:border-0">
                      <td className="py-2 px-3">{row.componentTitle}</td>
                      <td className="py-2 px-3">{row.costCategoryTitle}</td>
                      <td className="py-2 px-3">{row.fundTitle}</td>
                      <td className="py-2 px-3">{row.budgetAmount.toLocaleString()}</td>
                      <td className="py-2 px-3">{row.issuedAmount.toLocaleString()}</td>
                      <td className="py-2 px-3">{row.actualAmount.toLocaleString()}</td>
                      <td className="py-2 px-3">{row.difference.toLocaleString()}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          <h4 className="mb-3">{t('finReports.annual.serviceBillingsTitle')}</h4>
          <div className="overflow-x-auto mb-6">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-gray-200 dark:border-gray-700 text-start">
                  <th className="py-2 px-3 text-start font-semibold text-gray-500 dark:text-gray-400">{t('finReports.annual.fields.serviceBillingType')}</th>
                  <th className="py-2 px-3 text-start font-semibold text-gray-500 dark:text-gray-400">{t('finReports.annual.fields.billingCount')}</th>
                  <th className="py-2 px-3 text-start font-semibold text-gray-500 dark:text-gray-400">{t('finReports.annual.fields.amount')}</th>
                </tr>
              </thead>
              <tbody>
                {report.serviceBillingsByType.length === 0 ? (
                  <tr>
                    <td colSpan={3} className="py-6 text-center text-gray-500 dark:text-gray-400">
                      {t('finReports.annual.empty')}
                    </td>
                  </tr>
                ) : (
                  report.serviceBillingsByType.map((row) => (
                    <tr key={row.serviceBillingTypeId} className="border-b border-gray-100 dark:border-gray-800 last:border-0">
                      <td className="py-2 px-3">{row.serviceBillingTypeTitle}</td>
                      <td className="py-2 px-3">{row.billingCount}</td>
                      <td className="py-2 px-3">{row.amount.toLocaleString()}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          <h4 className="mb-3">{t('finReports.annual.debtorsTitle')}</h4>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-gray-200 dark:border-gray-700 text-start">
                  <th className="py-2 px-3 text-start font-semibold text-gray-500 dark:text-gray-400">{t('finReports.annual.fields.party')}</th>
                  <th className="py-2 px-3 text-start font-semibold text-gray-500 dark:text-gray-400">{t('finReports.annual.fields.target')}</th>
                  <th className="py-2 px-3 text-start font-semibold text-gray-500 dark:text-gray-400">{t('finReports.annual.fields.balance')}</th>
                </tr>
              </thead>
              <tbody>
                {report.debtors.length === 0 ? (
                  <tr>
                    <td colSpan={3} className="py-6 text-center text-gray-500 dark:text-gray-400">
                      {t('finReports.annual.empty')}
                    </td>
                  </tr>
                ) : (
                  report.debtors.map((row) => (
                    <tr key={row.partyId} className="border-b border-gray-100 dark:border-gray-800 last:border-0">
                      <td className="py-2 px-3">{row.partyDisplayName}</td>
                      <td className="py-2 px-3">{row.buildingUnitTitle || row.buildingSpaceTitle || '—'}</td>
                      <td className="py-2 px-3">{row.balance.toLocaleString()}</td>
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
