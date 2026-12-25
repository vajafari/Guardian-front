import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate, useParams } from 'react-router-dom';
import { HiOutlineArrowLeft, HiOutlineBan } from 'react-icons/hi';
import { getUnidentifiedDepositById } from '../api/unidentifiedDepositService';
import type { UnidentifiedDepositFullInfo } from '../types/unidentifiedDeposit';
import { Alert, Button, Card, Spinner } from '../components/ui';
import { UnidentifiedDepositCancelDialog } from '../components/UnidentifiedDepositCancelDialog';
import { useDateFormat } from '../hooks/useDateFormat';
import { formatMoney } from '../utils/money';

export function UnidentifiedDepositDetailPage() {
  const { t } = useTranslation();
  const { formatDate } = useDateFormat();
  const navigate = useNavigate();
  const { id } = useParams<{ id: string }>();
  const [deposit, setDeposit] = useState<UnidentifiedDepositFullInfo | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [hasError, setHasError] = useState(false);
  const [isCancelOpen, setIsCancelOpen] = useState(false);

  const load = async () => {
    if (!id) return;
    setIsLoading(true);
    setHasError(false);
    try {
      const result = await getUnidentifiedDepositById(id);
      setDeposit(result);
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

  const infoFields: Array<{ label: string; value: string }> = deposit
    ? [
        { label: t('unidentifiedDeposits.fields.accountingEntity'), value: deposit.accountingEntityTitle },
        { label: t('unidentifiedDeposits.fields.cashAccount'), value: deposit.cashAccountTitle },
        { label: t('unidentifiedDeposits.fields.amount'), value: formatMoney(deposit.amount) },
        { label: t('unidentifiedDeposits.fields.bankReference'), value: deposit.bankReference ?? '—' },
        { label: t('unidentifiedDeposits.fields.documentDate'), value: formatDate(deposit.documentDate) },
        { label: t('unidentifiedDeposits.fields.status'), value: t(`unidentifiedDeposits.statuses.${deposit.status}`) },
        { label: t('unidentifiedDeposits.fields.description'), value: deposit.description ?? '—' },
      ]
    : [];

  if (deposit?.status === 3) {
    infoFields.push({ label: t('unidentifiedDeposits.fields.cancelReason'), value: deposit.cancelReason ?? '—' });
  }

  return (
    <Card>
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-3">
          <Button variant="plain" size="sm" icon={<HiOutlineArrowLeft />} onClick={() => navigate('/fin/unidentified-deposits')}>
            {t('unidentifiedDeposits.detail.back')}
          </Button>
          <h1>{deposit ? deposit.documentNumber : t('unidentifiedDeposits.title')}</h1>
        </div>
        {deposit && deposit.status === 2 && (
          <Button size="sm" icon={<HiOutlineBan />} onClick={() => setIsCancelOpen(true)}>
            {t('unidentifiedDeposits.cancel.title')}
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
            <span>{t('unidentifiedDeposits.detail.loadError')}</span>
            <Button size="sm" onClick={load}>
              {t('unidentifiedDeposits.retry')}
            </Button>
          </div>
        </Alert>
      ) : !deposit ? (
        <p className="text-gray-500 dark:text-gray-400 py-6 text-center">{t('unidentifiedDeposits.detail.notFound')}</p>
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-x-6 gap-y-4 mb-6">
            {infoFields.map((field) => (
              <div key={field.label}>
                <div className="text-xs text-gray-500 dark:text-gray-400">{field.label}</div>
                <div className="text-sm">{field.value}</div>
              </div>
            ))}
            <div>
              <div className="text-xs text-gray-500 dark:text-gray-400">{t('unidentifiedDeposits.fields.identified')}</div>
              <div className="text-sm">
                {deposit.identifiedByReceiptId ? (
                  <button
                    type="button"
                    className="text-primary underline"
                    onClick={() => navigate(`/fin/receipts/${deposit.identifiedByReceiptId}`)}
                  >
                    {t('unidentifiedDeposits.identified.viewReceipt')}
                  </button>
                ) : (
                  t('unidentifiedDeposits.identified.no')
                )}
              </div>
            </div>
          </div>

          <UnidentifiedDepositCancelDialog
            isOpen={isCancelOpen}
            unidentifiedDepositId={deposit.id}
            onClose={() => setIsCancelOpen(false)}
            onCancelled={load}
          />
        </>
      )}
    </Card>
  );
}
