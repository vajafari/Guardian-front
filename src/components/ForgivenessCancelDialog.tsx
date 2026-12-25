import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { cancelForgiveness } from '../api/forgivenessService';
import { ForgivenessError, type ForgivenessErrorCode } from '../types/forgiveness';
import { Alert, Button, Dialog, FormItem, Input } from './ui';
import { DateInput } from './DateInput';

interface ForgivenessCancelDialogProps {
  isOpen: boolean;
  forgivenessId: string | null;
  onClose: () => void;
  onCancelled: () => void;
}

export function ForgivenessCancelDialog({ isOpen, forgivenessId, onClose, onCancelled }: ForgivenessCancelDialogProps) {
  const { t } = useTranslation();
  const [cancelReason, setCancelReason] = useState('');
  const [reversalDate, setReversalDate] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<ForgivenessErrorCode | null>(null);

  const handleConfirm = async () => {
    if (!forgivenessId) return;
    setError(null);
    setIsSubmitting(true);
    try {
      await cancelForgiveness(forgivenessId, cancelReason, reversalDate || null);
      setCancelReason('');
      setReversalDate('');
      onCancelled();
      onClose();
    } catch (err) {
      setError(err instanceof ForgivenessError ? err.code : 'unknown');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog isOpen={isOpen} onClose={onClose} onRequestClose={onClose} width={420}>
      <h4 className="mb-4">{t('forgivenesses.cancel.title')}</h4>

      {error && (
        <Alert type="danger" className="mb-3">
          {t(`forgivenesses.errors.${error}`)}
        </Alert>
      )}

      <FormItem label={t('forgivenesses.cancel.reason')} htmlFor="forgivenessCancelReason">
        <Input id="forgivenessCancelReason" value={cancelReason} onChange={(event) => setCancelReason(event.target.value)} required />
      </FormItem>
      <FormItem label={t('forgivenesses.cancel.reversalDate')} htmlFor="forgivenessReversalDate">
        <DateInput id="forgivenessReversalDate" value={reversalDate} onChange={setReversalDate} />
      </FormItem>

      <div className="flex justify-end gap-2 mt-4">
        <Button onClick={onClose} disabled={isSubmitting}>
          {t('common.cancel')}
        </Button>
        <Button variant="solid" onClick={handleConfirm} loading={isSubmitting}>
          {t('forgivenesses.cancel.confirm')}
        </Button>
      </div>
    </Dialog>
  );
}
