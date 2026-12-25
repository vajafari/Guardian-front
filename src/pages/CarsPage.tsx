import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { HiOutlinePencil, HiOutlinePlus, HiOutlineTrash } from 'react-icons/hi';
import { deleteCar, getCarById, mapCarGridRow, type CarGridRow } from '../api/carService';
import { CAR_ENDPOINTS } from '../api/config';
import { CarError, type Car, type CarFullInfo } from '../types/car';
import { Alert, Button, Card } from '../components/ui';
import { CarFormDialog } from '../components/CarFormDialog';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { GridView, type GridViewHandle } from '../components/GridView';
import { plateDisplayText } from '../utils/carPlate';

function personDisplayName(row: { FirstName: string; LastName: string; PersonNumberOnDevice: number | null }): string {
  return [row.FirstName, row.LastName].filter(Boolean).join(' ') || String(row.PersonNumberOnDevice ?? '—');
}

export function CarsPage() {
  const { t } = useTranslation();
  const gridRef = useRef<GridViewHandle>(null);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingCar, setEditingCar] = useState<Car | null>(null);
  const [editingPersonId, setEditingPersonId] = useState<string | null>(null);
  const [editingPersonDisplayName, setEditingPersonDisplayName] = useState('');
  const [deletingCar, setDeletingCar] = useState<CarFullInfo | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [hasError, setHasError] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const openAdd = () => {
    setEditingCar(null);
    setEditingPersonId(null);
    setEditingPersonDisplayName('');
    setIsFormOpen(true);
  };

  /** Loads the car first: the grid row has no park place groups, and saving would clear them. */
  const openEdit = async (row: CarGridRow) => {
    setHasError(false);
    try {
      const full = await getCarById(row.Id);
      if (!full) throw new CarError('not-found');
      setEditingCar(full);
      setEditingPersonId(row.PersinId);
      setEditingPersonDisplayName(personDisplayName(row));
      setIsFormOpen(true);
    } catch {
      setHasError(true);
    }
  };

  const confirmDelete = async () => {
    if (!deletingCar) return;
    setIsDeleting(true);
    setDeleteError(null);
    try {
      await deleteCar(deletingCar.id);
      setDeletingCar(null);
      gridRef.current?.reload();
    } catch (err) {
      setDeleteError(t(`cars.errors.${err instanceof CarError ? err.code : 'unknown'}`));
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <Card>
      <div className="flex items-center justify-between mb-4">
        <h1>{t('cars.title')}</h1>
        <Button variant="solid" size="sm" icon={<HiOutlinePlus />} onClick={openAdd}>
          {t('cars.addButton')}
        </Button>
      </div>

      <GridView<CarGridRow>
        ref={gridRef}
        dataUrl={CAR_ENDPOINTS.gridView}
        rowKey={(row) => row.Id}
        emptyText={t('cars.empty')}
        columns={[
          {
            propertyName: 'Title',
            header: t('cars.fields.title'),
            sortable: true,
            filterOperator: 'like',
          },
          {
            propertyName: 'PlateString',
            header: t('cars.fields.plateString'),
            sortable: true,
            filterOperator: 'like',
            // A plate is stored in printed order ("12 ب 345 67"): kept left to right in RTL.
            render: (row) => (row.PlateString ? <bdi dir="ltr">{plateDisplayText(row.PlateString)}</bdi> : '—'),
          },
          {
            propertyName: 'FirstName',
            header: t('cars.fields.person'),
            render: (row) => personDisplayName(row),
          },
          {
            propertyName: 'CarType',
            header: t('cars.fields.carType'),
            render: (row) => t(`cars.carTypes.${row.CarType}`),
          },
          {
            propertyName: 'IsActive',
            header: t('cars.fields.isActive'),
            sortable: true,
            render: (row) => (row.IsActive ? t('persons.detail.yes') : t('persons.detail.no')),
          },
        ]}
        actions={(row) => (
          <>
            <Button variant="plain" size="xs" icon={<HiOutlinePencil />} aria-label={t('cars.editTitle')} title={t('cars.editTitle')}
              onClick={() => openEdit(row)} />
            <Button
              variant="plain"
              size="xs"
              icon={<HiOutlineTrash />}
              aria-label={t('common.delete')}
              title={t('common.delete')}
              onClick={() => setDeletingCar(mapCarGridRow(row))}
            />
          </>
        )}
      />

      {hasError && (
        <Alert type="danger" className="mt-2">
          {t('cars.loadError')}
        </Alert>
      )}

      <CarFormDialog
        isOpen={isFormOpen}
        car={editingCar}
        personId={editingPersonId}
        personDisplayName={editingPersonDisplayName}
        onClose={() => setIsFormOpen(false)}
        onSaved={() => gridRef.current?.reload()}
      />

      {deleteError && (
        <Alert type="danger" className="mt-2">
          {deleteError}
        </Alert>
      )}

      <ConfirmDialog
        isOpen={!!deletingCar}
        message={t('cars.deleteConfirm', { title: deletingCar?.title })}
        isConfirming={isDeleting}
        onConfirm={confirmDelete}
        onClose={() => setDeletingCar(null)}
      />
    </Card>
  );
}
