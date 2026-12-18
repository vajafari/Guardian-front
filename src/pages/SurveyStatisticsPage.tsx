import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate, useParams } from 'react-router-dom';
import { HiOutlineArrowLeft, HiOutlinePrinter, HiOutlineUsers } from 'react-icons/hi';
import { SURVEY_ENDPOINTS } from '../api/config';
import { getSurveyById, getSurveyStatistics } from '../api/surveyService';
import {
  SurveyError,
  type SurveyFullInfo,
  type SurveyPlaceKind,
  type SurveyQuestionStatistics,
  type SurveyStatistics,
  type SurveyTextAnswerGridRow,
} from '../types/survey';
import { Alert, Button, Card, Dialog, FormItem, Spinner } from '../components/ui';
import { GridView } from '../components/GridView';
import { NativeSelect } from '../components/NativeSelect';
import { SurveyStateBadge } from '../components/SurveyStateBadge';
import { SurveyStatisticsView } from '../components/SurveyStatisticsView';
import { useDateFormat } from '../hooks/useDateFormat';
import { withObjectName } from '../utils/objectTitle';

/** The statistics of a survey for the manager, for all its buildings or one building and one kind of place. */
export function SurveyStatisticsPage() {
  const { id = '' } = useParams();
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { formatDate } = useDateFormat();
  const [survey, setSurvey] = useState<SurveyFullInfo | null | undefined>();
  const [buildingId, setBuildingId] = useState('');
  const [placeKind, setPlaceKind] = useState('');
  // The answer of the last request with the filters it was made for: while the filters differ, a new answer is on its way.
  const [result, setResult] = useState<{ key: string; statistics: SurveyStatistics | null; error: string | null } | null>(null);
  const [textQuestion, setTextQuestion] = useState<SurveyQuestionStatistics | null>(null);
  const requestKey = `${id}|${buildingId}|${placeKind}`;
  const isLoading = result?.key !== requestKey;
  const statistics = result?.statistics ?? null;
  const error = isLoading ? null : result?.error ?? null;

  useEffect(() => {
    const controller = new AbortController();
    getSurveyById(id, controller.signal)
      .then((found) => { if (!controller.signal.aborted) setSurvey(found); })
      .catch(() => { if (!controller.signal.aborted) setSurvey(null); });
    return () => controller.abort();
  }, [id]);

  useEffect(() => {
    let isCurrent = true;
    const key = `${id}|${buildingId}|${placeKind}`;
    getSurveyStatistics(id, buildingId || null, placeKind ? (Number(placeKind) as SurveyPlaceKind) : null)
      .then((found) => { if (isCurrent) setResult({ key, statistics: found, error: null }); })
      .catch((err) => {
        if (isCurrent) setResult((current) => ({ key, statistics: current?.statistics ?? null, error: t(`surveys.errors.${err instanceof SurveyError ? err.code : 'unknown'}`) }));
      });
    return () => { isCurrent = false; };
  }, [id, buildingId, placeKind, t]);

  const buildings = survey?.surveyBuildingsFullInfo ?? [];
  const textQuery = new URLSearchParams();
  if (buildingId) textQuery.set('buildingId', buildingId);
  if (placeKind) textQuery.set('placeKind', placeKind);
  const textUrl = textQuestion ? `${SURVEY_ENDPOINTS.textAnswerGridView(id, textQuestion.surveyQuestionId)}${textQuery.size ? `?${textQuery}` : ''}` : '';

  return (
    <Card>
      <div className="mb-4 flex flex-wrap items-center gap-3 print:hidden">
        <Button type="button" variant="plain" size="sm" icon={<HiOutlineArrowLeft className="rtl:rotate-180" />} onClick={() => navigate('/surveys')}>
          {t('surveys.back')}
        </Button>
        <h1 className="min-w-0 break-words">{withObjectName(t('surveys.statistics.title'), survey?.title)}</h1>
        {survey && <SurveyStateBadge state={survey.state} status={survey.status} />}
        <div className="ms-auto flex flex-wrap gap-2">
          <Button type="button" size="sm" icon={<HiOutlineUsers />} onClick={() => navigate(`/surveys/${id}/participants`)}>
            {t('surveys.actions.participants')}
          </Button>
          <Button type="button" size="sm" icon={<HiOutlinePrinter />} onClick={() => window.print()}>{t('surveys.statistics.print')}</Button>
        </div>
      </div>

      {survey === null ? (
        <Alert type="danger">{t('surveys.errors.not-found')}</Alert>
      ) : (
        <>
          {survey && (
            <div className="mb-4">
              <h1 className="hidden print:block">{survey.title}</h1>
              <p className="text-sm text-gray-500 dark:text-gray-400">
                {t('surveys.statistics.period', { start: formatDate(survey.startDate), end: formatDate(survey.endDate) })}
                {survey.buildingTitles ? ` · ${survey.buildingTitles}` : ''}
                {survey.isAnonymous ? ` · ${t('surveys.statistics.anonymous')}` : ''}
              </p>
            </div>
          )}

          <div className="mb-5 flex flex-wrap items-end gap-3 print:hidden [&>.form-item]:mb-0">
            {buildings.length > 1 && (
              <FormItem label={t('surveys.statistics.building')} htmlFor="surveyStatisticsBuilding">
                <NativeSelect id="surveyStatisticsBuilding" value={buildingId} onChange={(event) => setBuildingId(event.target.value)}>
                  <option value="">{t('surveys.statistics.allBuildings')}</option>
                  {buildings.map((building) => <option key={building.buildingId} value={building.buildingId}>{building.buildingTitle}</option>)}
                </NativeSelect>
              </FormItem>
            )}
            <FormItem label={t('surveys.statistics.placeKind')} htmlFor="surveyStatisticsPlaceKind">
              <NativeSelect id="surveyStatisticsPlaceKind" value={placeKind} onChange={(event) => setPlaceKind(event.target.value)}>
                <option value="">{t('surveys.statistics.allPlaces')}</option>
                {[1, 2].map((value) => <option key={value} value={value}>{t(`surveys.placeKinds.${value}`)}</option>)}
              </NativeSelect>
            </FormItem>
            {isLoading && statistics && <Spinner size={20} />}
          </div>

          {error ? (
            <Alert type="danger">{error}</Alert>
          ) : !statistics || !survey ? (
            <div className="flex justify-center py-10" aria-busy="true"><Spinner size={28} /></div>
          ) : (
            <div aria-busy={isLoading || undefined} className={isLoading ? 'opacity-60 transition-opacity' : 'transition-opacity'}>
              <SurveyStatisticsView statistics={statistics} survey={survey} mode="manager" onShowTextAnswers={setTextQuestion} />
            </div>
          )}
        </>
      )}

      <Dialog isOpen={!!textQuestion} onClose={() => setTextQuestion(null)} onRequestClose={() => setTextQuestion(null)} width={760}
        contentClassName="my-3 flex max-h-[calc(100dvh-1.5rem)] flex-col p-4 sm:px-6">
        <h4 className="mb-1 shrink-0 pe-9">{t('surveys.statistics.textAnswersTitle')}</h4>
        <p className="mb-3 shrink-0 break-words text-sm text-gray-500 dark:text-gray-400">{textQuestion?.title}</p>
        <div className="min-h-0 flex-1 overflow-y-auto pe-1">
          {textQuestion && (
            <GridView<SurveyTextAnswerGridRow>
              dataUrl={textUrl}
              rowKey={(row) => row.Id}
              preferencesKey="surveyTextAnswers"
              emptyText={t('surveys.statistics.noTextAnswers')}
              columns={[
                {
                  propertyName: 'TextValue', header: t('surveys.statistics.textAnswer'), filterOperator: 'like',
                  render: (row) => <span className="whitespace-pre-line break-words">{row.TextValue}</span>,
                },
              ]}
            />
          )}
        </div>
      </Dialog>
    </Card>
  );
}
