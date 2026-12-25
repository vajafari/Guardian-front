import { AxiosError } from 'axios';
import { httpClient } from './httpClient';
import { SURVEY_ENDPOINTS } from './config';
import { extractErrorCodes } from './errorCodes';
import {
  SurveyError,
  type SurveyAnswer,
  type SurveyErrorCode,
  type SurveyForAnswer,
  type SurveyFullInfo,
  type SurveyParticipationFullInfo,
  type SurveyPlaceKind,
  type SurveyResidentItem,
  type SurveySavePayload,
  type SurveyStatistics,
} from '../types/survey';

const SURVEY_STATUS_NOT_FOUND = 36300;
const SURVEY_STATUS_INVALID = 36301;
const SURVEY_STATUS_BUILDING_REQUIRED = 36302;
const SURVEY_STATUS_END_BEFORE_START = 36303;
const SURVEY_STATUS_PLACES_NEED_ONE_BUILDING = 36304;
const SURVEY_STATUS_PLACE_INVALID = 36305;
const SURVEY_STATUS_TOO_MANY_QUESTIONS = 36306;
const SURVEY_STATUS_QUESTION_INVALID = 36307;
const SURVEY_STATUS_OPTIONS_INVALID = 36308;
const SURVEY_STATUS_SELECTION_COUNT_INVALID = 36309;
const SURVEY_STATUS_LOCKED_BY_ANSWERS = 36310;
const SURVEY_STATUS_HAS_ANSWERS = 36311;
const SURVEY_STATUS_NOT_DRAFT = 36312;
const SURVEY_STATUS_NO_QUESTION = 36313;
const SURVEY_STATUS_END_PASSED = 36314;
const SURVEY_STATUS_NOT_RUNNING = 36315;
const SURVEY_STATUS_PLACE_CANNOT_ANSWER = 36316;
const SURVEY_STATUS_ALREADY_ANSWERED = 36317;
const SURVEY_STATUS_ANSWER_DOES_NOT_FIT = 36318;
const SURVEY_STATUS_REQUIRED_NOT_ANSWERED = 36319;
const SURVEY_STATUS_SELECTION_OUT_OF_RANGE = 36320;
const SURVEY_STATUS_TEXT_TOO_LONG = 36321;
const SURVEY_STATUS_RESULT_NOT_VISIBLE = 36322;
const BUILDING_STATUS_UNKNOWN_BUILDING = 4500;
const MODEL_VALIDATION = 15;

const CODE_TO_ERROR: Array<[number, SurveyErrorCode]> = [
  [SURVEY_STATUS_NOT_FOUND, 'not-found'],
  [SURVEY_STATUS_INVALID, 'invalid'],
  [SURVEY_STATUS_BUILDING_REQUIRED, 'building-required'],
  [SURVEY_STATUS_END_BEFORE_START, 'end-before-start'],
  [SURVEY_STATUS_PLACES_NEED_ONE_BUILDING, 'places-need-one-building'],
  [SURVEY_STATUS_PLACE_INVALID, 'place-invalid'],
  [SURVEY_STATUS_TOO_MANY_QUESTIONS, 'too-many-questions'],
  [SURVEY_STATUS_QUESTION_INVALID, 'question-invalid'],
  [SURVEY_STATUS_OPTIONS_INVALID, 'options-invalid'],
  [SURVEY_STATUS_SELECTION_COUNT_INVALID, 'selection-count-invalid'],
  [SURVEY_STATUS_LOCKED_BY_ANSWERS, 'locked-by-answers'],
  [SURVEY_STATUS_HAS_ANSWERS, 'has-answers'],
  [SURVEY_STATUS_NOT_DRAFT, 'not-draft'],
  [SURVEY_STATUS_NO_QUESTION, 'no-question'],
  [SURVEY_STATUS_END_PASSED, 'end-passed'],
  [SURVEY_STATUS_NOT_RUNNING, 'not-running'],
  [SURVEY_STATUS_PLACE_CANNOT_ANSWER, 'place-cannot-answer'],
  [SURVEY_STATUS_ALREADY_ANSWERED, 'already-answered'],
  [SURVEY_STATUS_ANSWER_DOES_NOT_FIT, 'answer-does-not-fit'],
  [SURVEY_STATUS_REQUIRED_NOT_ANSWERED, 'required-not-answered'],
  [SURVEY_STATUS_SELECTION_OUT_OF_RANGE, 'selection-out-of-range'],
  [SURVEY_STATUS_TEXT_TOO_LONG, 'text-too-long'],
  [SURVEY_STATUS_RESULT_NOT_VISIBLE, 'result-not-visible'],
  [BUILDING_STATUS_UNKNOWN_BUILDING, 'unknown-building'],
  [MODEL_VALIDATION, 'validation'],
];

function mapSurveyError(err: unknown): SurveyError {
  if (err instanceof SurveyError) return err;
  if (!(err instanceof AxiosError)) return new SurveyError('unknown');
  if (!err.response) return new SurveyError('network-error');
  const codes = extractErrorCodes(err.response.data);
  const match = CODE_TO_ERROR.find(([code]) => codes.includes(code));
  return new SurveyError(match ? match[1] : 'unknown');
}

async function run<T>(request: () => Promise<T>): Promise<T> {
  try {
    return await request();
  } catch (err) {
    throw mapSurveyError(err);
  }
}

/** The survey with its buildings, «only these units» and questions; null when it is not found or not accessible. */
export function getSurveyById(id: string, signal?: AbortSignal): Promise<SurveyFullInfo | null> {
  return run(async () => (await httpClient.get<SurveyFullInfo | null>(SURVEY_ENDPOINTS.getById(id), { signal })).data ?? null);
}

/** Adds (editMode 0) or updates (editMode 1) a survey and returns its id. */
export function saveSurvey(payload: SurveySavePayload, editMode: 0 | 1): Promise<string> {
  return run(async () => (await httpClient.post<{ id: string }>(SURVEY_ENDPOINTS.save(editMode), payload)).data.id);
}

export function publishSurvey(id: string): Promise<void> {
  return run(async () => {
    await httpClient.post(SURVEY_ENDPOINTS.publish(id));
  });
}

/** Closes a running survey early: its end day becomes today. */
export function closeSurvey(id: string): Promise<void> {
  return run(async () => {
    await httpClient.post(SURVEY_ENDPOINTS.close(id));
  });
}

/** Copies a survey as a new draft and returns the id of the copy. */
export function copySurvey(id: string): Promise<string> {
  return run(async () => (await httpClient.post<{ id: string }>(SURVEY_ENDPOINTS.copy(id))).data.id);
}

export function deleteSurvey(id: string): Promise<void> {
  return run(async () => {
    await httpClient.post(SURVEY_ENDPOINTS.delete(id));
  });
}

export function getSurveyParticipationById(id: string): Promise<SurveyParticipationFullInfo | null> {
  return run(async () => (await httpClient.get<SurveyParticipationFullInfo | null>(SURVEY_ENDPOINTS.participationGetById(id))).data ?? null);
}

/** The Excel file of every answer sheet of a survey (with the respondents, unless the survey is anonymous). */
export function downloadSurveyAnswersExcel(surveyId: string): Promise<Blob> {
  return run(async () => (await httpClient.get<Blob>(SURVEY_ENDPOINTS.answersExcel(surveyId), { responseType: 'blob' })).data);
}

export function getSurveyStatistics(surveyId: string, buildingId: string | null, placeKind: SurveyPlaceKind | null): Promise<SurveyStatistics> {
  return run(async () => (await httpClient.post<SurveyStatistics>(SURVEY_ENDPOINTS.statistics, { surveyId, buildingId, placeKind })).data);
}

/** The surveys of the current user's units and shops, answered or not. */
export function searchMySurveys(signal?: AbortSignal): Promise<SurveyResidentItem[]> {
  return run(async () => (await httpClient.get<SurveyResidentItem[]>(SURVEY_ENDPOINTS.mySearch, { signal })).data ?? []);
}

export function getMySurveyForAnswer(surveyId: string, placeId: string): Promise<SurveyForAnswer> {
  return run(async () => (await httpClient.get<SurveyForAnswer>(SURVEY_ENDPOINTS.myGetForAnswer(surveyId, placeId))).data);
}

export function answerMySurvey(surveyId: string, placeId: string, surveyAnswers: SurveyAnswer[]): Promise<void> {
  return run(async () => {
    await httpClient.post(SURVEY_ENDPOINTS.myAnswer, { surveyId, placeId, surveyAnswers });
  });
}

export function getMySurveyResult(surveyId: string): Promise<SurveyStatistics> {
  return run(async () => (await httpClient.get<SurveyStatistics>(SURVEY_ENDPOINTS.myResult(surveyId))).data);
}
