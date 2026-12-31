import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate, useParams } from 'react-router-dom';
import { HiOutlineArrowLeft, HiOutlineChartBar, HiOutlineDocumentText } from 'react-icons/hi';
import { HiOutlineArrowDownTray } from 'react-icons/hi2';
import { searchBuildingTrees } from '../api/buildingService';
import { SURVEY_ENDPOINTS } from '../api/config';
import { downloadSurveyAnswersExcel, getSurveyById, getSurveyParticipationById } from '../api/surveyService';
import {
  SurveyError,
  type SurveyFullInfo,
  type SurveyNonRespondentGridRow,
  type SurveyParticipationFullInfo,
  type SurveyParticipationGridRow,
} from '../types/survey';
import { Alert, Button, Card, Dialog, Spinner } from '../components/ui';
import { GridView } from '../components/GridView';
import { SurveyStateBadge } from '../components/SurveyStateBadge';
import { SurveyAnswerForm } from '../components/SurveyAnswerForm';
import { answersToDrafts, sortSurveyQuestions } from '../utils/surveyAnswers';
import { useDateFormat } from '../hooks/useDateFormat';
import { useFilterRecords } from '../hooks/useFilterRecords';
import { downloadBlob } from '../utils/reportExport';
import { todayIsoDate } from '../utils/dateTime';
import { withObjectName } from '../utils/objectTitle';
import { buildingFilter, floorFilter, surveyPlaceFilter } from '../utils/recordFilters';

type ParticipantsTab = 'answered' | 'notAnswered';
const TABS: ParticipantsTab[] = ['answered', 'notAnswered'];

/** Who answered a survey (with each answer sheet when the survey is not anonymous) and which units and shops have not answered yet. */
export function SurveyParticipantsPage() {
  const { id = '' } = useParams();
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { formatDateTime } = useDateFormat();
  const [survey, setSurvey] = useState<SurveyFullInfo | null | undefined>();
  const [loadFailed, setLoadFailed] = useState(false);
  const [activeTab, setActiveTab] = useState<ParticipantsTab>('answered');
  const [isExporting, setIsExporting] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);
  const [sheet, setSheet] = useState<{ row: SurveyParticipationGridRow; data?: SurveyParticipationFullInfo | null; failed?: boolean } | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    getSurveyById(id, controller.signal)
      .then((result) => { if (!controller.signal.aborted) setSurvey(result); })
      .catch(() => { if (!controller.signal.aborted) setLoadFailed(true); });
    return () => controller.abort();
  }, [id]);

  const allBuildings = useFilterRecords(searchBuildingTrees);
  const buildings = allBuildings.filter(({ id: buildingId }) => survey?.surveyBuildingsFullInfo.some((of) => of.buildingId === buildingId));
  const placeKinds = [1, 2].map((value) => ({ value: String(value), label: t(`surveys.placeKinds.${value}`) }));
  const yesNo = [{ value: 'true', label: t('common.yes') }, { value: 'false', label: t('common.no') }];

  const exportAnswers = async () => {
    setIsExporting(true);
    setExportError(null);
    try {
      downloadBlob(await downloadSurveyAnswersExcel(id), `survey-answers-${todayIsoDate()}.xlsx`);
    } catch (err) {
      setExportError(t(`surveys.errors.${err instanceof SurveyError ? err.code : 'unknown'}`));
    } finally {
      setIsExporting(false);
    }
  };

  const openSheet = (row: SurveyParticipationGridRow) => {
    setSheet({ row });
    getSurveyParticipationById(row.Id)
      .then((data) => setSheet((current) => (current?.row.Id === row.Id ? { row, data } : current)))
      .catch(() => setSheet((current) => (current?.row.Id === row.Id ? { row, failed: true } : current)));
  };

  const tabId = (tab: ParticipantsTab) => `surveyParticipants-tab-${tab}`;
  const panelId = (tab: ParticipantsTab) => `surveyParticipants-panel-${tab}`;
  const questions = survey ? sortSurveyQuestions(survey.surveyQuestions ?? []) : [];

  return (
    <Card>
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <Button type="button" variant="plain" size="sm" icon={<HiOutlineArrowLeft className="rtl:rotate-180" />} onClick={() => navigate('/surveys')}>
          {t('surveys.back')}
        </Button>
        <h1 className="min-w-0 break-words">{withObjectName(t('surveys.participants.title'), survey?.title)}</h1>
        {survey && <SurveyStateBadge state={survey.state} status={survey.status} />}
        {survey && (
          <div className="ms-auto flex flex-wrap gap-2">
            <Button type="button" size="sm" icon={<HiOutlineChartBar />} onClick={() => navigate(`/surveys/${id}/statistics`)}>
              {t('surveys.actions.statistics')}
            </Button>
            <Button type="button" size="sm" icon={<HiOutlineArrowDownTray />} loading={isExporting} onClick={exportAnswers}>
              {t('surveys.participants.exportAnswers')}
            </Button>
          </div>
        )}
      </div>

      {survey === undefined && !loadFailed ? (
        <div className="flex justify-center py-10" aria-busy="true"><Spinner size={28} /></div>
      ) : loadFailed || !survey ? (
        <Alert type="danger">{t(loadFailed ? 'surveys.loadError' : 'surveys.errors.not-found')}</Alert>
      ) : (
        <>
          <div className="mb-4 flex flex-wrap gap-x-6 gap-y-1 text-sm text-gray-600 dark:text-gray-300">
            <span>{t('surveys.participants.summary', { count: survey.participantCount, total: survey.eligibleCount, percent: survey.participationPercent })}</span>
            {survey.buildingTitles && <span>{t('surveys.participants.buildings', { titles: survey.buildingTitles })}</span>}
          </div>
          {survey.isAnonymous && <Alert type="info" showIcon className="mb-3">{t('surveys.participants.anonymousNote')}</Alert>}
          {exportError && <Alert type="danger" className="mb-3" closable onClose={() => setExportError(null)}>{exportError}</Alert>}

          <div role="tablist" aria-label={t('surveys.participants.title')} className="mb-4 flex gap-1 border-b border-gray-200 dark:border-gray-700">
            {TABS.map((tab) => (
              <button key={tab} type="button" role="tab" id={tabId(tab)} aria-controls={panelId(tab)} aria-selected={activeTab === tab}
                tabIndex={activeTab === tab ? 0 : -1}
                className="rounded-t-md border-b-2 border-transparent px-3 py-2 text-sm font-medium text-gray-600 hover:bg-gray-50 focus-visible:outline-2 focus-visible:outline-primary aria-selected:border-primary aria-selected:text-primary dark:text-gray-300 dark:hover:bg-gray-700"
                onClick={() => setActiveTab(tab)}
                onKeyDown={(event) => {
                  if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
                  const other = tab === 'answered' ? 'notAnswered' : 'answered';
                  setActiveTab(other);
                  document.getElementById(tabId(other))?.focus();
                }}>
                {t(`surveys.participants.tabs.${tab}`)}
              </button>
            ))}
          </div>

          <div id={panelId('answered')} role="tabpanel" aria-labelledby={tabId('answered')} hidden={activeTab !== 'answered'}>
            <GridView<SurveyParticipationGridRow>
              dataUrl={SURVEY_ENDPOINTS.participationGridView(id)}
              rowKey={(row) => row.Id}
              profileKey="surveyParticipations"
              emptyText={t('surveys.participants.answeredEmpty')}
              defaultSort={[{ propertyName: 'InsertedAt', direction: 'desc' }]}
              columns={[
                { propertyName: 'BuildingTitle', header: t('surveys.participants.columns.building'), sortable: true, filter: buildingFilter(buildings) },
                { propertyName: 'FloorTitle', header: t('surveys.participants.columns.floor'), sortable: true, filter: floorFilter(buildings) },
                { propertyName: 'PlaceTitle', header: t('surveys.participants.columns.place'), sortable: true, filter: surveyPlaceFilter(buildings) },
                {
                  propertyName: 'PlaceKind', header: t('surveys.participants.columns.placeKind'), sortable: true,
                  filter: { type: 'multiSelect', options: placeKinds }, render: (row) => t(`surveys.placeKinds.${row.PlaceKind}`),
                },
                { propertyName: 'PersonFirstName', header: t('surveys.participants.columns.firstName'), sortable: true, filterOperator: 'like' },
                { propertyName: 'PersonLastName', header: t('surveys.participants.columns.lastName'), sortable: true, filterOperator: 'like' },
                { propertyName: 'InsertedAt', header: t('surveys.participants.columns.answeredAt'), sortable: true, dataType: 'dateTime', filter: { type: 'dateTimeRange' } },
              ]}
              actions={survey.isAnonymous ? undefined : (row) => (
                <Button variant="plain" size="xs" icon={<HiOutlineDocumentText />} title={t('surveys.participants.showAnswers')}
                  aria-label={t('surveys.participants.showAnswers')} onClick={() => openSheet(row)} />
              )}
            />
          </div>

          <div id={panelId('notAnswered')} role="tabpanel" aria-labelledby={tabId('notAnswered')} hidden={activeTab !== 'notAnswered'}>
            <p className="mb-3 text-xs text-gray-500 dark:text-gray-400">{t('surveys.participants.notAnsweredHint')}</p>
            {activeTab === 'notAnswered' && (
              <GridView<SurveyNonRespondentGridRow>
                dataUrl={SURVEY_ENDPOINTS.nonRespondentGridView(id)}
                rowKey={(row) => row.PlaceId}
                profileKey="surveyNonRespondents"
                emptyText={t('surveys.participants.notAnsweredEmpty')}
                defaultSort={[{ propertyName: 'PlaceTitle', direction: 'asc' }]}
                columns={[
                  { propertyName: 'BuildingTitle', header: t('surveys.participants.columns.building'), sortable: true, filter: buildingFilter(buildings) },
                  { propertyName: 'FloorTitle', header: t('surveys.participants.columns.floor'), sortable: true, filter: floorFilter(buildings) },
                  { propertyName: 'PlaceTitle', header: t('surveys.participants.columns.place'), sortable: true, filter: surveyPlaceFilter(buildings) },
                  {
                    propertyName: 'PlaceKind', header: t('surveys.participants.columns.placeKind'), sortable: true,
                    filter: { type: 'multiSelect', options: placeKinds }, render: (row) => t(`surveys.placeKinds.${row.PlaceKind}`),
                  },
                  { propertyName: 'PrincipalNames', header: t('surveys.participants.columns.principals'), sortable: true, filterOperator: 'like' },
                  { propertyName: 'PrincipalCellPhoneNumbers', header: t('surveys.participants.columns.phones'), filterOperator: 'like',
                    render: (row) => <span dir="ltr">{row.PrincipalCellPhoneNumbers}</span> },
                  {
                    propertyName: 'HasUserWithAccess', header: t('surveys.participants.columns.hasUser'), sortable: true,
                    filter: { type: 'select', options: yesNo },
                    render: (row) => (row.HasUserWithAccess
                      ? t('common.yes')
                      : <span className="inline-flex items-center rounded-md bg-warning-subtle px-2 py-0.5 text-xs font-medium text-warning">{t('surveys.participants.noUser')}</span>),
                  },
                ]}
              />
            )}
          </div>
        </>
      )}

      <Dialog isOpen={!!sheet} onClose={() => setSheet(null)} onRequestClose={() => setSheet(null)} width={760}
        contentClassName="my-3 flex max-h-[calc(100dvh-1.5rem)] flex-col p-4 sm:px-6">
        <h4 className="mb-1 shrink-0 pe-9">{t('surveys.participants.sheetTitle')}</h4>
        {sheet && (
          <p className="mb-3 shrink-0 text-sm text-gray-500 dark:text-gray-400">
            {[sheet.row.BuildingTitle, sheet.row.FloorTitle, sheet.row.PlaceTitle].filter(Boolean).join(' · ')}
            {' — '}
            {`${sheet.row.PersonFirstName ?? ''} ${sheet.row.PersonLastName ?? ''}`.trim()}
            {' — '}
            {formatDateTime(sheet.row.InsertedAt)}
          </p>
        )}
        <div className="@container min-h-0 flex-1 overflow-y-auto pe-1">
          {sheet?.failed ? (
            <Alert type="danger">{t('surveys.loadError')}</Alert>
          ) : !sheet?.data ? (
            <div className="flex justify-center py-10" aria-busy="true"><Spinner size={28} /></div>
          ) : (
            <SurveyAnswerForm questions={questions} drafts={answersToDrafts(sheet.data.surveyAnswerSheet?.surveyAnswers ?? [])} readOnly idPrefix="surveySheet" />
          )}
        </div>
      </Dialog>
    </Card>
  );
}
