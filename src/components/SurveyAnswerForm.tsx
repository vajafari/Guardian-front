import { useTranslation } from 'react-i18next';
import { HiStar } from 'react-icons/hi';
import { Input } from './ui';
import { SURVEY_LIMITS, isChoiceQuestion, type SurveyQuestion } from '../types/survey';
import { EMPTY_SURVEY_ANSWER_DRAFT, selectionHint, selectionRange, type SurveyAnswerDraft, type SurveyAnswerDrafts } from '../utils/surveyAnswers';

interface SurveyAnswerFormProps {
  questions: readonly SurveyQuestion[];
  drafts: SurveyAnswerDrafts;
  onChange?: (questionId: string, draft: SurveyAnswerDraft) => void;
  /** Shows saved answers: nothing can be changed. */
  readOnly?: boolean;
  /** An anonymous survey warns the respondent not to write their name in a text answer. */
  isAnonymous?: boolean;
  errors?: Record<string, string>;
  /** Keeps the ids of two forms on one page apart (the preview beside the page). */
  idPrefix?: string;
}

const TILE = 'flex cursor-pointer items-center gap-3 rounded-lg border border-gray-200 px-3 py-2.5 text-sm transition-colors hover:border-primary-mild dark:border-gray-700 has-[:checked]:border-primary has-[:checked]:bg-primary-subtle has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-primary';

/**
 * The form a respondent fills in: each question in a card with its number, title, «required» mark and description, and the
 * control of its type — yes / no, one option, several options (with the allowed count), a 1-5 rating, or a text with a counter.
 */
export function SurveyAnswerForm({ questions, drafts, onChange, readOnly = false, isAnonymous = false, errors = {}, idPrefix = 'survey' }: SurveyAnswerFormProps) {
  const { t } = useTranslation();
  const change = (question: SurveyQuestion, draft: Partial<SurveyAnswerDraft>) => {
    if (readOnly || !onChange) return;
    onChange(question.id, { ...(drafts[question.id] ?? EMPTY_SURVEY_ANSWER_DRAFT), ...draft });
  };

  return (
    <ol className="space-y-4">
      {questions.map((question, index) => {
        const draft = drafts[question.id] ?? EMPTY_SURVEY_ANSWER_DRAFT;
        const name = `${idPrefix}-${question.id}`;
        const error = errors[question.id];
        const range = question.questionType === 3 ? selectionRange(question) : null;
        return (
          <li key={question.id} id={`${name}-card`}
            className={`rounded-xl border p-4 ${error ? 'border-error' : 'border-gray-200 dark:border-gray-700'}`}>
            <fieldset disabled={readOnly} aria-describedby={error ? `${name}-error` : undefined}>
              <legend className="flex w-full items-start gap-3">
                <span className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-lg bg-primary-subtle text-sm font-semibold text-primary tabular-nums">
                  {index + 1}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold text-gray-900 dark:text-gray-100 break-words">
                    {question.title}
                    {question.isRequired && <span className="ms-1 text-error" aria-label={t('mySurveys.form.required')}>*</span>}
                  </span>
                  {question.description && (
                    <span className="mt-1 block text-sm text-gray-500 dark:text-gray-400 whitespace-pre-line break-words">{question.description}</span>
                  )}
                  {range && (
                    <span className="mt-1 block text-xs text-gray-500 dark:text-gray-400">{selectionHint(range.min, range.max, t)}</span>
                  )}
                </span>
              </legend>

              <div className="mt-3 ps-10">
                {question.questionType === 1 && (
                  <div role="radiogroup" className="grid max-w-sm grid-cols-2 gap-2">
                    {[SURVEY_LIMITS.yesValue, SURVEY_LIMITS.noValue].map((value) => (
                      <label key={value} className={`${TILE} justify-center`}>
                        <input type="radio" name={name} className="accent-primary" checked={draft.numberValue === value}
                          onChange={() => change(question, { numberValue: value })} />
                        {t(value === SURVEY_LIMITS.yesValue ? 'common.yes' : 'common.no')}
                      </label>
                    ))}
                  </div>
                )}

                {isChoiceQuestion(question.questionType) && (
                  <div role={question.questionType === 2 ? 'radiogroup' : 'group'} className="grid gap-2 @lg:grid-cols-2">
                    {question.surveyQuestionOptions.map((option) => {
                      const checked = draft.optionIds.includes(option.id);
                      return (
                        <label key={option.id} className={TILE}>
                          <input type={question.questionType === 2 ? 'radio' : 'checkbox'} name={name} className="accent-primary" checked={checked}
                            onChange={() => change(question, {
                              optionIds: question.questionType === 2
                                ? [option.id]
                                : checked ? draft.optionIds.filter((id) => id !== option.id) : [...draft.optionIds, option.id],
                            })} />
                          <span className="min-w-0 break-words">{option.title}</span>
                        </label>
                      );
                    })}
                    {question.questionType === 2 && !question.isRequired && draft.optionIds.length > 0 && !readOnly && (
                      <button type="button" className="justify-self-start text-xs text-primary hover:underline" onClick={() => change(question, { optionIds: [] })}>
                        {t('mySurveys.form.clearChoice')}
                      </button>
                    )}
                  </div>
                )}

                {question.questionType === 4 && (
                  <div>
                    <div role="radiogroup" className="flex flex-wrap gap-2">
                      {Array.from({ length: SURVEY_LIMITS.ratingMax - SURVEY_LIMITS.ratingMin + 1 }, (_, offset) => SURVEY_LIMITS.ratingMin + offset).map((value) => {
                        const isFilled = draft.numberValue !== null && value <= draft.numberValue;
                        return (
                          <label key={value} title={t(`mySurveys.form.rating${value}`)}
                            className="flex w-14 cursor-pointer flex-col items-center gap-1 rounded-lg border border-gray-200 py-2 text-sm transition-colors hover:border-primary-mild dark:border-gray-700 has-[:checked]:border-primary has-[:checked]:bg-primary-subtle has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-primary">
                            <input type="radio" name={name} className="sr-only" checked={draft.numberValue === value}
                              aria-label={`${value} — ${t(`mySurveys.form.rating${value}`)}`}
                              onChange={() => change(question, { numberValue: value })} />
                            <HiStar className={`text-xl ${isFilled ? 'text-primary' : 'text-gray-300 dark:text-gray-600'}`} aria-hidden />
                            <span className="font-semibold tabular-nums">{value}</span>
                          </label>
                        );
                      })}
                    </div>
                    <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
                      {draft.numberValue === null ? t('mySurveys.form.ratingHint') : t(`mySurveys.form.rating${draft.numberValue}`)}
                    </p>
                    {!question.isRequired && draft.numberValue !== null && !readOnly && (
                      <button type="button" className="mt-1 text-xs text-primary hover:underline" onClick={() => change(question, { numberValue: null })}>
                        {t('mySurveys.form.clearChoice')}
                      </button>
                    )}
                  </div>
                )}

                {question.questionType === 5 && (
                  readOnly ? (
                    <p className="whitespace-pre-line break-words rounded-lg bg-gray-50 px-3 py-2 text-sm dark:bg-gray-700/40">
                      {draft.textValue || <span className="text-gray-400">{t('mySurveys.form.noText')}</span>}
                    </p>
                  ) : (
                    <div>
                      <Input textArea rows={4} id={`${name}-text`} value={draft.textValue} maxLength={SURVEY_LIMITS.textAnswerMaxLength}
                        aria-label={question.title} invalid={!!error}
                        onChange={(event) => change(question, { textValue: event.target.value })} />
                      <div className="mt-1 flex flex-wrap justify-between gap-2 text-xs text-gray-500 dark:text-gray-400">
                        <span>{isAnonymous ? t('mySurveys.form.anonymousTextWarning') : ''}</span>
                        <span className="tabular-nums">{t('mySurveys.form.charCount', { count: draft.textValue.length, max: SURVEY_LIMITS.textAnswerMaxLength })}</span>
                      </div>
                    </div>
                  )
                )}

                {error && <p id={`${name}-error`} className="mt-2 text-sm text-error">{error}</p>}
              </div>
            </fieldset>
          </li>
        );
      })}
    </ol>
  );
}
