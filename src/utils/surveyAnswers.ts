import { SURVEY_LIMITS, isChoiceQuestion, type SurveyAnswer, type SurveyQuestion } from '../types/survey';

/** What the respondent has chosen or typed for one question, before it becomes answer rows. */
export interface SurveyAnswerDraft {
  optionIds: string[];
  numberValue: number | null;
  textValue: string;
}

export type SurveyAnswerDrafts = Record<string, SurveyAnswerDraft>;

export const EMPTY_SURVEY_ANSWER_DRAFT: SurveyAnswerDraft = { optionIds: [], numberValue: null, textValue: '' };

/** The questions in their order on the form. */
export function sortSurveyQuestions(questions: readonly SurveyQuestion[]): SurveyQuestion[] {
  return [...questions]
    .sort((first, second) => (first.sortOrder ?? 0) - (second.sortOrder ?? 0))
    .map((question) => ({
      ...question,
      surveyQuestionOptions: [...(question.surveyQuestionOptions ?? [])].sort((first, second) => (first.sortOrder ?? 0) - (second.sortOrder ?? 0)),
    }));
}

/** The smallest and largest number of options a multiple-choice answer may hold (the backend's rule). */
export function selectionRange(question: SurveyQuestion): { min: number; max: number } {
  if (question.questionType === 2) return { min: 1, max: 1 };
  return { min: question.minSelectionCount ?? 1, max: question.maxSelectionCount ?? question.surveyQuestionOptions.length };
}

/** Answer rows for the API: one row per chosen option, one number for yes/no and rating, one trimmed text. */
export function draftsToAnswers(questions: readonly SurveyQuestion[], drafts: SurveyAnswerDrafts): SurveyAnswer[] {
  return questions.flatMap((question): SurveyAnswer[] => {
    const draft = drafts[question.id] ?? EMPTY_SURVEY_ANSWER_DRAFT;
    if (isChoiceQuestion(question.questionType)) {
      return draft.optionIds.map((optionId) => ({ surveyQuestionId: question.id, surveyQuestionOptionId: optionId, numberValue: null, textValue: null }));
    }
    if (question.questionType === 5) {
      const text = draft.textValue.trim();
      return text ? [{ surveyQuestionId: question.id, surveyQuestionOptionId: null, numberValue: null, textValue: text }] : [];
    }
    return draft.numberValue === null ? [] : [{ surveyQuestionId: question.id, surveyQuestionOptionId: null, numberValue: draft.numberValue, textValue: null }];
  });
}

/** The drafts that show saved answer rows (an answer sheet). */
export function answersToDrafts(answers: readonly SurveyAnswer[]): SurveyAnswerDrafts {
  const drafts: SurveyAnswerDrafts = {};
  for (const answer of answers) {
    const draft = drafts[answer.surveyQuestionId] ?? { optionIds: [], numberValue: null, textValue: '' };
    if (answer.surveyQuestionOptionId) draft.optionIds = [...draft.optionIds, answer.surveyQuestionOptionId];
    if (answer.numberValue !== null && answer.numberValue !== undefined) draft.numberValue = answer.numberValue;
    if (answer.textValue) draft.textValue = answer.textValue;
    drafts[answer.surveyQuestionId] = draft;
  }
  return drafts;
}

/** The message of each question whose answer is missing or out of range, keyed by question id (translated). */
export function validateSurveyAnswers(questions: readonly SurveyQuestion[], drafts: SurveyAnswerDrafts, t: (key: string, options?: Record<string, unknown>) => string): Record<string, string> {
  const errors: Record<string, string> = {};
  for (const question of questions) {
    const draft = drafts[question.id] ?? EMPTY_SURVEY_ANSWER_DRAFT;
    const isAnswered = isChoiceQuestion(question.questionType)
      ? draft.optionIds.length > 0
      : question.questionType === 5 ? draft.textValue.trim() !== '' : draft.numberValue !== null;
    if (!isAnswered) {
      if (question.isRequired) errors[question.id] = t('mySurveys.form.requiredMissing');
      continue;
    }
    if (question.questionType === 3) {
      const { min, max } = selectionRange(question);
      if (draft.optionIds.length < min || draft.optionIds.length > max) errors[question.id] = selectionHint(min, max, t);
    }
    if (question.questionType === 5 && draft.textValue.trim().length > SURVEY_LIMITS.textAnswerMaxLength) {
      errors[question.id] = t('surveys.errors.text-too-long');
    }
  }
  return errors;
}

/** The allowed count of options as a sentence: «exactly n» or «between min and max». */
export function selectionHint(min: number, max: number, t: (key: string, options?: Record<string, unknown>) => string) {
  if (min === max) return t('mySurveys.form.selectExactly', { count: min });
  return t('mySurveys.form.selectBetween', { min, max });
}
