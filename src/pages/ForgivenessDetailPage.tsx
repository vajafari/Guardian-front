import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate, useParams } from 'react-router-dom';
import { HiOutlineArrowLeft, HiOutlineBan } from 'react-icons/hi';
import { getForgivenessById } from '../api/forgivenessService';
import type { ForgivenessFullInfo } from '../types/forgiveness';
import { Alert, Button, Card, Spinner } from '../components/ui';
import { ForgivenessCancelDialog } from '../components/ForgivenessCancelDialog';
import { useDateFormat } from '../hooks/useDateFormat';
import { formatMoney } from '../utils/money';

export function ForgivenessDetailPage() {
  const { t } = useTranslation();
  const { formatDate } = useDateFormat();
  const navigate = useNavigate();
  const { id } = useParams<{ id: string }>();
  const [forgiveness, setForgiveness] = useState<ForgivenessFullInfo | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [hasError, setHasError] = useState(false);
  const [isCancelOpen, setIsCancelOpen] = useState(false);

  const load = async () => {
    if (!id) return;
    setIsLoading(true);
    setHasError(false);
    try {
      const result = await getForgivenessById(id);
      setForgiveness(result);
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

  const infoFields: Array<{ label: string; value: string }> = forgiveness
    ? [
        { label: t('forgivenesses.fields.accountingEntity'), value: forgiveness.accountingEntityTitle },
        { label: t('forgivenesses.fields.party'), value: forgiveness.partyDisplayName },
        { label: t('forgivenesses.fields.forgivenessKind'), value: t(`forgivenesses.forgivenessKinds.${forgiveness.forgivenessKind}`) },
        { label: t('forgivenesses.fields.amount'), value: formatMoney(forgiveness.amount) },
        { label: t('forgivenesses.fields.documentDate'), value: formatDate(forgiveness.documentDate) },
        { label: t('forgivenesses.fields.status'), value: t(`forgivenesses.statuses.${forgiveness.status}`) },
        { label: t('forgivenesses.fields.description'), value: forgiveness.description ?? '—' },
      ]
    : [];

  if (forgiveness?.status === 3) {
    infoFields.push({ label: t('forgivenesses.fields.cancelReason'), value: forgiveness.cancelReason ?? '—' });
  }

  return (
    <Card>
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-3">
          <Button variant="plain" size="sm" icon={<HiOutlineArrowLeft />} onClick={() => navigate('/fin/forgivenesses')}>
            {t('forgivenesses.detail.back')}
          </Button>
          <h1>{forgiveness ? forgiveness.documentNumber : t('forgivenesses.title')}</h1>
        </div>
        {forgiveness && forgiveness.status === 2 && (
          <Button size="sm" icon={<HiOutlineBan />} onClick={() => setIsCancelOpen(true)}>
            {t('forgivenesses.cancel.title')}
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
            <span>{t('forgivenesses.detail.loadError')}</span>
            <Button size="sm" onClick={load}>
              {t('forgivenesses.retry')}
            </Button>
          </div>
        </Alert>
      ) : !forgiveness ? (
        <p className="text-gray-500 dark:text-gray-400 py-6 text-center">{t('forgivenesses.detail.notFound')}</p>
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

          <h4 className="mb-3">{t('forgivenesses.detail.lines')}</h4>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-gray-200 dark:border-gray-700 text-start">
                  <th className="py-2 px-3 text-start font-semibold text-gray-500 dark:text-gray-400">
                    {t('forgivenesses.allocation.receivableTitle')}
                  </th>
                  <th className="py-2 px-3 text-start font-semibold text-gray-500 dark:text-gray-400">
                    {t('forgivenesses.allocation.dueDate')}
                  </th>
                  <th className="py-2 px-3 text-start font-semibold text-gray-500 dark:text-gray-400">
                    {t('forgivenesses.fields.amount')}
                  </th>
                </tr>
              </thead>
              <tbody>
                {forgiveness.linesFullInfo.map((line) => (
                  <tr key={line.id} className="border-b border-gray-100 dark:border-gray-800 last:border-0">
                    <td className="py-2 px-3">{line.receivableTitle}</td>
                    <td className="py-2 px-3">{formatDate(line.receivableDueDate)}</td>
                    <td className="py-2 px-3">{formatMoney(line.amount)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <ForgivenessCancelDialog
            isOpen={isCancelOpen}
            forgivenessId={forgiveness.id}
            onClose={() => setIsCancelOpen(false)}
            onCancelled={load}
          />
        </>
      )}
    </Card>
  );
}
