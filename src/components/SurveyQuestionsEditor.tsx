import { useTranslation } from 'react-i18next';
import { HiOutlineChevronDown, HiOutlineChevronUp, HiOutlinePlus, HiOutlineTrash, HiOutlineX } from 'react-icons/hi';
import { Button, FormItem, Input } from './ui';
import { NativeSelect } from './NativeSelect';
import { CheckTile } from './FormSection';
import { isChoiceQuestion, SURVEY_LIMITS, type SurveyQuestionType } from '../types/survey';
import { newSurveyOption, newSurveyQuestion, type SurveyQuestionDraft } from '../utils/surveyQuestionDrafts';

const QUESTION_TYPES: SurveyQuestionType[] = [1, 2, 3, 4, 5];

interface SurveyQuestionsEditorProps {
  questions: SurveyQuestionDraft[];
  onChange: (questions: SurveyQuestionDraft[]) => void;
  /** The questions are shown but cannot change (answers came in, or the user may only view). */
  disabled: boolean;
  errors: Record<string, string>;
}

/**
 * The form designer of a survey: one card per question in its order (type, title, description, required, the options of a choice
 * question and the selection range of a multiple-choice one), moved up and down, removed, and added by type at the end.
 */
export function SurveyQuestionsEditor({ questions, onChange, disabled, errors }: SurveyQuestionsEditorProps) {
  const { t } = useTranslation();

  const update = (key: string, change: Partial<SurveyQuestionDraft>) => {
    onChange(questions.map((question) => (question.key === key ? { ...question, ...change } : question)));
  };
  const changeType = (question: SurveyQuestionDraft, questionType: SurveyQuestionType) => {
    const keepsOptions = isChoiceQuestion(questionType) && isChoiceQuestion(question.questionType);
    update(question.key, {
      questionType,
      options: isChoiceQuestion(questionType) ? (keepsOptions ? question.options : [newSurveyOption(), newSurveyOption()]) : [],
      minSelectionCount: questionType === 3 ? question.minSelectionCount : '',
      maxSelectionCount: questionType === 3 ? question.maxSelectionCount : '',
    });
  };
  const move = (index: number, step: -1 | 1) => {
    const next = [...questions];
    [next[index], next[index + step]] = [next[index + step], next[index]];
    onChange(next);
  };
  const updateOption = (question: SurveyQuestionDraft, optionKey: string, title: string) => {
    update(question.key, { options: question.options.map((option) => (option.key === optionKey ? { ...option, title } : option)) });
  };

  return (
    <div className="space-y-3">
      {questions.length === 0 && (
        <p className="rounded-xl border border-dashed border-gray-300 px-4 py-8 text-center text-sm text-gray-500 dark:border-gray-600 dark:text-gray-400">
          {t('surveys.form.noQuestions')}
        </p>
      )}

      {questions.map((question, index) => {
        const error = errors[question.key];
        const idBase = `surveyQuestion-${question.key}`;
        return (
          <fieldset key={question.key} disabled={disabled}
            className={`@container min-w-0 rounded-xl border p-4 ${error ? 'border-error' : 'border-gray-200 dark:border-gray-700'}`}>
            <legend className="sr-only">{t('surveys.form.questionNumber', { number: index + 1 })}</legend>
            <div className="mb-3 flex flex-wrap items-center gap-2">
              <span className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-primary-subtle text-sm font-semibold text-primary tabular-nums">
                {index + 1}
              </span>
              <NativeSelect id={`${idBase}-type`} aria-label={t('surveys.form.questionType')} value={question.questionType} size="sm" className="w-auto" disabled={disabled}
                onChange={(event) => changeType(question, Number(event.target.value) as SurveyQuestionType)}>
                {QUESTION_TYPES.map((type) => <option key={type} value={type}>{t(`surveys.form.questionTypes.${type}`)}</option>)}
              </NativeSelect>
              {!disabled && (
                <div className="ms-auto flex items-center gap-1">
                  <Button type="button" variant="plain" size="xs" icon={<HiOutlineChevronUp />} disabled={index === 0}
                    title={t('surveys.form.moveUp')} aria-label={t('surveys.form.moveUp')} onClick={() => move(index, -1)} />
                  <Button type="button" variant="plain" size="xs" icon={<HiOutlineChevronDown />} disabled={index === questions.length - 1}
                    title={t('surveys.form.moveDown')} aria-label={t('surveys.form.moveDown')} onClick={() => move(index, 1)} />
                  <Button type="button" variant="plain" size="xs" icon={<HiOutlineTrash />}
                    title={t('surveys.form.removeQuestion')} aria-label={t('surveys.form.removeQuestion')}
                    onClick={() => onChange(questions.filter((item) => item.key !== question.key))} />
                </div>
              )}
            </div>

            <div className="grid gap-x-5 gap-y-3 @lg:grid-cols-[1fr_12rem] [&>.form-item]:mb-0">
              <FormItem label={t('surveys.form.questionTitle')} htmlFor={`${idBase}-title`} asterisk>
                <Input id={`${idBase}-title`} value={question.title} maxLength={SURVEY_LIMITS.questionTitleMaxLength} disabled={disabled}
                  invalid={!!error && !question.title.trim()} onChange={(event) => update(question.key, { title: event.target.value })} />
              </FormItem>
              <CheckTile checked={question.isRequired} onChange={(isRequired) => update(question.key, { isRequired })}>
                {t('surveys.form.required')}
              </CheckTile>
              <FormItem label={t('surveys.form.questionDescription')} htmlFor={`${idBase}-description`} className="@lg:col-span-2">
                <Input id={`${idBase}-description`} value={question.description} maxLength={SURVEY_LIMITS.questionDescriptionMaxLength} disabled={disabled}
                  placeholder={t('surveys.form.questionDescriptionHint')} onChange={(event) => update(question.key, { description: event.target.value })} />
              </FormItem>
            </div>

            {isChoiceQuestion(question.questionType) && (
              <div className="mt-3">
                <div className="mb-2 text-sm font-medium text-gray-700 dark:text-gray-300">{t('surveys.form.options')}</div>
                <ul className="space-y-2">
                  {question.options.map((option, optionIndex) => (
                    <li key={option.key} className="flex items-center gap-2">
                      <span aria-hidden className={`size-4 shrink-0 border-2 border-gray-300 dark:border-gray-600 ${question.questionType === 2 ? 'rounded-full' : 'rounded'}`} />
                      <Input size="sm" value={option.title} maxLength={SURVEY_LIMITS.optionTitleMaxLength} disabled={disabled}
                        aria-label={t('surveys.form.optionNumber', { number: optionIndex + 1 })}
                        placeholder={t('surveys.form.optionNumber', { number: optionIndex + 1 })}
                        invalid={!!error && !option.title.trim()} onChange={(event) => updateOption(question, option.key, event.target.value)} />
                      {!disabled && (
                        <Button type="button" variant="plain" size="xs" icon={<HiOutlineX />}
                          disabled={question.options.length <= SURVEY_LIMITS.minOptionCount}
                          title={t('surveys.form.removeOption')} aria-label={t('surveys.form.removeOption')}
                          onClick={() => update(question.key, { options: question.options.filter((item) => item.key !== option.key) })} />
                      )}
                    </li>
                  ))}
                </ul>
                {!disabled && question.options.length < SURVEY_LIMITS.maxOptionCount && (
                  <Button type="button" variant="plain" size="xs" className="mt-2" icon={<HiOutlinePlus />}
                    onClick={() => update(question.key, { options: [...question.options, newSurveyOption()] })}>
                    {t('surveys.form.addOption')}
                  </Button>
                )}
              </div>
            )}

            {question.questionType === 3 && (
              <div className="mt-3 grid gap-x-5 gap-y-3 @sm:grid-cols-2 [&>.form-item]:mb-0">
                <FormItem label={t('surveys.form.minSelection')} htmlFor={`${idBase}-min`}>
                  <Input id={`${idBase}-min`} type="number" min={1} disabled={disabled} max={question.options.length} value={question.minSelectionCount}
                    placeholder="1" onChange={(event) => update(question.key, { minSelectionCount: event.target.value })} />
                </FormItem>
                <FormItem label={t('surveys.form.maxSelection')} htmlFor={`${idBase}-max`}>
                  <Input id={`${idBase}-max`} type="number" min={1} disabled={disabled} max={question.options.length} value={question.maxSelectionCount}
                    placeholder={String(question.options.length)} onChange={(event) => update(question.key, { maxSelectionCount: event.target.value })} />
                </FormItem>
              </div>
            )}

            {!isChoiceQuestion(question.questionType) && (
              <p className="mt-2 text-xs text-gray-500 dark:text-gray-400">{t(`surveys.form.typeHints.${question.questionType}`)}</p>
            )}

            {error && <p role="alert" className="mt-3 text-sm text-error">{error}</p>}
          </fieldset>
        );
      })}

      {!disabled && (
        <div className="flex flex-wrap items-center gap-2 rounded-xl bg-gray-50 p-3 dark:bg-gray-700/40">
          {questions.length >= SURVEY_LIMITS.maxQuestionCount ? (
            <span className="text-sm text-gray-500 dark:text-gray-400">{t('surveys.form.maxQuestions', { count: SURVEY_LIMITS.maxQuestionCount })}</span>
          ) : (
            <>
              <span className="text-sm font-medium text-gray-700 dark:text-gray-300">{t('surveys.form.addQuestion')}</span>
              {QUESTION_TYPES.map((type) => (
                <Button key={type} type="button" size="xs" icon={<HiOutlinePlus />} onClick={() => onChange([...questions, newSurveyQuestion(type)])}>
                  {t(`surveys.form.questionTypes.${type}`)}
                </Button>
              ))}
            </>
          )}
        </div>
      )}
    </div>
  );
}
