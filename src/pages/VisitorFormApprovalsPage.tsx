import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { HiOutlineCheck, HiOutlineEye, HiOutlineX } from 'react-icons/hi';
import { searchBuildingTrees } from '../api/buildingService';
import { VISITOR_FORM_ENDPOINTS } from '../api/config';
import type { GridViewFilterGroup } from '../api/gridViewProtocol';
import { listParkPlaceGroups } from '../api/parkPlaceGroupService';
import { approveVisitorForm } from '../api/visitorFormService';
import { VisitorFormError, type VisitorFormGridRow } from '../types/visitorForm';
import { Alert, Button, Card } from '../components/ui';
import type { GridViewHandle } from '../components/GridView';
import { VisitorFormApproveDialog } from '../components/VisitorFormApproveDialog';
import { VisitorFormReasonDialog } from '../components/VisitorFormReasonDialog';
import { VisitorFormsGrid } from '../components/VisitorFormsGrid';
import { VisitorFormViewDialog } from '../components/VisitorFormViewDialog';
import { useFilterRecords } from '../hooks/useFilterRecords';
import { buildingFilter, parkPlaceGroupFilter, visitorPlaceFilter } from '../utils/recordFilters';

const LISTS = ['waiting', 'reviewed'] as const;
type List = (typeof LISTS)[number];

const LIST_FILTERS: Record<List, readonly GridViewFilterGroup[]> = {
  waiting: [{ propertyName: 'Status', operator: 'equal', value: '1' }],
  reviewed: [{ propertyName: 'ReviewedAt', operator: 'isNotNull', value: '' }],
};
const LIST_COLUMNS = {
  waiting: ['FullName', 'ResidentPersonFullName', 'BuildingTitle', 'PlaceTitle', 'StartDateTime', 'EndDateTime', 'IsRecurring', 'CarPlates', 'ParkPlaceGroupTitle', 'MobileNumber', 'Description'],
  reviewed: ['FullName', 'ResidentPersonFullName', 'BuildingTitle', 'PlaceTitle', 'StartDateTime', 'EndDateTime', 'Status', 'CarPlates', 'ParkPlaceGroupTitle', 'ReviewedAt', 'ReviewedByPersonFullName', 'RejectReason'],
} as const;

/** «تأیید درخواست‌های میهمان»: the guests that residents asked for in the buildings of the user, and that wait for a yes or a no; and the ones that were answered. */
export function VisitorFormApprovalsPage() {
  const { t } = useTranslation();
  const gridRef = useRef<GridViewHandle>(null);
  const buildings = useFilterRecords(searchBuildingTrees);
  const parkPlaceGroups = useFilterRecords(listParkPlaceGroups);
  const [list, setList] = useState<List>('waiting');
  const [viewingId, setViewingId] = useState<string | null>(null);
  const [rejecting, setRejecting] = useState<{ id: string; fullName: string } | null>(null);
  const [approvingId, setApprovingId] = useState<string | null>(null);
  /** A request with cars: the manager sees the park place group before the approval. */
  const [approvingWithCars, setApprovingWithCars] = useState<VisitorFormGridRow | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'danger'; text: string } | null>(null);

  const approve = async (row: VisitorFormGridRow) => {
    setFeedback(null);
    setApprovingId(row.Id);
    try {
      await approveVisitorForm(row.Id);
      setFeedback({ type: 'success', text: t('visitorFormApprovals.approved', { name: row.FullName }) });
    } catch (err) {
      setFeedback({ type: 'danger', text: t(`visitorForms.errors.${err instanceof VisitorFormError ? err.code : 'unknown'}`) });
    } finally {
      setApprovingId(null);
      // Also after a refusal: somebody else may have answered the request, or its time has passed.
      gridRef.current?.reload();
    }
  };

  return (
    <Card>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h1>{t('visitorFormApprovals.title')}</h1>
        <div className="inline-flex h-10 gap-1 rounded-xl border border-gray-200 p-1 dark:border-gray-700" role="group" aria-label={t('visitorFormApprovals.list')}>
          {LISTS.map((option) => (
            <button key={option} type="button" aria-pressed={option === list} onClick={() => setList(option)}
              className={`rounded-lg px-3 text-xs font-semibold transition ${
                option === list ? 'bg-primary text-white' : 'text-gray-600 hover:bg-gray-100 dark:text-gray-200 dark:hover:bg-gray-700'}`}>
              {t(`visitorFormApprovals.lists.${option}`)}
            </button>
          ))}
        </div>
      </div>

      {feedback && <Alert key={feedback.text} type={feedback.type} className="mb-4" closable onClose={() => setFeedback(null)}>{feedback.text}</Alert>}

      <VisitorFormsGrid
        // Each list has columns and filters of its own.
        key={list}
        ref={gridRef}
        dataUrl={VISITOR_FORM_ENDPOINTS.gridView}
        emptyText={t(`visitorFormApprovals.empty.${list}`)}
        profileKey={`visitor-form-approvals-${list}`}
        columns={LIST_COLUMNS[list]}
        buildingFilter={buildingFilter(buildings)}
        placeFilter={visitorPlaceFilter(buildings)}
        parkPlaceGroupFilter={parkPlaceGroupFilter(parkPlaceGroups)}
        externalFilters={LIST_FILTERS[list]}
        actions={(row) => (
          <>
            <Button variant="plain" size="xs" icon={<HiOutlineEye />} aria-label={t('visitorForms.viewTitle')} title={t('visitorForms.viewTitle')}
              onClick={() => setViewingId(row.Id)} />
            {row.Status === 1 && (
              <>
                <Button variant="plain" size="xs" icon={<HiOutlineCheck />} aria-label={t('visitorFormApprovals.approve')} title={t('visitorFormApprovals.approve')}
                  loading={approvingId === row.Id} disabled={approvingId !== null} onClick={() => {
                    if (!row.CarPlates) return void approve(row);
                    setFeedback(null);
                    setApprovingWithCars(row);
                  }} />
                <Button variant="plain" size="xs" icon={<HiOutlineX />} aria-label={t('visitorForms.rejectTitle')} title={t('visitorForms.rejectTitle')}
                  disabled={approvingId !== null} onClick={() => { setFeedback(null); setRejecting({ id: row.Id, fullName: row.FullName }); }} />
              </>
            )}
          </>
        )}
      />

      <VisitorFormViewDialog formId={viewingId} onClose={() => setViewingId(null)} />
      <VisitorFormApproveDialog form={approvingWithCars} onClose={() => { setApprovingWithCars(null); gridRef.current?.reload(); }}
        onDone={() => setFeedback({ type: 'success', text: t('visitorFormApprovals.approved', { name: approvingWithCars?.FullName }) })} />
      <VisitorFormReasonDialog action="reject" form={rejecting} onClose={() => setRejecting(null)} onDone={() => {
        setFeedback({ type: 'success', text: t('visitorFormApprovals.rejected', { name: rejecting?.fullName }) });
        gridRef.current?.reload();
      }} />
    </Card>
  );
}
