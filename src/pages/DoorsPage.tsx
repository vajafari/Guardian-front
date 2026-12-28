import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { HiOutlineLightningBolt, HiOutlinePencil, HiOutlinePlus, HiOutlineTrash } from 'react-icons/hi';
import { deleteBuildingDoor } from '../api/buildingDoorService';
import { BUILDING_DOOR_ENDPOINTS } from '../api/config';
import { BuildingDoorFormDialog } from '../components/BuildingDoorFormDialog';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { GridView, type GridViewHandle } from '../components/GridView';
import { GuardianControllerDoorCommandsDialog } from '../components/GuardianControllerDoorCommandsDialog';
import { Alert, Button, Card } from '../components/ui';
import { useMenuAccess } from '../context/useMenuAccess';
import { menuCodesForPath } from '../data/menuAccess';
import { useBuildingDoorForm } from '../hooks/useBuildingDoorForm';
import { BuildingDoorError, DOOR_IO_TYPE_OPTIONS, DOOR_USAGE_OPTIONS } from '../types/buildingDoor';

/** Row of GET BuildingDoor/GridViewData: PascalCase, "" for an empty value. */
interface DoorGridRow {
  Id: string;
  DoorNumber: number;
  Title: string;
  DeviceTitle: string;
  IoType: number;
  DoorUsage: number;
  ElevatorTitle: string;
  ParkingTitle: string;
  ReaderDeviceTitle: string;
  ReaderCameraTitle: string;
  /** The place of the reader. */
  BuildingTitle: string;
  BuildingFloorTitle: string;
  OpenDoorDelay: number;
  IsActive: boolean;
}

/** Every door of every board: the place to look a door up, define it with its reader and send it a command. */
export function DoorsPage() {
  const { t } = useTranslation();
  const { canEdit } = useMenuAccess();
  const gridRef = useRef<GridViewHandle>(null);
  const doorForm = useBuildingDoorForm();
  const [commandDoor, setCommandDoor] = useState<{ id: string; title: string } | null>(null);
  const [deleting, setDeleting] = useState<{ id: string; title: string } | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  // The commands go through the devices menu, the doors also through the ports menu.
  const canCommand = canEdit(menuCodesForPath('/devices'));

  const confirmDelete = async () => {
    if (!deleting) return;
    setIsDeleting(true);
    setDeleteError(null);
    try {
      await deleteBuildingDoor(deleting.id);
      setDeleting(null);
      gridRef.current?.reload();
    } catch (err) {
      setDeleteError(t(`buildingDoors.errors.${err instanceof BuildingDoorError ? err.code : 'unknown'}`));
    } finally {
      setIsDeleting(false);
    }
  };

  const yesNo = (value: boolean) => t(value ? 'common.yes' : 'common.no');

  return (
    <Card>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <h1>{t('buildingDoors.title')}</h1>
        <Button variant="solid" size="sm" icon={<HiOutlinePlus />} onClick={doorForm.openAdd}>
          {t('buildingDoors.addButton')}
        </Button>
      </div>

      {doorForm.error && <Alert type="danger" className="mb-3">{t(`buildingDoors.errors.${doorForm.error}`)}</Alert>}

      <GridView<DoorGridRow>
        ref={gridRef}
        dataUrl={BUILDING_DOOR_ENDPOINTS.gridView}
        profileKey="buildingDoors"
        rowKey={(row) => row.Id}
        emptyText={t('buildingDoors.empty')}
        exports={[
          { format: 'excel', url: BUILDING_DOOR_ENDPOINTS.gridViewExcel, filename: 'door-list.xlsx', includeVisibleColumns: true },
          { format: 'csv', url: BUILDING_DOOR_ENDPOINTS.gridViewCsv, filename: 'door-list.csv', includeVisibleColumns: true },
        ]}
        columns={[
          { propertyName: 'DeviceTitle', header: t('buildingDoors.fields.board'), sortable: true, filterOperator: 'like' },
          { propertyName: 'DoorNumber', header: t('buildingDoors.fields.doorNumber'), sortable: true, filter: { type: 'number' } },
          { propertyName: 'Title', header: t('buildingDoors.fields.title'), sortable: true, filterOperator: 'like' },
          {
            propertyName: 'IoType', header: t('buildingDoors.fields.ioType'), sortable: true,
            filter: { type: 'multiSelect', options: DOOR_IO_TYPE_OPTIONS.map((value) => ({ value: String(value), label: t(`buildingDoors.ioTypes.${value}`) })) },
            render: (row) => t(`buildingDoors.ioTypes.${row.IoType}`),
          },
          {
            propertyName: 'DoorUsage', header: t('buildingDoors.fields.usage'), sortable: true,
            filter: { type: 'multiSelect', options: DOOR_USAGE_OPTIONS.map((value) => ({ value: String(value), label: t(`buildingDoors.usages.${value}`) })) },
            render: (row) => t(`buildingDoors.usages.${row.DoorUsage}`),
          },
          { propertyName: 'ElevatorTitle', header: t('buildingDoors.fields.elevator'), sortable: true, filterOperator: 'like' },
          { propertyName: 'ParkingTitle', header: t('buildingDoors.fields.parking'), sortable: true, filterOperator: 'like' },
          { propertyName: 'ReaderDeviceTitle', header: t('buildingDoors.fields.readerDevice'), sortable: true, filterOperator: 'like' },
          { propertyName: 'ReaderCameraTitle', header: t('buildingDoors.fields.readerCamera'), sortable: true, filterOperator: 'like' },
          { propertyName: 'BuildingTitle', header: t('installPlace.building'), sortable: true, filterOperator: 'like' },
          { propertyName: 'BuildingFloorTitle', header: t('installPlace.floor'), sortable: true, filterOperator: 'like' },
          { propertyName: 'OpenDoorDelay', header: t('buildingDoors.fields.openDoorDelay'), sortable: true, filter: { type: 'number' } },
          {
            propertyName: 'IsActive', header: t('buildingDoors.fields.isActive'), sortable: true,
            filter: { type: 'select', options: [{ value: '1', label: t('common.yes') }, { value: '0', label: t('common.no') }] },
            render: (row) => yesNo(row.IsActive),
          },
        ]}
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

      <BuildingDoorFormDialog {...doorForm.dialog} onSaved={() => gridRef.current?.reload()} />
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
