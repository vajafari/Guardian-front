import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { HiOutlinePencil, HiOutlinePlus, HiOutlineTrash } from 'react-icons/hi';
import { deleteCalendar, getCalendarById } from '../api/calendarService';
import { reservationConflictsText } from '../utils/reservationConflicts';
import { CALENDAR_ENDPOINTS } from '../api/config';
import { CalendarError, type CalendarFullInfo, type CalendarGridRow } from '../types/calendar';
import { Alert, Button, Card } from '../components/ui';
import { CalendarFormDialog } from '../components/CalendarFormDialog';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { GridView, type GridViewHandle } from '../components/GridView';

export function CalendarsPage() {
  const { t, i18n } = useTranslation();
  const gridRef = useRef<GridViewHandle>(null);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editing, setEditing] = useState<CalendarFullInfo | null>(null);
  const [deleting, setDeleting] = useState<{ id: string; title: string } | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [hasError, setHasError] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const openAdd = () => {
    setEditing(null);
    setIsFormOpen(true);
  };

  const openEdit = async (row: CalendarGridRow) => {
    setHasError(false);
    try {
      const full = await getCalendarById(row.Id);
      if (full) {
        setEditing(full);
        setIsFormOpen(true);
      }
    } catch {
      setHasError(true);
    }
  };

  const confirmDelete = async () => {
    if (!deleting) return;
    setIsDeleting(true);
    setDeleteError(null);
    try {
      await deleteCalendar(deleting.id);
      setDeleting(null);
      gridRef.current?.reload();
    } catch (err) {
      const conflicts = err instanceof CalendarError ? reservationConflictsText(err.conflicts, t, i18n.resolvedLanguage) : '';
      setDeleteError(t(`calendars.errors.${err instanceof CalendarError ? err.code : 'unknown'}`) + (conflicts ? ` — ${conflicts}` : ''));
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <Card>
      <div className="flex items-center justify-between mb-4">
        <h1>{t('calendars.title')}</h1>
        <Button variant="solid" size="sm" icon={<HiOutlinePlus />} onClick={openAdd}>
          {t('calendars.addButton')}
        </Button>
      </div>

      <GridView<CalendarGridRow>
        ref={gridRef}
        dataUrl={CALENDAR_ENDPOINTS.gridView}
        rowKey={(row) => row.Id}
        emptyText={t('calendars.empty')}
        columns={[
          { propertyName: 'CalendarNumber', header: t('calendars.fields.calendarNumber'), sortable: true },
          { propertyName: 'Title', header: t('calendars.fields.title'), sortable: true, filterOperator: 'like' },
          { propertyName: 'CalendarType', header: t('calendars.fields.calendarType'), render: (row) => t(`calendars.types.${row.CalendarType}`) },
          {
            propertyName: 'BuildingSpaceTitle',
            header: t('calendars.fields.buildingSpace'),
            render: (row) => row.BuildingSpaceTitle || t('calendars.generalCalendarOption'),
          },
          { propertyName: 'CalendarTemplateTitle', header: t('calendars.fields.calendarTemplate'), render: (row) => row.CalendarTemplateTitle || '—' },
          { propertyName: 'IsActive', header: t('calendars.fields.isActive'), render: (row) => (row.IsActive ? t('common.yes') : t('common.no')) },
        ]}
        actions={(row) => (
          <>
            <Button variant="plain" size="xs" icon={<HiOutlinePencil />} onClick={() => openEdit(row)} />
            <Button variant="plain" size="xs" icon={<HiOutlineTrash />} onClick={() => setDeleting({ id: row.Id, title: row.Title })} />
          </>
        )}
      />

      {hasError && (
        <Alert type="danger" className="mt-2">
          {t('calendars.loadError')}
        </Alert>
      )}

      <CalendarFormDialog isOpen={isFormOpen} calendar={editing} onClose={() => setIsFormOpen(false)} onSaved={() => gridRef.current?.reload()} />

      <ConfirmDialog
        isOpen={!!deleting}
        message={t('calendars.deleteConfirm', { title: deleting?.title })}
        error={deleteError}
        isConfirming={isDeleting}
        onConfirm={confirmDelete}
        onClose={() => setDeleting(null)}
      />
    </Card>
  );
}
