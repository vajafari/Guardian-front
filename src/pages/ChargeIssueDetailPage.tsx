import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate, useParams } from 'react-router-dom';
import { HiOutlineArrowLeft, HiOutlineBan } from 'react-icons/hi';
import { getChargeIssueById } from '../api/chargeIssueService';
import { getChargeIssueReport } from '../api/finReportService';
import type { ChargeIssueFullInfo } from '../types/chargeIssue';
import type { ChargeIssueReportData } from '../types/finReport';
import { Alert, Button, Card, Spinner } from '../components/ui';
import { ChargeIssueCancelDialog } from '../components/ChargeIssueCancelDialog';
import { useDateFormat } from '../hooks/useDateFormat';
import { formatMoney } from '../utils/money';

export function ChargeIssueDetailPage() {
  const { t } = useTranslation();
  const { formatDate } = useDateFormat();
  const navigate = useNavigate();
  const { id } = useParams<{ id: string }>();
  const [chargeIssue, setChargeIssue] = useState<ChargeIssueFullInfo | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [hasError, setHasError] = useState(false);
  const [isCancelOpen, setIsCancelOpen] = useState(false);
  const [report, setReport] = useState<ChargeIssueReportData | null>(null);
  const [reportError, setReportError] = useState(false);

  const load = async () => {
    if (!id) return;
    setIsLoading(true);
    setHasError(false);
    try {
      const result = await getChargeIssueById(id);
      setChargeIssue(result);
    } catch {
      setHasError(true);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  useEffect(() => {
    if (!id) return;
    setReportError(false);
    getChargeIssueReport(id)
      .then(setReport)
      .catch(() => setReportError(true));
  }, [id]);

  const infoFields: Array<{ label: string; value: string }> = chargeIssue
    ? [
        { label: t('chargeIssues.fields.accountingEntity'), value: chargeIssue.accountingEntityTitle },
        { label: t('chargeIssues.fields.fiscalPeriod'), value: chargeIssue.fiscalPeriodTitle },
        { label: t('chargeIssues.fields.periodStart'), value: chargeIssue.periodStart },
        { label: t('chargeIssues.fields.documentDate'), value: formatDate(chargeIssue.documentDate) },
        { label: t('chargeIssues.fields.dueDate'), value: formatDate(chargeIssue.dueDate) },
        { label: t('chargeIssues.fields.status'), value: t(`chargeIssues.statuses.${chargeIssue.status}`) },
        { label: t('chargeIssues.fields.totalAmount'), value: formatMoney(chargeIssue.totalAmount) },
        { label: t('chargeIssues.fields.activeTotalAmount'), value: formatMoney(chargeIssue.activeTotalAmount) },
      ]
    : [];

  return (
    <Card>
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-3">
          <Button variant="plain" size="sm" icon={<HiOutlineArrowLeft />} onClick={() => navigate('/fin/charge-issues')}>
            {t('chargeIssues.detail.back')}
          </Button>
          <h1>{chargeIssue ? chargeIssue.documentNumber : t('chargeIssues.title')}</h1>
        </div>
        {chargeIssue && chargeIssue.status === 2 && (
          <Button size="sm" icon={<HiOutlineBan />} onClick={() => setIsCancelOpen(true)}>
            {t('chargeIssues.cancel.title')}
          </Button>
        )}
      </div>

      {isLoading ? (
        <div className="flex justify-center py-10">
          <Spinner size={28} />
        </div>
      ) : hasError ? (
        <Alert type="danger" className="mb-2">
          <div className="flex items-center justify-between gap-4">
            <span>{t('chargeIssues.detail.loadError')}</span>
            <Button size="sm" onClick={load}>
              {t('chargeIssues.retry')}
            </Button>
          </div>
        </Alert>
      ) : !chargeIssue ? (
        <p className="text-gray-500 dark:text-gray-400 py-6 text-center">{t('chargeIssues.detail.notFound')}</p>
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-x-6 gap-y-4 mb-6">
            {infoFields.map((field) => (
              <div key={field.label}>
                <div className="text-xs text-gray-500 dark:text-gray-400">{field.label}</div>
                <div className="text-sm">{field.value}</div>
              </div>
            ))}
          </div>

          <h4 className="mb-3">{t('chargeIssues.preview.title')}</h4>
          <div className="overflow-x-auto mb-6">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-gray-200 dark:border-gray-700 text-start">
                  <th className="py-2 px-3 text-start font-semibold text-gray-500 dark:text-gray-400">
                    {t('chargeIssues.preview.componentTitle')}
                  </th>
                  <th className="py-2 px-3 text-start font-semibold text-gray-500 dark:text-gray-400">
                    {t('chargeIssues.preview.effectiveAmount')}
                  </th>
                  <th className="py-2 px-3 text-start font-semibold text-gray-500 dark:text-gray-400">
                    {t('chargeIssues.preview.issuedTotal')}
                  </th>
                </tr>
              </thead>
              <tbody>
                {chargeIssue.componentsFullInfo.map((component, index) => (
                  <tr key={index} className="border-b border-gray-100 dark:border-gray-800 last:border-0">
                    <td className="py-2 px-3">{component.title}</td>
                    <td className="py-2 px-3">{formatMoney(component.effectiveAmount)}</td>
                    <td className="py-2 px-3">{formatMoney(component.issuedTotal)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <h4 className="mb-3">{t('chargeIssues.detail.lines')}</h4>
          {chargeIssue.linesFullInfo.length === 0 ? (
            <p className="text-gray-500 dark:text-gray-400 py-6 text-center">{t('chargeIssues.empty')}</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-gray-200 dark:border-gray-700 text-start">
                    <th className="py-2 px-3 text-start font-semibold text-gray-500 dark:text-gray-400">
                      {t('chargeIssues.detail.unitOrSpace')}
                    </th>
                    <th className="py-2 px-3 text-start font-semibold text-gray-500 dark:text-gray-400">
                      {t('chargeIssues.detail.payer')}
                    </th>
                    <th className="py-2 px-3 text-start font-semibold text-gray-500 dark:text-gray-400">
                      {t('chargeIssues.preview.componentTitle')}
                    </th>
                    <th className="py-2 px-3 text-start font-semibold text-gray-500 dark:text-gray-400">
                      {t('chargeIssues.fields.totalAmount')}
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {chargeIssue.linesFullInfo.map((line) => {
                    const item = chargeIssue.itemsFullInfo.find((candidate) => candidate.id === line.chargeIssueItemId);
                    return (
                      <tr key={line.id} className="border-b border-gray-100 dark:border-gray-800 last:border-0">
                        <td className="py-2 px-3">{item?.buildingUnitTitle ?? item?.buildingSpaceTitle ?? '—'}</td>
                        <td className="py-2 px-3">{line.payerDisplayName}</td>
                        <td className="py-2 px-3">{line.componentTitle ?? t('chargeIssues.detail.rent')}</td>
                        <td className="py-2 px-3">{formatMoney(line.amount)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {reportError && (
            <Alert type="danger" className="mt-6">
              {t('finReports.loadError')}
            </Alert>
          )}

          {report && (
            <>
              {(report.unitComponents.length > 0 || report.spaceComponents.length > 0) && (
                <>
                  <h4 className="mt-8 mb-3">{t('finReports.chargeIssueReport.componentsBreakdown')}</h4>
                  <div className="overflow-x-auto mb-6">
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="border-b border-gray-200 dark:border-gray-700 text-start">
                          <th className="py-2 px-3 text-start font-semibold text-gray-500 dark:text-gray-400">{t('finReports.chargeIssueReport.fields.target')}</th>
                          <th className="py-2 px-3 text-start font-semibold text-gray-500 dark:text-gray-400">{t('chargeIssues.preview.componentTitle')}</th>
                          <th className="py-2 px-3 text-start font-semibold text-gray-500 dark:text-gray-400">{t('finReports.chargeIssueReport.fields.costCategory')}</th>
                          <th className="py-2 px-3 text-start font-semibold text-gray-500 dark:text-gray-400">{t('finReports.chargeIssueReport.fields.fund')}</th>
                          <th className="py-2 px-3 text-start font-semibold text-gray-500 dark:text-gray-400">{t('chargeIssues.preview.issuedTotal')}</th>
                          <th className="py-2 px-3 text-start font-semibold text-gray-500 dark:text-gray-400">{t('finReports.chargeIssueReport.fields.itemCount')}</th>
                        </tr>
                      </thead>
                      <tbody>
                        {[...report.unitComponents, ...report.spaceComponents].map((component, index) => (
                          <tr key={index} className="border-b border-gray-100 dark:border-gray-800 last:border-0">
                            <td className="py-2 px-3">{t(`finReports.chargeIssueReport.targetKinds.${component.targetKind}`)}</td>
                            <td className="py-2 px-3">{component.title}</td>
                            <td className="py-2 px-3">{component.costCategoryTitle}</td>
                            <td className="py-2 px-3">{component.fundTitle}</td>
                            <td className="py-2 px-3">{formatMoney(component.issuedTotal)}</td>
                            <td className="py-2 px-3">{component.itemCount}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              )}

              {report.rents.length > 0 && (
                <>
                  <h4 className="mb-3">{t('finReports.chargeIssueReport.rents')}</h4>
                  <div className="overflow-x-auto mb-6">
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="border-b border-gray-200 dark:border-gray-700 text-start">
                          <th className="py-2 px-3 text-start font-semibold text-gray-500 dark:text-gray-400">{t('chargeIssues.detail.unitOrSpace')}</th>
                          <th className="py-2 px-3 text-start font-semibold text-gray-500 dark:text-gray-400">{t('chargeIssues.detail.payer')}</th>
                          <th className="py-2 px-3 text-start font-semibold text-gray-500 dark:text-gray-400">{t('chargeIssues.fields.totalAmount')}</th>
                          <th className="py-2 px-3 text-start font-semibold text-gray-500 dark:text-gray-400">{t('chargeIssues.fields.dueDate')}</th>
                        </tr>
                      </thead>
                      <tbody>
                        {report.rents.map((rent) => (
                          <tr key={rent.receivableId} className="border-b border-gray-100 dark:border-gray-800 last:border-0">
                            <td className="py-2 px-3">{rent.buildingUnitTitle ?? rent.buildingSpaceTitle ?? '—'}</td>
                            <td className="py-2 px-3">{rent.partyDisplayName}</td>
                            <td className="py-2 px-3">{formatMoney(rent.amount)}</td>
                            <td className="py-2 px-3">{formatDate(rent.dueDate)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              )}

              {report.skippedItems.length > 0 && (
                <>
                  <h4 className="mb-3">{t('finReports.chargeIssueReport.skippedItems')}</h4>
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="border-b border-gray-200 dark:border-gray-700 text-start">
                          <th className="py-2 px-3 text-start font-semibold text-gray-500 dark:text-gray-400">{t('chargeIssues.detail.unitOrSpace')}</th>
                          <th className="py-2 px-3 text-start font-semibold text-gray-500 dark:text-gray-400">{t('finReports.chargeIssueReport.fields.skipReason')}</th>
                        </tr>
                      </thead>
                      <tbody>
                        {report.skippedItems.map((item, index) => (
                          <tr key={index} className="border-b border-gray-100 dark:border-gray-800 last:border-0">
                            <td className="py-2 px-3">{item.buildingUnitTitle ?? item.buildingSpaceTitle ?? '—'}</td>
                            <td className="py-2 px-3">{item.skipReason}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              )}
            </>
          )}

          <ChargeIssueCancelDialog
            isOpen={isCancelOpen}
            chargeIssueId={chargeIssue.id}
            onClose={() => setIsCancelOpen(false)}
            onCancelled={load}
          />
        </>
      )}
    </Card>
  );
}
