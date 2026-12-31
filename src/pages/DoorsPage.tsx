import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { HiOutlineLightningBolt, HiOutlinePencil, HiOutlinePlus, HiOutlineTrash } from 'react-icons/hi';
import { deleteBuildingDoor, searchAllBuildingDoors, type BuildingDoorGridRow } from '../api/buildingDoorService';
import { BUILDING_DOOR_ENDPOINTS } from '../api/config';
import { BuildingDoorFormDialog } from '../components/BuildingDoorFormDialog';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { GridView, type GridViewHandle } from '../components/GridView';
import { GuardianControllerDoorCommandsDialog } from '../components/GuardianControllerDoorCommandsDialog';
import { Alert, Button, Card } from '../components/ui';
import { useMenuAccess } from '../context/useMenuAccess';
import { menuCodesForPath } from '../data/menuAccess';
import { useBuildingDoorForm } from '../hooks/useBuildingDoorForm';
import { useFilterRecords } from '../hooks/useFilterRecords';
import { BuildingDoorError } from '../types/buildingDoor';
import { doorGridColumns, toDoorGridCells } from '../utils/doorGrid';

/** Every door of every board: the place to look a door up, define it, choose its reader and send it a command. */
export function DoorsPage() {
  const { t } = useTranslation();
  const { canEdit } = useMenuAccess();
  const gridRef = useRef<GridViewHandle>(null);
  const [revision, setRevision] = useState(0);
  const doors = useFilterRecords(searchAllBuildingDoors, revision);
  const doorForm = useBuildingDoorForm();
  const [commandDoor, setCommandDoor] = useState<{ id: string; title: string } | null>(null);
  const [deleting, setDeleting] = useState<{ id: string; title: string } | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  // The commands go through the devices menu, the doors also through the ports menu.
  const canCommand = canEdit(menuCodesForPath('/devices'));

  const reload = () => {
    gridRef.current?.reload();
    setRevision((value) => value + 1);
  };

  const confirmDelete = async () => {
    if (!deleting) return;
    setIsDeleting(true);
    setDeleteError(null);
    try {
      await deleteBuildingDoor(deleting.id);
      setDeleting(null);
      reload();
    } catch (err) {
      setDeleteError(t(`buildingDoors.errors.${err instanceof BuildingDoorError ? err.code : 'unknown'}`));
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <Card>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <h1>{t('buildingDoors.title')}</h1>
        <Button variant="solid" size="sm" icon={<HiOutlinePlus />} onClick={doorForm.openAdd}>
          {t('buildingDoors.addButton')}
        </Button>
      </div>

      {doorForm.error && <Alert type="danger" className="mb-3">{t(`buildingDoors.errors.${doorForm.error}`)}</Alert>}

      <GridView<BuildingDoorGridRow>
        ref={gridRef}
        dataUrl={BUILDING_DOOR_ENDPOINTS.gridView}
        profileKey="buildingDoors"
        rowKey={(row) => row.Id}
        emptyText={t('buildingDoors.empty')}
        exports={[
          { format: 'excel', url: BUILDING_DOOR_ENDPOINTS.gridViewExcel, filename: 'door-list.xlsx', includeVisibleColumns: true },
          { format: 'csv', url: BUILDING_DOOR_ENDPOINTS.gridViewCsv, filename: 'door-list.csv', includeVisibleColumns: true },
        ]}
        columns={doorGridColumns(t, doors.map(toDoorGridCells))}
        actions={(row) => (
          <>
            {canCommand && (
              <Button variant="plain" size="xs" icon={<HiOutlineLightningBolt />} title={t('guardianBoard.doorCommands.title')}
                aria-label={t('guardianBoard.doorCommands.title')} onClick={() => setCommandDoor({ id: row.Id, title: row.Title })} />
            )}
            <Button variant="plain" size="xs" icon={<HiOutlinePencil />} title={t('buildingDoors.editTitle')} aria-label={t('buildingDoors.editTitle')}
              onClick={() => doorForm.openEdit(row.Id)} />
            <Button variant="plain" size="xs" icon={<HiOutlineTrash />} title={t('common.delete')} aria-label={t('common.delete')}
              onClick={() => {
                setDeleteError(null);
                setDeleting({ id: row.Id, title: row.Title });
              }} />
          </>
        )}
      />

      <BuildingDoorFormDialog {...doorForm.dialog} onSaved={reload} />
      <GuardianControllerDoorCommandsDialog door={commandDoor} onClose={() => setCommandDoor(null)} />
      <ConfirmDialog
        isOpen={!!deleting}
        message={t('buildingDoors.deleteConfirm', { title: deleting?.title })}
        error={deleteError}
        isConfirming={isDeleting}
        onConfirm={confirmDelete}
        onClose={() => setDeleting(null)}
      />
    </Card>
  );
}
