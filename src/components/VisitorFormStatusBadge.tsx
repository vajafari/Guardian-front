import { useTranslation } from 'react-i18next';
import type { VisitorFormStatus } from '../types/visitorForm';

const QUIET = 'bg-gray-100 text-gray-600 dark:bg-gray-700 dark:text-gray-300';
const STATUS_CLASS: Record<VisitorFormStatus, string> = {
  1: 'bg-warning-subtle text-warning',
  2: 'bg-success-subtle text-success',
  3: 'bg-error-subtle text-error',
  4: QUIET,
  5: QUIET,
  6: QUIET,
};

/** The status of a guest form as a labelled chip. The colour only repeats the label, so it is never the only cue. */
export function VisitorFormStatusBadge({ status }: { status: VisitorFormStatus }) {
  const { t } = useTranslation();
  return (
    <span className={`inline-flex items-center whitespace-nowrap rounded-md px-2 py-0.5 text-xs font-medium ${STATUS_CLASS[status]}`}>
      {t(`visitorForms.statuses.${status}`)}
    </span>
  );
}
