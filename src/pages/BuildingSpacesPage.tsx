import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { HiOutlineCog, HiOutlineEye, HiOutlinePencil, HiOutlinePlus, HiOutlineTrash } from 'react-icons/hi';
import { searchBuildingsWithUnits } from '../api/buildingService';
import { deleteBuildingSpace, mapBuildingSpaceGridRow, type BuildingSpaceGridRow } from '../api/buildingSpaceService';
import { BUILDING_SPACE_ENDPOINTS } from '../api/config';
import type { BuildingSpaceFullInfo } from '../types/buildingSpace';
import { Alert, Button, Card } from '../components/ui';
import { BuildingSpaceFormDialog } from '../components/BuildingSpaceFormDialog';
import { BuildingSpaceViewDialog } from '../components/BuildingSpaceViewDialog';
import { SpaceRsvSettingsDialog } from '../components/SpaceRsvSettingsDialog';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { GridView, type GridViewHandle } from '../components/GridView';
import { useFilterRecords } from '../hooks/useFilterRecords';
import { useVisitorModule } from '../hooks/useVisitorModule';
import { buildingSpaceGridColumns } from '../utils/buildingSpaceGrid';

export function BuildingSpacesPage() {
  const { t } = useTranslation();
  const gridRef = useRef<GridViewHandle>(null);
  const hasVisitors = useVisitorModule();
  const buildings = useFilterRecords(searchBuildingsWithUnits);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingSpace, setEditingSpace] = useState<BuildingSpaceFullInfo | null>(null);
  const [viewingSpace, setViewingSpace] = useState<BuildingSpaceFullInfo | null>(null);
  const [deletingSpace, setDeletingSpace] = useState<BuildingSpaceFullInfo | null>(null);
  const [settingsSpace, setSettingsSpace] = useState<BuildingSpaceFullInfo | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [hasError, setHasError] = useState(false);

  const openAdd = () => {
    setEditingSpace(null);
    setIsFormOpen(true);
  };

  const openEdit = (row: BuildingSpaceGridRow) => {
    setEditingSpace(mapBuildingSpaceGridRow(row));
    setIsFormOpen(true);
  };

  const confirmDelete = async () => {
    if (!deletingSpace) return;
    setIsDeleting(true);
    try {
      await deleteBuildingSpace(deletingSpace.id);
      setDeletingSpace(null);
      gridRef.current?.reload();
    } catch {
      setHasError(true);
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <Card>
      <div className="flex items-center justify-between mb-4">
        <h1>{t('buildingSpaces.title')}</h1>
        <Button variant="solid" size="sm" icon={<HiOutlinePlus />} onClick={openAdd}>
          {t('buildingSpaces.addButton')}
        </Button>
      </div>

      <GridView<BuildingSpaceGridRow>
        ref={gridRef}
        dataUrl={BUILDING_SPACE_ENDPOINTS.gridView}
        rowKey={(row) => row.Id}
        emptyText={t('buildingSpaces.empty')}
        columns={buildingSpaceGridColumns(t, buildings, hasVisitors)}
        actions={(row) => (
          <>
            {(row.IsReservable || row.IsMembershipEnabled) && (
              <Button variant="plain" size="xs" icon={<HiOutlineCog />} onClick={() => setSettingsSpace(mapBuildingSpaceGridRow(row))} />
            )}
            <Button variant="plain" size="xs" icon={<HiOutlineEye />} aria-label={t('buildingSpaces.viewTitle')}
              title={t('buildingSpaces.viewTitle')} onClick={() => setViewingSpace(mapBuildingSpaceGridRow(row))} />
            <Button variant="plain" size="xs" icon={<HiOutlinePencil />} aria-label={t('buildingSpaces.editTitle')}
              title={t('buildingSpaces.editTitle')} onClick={() => openEdit(row)} />
            <Button
              variant="plain"
              size="xs"
              icon={<HiOutlineTrash />}
              aria-label={t('common.delete')}
              title={t('common.delete')}
              onClick={() => setDeletingSpace(mapBuildingSpaceGridRow(row))}
            />
          </>
        )}
      />

      {hasError && (
        <Alert type="danger" className="mt-2">
          {t('buildingSpaces.loadError')}
        </Alert>
      )}

      <BuildingSpaceFormDialog
        isOpen={isFormOpen}
        space={editingSpace}
        onClose={() => setIsFormOpen(false)}
        onSaved={() => gridRef.current?.reload()}
      />

      <BuildingSpaceViewDialog space={viewingSpace} onClose={() => setViewingSpace(null)} />

      <SpaceRsvSettingsDialog space={settingsSpace} onClose={() => setSettingsSpace(null)} />

      <ConfirmDialog
        isOpen={!!deletingSpace}
        message={t('buildingSpaces.deleteConfirm', { title: deletingSpace?.title })}
        isConfirming={isDeleting}
        onConfirm={confirmDelete}
        onClose={() => setDeletingSpace(null)}
      />
    </Card>
  );
}
