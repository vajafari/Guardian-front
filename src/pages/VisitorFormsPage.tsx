import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { HiOutlineBan, HiOutlineCreditCard, HiOutlineEye, HiOutlinePencil, HiOutlinePlus, HiOutlineQrcode } from 'react-icons/hi';
import { searchBuildingTrees } from '../api/buildingService';
import { VISITOR_FORM_ENDPOINTS } from '../api/config';
import { getVisitorFormById } from '../api/visitorFormService';
import {
  QR_CODE, VisitorFormError, hasVisitorFormQrCode, isVisitorFormOpen, type VisitorForm, type VisitorFormGridRow, type VisitorFormSaveResult,
} from '../types/visitorForm';
import { Alert, Button, Card } from '../components/ui';
import type { GridViewHandle } from '../components/GridView';
import { SUCCESSFUL_OPERATION } from '../components/DeviceResultsTable';
import { VisitorFormCardReturnDialog } from '../components/VisitorFormCardReturnDialog';
import { VisitorFormFormDialog } from '../components/VisitorFormFormDialog';
import { VisitorFormQrDialog } from '../components/VisitorFormQrDialog';
import { VisitorFormReasonDialog } from '../components/VisitorFormReasonDialog';
import { VisitorFormsGrid } from '../components/VisitorFormsGrid';
import { VisitorFormViewDialog } from '../components/VisitorFormViewDialog';
import { listParkPlaceGroups } from '../api/parkPlaceGroupService';
import { useFilterRecords } from '../hooks/useFilterRecords';
import { isolateLtr } from '../utils/dateTime';
import { buildingFilter, parkPlaceGroupFilter, visitorPlaceFilter } from '../utils/recordFilters';
import { visitorFormOfRow } from '../utils/visitorForm';

/**
 * «برگه‌های مراجعین»: every guest form of the user's buildings, whoever registered it. The lobby man and the manager register the guests here, give them
 * a card or a QR code, and take the card back.
 */
export function VisitorFormsPage() {
  const { t } = useTranslation();
  const gridRef = useRef<GridViewHandle>(null);
  const buildings = useFilterRecords(searchBuildingTrees);
  const parkPlaceGroups = useFilterRecords(listParkPlaceGroups);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editing, setEditing] = useState<VisitorForm | null>(null);
  const [openingId, setOpeningId] = useState<string | null>(null);
  const [viewingId, setViewingId] = useState<string | null>(null);
  const [qrForm, setQrForm] = useState<VisitorForm | null>(null);
  const [cancelling, setCancelling] = useState<{ id: string; fullName: string; isCardOut: boolean } | null>(null);
  const [returning, setReturning] = useState<VisitorFormGridRow | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'danger'; text: string } | null>(null);

  const openAdd = () => {
    setFeedback(null);
    setEditing(null);
    setIsFormOpen(true);
  };

  const openEdit = async (id: string) => {
    setFeedback(null);
    setOpeningId(id);
    try {
      setEditing(await getVisitorFormById(id));
      setIsFormOpen(true);
    } catch (err) {
      setFeedback({ type: 'danger', text: t(`visitorForms.errors.${err instanceof VisitorFormError ? err.code : 'load-failed'}`) });
    } finally {
      setOpeningId(null);
    }
  };

  const handleSaved = async ({ id, deviceResults }: VisitorFormSaveResult) => {
    gridRef.current?.reload();
    // The devices that did not take the guest have a dialog of their own, which the QR code must not cover.
    const hasDeviceError = deviceResults.some((row) => row.operationResult !== SUCCESSFUL_OPERATION);
    if (!id || hasDeviceError || editing?.identificationType === QR_CODE) return;
    // A guest who got a QR code with this save takes it at once. When it cannot be read now, its button is in the grid.
    const form = await getVisitorFormById(id).catch(() => null);
    if (form && hasVisitorFormQrCode(form)) setQrForm(form);
  };

  return (
    <Card>
      <div className="mb-4 flex items-center justify-between">
        <h1>{t('visitorForms.title')}</h1>
        <Button variant="solid" size="sm" icon={<HiOutlinePlus />} onClick={openAdd}>{t('visitorForms.addButton')}</Button>
      </div>

      {feedback && <Alert key={feedback.text} type={feedback.type} className="mb-4" closable onClose={() => setFeedback(null)}>{feedback.text}</Alert>}

      <VisitorFormsGrid
        ref={gridRef}
        dataUrl={VISITOR_FORM_ENDPOINTS.gridView}
        emptyText={t('visitorForms.empty')}
        profileKey="visitor-forms"
        columns={['FullName', 'BuildingTitle', 'PlaceTitle', 'StartDateTime', 'EndDateTime', 'IsRecurring', 'Status', 'IdentificationType', 'IdentificationCardValue',
          'IsCardReturned', 'CarPlates', 'ParkPlaceGroupTitle', 'MobileNumber', 'ResidentPersonFullName', 'InsertedByPersonFullName', 'Description']}
        buildingFilter={buildingFilter(buildings)}
        placeFilter={visitorPlaceFilter(buildings)}
        parkPlaceGroupFilter={parkPlaceGroupFilter(parkPlaceGroups)}
        actions={(row) => (
          <>
            <Button variant="plain" size="xs" icon={<HiOutlineEye />} aria-label={t('visitorForms.viewTitle')} title={t('visitorForms.viewTitle')}
              onClick={() => setViewingId(row.Id)} />
            {hasVisitorFormQrCode(visitorFormOfRow(row)) && (
              <Button variant="plain" size="xs" icon={<HiOutlineQrcode />} aria-label={t('visitorForms.qrTitle')} title={t('visitorForms.qrTitle')}
                onClick={() => setQrForm(visitorFormOfRow(row))} />
            )}
            {row.IsCardReturned === false && (
              <Button variant="plain" size="xs" icon={<HiOutlineCreditCard />} aria-label={t('visitorForms.returnCardTitle')} title={t('visitorForms.returnCardTitle')}
                onClick={() => { setFeedback(null); setReturning(row); }} />
            )}
            {isVisitorFormOpen(row.Status) && (
              <>
                <Button variant="plain" size="xs" icon={<HiOutlinePencil />} aria-label={t('visitorForms.editTitle')} title={t('visitorForms.editTitle')}
                  loading={openingId === row.Id} onClick={() => openEdit(row.Id)} />
                <Button variant="plain" size="xs" icon={<HiOutlineBan />} aria-label={t('visitorForms.cancelTitle')} title={t('visitorForms.cancelTitle')}
                  onClick={() => { setFeedback(null); setCancelling({ id: row.Id, fullName: row.FullName, isCardOut: row.IsCardReturned === false }); }} />
              </>
            )}
          </>
        )}
      />

      <VisitorFormFormDialog isOpen={isFormOpen} form={editing} onClose={() => setIsFormOpen(false)} onSaved={handleSaved} />
      <VisitorFormViewDialog formId={viewingId} onClose={() => setViewingId(null)} />
      <VisitorFormQrDialog form={qrForm} onClose={() => setQrForm(null)} />
      <VisitorFormCardReturnDialog form={returning} onClose={() => setReturning(null)} onDone={() => {
        setFeedback({ type: 'success', text: t('visitorForms.cardReturned', { number: isolateLtr(returning?.IdentificationCardValue ?? '') }) });
        gridRef.current?.reload();
      }} />
      <VisitorFormReasonDialog action="cancel" form={cancelling} onClose={() => setCancelling(null)} onDone={() => gridRef.current?.reload()} />
    </Card>
  );
}
