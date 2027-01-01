import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { HiOutlineBan, HiOutlineEye, HiOutlinePencil, HiOutlinePlus } from 'react-icons/hi';
import { searchBuildingTrees } from '../api/buildingService';
import { VISITOR_FORM_ENDPOINTS } from '../api/config';
import { getVisitorFormById } from '../api/visitorFormService';
import { VISITOR_FORM_STATUSES, VisitorFormError, isVisitorFormOpen, type VisitorForm, type VisitorFormErrorCode, type VisitorFormGridRow } from '../types/visitorForm';
import { Alert, Button, Card } from '../components/ui';
import { GridView, type GridViewHandle } from '../components/GridView';
import { VisitorFormCancelDialog } from '../components/VisitorFormCancelDialog';
import { VisitorFormFormDialog } from '../components/VisitorFormFormDialog';
import { VisitorFormStatusBadge } from '../components/VisitorFormStatusBadge';
import { VisitorFormViewDialog } from '../components/VisitorFormViewDialog';
import { useFilterRecords } from '../hooks/useFilterRecords';
import { buildingFilter, visitorPlaceFilter } from '../utils/recordFilters';
import { visitorPlaceTitle, visitorRecurrenceText } from '../utils/visitorForm';

/** «برگه‌های مراجعین»: every guest form of the user's buildings, whoever registered it. The lobby man and the manager register them here. */
export function VisitorFormsPage() {
  const { t, i18n } = useTranslation();
  const language = i18n.resolvedLanguage;
  const gridRef = useRef<GridViewHandle>(null);
  const buildings = useFilterRecords(searchBuildingTrees);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editing, setEditing] = useState<VisitorForm | null>(null);
  const [openingId, setOpeningId] = useState<string | null>(null);
  const [viewingId, setViewingId] = useState<string | null>(null);
  const [cancelling, setCancelling] = useState<{ id: string; fullName: string } | null>(null);
  const [error, setError] = useState<VisitorFormErrorCode | null>(null);

  const openAdd = () => {
    setError(null);
    setEditing(null);
    setIsFormOpen(true);
  };

  const openEdit = async (id: string) => {
    setError(null);
    setOpeningId(id);
    try {
      setEditing(await getVisitorFormById(id));
      setIsFormOpen(true);
    } catch (err) {
      setError(err instanceof VisitorFormError ? err.code : 'load-failed');
    } finally {
      setOpeningId(null);
    }
  };

  return (
    <Card>
      <div className="mb-4 flex items-center justify-between">
        <h1>{t('visitorForms.title')}</h1>
        <Button variant="solid" size="sm" icon={<HiOutlinePlus />} onClick={openAdd}>{t('visitorForms.addButton')}</Button>
      </div>

      {error && <Alert type="danger" className="mb-4">{t(`visitorForms.errors.${error}`)}</Alert>}

      <GridView<VisitorFormGridRow>
        ref={gridRef}
        dataUrl={VISITOR_FORM_ENDPOINTS.gridView}
        rowKey={(row) => row.Id}
        emptyText={t('visitorForms.empty')}
        profileKey="visitor-forms"
        defaultSort={[{ propertyName: 'StartDateTime', direction: 'desc' }]}
        columns={[
          { propertyName: 'FullName', header: t('visitorForms.fields.fullName'), sortable: true, filterOperator: 'like' },
          { propertyName: 'BuildingTitle', header: t('visitorForms.fields.building'), sortable: true, filter: buildingFilter(buildings) },
          {
            propertyName: 'PlaceTitle', header: t('visitorForms.fields.place'), sortable: true, filter: visitorPlaceFilter(buildings),
            render: (row) => visitorPlaceTitle(t, Boolean(row.BuildingUnitId), row.PlaceTitle),
          },
          { propertyName: 'StartDateTime', dataType: 'dateTime', header: t('visitorForms.fields.startDateTime'), sortable: true, filter: { type: 'dateTimeRange' } },
          { propertyName: 'EndDateTime', dataType: 'dateTime', header: t('visitorForms.fields.endDateTime'), sortable: true, filter: { type: 'dateTimeRange' } },
          {
            propertyName: 'IsRecurring', header: t('visitorForms.fields.recurrence'), sortable: true,
            filter: { type: 'select', options: [{ value: 'true', label: t('visitorForms.recurring') }, { value: 'false', label: t('visitorForms.once') }] },
            render: (row) => (row.IsRecurring ? visitorRecurrenceText(t, language, row.RecurringWeekDays, row.RecurringStartTime, row.RecurringEndTime) : '—'),
          },
          {
            propertyName: 'Status', header: t('visitorForms.fields.status'), sortable: true,
            filter: { type: 'multiSelect', options: VISITOR_FORM_STATUSES.map((status) => ({ value: String(status), label: t(`visitorForms.statuses.${status}`) })) },
            render: (row) => <VisitorFormStatusBadge status={row.Status} />,
          },
          { propertyName: 'MobileNumber', header: t('visitorForms.fields.mobileNumber'), filterOperator: 'like', render: (row) => row.MobileNumber || '—' },
          {
            propertyName: 'InsertedByPersonFullName', header: t('visitorForms.fields.insertedBy'), sortable: true, filterOperator: 'like',
            render: (row) => row.InsertedByPersonFullName || row.InsertedByUsername || '—',
          },
          { propertyName: 'Description', header: t('visitorForms.fields.description'), filterOperator: 'like', render: (row) => row.Description || '—' },
        ]}
        actions={(row) => (
          <>
            <Button variant="plain" size="xs" icon={<HiOutlineEye />} aria-label={t('visitorForms.viewTitle')} title={t('visitorForms.viewTitle')}
              onClick={() => setViewingId(row.Id)} />
            {isVisitorFormOpen(row.Status) && (
              <>
                <Button variant="plain" size="xs" icon={<HiOutlinePencil />} aria-label={t('visitorForms.editTitle')} title={t('visitorForms.editTitle')}
                  loading={openingId === row.Id} onClick={() => openEdit(row.Id)} />
                <Button variant="plain" size="xs" icon={<HiOutlineBan />} aria-label={t('visitorForms.cancelTitle')} title={t('visitorForms.cancelTitle')}
                  onClick={() => setCancelling({ id: row.Id, fullName: row.FullName })} />
              </>
            )}
          </>
        )}
      />

      <VisitorFormFormDialog isOpen={isFormOpen} form={editing} onClose={() => setIsFormOpen(false)} onSaved={() => gridRef.current?.reload()} />
      <VisitorFormViewDialog formId={viewingId} onClose={() => setViewingId(null)} />
      <VisitorFormCancelDialog form={cancelling} onClose={() => setCancelling(null)} onCancelled={() => gridRef.current?.reload()} />
    </Card>
  );
}
