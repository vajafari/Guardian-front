import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { HiOutlinePencil, HiOutlinePlus, HiOutlineTrash } from 'react-icons/hi';
import { deleteParking, getParkingById, mapParkingGridRow, type ParkingGridRow } from '../api/parkingService';
import { PARKING_ENDPOINTS } from '../api/config';
import { ParkingError, type Parking, type ParkingFullInfo } from '../types/parking';
import { Alert, Button, Card } from '../components/ui';
import { ParkingFormDialog } from '../components/ParkingFormDialog';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { GridView, type GridViewHandle } from '../components/GridView';

export function ParkingsPage() {
  const { t } = useTranslation();
  const gridRef = useRef<GridViewHandle>(null);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingParking, setEditingParking] = useState<Parking | null>(null);
  const [deletingParking, setDeletingParking] = useState<ParkingFullInfo | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [hasError, setHasError] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const openAdd = () => {
    setEditingParking(null);
    setIsFormOpen(true);
  };

  const openEdit = async (row: ParkingGridRow) => {
    setHasError(false);
    try {
      const full = await getParkingById(row.Id);
      setEditingParking(full ?? mapParkingGridRow(row));
      setIsFormOpen(true);
    } catch {
      setHasError(true);
    }
  };

  const confirmDelete = async () => {
    if (!deletingParking) return;
    setIsDeleting(true);
    setDeleteError(null);
    try {
      await deleteParking(deletingParking.id);
      setDeletingParking(null);
      gridRef.current?.reload();
    } catch (err) {
      setDeleteError(t(`parkings.errors.${err instanceof ParkingError ? err.code : 'unknown'}`));
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <Card>
      <div className="flex items-center justify-between mb-4">
        <h1>{t('parkings.title')}</h1>
        <Button variant="solid" size="sm" icon={<HiOutlinePlus />} onClick={openAdd}>
          {t('parkings.addButton')}
        </Button>
      </div>

      <GridView<ParkingGridRow>
        ref={gridRef}
        dataUrl={PARKING_ENDPOINTS.gridView}
        rowKey={(row) => row.Id}
        emptyText={t('parkings.empty')}
        columns={[
          {
            propertyName: 'Title',
            header: t('parkings.fields.title'),
            sortable: true,
            filterOperator: 'like',
          },
          {
            propertyName: 'LocationTitle',
            header: t('parkings.fields.location'),
            sortable: true,
            filterOperator: 'like',
            render: (row) => row.LocationTitle || '—',
          },
        ]}
        actions={(row) => (
          <>
            <Button variant="plain" size="xs" icon={<HiOutlinePencil />} onClick={() => openEdit(row)} />
            <Button
              variant="plain"
              size="xs"
              icon={<HiOutlineTrash />}
              onClick={() => setDeletingParking(mapParkingGridRow(row))}
            />
          </>
        )}
      />

      {hasError && (
        <Alert type="danger" className="mt-2">
          {t('parkings.loadError')}
        </Alert>
      )}

      <ParkingFormDialog
        isOpen={isFormOpen}
        parking={editingParking}
        onClose={() => setIsFormOpen(false)}
        onSaved={() => gridRef.current?.reload()}
      />

      {deleteError && (
        <Alert type="danger" className="mt-2">
          {deleteError}
        </Alert>
      )}

      <ConfirmDialog
        isOpen={!!deletingParking}
        message={t('parkings.deleteConfirm', { title: deletingParking?.title })}
        isConfirming={isDeleting}
        onConfirm={confirmDelete}
        onClose={() => setDeletingParking(null)}
      />
    </Card>
  );
}
