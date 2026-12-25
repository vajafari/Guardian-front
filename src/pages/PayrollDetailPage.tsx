import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate, useParams } from 'react-router-dom';
import { HiOutlineArrowLeft, HiOutlineBan } from 'react-icons/hi';
import { getPayrollById } from '../api/payrollService';
import type { PayrollFullInfo } from '../types/payroll';
import { Alert, Button, Card, Spinner } from '../components/ui';
import { PayrollCancelDialog } from '../components/PayrollCancelDialog';
import { useDateFormat } from '../hooks/useDateFormat';
import { formatMoney } from '../utils/money';

export function PayrollDetailPage() {
  const { t } = useTranslation();
  const { formatDate } = useDateFormat();
  const navigate = useNavigate();
  const { id } = useParams<{ id: string }>();
  const [payroll, setPayroll] = useState<PayrollFullInfo | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [hasError, setHasError] = useState(false);
  const [isCancelOpen, setIsCancelOpen] = useState(false);

  const load = async () => {
    if (!id) return;
    setIsLoading(true);
    setHasError(false);
    try {
      const result = await getPayrollById(id);
      setPayroll(result);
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

  const infoFields: Array<{ label: string; value: string }> = payroll
    ? [
        { label: t('payrolls.fields.accountingEntity'), value: payroll.accountingEntityTitle },
        { label: t('payrolls.fields.periodStart'), value: payroll.periodStart },
        { label: t('payrolls.fields.fund'), value: payroll.fundTitle },
        { label: t('payrolls.fields.building'), value: payroll.buildingTitle ?? '—' },
        { label: t('payrolls.fields.salary'), value: formatMoney(payroll.totalSalary) },
        { label: t('payrolls.fields.insurance'), value: formatMoney(payroll.totalInsurance) },
        { label: t('payrolls.fields.bonusAccrual'), value: formatMoney(payroll.totalBonusAccrual) },
        { label: t('payrolls.fields.documentDate'), value: formatDate(payroll.documentDate) },
        { label: t('payrolls.fields.status'), value: t(`payrolls.statuses.${payroll.status}`) },
        { label: t('payrolls.fields.description'), value: payroll.description ?? '—' },
      ]
    : [];

  if (payroll?.status === 3) {
    infoFields.push({ label: t('payrolls.fields.cancelReason'), value: payroll.cancelReason ?? '—' });
  }

  return (
    <Card>
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-3">
          <Button variant="plain" size="sm" icon={<HiOutlineArrowLeft />} onClick={() => navigate('/fin/payrolls')}>
            {t('payrolls.detail.back')}
          </Button>
          <h1>{payroll ? payroll.documentNumber : t('payrolls.title')}</h1>
        </div>
        {payroll && payroll.status === 2 && (
          <Button size="sm" icon={<HiOutlineBan />} onClick={() => setIsCancelOpen(true)}>
            {t('payrolls.cancel.title')}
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
            <span>{t('payrolls.detail.loadError')}</span>
            <Button size="sm" onClick={load}>
              {t('payrolls.retry')}
            </Button>
          </div>
        </Alert>
      ) : !payroll ? (
        <p className="text-gray-500 dark:text-gray-400 py-6 text-center">{t('payrolls.detail.notFound')}</p>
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

          <h4 className="mb-3">{t('payrolls.lines.title')}</h4>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-gray-200 dark:border-gray-700 text-start">
                  <th className="py-2 px-3 text-start font-semibold text-gray-500 dark:text-gray-400">
                    {t('payrolls.lines.employee')}
                  </th>
                  <th className="py-2 px-3 text-start font-semibold text-gray-500 dark:text-gray-400">
                    {t('payrolls.fields.salary')}
                  </th>
                  <th className="py-2 px-3 text-start font-semibold text-gray-500 dark:text-gray-400">
                    {t('payrolls.fields.insurance')}
                  </th>
                  <th className="py-2 px-3 text-start font-semibold text-gray-500 dark:text-gray-400">
                    {t('payrolls.fields.bonusAccrual')}
                  </th>
                </tr>
              </thead>
              <tbody>
                {payroll.linesFullInfo.map((line) => (
                  <tr key={line.id} className="border-b border-gray-100 dark:border-gray-800 last:border-0">
                    <td className="py-2 px-3">{line.partyDisplayName}</td>
                    <td className="py-2 px-3">{formatMoney(line.salary)}</td>
                    <td className="py-2 px-3">{formatMoney(line.insurance)}</td>
                    <td className="py-2 px-3">{formatMoney(line.bonusAccrual)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <PayrollCancelDialog
            isOpen={isCancelOpen}
            payrollId={payroll.id}
            onClose={() => setIsCancelOpen(false)}
            onCancelled={load}
          />
        </>
      )}
    </Card>
  );
}
