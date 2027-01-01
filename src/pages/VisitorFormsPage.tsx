import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { HiOutlineBan, HiOutlineEye, HiOutlinePencil, HiOutlinePlus } from 'react-icons/hi';
import { searchBuildingTrees } from '../api/buildingService';
import { VISITOR_FORM_ENDPOINTS } from '../api/config';
import { getVisitorFormById } from '../api/visitorFormService';
import { VisitorFormError, isVisitorFormOpen, type VisitorForm, type VisitorFormErrorCode } from '../types/visitorForm';
import { Alert, Button, Card } from '../components/ui';
import type { GridViewHandle } from '../components/GridView';
import { VisitorFormFormDialog } from '../components/VisitorFormFormDialog';
import { VisitorFormReasonDialog } from '../components/VisitorFormReasonDialog';
import { VisitorFormsGrid } from '../components/VisitorFormsGrid';
import { VisitorFormViewDialog } from '../components/VisitorFormViewDialog';
import { useFilterRecords } from '../hooks/useFilterRecords';
import { buildingFilter, visitorPlaceFilter } from '../utils/recordFilters';

/** «برگه‌های مراجعین»: every guest form of the user's buildings, whoever registered it. The lobby man and the manager register them here. */
export function VisitorFormsPage() {
  const { t } = useTranslation();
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

      <VisitorFormsGrid
        ref={gridRef}
        dataUrl={VISITOR_FORM_ENDPOINTS.gridView}
        emptyText={t('visitorForms.empty')}
        profileKey="visitor-forms"
        columns={['FullName', 'BuildingTitle', 'PlaceTitle', 'StartDateTime', 'EndDateTime', 'IsRecurring', 'Status', 'MobileNumber', 'ResidentPersonFullName',
          'InsertedByPersonFullName', 'Description']}
        buildingFilter={buildingFilter(buildings)}
        placeFilter={visitorPlaceFilter(buildings)}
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
      <VisitorFormReasonDialog action="cancel" form={cancelling} onClose={() => setCancelling(null)} onDone={() => gridRef.current?.reload()} />
    </Card>
  );
}
