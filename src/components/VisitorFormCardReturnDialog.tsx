import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { returnVisitorFormCard } from '../api/visitorFormService';
import { VisitorFormError, isVisitorFormOpen, type VisitorFormErrorCode, type VisitorFormGridRow } from '../types/visitorForm';
import { isolateLtr } from '../utils/dateTime';
import { ConfirmDialog } from './ConfirmDialog';

interface VisitorFormCardReturnDialogProps {
  /** The form whose card came back; null keeps the dialog closed. */
  form: VisitorFormGridRow | null;
  onClose: () => void;
  onDone: () => void;
}

/** «عودت کارت»: asks before the card of a guest is taken back, because it ends the access of a guest whose time has not passed yet. */
export function VisitorFormCardReturnDialog({ form, onClose, onDone }: VisitorFormCardReturnDialogProps) {
  const { t } = useTranslation();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<VisitorFormErrorCode | null>(null);

  useEffect(() => {
    if (form) setError(null);
  }, [form]);

  const handleConfirm = async () => {
    if (!form) return;
    setError(null);
    setIsSubmitting(true);
    try {
      await returnVisitorFormCard(form.Id);
      onDone();
      onClose();
    } catch (err) {
      setError(err instanceof VisitorFormError ? err.code : 'unknown');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <ConfirmDialog isOpen={form !== null} title={t('visitorForms.returnCardTitle')} confirmText={t('visitorForms.returnCardTitle')}
      message={form ? t(`visitorForms.${isVisitorFormOpen(form.Status) ? 'returnCardConfirm' : 'returnCardConfirmClosed'}`,
        { number: isolateLtr(form.IdentificationCardValue ?? ''), name: form.FullName }) : undefined}
      error={error && t(`visitorForms.errors.${error}`)} isConfirming={isSubmitting} onConfirm={handleConfirm} onClose={onClose} />
  );
}
