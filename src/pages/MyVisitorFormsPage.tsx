import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { HiOutlineBan, HiOutlineEye, HiOutlinePlus, HiOutlineQrcode } from 'react-icons/hi';
import { VISITOR_FORM_ENDPOINTS } from '../api/config';
import { getMyVisitorForm, getMyVisitorFormPlaces } from '../api/visitorFormService';
import { hasVisitorFormQrCode, isVisitorFormOpen, type VisitorForm, type VisitorFormSaveResult } from '../types/visitorForm';
import { Alert, Button, Card } from '../components/ui';
import type { GridViewHandle } from '../components/GridView';
import { VisitorFormFormDialog } from '../components/VisitorFormFormDialog';
import { VisitorFormQrDialog } from '../components/VisitorFormQrDialog';
import { VisitorFormReasonDialog } from '../components/VisitorFormReasonDialog';
import { VisitorFormsGrid } from '../components/VisitorFormsGrid';
import { VisitorFormViewDialog } from '../components/VisitorFormViewDialog';
import { useFilterRecords } from '../hooks/useFilterRecords';
import { buildingOfFilter, visitorPlaceOfFilter } from '../utils/recordFilters';
import { visitorFormOfRow } from '../utils/visitorForm';

/**
 * «میهمان‌های من»: the guests of the resident's own units and spaces, whoever registered them. The resident invites and cancels here, and gets the
 * QR code of a confirmed guest. An invitation is never edited: it is cancelled and made again.
 */
export function MyVisitorFormsPage() {
  const { t } = useTranslation();
  const gridRef = useRef<GridViewHandle>(null);
  const places = useFilterRecords(getMyVisitorFormPlaces);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [viewing, setViewing] = useState<VisitorForm | null>(null);
  const [qrForm, setQrForm] = useState<VisitorForm | null>(null);
  const [cancelling, setCancelling] = useState<{ id: string; fullName: string } | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'info'; text: string } | null>(null);

  const handleSaved = async ({ id, status }: VisitorFormSaveResult) => {
    setFeedback(status === 1 ? { type: 'info', text: t('myVisitorForms.requestPending') } : { type: 'success', text: t('myVisitorForms.confirmed') });
    gridRef.current?.reload();
    if (!id || status === 1) return;
    // A confirmed guest has their QR code at once. When it cannot be read now, its button is in the grid.
    const form = await getMyVisitorForm(id).catch(() => null);
    if (form && hasVisitorFormQrCode(form)) setQrForm(form);
  };

  return (
    <Card>
      <div className="mb-4 flex items-center justify-between">
        <h1>{t('myVisitorForms.title')}</h1>
        <Button variant="solid" size="sm" icon={<HiOutlinePlus />} onClick={() => { setFeedback(null); setIsFormOpen(true); }}>{t('myVisitorForms.addButton')}</Button>
      </div>

      {feedback && <Alert key={feedback.text} type={feedback.type} className="mb-4" closable onClose={() => setFeedback(null)}>{feedback.text}</Alert>}

      <VisitorFormsGrid
        ref={gridRef}
        dataUrl={VISITOR_FORM_ENDPOINTS.myGridView}
        emptyText={t('myVisitorForms.empty')}
        profileKey="my-visitor-forms"
        columns={['FullName', 'PlaceTitle', 'StartDateTime', 'EndDateTime', 'IsRecurring', 'Status', 'CarPlates', 'MobileNumber', 'InsertedByPersonFullName', 'BuildingTitle', 'Description']}
        buildingFilter={places.length > 1 ? buildingOfFilter(places) : undefined}
        placeFilter={places.length > 1 ? visitorPlaceOfFilter(places) : undefined}
        actions={(row) => {
          const form = visitorFormOfRow(row);
          return (
            <>
              <Button variant="plain" size="xs" icon={<HiOutlineEye />} aria-label={t('visitorForms.viewTitle')} title={t('visitorForms.viewTitle')}
                onClick={() => setViewing(form)} />
              {hasVisitorFormQrCode(form) && (
                <Button variant="plain" size="xs" icon={<HiOutlineQrcode />} aria-label={t('visitorForms.qrTitle')} title={t('visitorForms.qrTitle')}
                  onClick={() => setQrForm(form)} />
              )}
              {isVisitorFormOpen(form.status) && (
                <Button variant="plain" size="xs" icon={<HiOutlineBan />} aria-label={t('visitorForms.cancelTitle')} title={t('visitorForms.cancelTitle')}
                  onClick={() => setCancelling({ id: form.id, fullName: form.fullName })} />
              )}
            </>
          );
        }}
      />

      <VisitorFormFormDialog isResident isOpen={isFormOpen} form={null} onClose={() => setIsFormOpen(false)} onSaved={handleSaved} />
      <VisitorFormViewDialog formId={viewing?.id ?? null} residentForm={viewing} onClose={() => setViewing(null)} />
      <VisitorFormQrDialog isResident form={qrForm} onClose={() => setQrForm(null)} />
      <VisitorFormReasonDialog action="myCancel" form={cancelling} onClose={() => setCancelling(null)} onDone={() => {
        setFeedback({ type: 'success', text: t('visitorForms.cancelled') });
        gridRef.current?.reload();
      }} />
    </Card>
  );
}
