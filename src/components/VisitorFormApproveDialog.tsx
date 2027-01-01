import { useEffect, useId, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { HiOutlineCheck } from 'react-icons/hi';
import { approveVisitorForm } from '../api/visitorFormService';
import { VisitorFormError, type VisitorFormErrorCode, type VisitorFormGridRow } from '../types/visitorForm';
import { visitorCarPlatesText } from '../utils/visitorForm';
import { ParkPlaceGroupField } from './ParkPlaceGroupField';
import { Alert, Button, Dialog } from './ui';

interface VisitorFormApproveDialogProps {
  /** The request to approve; null keeps the dialog closed. */
  form: VisitorFormGridRow | null;
  onClose: () => void;
  onDone: () => void;
}

/** Approves the request of a guest who comes with a car: the manager sees the cars and their park place group, and may choose another group. */
export function VisitorFormApproveDialog({ form, onClose, onDone }: VisitorFormApproveDialogProps) {
  const { t } = useTranslation();
  const titleId = useId();
  const [parkPlaceGroupId, setParkPlaceGroupId] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<VisitorFormErrorCode | null>(null);
  const savedGroupId = form?.ParkPlaceGroupId || '';

  useEffect(() => {
    if (!form) return;
    setParkPlaceGroupId(form.ParkPlaceGroupId || '');
    setError(null);
  }, [form]);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!form) return;
    setError(null);
    setIsSubmitting(true);
    try {
      // Without a group the request keeps its own, which may be one that the manager has no access to.
      await approveVisitorForm(form.Id, parkPlaceGroupId === savedGroupId ? null : parkPlaceGroupId);
      onDone();
      onClose();
    } catch (err) {
      setError(err instanceof VisitorFormError ? err.code : 'unknown');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog isOpen={form !== null} onClose={onClose} onRequestClose={onClose} width={480} aria={{ labelledby: titleId }}>
      <h4 id={titleId} className="mb-3">{t('visitorFormApprovals.approve')}</h4>
      {form && (
        <form onSubmit={handleSubmit}>
          <p className="mb-4 text-sm">{t('visitorFormApprovals.approveConfirm', { name: form.FullName })}</p>
          {error && <Alert type="danger" className="mb-3">{t(`visitorForms.errors.${error}`)}</Alert>}
          <dl className="mb-4">
            <dt className="text-xs text-gray-500 dark:text-gray-400">{t('visitorForms.fields.cars')}</dt>
            <dd className="text-sm [overflow-wrap:anywhere]">{visitorCarPlatesText(t, form.CarPlates)}</dd>
          </dl>
          <ParkPlaceGroupField id="visitorFormApproveParkPlaceGroup" label={t('visitorForms.fields.parkPlaceGroup')}
            value={parkPlaceGroupId} onChange={setParkPlaceGroupId} allowEmpty={!savedGroupId}
            knownGroup={savedGroupId ? { id: savedGroupId, title: form.ParkPlaceGroupTitle, parkingTitle: form.ParkingTitle } : null}
            hint={t(parkPlaceGroupId ? 'visitorForms.parkPlaceGroupHint' : 'visitorForms.parkPlaceGroupNone')} />
          <div className="flex justify-end gap-2">
            <Button type="button" onClick={onClose} disabled={isSubmitting}>{t('common.cancel')}</Button>
            <Button variant="solid" type="submit" icon={<HiOutlineCheck />} loading={isSubmitting}>{t('visitorFormApprovals.approve')}</Button>
          </div>
        </form>
      )}
    </Dialog>
  );
}
