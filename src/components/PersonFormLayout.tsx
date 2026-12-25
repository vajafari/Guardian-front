import { useTranslation } from 'react-i18next';
import { Alert, Button } from './ui';

interface PersonFormActionsProps {
  isSubmitting: boolean;
  onCancel: () => void;
  error?: string;
  /** Id of the form the save button submits, when the actions sit outside it. */
  formId?: string;
}

export function PersonFormActions({ isSubmitting, onCancel, error, formId }: PersonFormActionsProps) {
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
        <Button variant="solid" type="submit" form={formId} loading={isSubmitting}>
          {t(isSubmitting ? 'persons.saving' : 'persons.save')}
        </Button>
      </div>
    </div>
  );
}
