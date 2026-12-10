import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { HiOutlinePlus } from 'react-icons/hi';
import { deleteBuilding, searchBuildings } from '../api/buildingService';
import { BuildingError, type Building } from '../types/building';
import { Alert, Button, Card, Spinner } from '../components/ui';
import { BuildingFormDialog } from '../components/BuildingFormDialog';
import { BuildingTree } from '../components/BuildingTree';
import { ConfirmDialog } from '../components/ConfirmDialog';

export function BuildingsPage() {
  const { t } = useTranslation();
  const [buildings, setBuildings] = useState<Building[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [hasError, setHasError] = useState(false);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingBuilding, setEditingBuilding] = useState<Building | null>(null);
  const [deletingBuilding, setDeletingBuilding] = useState<Building | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const load = async () => {
    setIsLoading(true);
    setHasError(false);
    try {
      const result = await searchBuildings();
      setBuildings(result);
    } catch {
      setHasError(true);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const openAdd = () => {
    setEditingBuilding(null);
    setIsFormOpen(true);
  };

  const openEdit = (building: Building) => {
    setEditingBuilding(building);
    setIsFormOpen(true);
  };

  const openDelete = (building: Building) => {
    setDeleteError(null);
    setDeletingBuilding(building);
  };

  const closeDelete = () => {
    setDeletingBuilding(null);
    setDeleteError(null);
  };

  const confirmDelete = async () => {
    if (!deletingBuilding) return;
    setIsDeleting(true);
    setDeleteError(null);
    try {
      await deleteBuilding(deletingBuilding.id);
      setDeletingBuilding(null);
      load();
    } catch (err) {
      setDeleteError(t(`buildings.errors.${err instanceof BuildingError ? err.code : 'unknown'}`));
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <Card>
      <div className="flex items-center justify-between mb-4">
        <h1>{t('buildings.title')}</h1>
        <Button variant="solid" size="sm" icon={<HiOutlinePlus />} onClick={openAdd}>
          {t('buildings.addButton')}
        </Button>
      </div>

      {isLoading ? (
        <div className="flex justify-center py-10">
          <Spinner size={28} />
        </div>
      ) : hasError ? (
        <Alert type="danger" className="mb-2">
          <div className="flex items-center justify-between gap-4">
            <span>{t('buildings.loadError')}</span>
            <Button size="sm" onClick={load}>
              {t('buildings.retry')}
            </Button>
          </div>
        </Alert>
      ) : buildings.length === 0 ? (
        <p className="text-gray-500 dark:text-gray-400 py-6 text-center">{t('buildings.empty')}</p>
      ) : (
        <BuildingTree buildings={buildings} onEdit={openEdit} onDelete={openDelete} />
      )}

      <BuildingFormDialog
        isOpen={isFormOpen}
        building={editingBuilding}
        onClose={() => setIsFormOpen(false)}
        onSaved={load}
      />

      <ConfirmDialog
        isOpen={!!deletingBuilding}
        message={t('buildings.deleteConfirm', { title: deletingBuilding?.title })}
        error={deleteError}
        isConfirming={isDeleting}
        onConfirm={confirmDelete}
        onClose={closeDelete}
      />
    </Card>
  );
}
