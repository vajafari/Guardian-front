import { isChoiceQuestion, SURVEY_LIMITS, type SurveyQuestion, type SurveyQuestionType } from '../types/survey';

export const EMPTY_GUID = '00000000-0000-0000-0000-000000000000';

export interface SurveyOptionDraft {
  /** A key of the row on this form only (a new row has no id yet). */
  key: string;
  /** The option's id, or the empty GUID for a new option. */
  id: string;
  title: string;
}

export interface SurveyQuestionDraft {
  key: string;
  id: string;
  questionType: SurveyQuestionType;
  title: string;
  description: string;
  isRequired: boolean;
  /** Only for a multiple-choice question; '' = no limit. */
  minSelectionCount: string;
  maxSelectionCount: string;
  options: SurveyOptionDraft[];
}

/** A new empty option of a choice question. */
export function newSurveyOption(title = ''): SurveyOptionDraft {
  return { key: crypto.randomUUID(), id: EMPTY_GUID, title };
}

export function newSurveyQuestion(questionType: SurveyQuestionType): SurveyQuestionDraft {
  return {
    key: crypto.randomUUID(),
    id: EMPTY_GUID,
    questionType,
    title: '',
    description: '',
    isRequired: true,
    minSelectionCount: '',
    maxSelectionCount: '',
    options: isChoiceQuestion(questionType) ? [newSurveyOption(), newSurveyOption()] : [],
  };
}

/** The questions of a loaded survey as rows of the form, in their order. */
export function surveyQuestionsToDrafts(questions: readonly SurveyQuestion[]): SurveyQuestionDraft[] {
  return [...questions]
    .sort((first, second) => (first.sortOrder ?? 0) - (second.sortOrder ?? 0))
    .map((question) => ({
      key: question.id,
      id: question.id,
      questionType: question.questionType,
      title: question.title,
      description: question.description ?? '',
      isRequired: question.isRequired,
      minSelectionCount: question.minSelectionCount === null ? '' : String(question.minSelectionCount),
      maxSelectionCount: question.maxSelectionCount === null ? '' : String(question.maxSelectionCount),
      options: [...(question.surveyQuestionOptions ?? [])]
        .sort((first, second) => (first.sortOrder ?? 0) - (second.sortOrder ?? 0))
        .map((option) => ({ key: option.id, id: option.id, title: option.title })),
    }));
}

function countOf(text: string): number | null {
  return text.trim() === '' ? null : Number(text);
}

/** The rows of the form as the questions of the save (and of the preview, with `useKeys`: a new row has no id of its own yet). */
export function draftsToSurveyQuestions(drafts: readonly SurveyQuestionDraft[], useKeys = false): SurveyQuestion[] {
  return drafts.map((draft, index) => ({
    id: useKeys ? draft.key : draft.id,
    sortOrder: index + 1,
    questionType: draft.questionType,
    title: draft.title.trim(),
    description: draft.description.trim() || null,
    isRequired: draft.isRequired,
    minSelectionCount: draft.questionType === 3 ? countOf(draft.minSelectionCount) : null,
    maxSelectionCount: draft.questionType === 3 ? countOf(draft.maxSelectionCount) : null,
    surveyQuestionOptions: isChoiceQuestion(draft.questionType)
      ? draft.options.map((option, optionIndex) => ({ id: useKeys ? option.key : option.id, sortOrder: optionIndex + 1, title: option.title.trim() }))
      : [],
  }));
}

/**
 * The same checks as the save on the server, per question: a title, 2-20 different options for a choice question,
 * and a selection range inside the options of a multiple-choice question. Returns the message of each wrong question by its key.
 */
export function validateSurveyQuestions(drafts: readonly SurveyQuestionDraft[], t: (key: string, options?: Record<string, unknown>) => string): Record<string, string> {
  const errors: Record<string, string> = {};
  for (const draft of drafts) {
    if (!draft.title.trim()) {
      errors[draft.key] = t('surveys.form.questionTitleRequired');
      continue;
    }
    if (!isChoiceQuestion(draft.questionType)) continue;
    const titles = draft.options.map((option) => option.title.trim().toLowerCase());
    if (draft.options.length < SURVEY_LIMITS.minOptionCount || draft.options.length > SURVEY_LIMITS.maxOptionCount) {
      errors[draft.key] = t('surveys.form.optionCount', { min: SURVEY_LIMITS.minOptionCount, max: SURVEY_LIMITS.maxOptionCount });
    } else if (titles.some((title) => !title)) {
      errors[draft.key] = t('surveys.form.optionTitleRequired');
    } else if (new Set(titles).size !== titles.length) {
      errors[draft.key] = t('surveys.form.optionDuplicate');
    } else if (draft.questionType === 3) {
      const min = countOf(draft.minSelectionCount);
      const max = countOf(draft.maxSelectionCount);
      const isWhole = (value: number | null) => value === null || (Number.isInteger(value) && value >= 1);
      if (!isWhole(min) || !isWhole(max) || (max ?? draft.options.length) > draft.options.length || (min ?? 1) > (max ?? draft.options.length)) {
        errors[draft.key] = t('surveys.form.selectionRange', { count: draft.options.length });
      }
    }
  }
  return errors;
}
