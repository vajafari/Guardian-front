import { useId, type FormEvent, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { FormSection } from './FormSection';
import { Alert, Button, Dialog, FormContainer } from './ui';

export function ReservationDialog({ isOpen, title, onClose, children }: {
  isOpen: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const titleId = useId();

  return (
    <Dialog isOpen={isOpen} onClose={onClose} onRequestClose={onClose} width={760}
      aria={{ labelledby: titleId }}
      contentClassName="my-4 flex max-h-[calc(100dvh-2rem)] flex-col p-4 sm:my-6 sm:max-h-[calc(100dvh-3rem)] sm:p-6">
      <h4 id={titleId} className="mb-4 shrink-0 pe-9">{title}</h4>
      {isOpen && children}
    </Dialog>
  );
}

export function ReservationFormLayout({ schedule, participants, notes, hint, error, submitLabel, isSubmitting, onSubmit, onClose }: {
  schedule: ReactNode;
  participants: ReactNode;
  notes: ReactNode;
  hint: string;
  error?: string;
  submitLabel: string;
  isSubmitting: boolean;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
  onClose: () => void;
}) {
  const { t } = useTranslation();

  return (
    <form onSubmit={onSubmit} className="flex min-h-0 flex-col">
      <FormContainer className="min-h-0 space-y-4 overflow-y-auto pe-1">
        <FormSection title={t('reservations.formSections.schedule')}>{schedule}</FormSection>
        <FormSection title={t('reservations.formSections.participants')}>{participants}</FormSection>
        <div className="[&>.form-item]:mb-0">{notes}</div>
      </FormContainer>
      <div className="mt-4 shrink-0 border-t border-gray-200 pt-3 dark:border-gray-700">
        {error && <Alert type="danger" className="mb-3">{error}</Alert>}
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
          <p className="flex-1 basis-56 text-xs text-gray-500 dark:text-gray-400">{hint}</p>
          <div className="ms-auto flex gap-2">
            <Button type="button" disabled={isSubmitting} onClick={onClose}>{t('common.cancel')}</Button>
            <Button variant="solid" type="submit" loading={isSubmitting}>{submitLabel}</Button>
          </div>
        </div>
      </div>
    </form>
  );
}
