import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { cancelUnidentifiedDeposit } from '../api/unidentifiedDepositService';
import { UnidentifiedDepositError, type UnidentifiedDepositErrorCode } from '../types/unidentifiedDeposit';
import { Alert, Button, Dialog, FormItem, Input } from './ui';

interface UnidentifiedDepositCancelDialogProps {
  isOpen: boolean;
  unidentifiedDepositId: string | null;
  onClose: () => void;
  onCancelled: () => void;
}

export function UnidentifiedDepositCancelDialog({ isOpen, unidentifiedDepositId, onClose, onCancelled }: UnidentifiedDepositCancelDialogProps) {
  const { t } = useTranslation();
  const [cancelReason, setCancelReason] = useState('');
  const [reversalDate, setReversalDate] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<UnidentifiedDepositErrorCode | null>(null);

  const handleConfirm = async () => {
    if (!unidentifiedDepositId) return;
    setError(null);
    setIsSubmitting(true);
    try {
      await cancelUnidentifiedDeposit(unidentifiedDepositId, cancelReason, reversalDate || null);
      setCancelReason('');
      setReversalDate('');
      onCancelled();
      onClose();
    } catch (err) {
      setError(err instanceof UnidentifiedDepositError ? err.code : 'unknown');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog isOpen={isOpen} onClose={onClose} onRequestClose={onClose} width={420}>
      <h4 className="mb-4">{t('unidentifiedDeposits.cancel.title')}</h4>

      {error && (
        <Alert type="danger" className="mb-3">
          {t(`unidentifiedDeposits.errors.${error}`)}
        </Alert>
      )}

      <FormItem label={t('unidentifiedDeposits.cancel.reason')} htmlFor="unidentifiedDepositCancelReason">
        <Input id="unidentifiedDepositCancelReason" value={cancelReason} onChange={(event) => setCancelReason(event.target.value)} required />
      </FormItem>
      <FormItem label={t('unidentifiedDeposits.cancel.reversalDate')} htmlFor="unidentifiedDepositReversalDate">
        <Input
          id="unidentifiedDepositReversalDate"
          type="date"
          value={reversalDate}
          onChange={(event) => setReversalDate(event.target.value)}
        />
      </FormItem>

      <div className="flex justify-end gap-2 mt-4">
        <Button onClick={onClose} disabled={isSubmitting}>
          {t('common.cancel')}
        </Button>
        <Button variant="solid" onClick={handleConfirm} loading={isSubmitting}>
          {t('unidentifiedDeposits.cancel.confirm')}
        </Button>
      </div>
    </Dialog>
  );
}
