import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { cancelPayroll } from '../api/payrollService';
import { PayrollError, type PayrollErrorCode } from '../types/payroll';
import { Alert, Button, Dialog, FormItem, Input } from './ui';
import { DateInput } from './DateInput';

interface PayrollCancelDialogProps {
  isOpen: boolean;
  payrollId: string | null;
  onClose: () => void;
  onCancelled: () => void;
}

export function PayrollCancelDialog({ isOpen, payrollId, onClose, onCancelled }: PayrollCancelDialogProps) {
  const { t } = useTranslation();
  const [cancelReason, setCancelReason] = useState('');
  const [reversalDate, setReversalDate] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<PayrollErrorCode | null>(null);

  const handleConfirm = async () => {
    if (!payrollId) return;
    setError(null);
    setIsSubmitting(true);
    try {
      await cancelPayroll(payrollId, cancelReason, reversalDate || null);
      setCancelReason('');
      setReversalDate('');
      onCancelled();
      onClose();
    } catch (err) {
      setError(err instanceof PayrollError ? err.code : 'unknown');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog isOpen={isOpen} onClose={onClose} onRequestClose={onClose} width={420}>
      <h4 className="mb-4">{t('payrolls.cancel.title')}</h4>

      {error && (
        <Alert type="danger" className="mb-3">
          {t(`payrolls.errors.${error}`)}
        </Alert>
      )}

      <FormItem label={t('payrolls.cancel.reason')} htmlFor="payrollCancelReason">
        <Input id="payrollCancelReason" value={cancelReason} onChange={(event) => setCancelReason(event.target.value)} required />
      </FormItem>
      <FormItem label={t('payrolls.cancel.reversalDate')} htmlFor="payrollReversalDate">
        <DateInput id="payrollReversalDate" value={reversalDate} onChange={setReversalDate} />
      </FormItem>

      <div className="flex justify-end gap-2 mt-4">
        <Button onClick={onClose} disabled={isSubmitting}>
          {t('common.cancel')}
        </Button>
        <Button variant="solid" onClick={handleConfirm} loading={isSubmitting}>
          {t('payrolls.cancel.confirm')}
        </Button>
      </div>
    </Dialog>
  );
}
