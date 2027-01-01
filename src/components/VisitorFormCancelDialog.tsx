import { useEffect, useId, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { HiOutlineBan } from 'react-icons/hi';
import { cancelVisitorForm } from '../api/visitorFormService';
import { VisitorFormError, type VisitorFormErrorCode } from '../types/visitorForm';
import { Alert, Button, Dialog, FormItem, Input } from './ui';

interface VisitorFormCancelDialogProps {
  /** The form to cancel; null keeps the dialog closed. */
  form: { id: string; fullName: string } | null;
  onClose: () => void;
  onCancelled: () => void;
}

/** Asks before a guest form is cancelled, with an optional reason. A cancelled form is not opened again. */
export function VisitorFormCancelDialog({ form, onClose, onCancelled }: VisitorFormCancelDialogProps) {
  const { t } = useTranslation();
  const titleId = useId();
  const [reason, setReason] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<VisitorFormErrorCode | null>(null);

  useEffect(() => {
    if (!form) return;
    setReason('');
    setError(null);
  }, [form]);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!form) return;
    setError(null);
    setIsSubmitting(true);
    try {
      await cancelVisitorForm(form.id, reason.trim() || null);
      onCancelled();
      onClose();
    } catch (err) {
      setError(err instanceof VisitorFormError ? err.code : 'unknown');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog isOpen={form !== null} onClose={onClose} onRequestClose={onClose} width={440} aria={{ labelledby: titleId }}>
      <h4 id={titleId} className="mb-3">{t('visitorForms.cancelTitle')}</h4>
      <form onSubmit={handleSubmit}>
        <p className="mb-4 text-sm">{t('visitorForms.cancelConfirm', { name: form?.fullName })}</p>
        {error && <Alert type="danger" className="mb-3">{t(`visitorForms.errors.${error}`)}</Alert>}
        <FormItem label={t('visitorForms.fields.cancelReason')} htmlFor="visitorFormCancelReason">
          <Input id="visitorFormCancelReason" maxLength={1000} value={reason} placeholder={t('visitorForms.cancelReasonOptional')} onChange={(event) => setReason(event.target.value)} />
        </FormItem>
        <div className="flex justify-end gap-2">
          <Button type="button" onClick={onClose} disabled={isSubmitting}>{t('common.cancel')}</Button>
          <Button variant="solid" type="submit" icon={<HiOutlineBan />} loading={isSubmitting}>{t('visitorForms.cancelAction')}</Button>
        </div>
      </form>
    </Dialog>
  );
}
