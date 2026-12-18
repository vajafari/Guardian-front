import { useEffect, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { HiOutlineArrowLeft, HiOutlineCheck, HiOutlineEye } from 'react-icons/hi';
import { getSurveyById, publishSurvey, saveSurvey } from '../api/surveyService';
import { searchBuildings } from '../api/buildingService';
import {
  SURVEY_LIMITS,
  SurveyError,
  type SurveyAudienceKind,
  type SurveyFullInfo,
  type SurveyRespondentBasis,
  type SurveySavePayload,
} from '../types/survey';
import type { Building } from '../types/building';
import { Alert, Button, Card, Dialog, FormItem, Input, Spinner } from '../components/ui';
import { CheckTile, FormSection } from '../components/FormSection';
import { DateInput } from '../components/DateInput';
import { NativeSelect } from '../components/NativeSelect';
import { MultiSelectDropdown } from '../components/MultiSelectDropdown';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { BuildingPlacePickerField, type BuildingPlace } from '../components/BuildingPlacePickerField';
import { SurveyStateBadge } from '../components/SurveyStateBadge';
import { SurveyAnswerForm } from '../components/SurveyAnswerForm';
import { SurveyQuestionsEditor } from '../components/SurveyQuestionsEditor';
import type { SurveyAnswerDrafts } from '../utils/surveyAnswers';
import {
  EMPTY_GUID,
  draftsToSurveyQuestions,
  surveyQuestionsToDrafts,
  validateSurveyQuestions,
  type SurveyQuestionDraft,
} from '../utils/surveyQuestionDrafts';
import { useMenuAccess } from '../context/useMenuAccess';
import { menuCodesForPath } from '../data/menuAccess';
import { dayNumberToIso, isoToDayNumber, todayIsoDate } from '../utils/dateTime';
import { withObjectName } from '../utils/objectTitle';

const FORM_ID = 'surveyForm';
const UNIT_FILTERS = [{ propertyName: 'UnitType', operator: 'contain' as const, value: '1,2' }];
const SHOP_FILTERS = [{ propertyName: 'SpaceType', operator: 'equal' as const, value: '3' }];

interface SurveyFormState {
  title: string;
  description: string;
  respondentBasis: SurveyRespondentBasis;
  audienceKind: SurveyAudienceKind;
  isAnonymous: boolean;
  isResultVisibleToParticipants: boolean;
  startDate: string;
  endDate: string;
  buildingIds: string[];
  /** all: every unit and shop of the buildings (by audienceKind); places: only the chosen units and shops of one building. */
  audienceMode: 'all' | 'places';
  units: BuildingPlace[];
  shops: BuildingPlace[];
  questions: SurveyQuestionDraft[];
}

type Notice = { type: 'success' | 'info' | 'danger'; text: string };

function emptyForm(): SurveyFormState {
  const today = todayIsoDate();
  return {
    title: '',
    description: '',
    respondentBasis: 1,
    audienceKind: 1,
    isAnonymous: false,
    isResultVisibleToParticipants: false,
    startDate: today,
    endDate: dayNumberToIso((isoToDayNumber(today) ?? 0) + 7),
    buildingIds: [],
    audienceMode: 'all',
    units: [],
    shops: [],
    questions: [],
  };
}

function formOf(survey: SurveyFullInfo): SurveyFormState {
  const places = survey.surveyAudiencePlacesFullInfo ?? [];
  return {
    title: survey.title,
    description: survey.description ?? '',
    respondentBasis: survey.respondentBasis,
    audienceKind: survey.audienceKind,
    isAnonymous: survey.isAnonymous,
    isResultVisibleToParticipants: survey.isResultVisibleToParticipants,
    startDate: survey.startDate,
    endDate: survey.endDate,
    buildingIds: (survey.surveyBuildingsFullInfo ?? []).map((row) => row.buildingId),
    audienceMode: places.length > 0 ? 'places' : 'all',
    units: places.filter((row) => row.buildingUnitId).map((row) => ({ id: row.buildingUnitId as string, label: row.placeTitle, detail: row.floorTitle ?? undefined })),
    shops: places.filter((row) => row.buildingSpaceId).map((row) => ({ id: row.buildingSpaceId as string, label: row.placeTitle, detail: row.floorTitle ?? undefined })),
    questions: surveyQuestionsToDrafts(survey.surveyQuestions ?? []),
  };
}

/** /surveys/new and /surveys/:id/edit: a new id is a new editor, so nothing of the previous survey stays in the form. */
export function EditSurveyPage() {
  const { id } = useParams();
  return <SurveyEditor key={id ?? 'new'} surveyId={id ?? null} />;
}

function SurveyEditor({ surveyId }: { surveyId: string | null }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { state } = useLocation();
  const { canEdit } = useMenuAccess();
  const readOnly = !canEdit(menuCodesForPath('/surveys'));
  const [survey, setSurvey] = useState<SurveyFullInfo | null | undefined>(surveyId ? undefined : null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [version, setVersion] = useState(0);
  const [buildings, setBuildings] = useState<Building[]>([]);
  const [form, setForm] = useState<SurveyFormState>(emptyForm);
  const [questionErrors, setQuestionErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [notice, setNotice] = useState<Notice | null>(() => {
    const incoming = state as { notice?: Notice; copiedFrom?: string } | null;
    if (incoming?.notice) return incoming.notice;
    return incoming?.copiedFrom ? { type: 'info', text: t('surveys.feedback.copied', { title: incoming.copiedFrom }) } : null;
  });
  const [isSaving, setIsSaving] = useState(false);
  const [confirmPublish, setConfirmPublish] = useState(false);
  const [preview, setPreview] = useState<SurveyAnswerDrafts | null>(null);

  useEffect(() => {
    searchBuildings().then((result) => {
      setBuildings(result);
      // A user with one building has nothing to choose.
      if (!surveyId && result.length === 1) setForm((current) => (current.buildingIds.length ? current : { ...current, buildingIds: [result[0].id] }));
    }).catch(() => setBuildings([]));
  }, [surveyId]);

  useEffect(() => {
    if (!surveyId) return;
    const controller = new AbortController();
    getSurveyById(surveyId, controller.signal)
      .then((result) => {
        if (controller.signal.aborted) return;
        setSurvey(result);
        if (result) setForm(formOf(result));
        setLoadFailed(false);
      })
      .catch(() => {
        if (!controller.signal.aborted) setLoadFailed(true);
      });
    return () => controller.abort();
  }, [surveyId, version]);

  const set = <K extends keyof SurveyFormState>(field: K, value: SurveyFormState[K]) => setForm((current) => ({ ...current, [field]: value }));
  const back = () => navigate('/surveys');
  const errorText = (err: unknown) => t(`surveys.errors.${err instanceof SurveyError ? err.code : 'unknown'}`);

  // After answers came in only the title, the description, the end day and the result visibility may change (the server says the same).
  const hasAnswers = (survey?.participantCount ?? 0) > 0;
  const isClosed = survey?.status === 3;
  const isDraft = !survey || survey.status === 1;
  const locked = readOnly || hasAnswers;
  const singleBuildingId = form.buildingIds.length === 1 ? form.buildingIds[0] : undefined;

  const validate = (): boolean => {
    const errors = validateSurveyQuestions(form.questions, t);
    setQuestionErrors(errors);
    let message: string | null = null;
    if (!form.title.trim()) message = t('surveys.form.titleRequired');
    else if (!form.startDate || !form.endDate) message = t('surveys.form.datesRequired');
    else if (form.endDate < form.startDate) message = t('surveys.errors.end-before-start');
    else if (form.buildingIds.length === 0) message = t('surveys.errors.building-required');
    else if (form.audienceMode === 'places' && form.buildingIds.length !== 1) message = t('surveys.errors.places-need-one-building');
    else if (form.audienceMode === 'places' && form.units.length + form.shops.length === 0) message = t('surveys.form.placesRequired');
    else if (Object.keys(errors).length > 0) message = t('surveys.form.questionsHaveErrors');
    setFormError(message);
    return message === null;
  };

  const payload = (): SurveySavePayload => {
    const places = form.audienceMode === 'places'
      ? [...form.units.map((place) => ({ buildingUnitId: place.id, buildingSpaceId: null })), ...form.shops.map((place) => ({ buildingUnitId: null, buildingSpaceId: place.id }))]
      : [];
    return {
      id: survey?.id ?? EMPTY_GUID,
      title: form.title.trim(),
      description: form.description.trim() || null,
      respondentBasis: form.respondentBasis,
      audienceKind: form.audienceMode === 'places' ? 3 : form.audienceKind,
      isAnonymous: form.isAnonymous,
      isResultVisibleToParticipants: form.isResultVisibleToParticipants,
      startDate: form.startDate,
      endDate: form.endDate,
      surveyBuildings: form.buildingIds.map((buildingId) => ({ buildingId })),
      surveyAudiencePlaces: places,
      surveyQuestions: draftsToSurveyQuestions(form.questions).map((question) => ({
        id: question.id,
        questionType: question.questionType,
        title: question.title,
        description: question.description,
        isRequired: question.isRequired,
        minSelectionCount: question.minSelectionCount,
        maxSelectionCount: question.maxSelectionCount,
        surveyQuestionOptions: question.surveyQuestionOptions.map((option) => ({ id: option.id, title: option.title })),
      })),
    };
  };

  const save = async (andPublish: boolean) => {
    setConfirmPublish(false);
    setNotice(null);
    if (!validate()) return;
    if (andPublish && form.questions.length === 0) {
      setFormError(t('surveys.errors.no-question'));
      return;
    }
    setIsSaving(true);
    let savedId: string | null = null;
    try {
      savedId = await saveSurvey(payload(), survey ? 1 : 0);
      let result: Notice = { type: 'success', text: t('surveys.feedback.saved') };
      if (andPublish) {
        try {
          await publishSurvey(savedId);
          result = { type: 'success', text: t('surveys.feedback.savedAndPublished') };
        } catch (err) {
          result = { type: 'danger', text: t('surveys.feedback.savedNotPublished', { reason: errorText(err) }) };
        }
      }
      if (survey) {
        setNotice(result);
        setVersion((value) => value + 1);
      } else {
        navigate(`/surveys/${savedId}/edit`, { replace: true, state: { notice: result } });
      }
    } catch (err) {
      setFormError(errorText(err));
    } finally {
      setIsSaving(false);
    }
  };

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    save(false);
  };

  const openPreview = () => setPreview({});
  const previewQuestions = draftsToSurveyQuestions(form.questions, true);
  const heading = survey === null ? t('surveys.form.newTitle') : withObjectName(t(readOnly ? 'surveys.form.viewTitle' : 'surveys.form.editTitle'), survey?.title);

  return (
    <Card bodyClass="@container">
      <div className="mb-5 flex flex-wrap items-center gap-3">
        <Button type="button" variant="plain" size="sm" icon={<HiOutlineArrowLeft className="rtl:rotate-180" />} onClick={back}>
          {t('surveys.back')}
        </Button>
        <h1 className="min-w-0 break-words">{heading}</h1>
        {survey && <SurveyStateBadge state={survey.state} status={survey.status} />}
        {form.questions.length > 0 && (
          <Button type="button" size="sm" className="ms-auto" icon={<HiOutlineEye />} onClick={openPreview}>{t('surveys.form.preview')}</Button>
        )}
      </div>

      {survey === undefined && !loadFailed ? (
        <div className="flex justify-center py-10" aria-busy="true"><Spinner size={28} /></div>
      ) : loadFailed ? (
        <Alert type="danger">
          <div className="flex items-center justify-between gap-4">
            {t('surveys.loadError')}
            <Button type="button" size="sm" onClick={() => { setLoadFailed(false); setVersion((value) => value + 1); }}>{t('surveys.retry')}</Button>
          </div>
        </Alert>
      ) : surveyId && survey === null ? (
        <Alert type="danger">{t('surveys.errors.not-found')}</Alert>
      ) : (
        <form id={FORM_ID} onSubmit={submit} noValidate className="space-y-4">
          {notice && (
            <Alert type={notice.type} showIcon closable onClose={() => setNotice(null)}>{notice.text}</Alert>
          )}
          {hasAnswers && !readOnly && <Alert type="info" showIcon>{t('surveys.form.lockedHint', { count: survey?.participantCount ?? 0 })}</Alert>}

          <div className="grid items-start gap-4 @5xl:grid-cols-2">
            <FormSection title={t('surveys.form.sections.details')}>
              <FormItem label={t('surveys.form.title')} htmlFor="surveyTitle" asterisk className="@sm:col-span-2">
                <Input id="surveyTitle" value={form.title} maxLength={SURVEY_LIMITS.titleMaxLength} disabled={readOnly}
                  invalid={!!formError && !form.title.trim()} onChange={(event) => set('title', event.target.value)} />
              </FormItem>
              <FormItem label={t('surveys.form.description')} htmlFor="surveyDescription" className="@sm:col-span-2">
                <Input id="surveyDescription" textArea rows={3} value={form.description} maxLength={SURVEY_LIMITS.descriptionMaxLength} disabled={readOnly}
                  placeholder={t('surveys.form.descriptionHint')} onChange={(event) => set('description', event.target.value)} />
                <p className="mt-1 text-end text-xs text-gray-400 tabular-nums">{form.description.length}/{SURVEY_LIMITS.descriptionMaxLength}</p>
              </FormItem>
              <FormItem label={t('surveys.form.startDate')} htmlFor="surveyStartDate" asterisk>
                <DateInput id="surveyStartDate" value={form.startDate} disabled={locked} onChange={(value) => set('startDate', value)} />
              </FormItem>
              <FormItem label={t('surveys.form.endDate')} htmlFor="surveyEndDate" asterisk>
                <DateInput id="surveyEndDate" value={form.endDate} min={form.startDate || undefined} disabled={readOnly || isClosed}
                  invalid={!!formError && form.endDate < form.startDate} onChange={(value) => set('endDate', value)} />
                {isClosed && <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">{t('surveys.form.closedEndHint')}</p>}
              </FormItem>
              <fieldset disabled={locked} className="contents">
                <CheckTile checked={form.isAnonymous} onChange={(value) => set('isAnonymous', value)}>{t('surveys.form.anonymous')}</CheckTile>
              </fieldset>
              <fieldset disabled={readOnly} className="contents">
                <CheckTile checked={form.isResultVisibleToParticipants} onChange={(value) => set('isResultVisibleToParticipants', value)}>
                  {t('surveys.form.resultVisible')}
                </CheckTile>
              </fieldset>
              <p className="text-xs text-gray-500 @sm:col-span-2 dark:text-gray-400">
                {form.isAnonymous ? t('surveys.form.anonymousHint', { count: SURVEY_LIMITS.anonymousMinGroupSize }) : t('surveys.form.namedHint')}
              </p>
            </FormSection>

            <FormSection title={t('surveys.form.sections.audience')}>
              <FormItem label={t('surveys.form.respondentBasis')} htmlFor="surveyBasis" asterisk className="@sm:col-span-2">
                <NativeSelect id="surveyBasis" value={form.respondentBasis} disabled={locked}
                  onChange={(event) => set('respondentBasis', Number(event.target.value) as SurveyRespondentBasis)}>
                  {[1, 2].map((value) => <option key={value} value={value}>{t(`surveys.basis.${value}`)}</option>)}
                </NativeSelect>
                <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">{t(`surveys.basisHints.${form.respondentBasis}`)}</p>
              </FormItem>
              <FormItem label={t('surveys.form.buildings')} htmlFor="surveyBuildings" asterisk className="@sm:col-span-2">
                <MultiSelectDropdown id="surveyBuildings" disabled={locked} selectedValues={form.buildingIds}
                  options={buildings.map((building) => ({ value: building.id, label: building.title }))}
                  onChange={(values) => setForm((current) => ({
                    ...current,
                    buildingIds: values,
                    // Places belong to one building: a change of the buildings clears them.
                    units: values.length === 1 && values[0] === singleBuildingId ? current.units : [],
                    shops: values.length === 1 && values[0] === singleBuildingId ? current.shops : [],
                  }))} />
              </FormItem>
              <div className="@sm:col-span-2" role="radiogroup" aria-label={t('surveys.form.audienceMode')}>
                <div className="mb-2 text-sm font-medium text-gray-700 dark:text-gray-300">{t('surveys.form.audienceMode')}</div>
                <div className="grid gap-2 @sm:grid-cols-2">
                  {(['all', 'places'] as const).map((mode) => (
                    <label key={mode} className={`flex cursor-pointer items-start gap-2 rounded-lg border p-3 text-sm ${form.audienceMode === mode ? 'border-primary bg-primary-subtle/40' : 'border-gray-200 dark:border-gray-700'}`}>
                      <input type="radio" name="surveyAudienceMode" className="mt-0.5 accent-primary" checked={form.audienceMode === mode} disabled={locked}
                        onChange={() => set('audienceMode', mode)} />
                      <span>
                        <span className="block font-medium text-gray-900 dark:text-gray-100">{t(`surveys.form.audienceModes.${mode}`)}</span>
                        <span className="block text-xs text-gray-500 dark:text-gray-400">{t(`surveys.form.audienceModeHints.${mode}`)}</span>
                      </span>
                    </label>
                  ))}
                </div>
              </div>
              {form.audienceMode === 'all' ? (
                <FormItem label={t('surveys.form.audienceKind')} htmlFor="surveyAudienceKind" className="@sm:col-span-2">
                  <NativeSelect id="surveyAudienceKind" value={form.audienceKind} disabled={locked}
                    onChange={(event) => set('audienceKind', Number(event.target.value) as SurveyAudienceKind)}>
                    {[1, 2, 3].map((value) => <option key={value} value={value}>{t(`surveys.audienceKinds.${value}`)}</option>)}
                  </NativeSelect>
                </FormItem>
              ) : !singleBuildingId ? (
                <Alert type="warning" className="@sm:col-span-2">{t('surveys.errors.places-need-one-building')}</Alert>
              ) : (
                <>
                  <FormItem label={t('surveys.form.units')} htmlFor="surveyUnits" className="@sm:col-span-2">
                    <BuildingPlacePickerField id="surveyUnits" kind="unit" mode="multiple" buildingId={singleBuildingId} extraFilters={UNIT_FILTERS}
                      value={form.units} onChange={(places) => set('units', places)} title={t('surveys.form.unitsPickerTitle')}
                      profileKey="surveyUnitPicker" disabled={locked} showSelectedItems />
                  </FormItem>
                  <FormItem label={t('surveys.form.shops')} htmlFor="surveyShops" className="@sm:col-span-2">
                    <BuildingPlacePickerField id="surveyShops" kind="space" mode="multiple" buildingId={singleBuildingId} extraFilters={SHOP_FILTERS}
                      value={form.shops} onChange={(places) => set('shops', places)} title={t('surveys.form.shopsPickerTitle')}
                      profileKey="surveyShopPicker" disabled={locked} showSelectedItems />
                  </FormItem>
                </>
              )}
              <p className="text-xs text-gray-500 @sm:col-span-2 dark:text-gray-400">{t(`surveys.form.voteRule.${form.respondentBasis}`)}</p>
            </FormSection>
          </div>

          <section aria-labelledby="surveyQuestionsTitle">
            <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
              <h2 id="surveyQuestionsTitle" className="text-base font-semibold">{t('surveys.form.sections.questions')}</h2>
              <span className="text-xs text-gray-500 dark:text-gray-400">
                {t('surveys.form.questionCount', { count: form.questions.length, max: SURVEY_LIMITS.maxQuestionCount })}
              </span>
            </div>
            <SurveyQuestionsEditor questions={form.questions} onChange={(questions) => set('questions', questions)} disabled={locked} errors={questionErrors} />
          </section>

          {!readOnly && (
            <div className="sticky bottom-0 z-10 bg-white pb-2 pt-2 dark:bg-gray-800">
              {formError && <Alert type="danger" className="mb-2" showIcon>{formError}</Alert>}
              <div className="flex flex-wrap justify-end gap-2">
                <Button type="button" onClick={back} disabled={isSaving}>{t('common.cancel')}</Button>
                <Button type="submit" variant={isDraft ? 'default' : 'solid'} loading={isSaving}>{t('surveys.form.save')}</Button>
                {isDraft && (
                  <Button type="button" variant="solid" icon={<HiOutlineCheck />} disabled={isSaving}
                    onClick={() => { if (validate()) setConfirmPublish(true); }}>
                    {t('surveys.form.saveAndPublish')}
                  </Button>
                )}
              </div>
            </div>
          )}
        </form>
      )}

      <ConfirmDialog
        isOpen={confirmPublish}
        title={t('surveys.confirms.publishTitle')}
        message={t('surveys.confirms.publishFromForm')}
        confirmText={t('surveys.confirms.publishButton')}
        isConfirming={isSaving}
        onConfirm={() => save(true)}
        onClose={() => setConfirmPublish(false)}
      />

      <Dialog isOpen={preview !== null} onClose={() => setPreview(null)} onRequestClose={() => setPreview(null)} width={760}
        contentClassName="my-3 flex max-h-[calc(100dvh-1.5rem)] flex-col p-4 sm:px-6">
        <h4 className="mb-1 shrink-0 pe-9">{t('surveys.form.previewTitle')}</h4>
        <p className="mb-3 shrink-0 text-xs text-gray-500 dark:text-gray-400">{t('surveys.form.previewHint')}</p>
        <div className="@container min-h-0 flex-1 overflow-y-auto pe-1">
          <div className="mb-4">
            <div className="text-lg font-semibold">{form.title || t('surveys.form.untitled')}</div>
            {form.description && <p className="mt-1 whitespace-pre-line text-sm text-gray-600 dark:text-gray-300">{form.description}</p>}
          </div>
          {preview && (
            <SurveyAnswerForm questions={previewQuestions} drafts={preview} isAnonymous={form.isAnonymous} idPrefix="surveyPreview"
              onChange={(questionId, draft) => setPreview((current) => ({ ...current, [questionId]: draft }))} />
          )}
        </div>
      </Dialog>
    </Card>
  );
}
