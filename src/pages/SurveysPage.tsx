import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import {
  HiOutlineBan,
  HiOutlineChartBar,
  HiOutlineCheck,
  HiOutlineDocumentDuplicate,
  HiOutlineEye,
  HiOutlinePencil,
  HiOutlinePlus,
  HiOutlineTrash,
  HiOutlineUsers,
} from 'react-icons/hi';
import { searchBuildings } from '../api/buildingService';
import { SURVEY_ENDPOINTS } from '../api/config';
import { closeSurvey, copySurvey, deleteSurvey, publishSurvey } from '../api/surveyService';
import { SurveyError, type SurveyGridRow } from '../types/survey';
import { Alert, Button, Card } from '../components/ui';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { GridView, type GridViewHandle } from '../components/GridView';
import { SurveyStateBadge } from '../components/SurveyStateBadge';
import { useMenuAccess } from '../context/useMenuAccess';
import { menuCodesForPath } from '../data/menuAccess';
import { useFilterRecords } from '../hooks/useFilterRecords';
import { anyOfFilter, buildingFilter } from '../utils/recordFilters';

type SurveyAction = 'publish' | 'close' | 'delete';

/** The grid of surveys: participation of each survey, and the actions its state allows. */
export function SurveysPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const gridRef = useRef<GridViewHandle>(null);
  const buildings = useFilterRecords(searchBuildings);
  const { canEdit } = useMenuAccess();
  const canEditSurveys = canEdit(menuCodesForPath('/surveys'));
  const [pending, setPending] = useState<{ action: SurveyAction; row: SurveyGridRow } | null>(null);
  const [isActing, setIsActing] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'danger'; text: string } | null>(null);

  const errorText = (err: unknown) => t(`surveys.errors.${err instanceof SurveyError ? err.code : 'unknown'}`);

  const openAction = (action: SurveyAction, row: SurveyGridRow) => {
    setPending({ action, row });
    setActionError(null);
  };

  const confirmAction = async () => {
    if (!pending) return;
    setIsActing(true);
    setActionError(null);
    try {
      if (pending.action === 'publish') await publishSurvey(pending.row.Id);
      else if (pending.action === 'close') await closeSurvey(pending.row.Id);
      else await deleteSurvey(pending.row.Id);
      setFeedback({ type: 'success', text: t(`surveys.feedback.${pending.action}`, { title: pending.row.Title }) });
      setPending(null);
      gridRef.current?.reload();
    } catch (err) {
      setActionError(errorText(err));
    } finally {
      setIsActing(false);
    }
  };

  const copy = async (row: SurveyGridRow) => {
    setFeedback(null);
    try {
      const id = await copySurvey(row.Id);
      navigate(`/surveys/${id}/edit`, { state: { copiedFrom: row.Title } });
    } catch (err) {
      setFeedback({ type: 'danger', text: errorText(err) });
    }
  };

  const yesNo = [
    { value: 'true', label: t('common.yes') },
    { value: 'false', label: t('common.no') },
  ];

  return (
    <Card>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1>{t('surveys.title')}</h1>
          <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">{t('surveys.subtitle')}</p>
        </div>
        <Button variant="solid" size="sm" icon={<HiOutlinePlus />} onClick={() => navigate('/surveys/new')}>
          {t('surveys.addButton')}
        </Button>
      </div>

      {feedback && (
        <Alert type={feedback.type} className="mb-3" showIcon closable onClose={() => setFeedback(null)}>
          {feedback.text}
        </Alert>
      )}

      <GridView<SurveyGridRow>
        ref={gridRef}
        dataUrl={SURVEY_ENDPOINTS.gridView}
        rowKey={(row) => row.Id}
        emptyText={t('surveys.empty')}
        profileKey="surveys"
        defaultSort={[{ propertyName: 'StartDate', direction: 'desc' }]}
        columns={[
          { propertyName: 'Title', header: t('surveys.columns.title'), sortable: true, filterOperator: 'like', className: 'min-w-48' },
          {
            propertyName: 'State',
            header: t('surveys.columns.state'),
            sortable: true,
            filter: { type: 'multiSelect', options: [1, 2, 3, 4].map((value) => ({ value: String(value), label: t(`surveys.states.${value}`) })) },
            render: (row) => <SurveyStateBadge state={row.State} status={row.Status} />,
          },
          { propertyName: 'StartDate', header: t('surveys.columns.startDate'), sortable: true, dataType: 'date', filter: { type: 'dateRange' } },
          { propertyName: 'EndDate', header: t('surveys.columns.endDate'), sortable: true, dataType: 'date', filter: { type: 'dateRange' } },
          {
            propertyName: 'ParticipationPercent',
            header: t('surveys.columns.participation'),
            sortable: true,
            filter: { type: 'numberRange' },
            render: (row) => (
              <div className="flex min-w-28 items-center gap-2">
                <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-primary-subtle" aria-hidden>
                  <span className="block h-full rounded-full bg-primary" style={{ width: `${Math.min(100, row.ParticipationPercent)}%` }} />
                </span>
                <span className="w-12 text-end tabular-nums">{t('surveys.percent', { value: row.ParticipationPercent })}</span>
              </div>
            ),
          },
          { propertyName: 'ParticipantCount', header: t('surveys.columns.participants'), sortable: true, filter: { type: 'numberRange' } },
          { propertyName: 'EligibleCount', header: t('surveys.columns.eligible'), sortable: true, filter: { type: 'numberRange' } },
          {
            propertyName: 'BuildingTitles', header: t('surveys.columns.buildings'), sortable: true,
            filter: anyOfFilter(buildingFilter(buildings), 'SurveyBuildings'),
          },
          {
            propertyName: 'RespondentBasis',
            header: t('surveys.columns.basis'),
            sortable: true,
            filter: { type: 'multiSelect', options: [1, 2].map((value) => ({ value: String(value), label: t(`surveys.basis.${value}`) })) },
            render: (row) => t(`surveys.basis.${row.RespondentBasis}`),
          },
          {
            propertyName: 'IsAnonymous',
            header: t('surveys.columns.anonymous'),
            sortable: true,
            filter: { type: 'select', options: yesNo },
            render: (row) => (row.IsAnonymous ? t('common.yes') : t('common.no')),
          },
        ]}
        actions={(row) => (
          <>
            <Button variant="plain" size="xs" icon={canEditSurveys ? <HiOutlinePencil /> : <HiOutlineEye />}
              title={t(canEditSurveys ? 'surveys.actions.edit' : 'surveys.actions.view')} aria-label={t(canEditSurveys ? 'surveys.actions.edit' : 'surveys.actions.view')}
              onClick={() => navigate(`/surveys/${row.Id}/edit`)} />
            {row.Status !== 1 && (
              <>
                <Button variant="plain" size="xs" icon={<HiOutlineUsers />} title={t('surveys.actions.participants')} aria-label={t('surveys.actions.participants')}
                  onClick={() => navigate(`/surveys/${row.Id}/participants`)} />
                <Button variant="plain" size="xs" icon={<HiOutlineChartBar />} title={t('surveys.actions.statistics')} aria-label={t('surveys.actions.statistics')}
                  onClick={() => navigate(`/surveys/${row.Id}/statistics`)} />
              </>
            )}
            {row.Status === 1 && (
              <Button variant="plain" size="xs" icon={<HiOutlineCheck />} title={t('surveys.actions.publish')} aria-label={t('surveys.actions.publish')}
                onClick={() => openAction('publish', row)} />
            )}
            {row.State === 3 && (
              <Button variant="plain" size="xs" icon={<HiOutlineBan />} title={t('surveys.actions.close')} aria-label={t('surveys.actions.close')}
                onClick={() => openAction('close', row)} />
            )}
            <Button variant="plain" size="xs" icon={<HiOutlineDocumentDuplicate />} title={t('surveys.actions.copy')} aria-label={t('surveys.actions.copy')}
              onClick={() => copy(row)} />
            {row.ParticipantCount === 0 && (
              <Button variant="plain" size="xs" icon={<HiOutlineTrash />} title={t('surveys.actions.delete')} aria-label={t('surveys.actions.delete')}
                onClick={() => openAction('delete', row)} />
            )}
          </>
        )}
      />

      <ConfirmDialog
        isOpen={!!pending}
        title={pending ? t(`surveys.confirms.${pending.action}Title`) : undefined}
        message={pending ? t(`surveys.confirms.${pending.action}`, { title: pending.row.Title }) : undefined}
        confirmText={pending ? t(`surveys.confirms.${pending.action}Button`) : undefined}
        error={actionError}
        isConfirming={isActing}
        onConfirm={confirmAction}
        onClose={() => setPending(null)}
      />
    </Card>
  );
}
