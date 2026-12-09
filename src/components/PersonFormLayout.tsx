import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, Button } from './ui';

export function PersonFormSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="@container min-w-0">
      <fieldset className="min-w-0 rounded-xl border border-gray-200 px-4 pb-4 dark:border-gray-700">
        <legend className="px-2 text-sm font-semibold text-gray-900 dark:text-gray-100">{title}</legend>
        <div className="grid min-w-0 gap-x-5 gap-y-4 pt-3 @sm:grid-cols-2 [&>.form-item]:mb-0 [&>.form-item]:min-w-0">
          {children}
        </div>
      </fieldset>
    </div>
  );
}

interface PersonFormActionsProps {
  isSubmitting: boolean;
  onCancel: () => void;
  error?: string;
}

export function PersonFormActions({ isSubmitting, onCancel, error }: PersonFormActionsProps) {
  const { t } = useTranslation();

  return (
    <div className="mt-4 shrink-0 border-t border-gray-200 pt-4 dark:border-gray-700">
      {error && (
        <div role="alert" className="mb-3">
          <Alert type="danger">{error}</Alert>
        </div>
      )}
      <div className="flex flex-wrap justify-end gap-2">
        <Button type="button" disabled={isSubmitting} onClick={onCancel}>
          {t('common.cancel')}
        </Button>
        <Button variant="solid" type="submit" loading={isSubmitting}>
          {t(isSubmitting ? 'persons.saving' : 'persons.save')}
        </Button>
      </div>
    </div>
  );
}
