import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { HiOutlinePencil, HiOutlinePlus, HiOutlineTrash } from 'react-icons/hi';
import { deleteCalendarTemplate, getCalendarTemplateById } from '../api/calendarTemplateService';
import { CALENDAR_TEMPLATE_ENDPOINTS } from '../api/config';
import { CalendarTemplateError, type CalendarTemplateFullInfo, type CalendarTemplateGridRow } from '../types/calendar';
import { Alert, Button, Card } from '../components/ui';
import { CalendarTemplateFormDialog } from '../components/CalendarTemplateFormDialog';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { GridView, type GridViewHandle } from '../components/GridView';

export function CalendarTemplatesPage() {
  const { t } = useTranslation();
  const gridRef = useRef<GridViewHandle>(null);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editing, setEditing] = useState<CalendarTemplateFullInfo | null>(null);
  const [deleting, setDeleting] = useState<{ id: string; title: string } | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [hasError, setHasError] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const openAdd = () => {
    setEditing(null);
    setIsFormOpen(true);
  };

  const openEdit = async (row: CalendarTemplateGridRow) => {
    setHasError(false);
    try {
      const full = await getCalendarTemplateById(row.Id);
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
      await deleteCalendarTemplate(deleting.id);
      setDeleting(null);
      gridRef.current?.reload();
    } catch (err) {
      setDeleteError(t(`calendarTemplates.errors.${err instanceof CalendarTemplateError ? err.code : 'unknown'}`));
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <Card>
      <div className="flex items-center justify-between mb-4">
        <h1>{t('calendarTemplates.title')}</h1>
        <Button variant="solid" size="sm" icon={<HiOutlinePlus />} onClick={openAdd}>
          {t('calendarTemplates.addButton')}
        </Button>
      </div>

      <GridView<CalendarTemplateGridRow>
        ref={gridRef}
        dataUrl={CALENDAR_TEMPLATE_ENDPOINTS.gridView}
        rowKey={(row) => row.Id}
        emptyText={t('calendarTemplates.empty')}
        columns={[
          { propertyName: 'CalendarTemplateNumber', header: t('calendarTemplates.fields.calendarTemplateNumber'), sortable: true },
          { propertyName: 'Title', header: t('calendarTemplates.fields.title'), sortable: true, filterOperator: 'like' },
          { propertyName: 'DayCount', header: t('calendarTemplates.fields.dayCount'), sortable: true },
          { propertyName: 'CalendarUsage', header: t('calendarTemplates.fields.calendarUsage'), render: (row) => t(`calendarTemplates.usages.${row.CalendarUsage}`) },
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
          {t('calendarTemplates.loadError')}
        </Alert>
      )}

      <CalendarTemplateFormDialog
        isOpen={isFormOpen}
        calendarTemplate={editing}
        onClose={() => setIsFormOpen(false)}
        onSaved={() => gridRef.current?.reload()}
      />

      <ConfirmDialog
        isOpen={!!deleting}
        message={t('calendarTemplates.deleteConfirm', { title: deleting?.title })}
        error={deleteError}
        isConfirming={isDeleting}
        onConfirm={confirmDelete}
        onClose={() => setDeleting(null)}
      />
    </Card>
  );
}
