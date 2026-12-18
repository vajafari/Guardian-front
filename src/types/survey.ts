/** SurveyStatusEnumeration: 1 draft, 2 published, 3 closed early. */
export type SurveyStatus = 1 | 2 | 3;
/** SurveyStateEnumeration (computed): 1 draft, 2 not started, 3 running, 4 ended. */
export type SurveyState = 1 | 2 | 3 | 4;
/** SurveyRespondentBasisEnumeration: 1 residents (rent / owner-use principal), 2 owners (purchase / key-money principal). */
export type SurveyRespondentBasis = 1 | 2;
/** SurveyAudienceKindEnumeration: 1 residential units, 2 commercial units and shops, 3 both. */
export type SurveyAudienceKind = 1 | 2 | 3;
/** SurveyPlaceKindEnumeration: 1 residential, 2 commercial. */
export type SurveyPlaceKind = 1 | 2;
/** SurveyQuestionTypeEnumeration: 1 yes/no, 2 single choice, 3 multiple choice, 4 rating 1-5, 5 text. */
export type SurveyQuestionType = 1 | 2 | 3 | 4 | 5;

export const SURVEY_LIMITS = {
  titleMaxLength: 500,
  descriptionMaxLength: 4000,
  maxQuestionCount: 50,
  questionTitleMaxLength: 1000,
  questionDescriptionMaxLength: 2000,
  minOptionCount: 2,
  maxOptionCount: 20,
  optionTitleMaxLength: 500,
  textAnswerMaxLength: 2000,
  ratingMin: 1,
  ratingMax: 5,
  yesValue: 1,
  noValue: 0,
  anonymousMinGroupSize: 5,
} as const;

/** Choice questions have options; the other types have none. */
export function isChoiceQuestion(type: SurveyQuestionType): boolean {
  return type === 2 || type === 3;
}

export interface SurveyQuestionOption {
  id: string;
  surveyQuestionId?: string;
  sortOrder?: number;
  title: string;
}

export interface SurveyQuestion {
  id: string;
  surveyId?: string;
  sortOrder?: number;
  questionType: SurveyQuestionType;
  title: string;
  description: string | null;
  isRequired: boolean;
  minSelectionCount: number | null;
  maxSelectionCount: number | null;
  surveyQuestionOptions: SurveyQuestionOption[];
}

export interface SurveyBuildingFullInfo {
  id: string;
  buildingId: string;
  buildingTitle: string;
}

export interface SurveyAudiencePlaceFullInfo {
  id: string;
  buildingUnitId: string | null;
  buildingSpaceId: string | null;
  placeTitle: string;
  floorTitle: string | null;
  buildingId: string;
  buildingTitle: string;
  placeKind: SurveyPlaceKind;
}

/** GET Survey/GetById — DtoSurveyFullInfo, camelCase. Dates are "yyyy-MM-dd". */
export interface SurveyFullInfo {
  id: string;
  title: string;
  description: string | null;
  respondentBasis: SurveyRespondentBasis;
  audienceKind: SurveyAudienceKind;
  isAnonymous: boolean;
  isResultVisibleToParticipants: boolean;
  startDate: string;
  endDate: string;
  status: SurveyStatus;
  state: SurveyState;
  publishedAt: string | null;
  eligibleCount: number;
  participantCount: number;
  participationPercent: number;
  buildingTitles: string | null;
  surveyBuildingsFullInfo: SurveyBuildingFullInfo[];
  surveyAudiencePlacesFullInfo: SurveyAudiencePlaceFullInfo[];
  surveyQuestions: SurveyQuestion[];
}

/** POST Survey/Save/{editMode} body (SurveySaveModel). The order of the questions and options is the list order. */
export interface SurveySavePayload {
  id: string;
  title: string;
  description: string | null;
  respondentBasis: SurveyRespondentBasis;
  audienceKind: SurveyAudienceKind;
  isAnonymous: boolean;
  isResultVisibleToParticipants: boolean;
  startDate: string;
  endDate: string;
  surveyBuildings: { buildingId: string }[];
  surveyAudiencePlaces: { buildingUnitId: string | null; buildingSpaceId: string | null }[];
  surveyQuestions: {
    id: string;
    questionType: SurveyQuestionType;
    title: string;
    description: string | null;
    isRequired: boolean;
    minSelectionCount: number | null;
    maxSelectionCount: number | null;
    surveyQuestionOptions: { id: string; title: string }[];
  }[];
}

/** Survey/GridViewData row (PascalCase). */
export interface SurveyGridRow {
  Id: string;
  Title: string;
  BuildingTitles: string;
  RespondentBasis: SurveyRespondentBasis;
  StartDate: string;
  EndDate: string;
  Status: SurveyStatus;
  State: SurveyState;
  IsAnonymous: boolean;
  EligibleCount: number;
  ParticipantCount: number;
  ParticipationPercent: number;
}

/** Survey/ParticipationGridViewData/{surveyId} row. */
export interface SurveyParticipationGridRow {
  Id: string;
  BuildingTitle: string;
  FloorTitle: string;
  PlaceTitle: string;
  PlaceKind: SurveyPlaceKind;
  PersonFirstName: string;
  PersonLastName: string;
  InsertedAt: string;
}

/** Survey/NonRespondentGridViewData/{surveyId} row. */
export interface SurveyNonRespondentGridRow {
  PlaceId: string;
  BuildingTitle: string;
  FloorTitle: string;
  PlaceTitle: string;
  PlaceKind: SurveyPlaceKind;
  PrincipalNames: string;
  PrincipalCellPhoneNumbers: string;
  HasUserWithAccess: boolean;
}

/** Survey/TextAnswerGridViewData row. */
export interface SurveyTextAnswerGridRow {
  Id: string;
  TextValue: string;
}

export interface SurveyAnswer {
  surveyQuestionId: string;
  surveyQuestionOptionId: string | null;
  numberValue: number | null;
  textValue: string | null;
}

/** Survey/ParticipationGetById — the participation with its answer sheet (only in a survey that is not anonymous). */
export interface SurveyParticipationFullInfo {
  id: string;
  buildingTitle: string;
  floorTitle: string | null;
  placeTitle: string;
  personFirstName: string;
  personLastName: string;
  insertedAt: string;
  surveyAnswerSheet: { surveyAnswers: SurveyAnswer[] } | null;
}

export interface SurveyOptionStatistics {
  surveyQuestionOptionId: string | null;
  numberValue: number | null;
  title: string | null;
  count: number;
  percent: number;
}

export interface SurveyQuestionStatistics {
  surveyQuestionId: string;
  sortOrder: number;
  questionType: SurveyQuestionType;
  title: string;
  answeredCount: number;
  average: number | null;
  textAnswerCount: number;
  options: SurveyOptionStatistics[];
}

/** POST Survey/Statistics and GET Survey/MyResult/{surveyId}. */
export interface SurveyStatistics {
  surveyId: string;
  eligibleCount: number;
  participantCount: number;
  noUserCount: number;
  isHiddenForSmallGroup: boolean;
  dailyParticipations: { date: string; count: number; cumulativeCount: number }[];
  questions: SurveyQuestionStatistics[];
}

/** GET Survey/MySearch item: one survey for one of the resident's units or shops. */
export interface SurveyResidentItem {
  surveyId: string;
  title: string;
  description: string | null;
  startDate: string;
  endDate: string;
  state: SurveyState;
  isAnonymous: boolean;
  buildingId: string;
  buildingTitle: string;
  buildingUnitId: string | null;
  buildingSpaceId: string | null;
  placeTitle: string;
  isAnswered: boolean;
  isAnsweredByMe: boolean;
  answeredByPersonFullName: string | null;
  answeredAt: string | null;
  isResultVisible: boolean;
}

/** The place of a resident's survey item: its unit or its shop. */
export function surveyItemPlaceId(item: SurveyResidentItem): string {
  return item.buildingUnitId ?? item.buildingSpaceId ?? '';
}

/** GET Survey/MyGetForAnswer/{surveyId}/{placeId}: the survey with its questions (DtoSurvey). */
export interface SurveyForAnswer {
  id: string;
  title: string;
  description: string | null;
  isAnonymous: boolean;
  startDate: string;
  endDate: string;
  surveyQuestions: SurveyQuestion[];
}

export type SurveyErrorCode =
  | 'not-found'
  | 'invalid'
  | 'building-required'
  | 'end-before-start'
  | 'places-need-one-building'
  | 'place-invalid'
  | 'too-many-questions'
  | 'question-invalid'
  | 'options-invalid'
  | 'selection-count-invalid'
  | 'locked-by-answers'
  | 'has-answers'
  | 'not-draft'
  | 'no-question'
  | 'end-passed'
  | 'not-running'
  | 'place-cannot-answer'
  | 'already-answered'
  | 'answer-does-not-fit'
  | 'required-not-answered'
  | 'selection-out-of-range'
  | 'text-too-long'
  | 'result-not-visible'
  | 'unknown-building'
  | 'validation'
  | 'network-error'
  | 'unknown';

export class SurveyError extends Error {
  code: SurveyErrorCode;
  constructor(code: SurveyErrorCode) {
    super(code);
    this.code = code;
    this.name = 'SurveyError';
  }
}
