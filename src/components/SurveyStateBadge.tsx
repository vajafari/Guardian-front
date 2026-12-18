import { useTranslation } from 'react-i18next';
import type { SurveyState, SurveyStatus } from '../types/survey';

const CHIP = 'inline-flex items-center whitespace-nowrap rounded-md px-2 py-0.5 text-xs font-medium';

const STATE_CLASS: Record<SurveyState, string> = {
  1: 'bg-gray-100 text-gray-600 dark:bg-gray-700 dark:text-gray-300',
  2: 'bg-info-subtle text-info',
  3: 'bg-success-subtle text-success',
  4: 'bg-gray-100 text-gray-600 dark:bg-gray-700 dark:text-gray-300',
};

/**
 * The state of a survey as a labelled chip: draft, not started, running or ended; a survey closed early reads «بسته شده».
 * The colour only repeats the label, so it is never the only cue.
 */
export function SurveyStateBadge({ state, status }: { state: SurveyState; status: SurveyStatus }) {
  const { t } = useTranslation();
  if (status === 3) {
    return <span className={`${CHIP} bg-warning-subtle text-warning`}>{t('surveys.closedEarly')}</span>;
  }
  return <span className={`${CHIP} ${STATE_CLASS[state]}`}>{t(`surveys.states.${state}`)}</span>;
}
