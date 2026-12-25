import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { HiOutlinePencil, HiOutlinePlus, HiOutlineTrash } from 'react-icons/hi';
import { deleteEasyAccessCar, getEasyAccessCarById } from '../api/guardianControllerEasyAccessService';
import { GUARDIAN_CONTROLLER_EASY_ACCESS_CAR_ENDPOINTS } from '../api/config';
import { EasyAccessCarError, type EasyAccessCarFullInfo, type EasyAccessCarGridRow } from '../types/guardianControllerEasyAccess';
import { Alert, Button, Card } from '../components/ui';
import { EasyAccessCarFormDialog } from '../components/EasyAccessCarFormDialog';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { GridView, type GridViewHandle } from '../components/GridView';
import { plateDisplayText } from '../utils/carPlate';

export function EasyAccessCarsPage() {
  const { t } = useTranslation();
  const gridRef = useRef<GridViewHandle>(null);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editing, setEditing] = useState<EasyAccessCarFullInfo | null>(null);
  const [deleting, setDeleting] = useState<{ id: string } | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [hasError, setHasError] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const openAdd = () => {
    setEditing(null);
    setIsFormOpen(true);
  };

  const openEdit = async (row: EasyAccessCarGridRow) => {
    setHasError(false);
    try {
      const full = await getEasyAccessCarById(row.Id);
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
      await deleteEasyAccessCar(deleting.id);
      setDeleting(null);
      gridRef.current?.reload();
    } catch (err) {
      setDeleteError(t(`easyAccessCars.errors.${err instanceof EasyAccessCarError ? err.code : 'unknown'}`));
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <Card>
      <div className="flex items-center justify-between mb-4">
        <h1>{t('easyAccessCars.title')}</h1>
        <Button variant="solid" size="sm" icon={<HiOutlinePlus />} onClick={openAdd}>
          {t('easyAccessCars.addButton')}
        </Button>
      </div>

      <GridView<EasyAccessCarGridRow>
        ref={gridRef}
        dataUrl={GUARDIAN_CONTROLLER_EASY_ACCESS_CAR_ENDPOINTS.gridView}
        rowKey={(row) => row.Id}
        emptyText={t('easyAccessCars.empty')}
        columns={[
          { propertyName: 'CarTitle', header: t('easyAccessCars.fields.car'), sortable: true },
          { propertyName: 'PlateString', header: t('easyAccessCars.fields.plate'), render: (row) => (row.PlateString ? <bdi dir="ltr">{plateDisplayText(row.PlateString)}</bdi> : '—'), },
          { propertyName: 'AccessLevelTitle', header: t('easyAccessCars.fields.accessLevel'), sortable: true },
          { propertyName: 'CalendarTitle', header: t('easyAccessCars.fields.calendar'), render: (row) => row.CalendarTitle ?? t('easyAccessCars.allHours') },
          { propertyName: 'StartDateTime', dataType: 'dateTime', header: t('easyAccessCars.fields.startDateTime'), sortable: true },
          { propertyName: 'EndDateTime', dataType: 'dateTime', header: t('easyAccessCars.fields.endDateTime'), sortable: true },
          { propertyName: 'AttendanceCount', header: t('easyAccessCars.fields.attendanceCount'), render: (row) => row.AttendanceCount ?? '—' },
        ]}
        actions={(row) => (
          <>
            <Button variant="plain" size="xs" icon={<HiOutlinePencil />} onClick={() => openEdit(row)} />
            <Button variant="plain" size="xs" icon={<HiOutlineTrash />} onClick={() => setDeleting({ id: row.Id })} />
          </>
        )}
      />

      {hasError && (
        <Alert type="danger" className="mt-2">
          {t('easyAccessCars.loadError')}
        </Alert>
      )}

      <EasyAccessCarFormDialog isOpen={isFormOpen} easyAccess={editing} onClose={() => setIsFormOpen(false)} onSaved={() => gridRef.current?.reload()} />

      <ConfirmDialog
        isOpen={!!deleting}
        message={t('easyAccessCars.deleteConfirm')}
        error={deleteError}
        isConfirming={isDeleting}
        onConfirm={confirmDelete}
        onClose={() => setDeleting(null)}
      />
    </Card>
  );
}
