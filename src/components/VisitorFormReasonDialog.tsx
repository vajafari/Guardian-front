import { useEffect, useId, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { HiOutlineBan, HiOutlineX } from 'react-icons/hi';
import { cancelMyVisitorForm, cancelVisitorForm, rejectVisitorForm } from '../api/visitorFormService';
import { VisitorFormError, type VisitorFormErrorCode } from '../types/visitorForm';
import { Alert, Button, Dialog, FormItem, Input } from './ui';

/** `cancel` by the staff, `myCancel` by the resident, `reject` the request of a resident. */
type VisitorFormReasonAction = 'cancel' | 'myCancel' | 'reject';

const SEND = { cancel: cancelVisitorForm, myCancel: cancelMyVisitorForm, reject: rejectVisitorForm };

interface VisitorFormReasonDialogProps {
  action: VisitorFormReasonAction;
  /** The form to cancel or reject; null keeps the dialog closed. `isCardOut`: the guest still has the card of the building. */
  form: { id: string; fullName: string; isCardOut?: boolean } | null;
  onClose: () => void;
  onDone: () => void;
}

/** Asks before a guest form is cancelled, with an optional reason, or rejected, with a reason that the resident will see. Neither is opened again. */
export function VisitorFormReasonDialog({ action, form, onClose, onDone }: VisitorFormReasonDialogProps) {
  const { t } = useTranslation();
  const titleId = useId();
  const [reason, setReason] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<VisitorFormErrorCode | null>(null);
  const isReject = action === 'reject';
  const texts = isReject ? 'reject' : 'cancel';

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
      await SEND[action](form.id, reason.trim() || null);
      onDone();
      onClose();
    } catch (err) {
      setError(err instanceof VisitorFormError ? err.code : 'unknown');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog isOpen={form !== null} onClose={onClose} onRequestClose={onClose} width={440} aria={{ labelledby: titleId }}>
      <h4 id={titleId} className="mb-3">{t(`visitorForms.${texts}Title`)}</h4>
      <form onSubmit={handleSubmit}>
        <p className="mb-4 text-sm">{t(`visitorForms.${texts}Confirm`, { name: form?.fullName })}</p>
        {form?.isCardOut && <Alert type="warning" className="mb-3">{t('visitorForms.cancelCardOut')}</Alert>}
        {error && <Alert type="danger" className="mb-3">{t(`visitorForms.errors.${error}`)}</Alert>}
        <FormItem label={t(`visitorForms.fields.${texts}Reason`)} htmlFor="visitorFormReason" asterisk={isReject}>
          <Input id="visitorFormReason" required={isReject} maxLength={1000} value={reason} placeholder={isReject ? undefined : t('visitorForms.cancelReasonOptional')}
            onChange={(event) => setReason(event.target.value)} />
        </FormItem>
        <div className="flex justify-end gap-2">
          <Button type="button" onClick={onClose} disabled={isSubmitting}>{t('common.cancel')}</Button>
          <Button variant="solid" type="submit" icon={isReject ? <HiOutlineX /> : <HiOutlineBan />} loading={isSubmitting}>{t(`visitorForms.${texts}Action`)}</Button>
        </div>
      </form>
    </Dialog>
  );
}
