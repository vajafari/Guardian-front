import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { HiOutlinePencil, HiOutlinePlus, HiOutlineTrash } from 'react-icons/hi';
import { deleteDevice, mapDeviceGridRow, type DeviceGridRow } from '../api/deviceService';
import { DEVICE_ENDPOINTS } from '../api/config';
import { DEVICE_PRODUCERS, DeviceError, deviceKindOf, type DeviceFullInfo } from '../types/device';
import { Alert, Button, Card } from '../components/ui';
import { BuildingDoorFormDialog } from '../components/BuildingDoorFormDialog';
import { DeviceFormDialog } from '../components/DeviceFormDialog';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { GridView, type GridViewHandle } from '../components/GridView';
import { useBuildingDoorForm } from '../hooks/useBuildingDoorForm';

/** The boards and the readers. A board is registered here; a reader belongs to a door and is edited in the form of that door. */
export function DevicesPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const gridRef = useRef<GridViewHandle>(null);
  const doorForm = useBuildingDoorForm();
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingBoard, setEditingBoard] = useState<DeviceFullInfo | null>(null);
  const [deletingBoard, setDeletingBoard] = useState<{ id: string; title: string } | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const openBoardForm = (board: DeviceFullInfo | null) => {
    setEditingBoard(board);
    setIsFormOpen(true);
  };

  const confirmDelete = async () => {
    if (!deletingBoard) return;
    setIsDeleting(true);
    setDeleteError(null);
    try {
      await deleteDevice(deletingBoard.id);
      setDeletingBoard(null);
      gridRef.current?.reload();
    } catch (err) {
      setDeleteError(t(`devices.errors.${err instanceof DeviceError ? err.code : 'unknown'}`));
    } finally {
      setIsDeleting(false);
    }
  };

  const rowActions = (row: DeviceGridRow) => {
    const isBoard = deviceKindOf(row.ProducerNumber) === 'board';
    const editLabel = t(isBoard ? 'devices.board.editTitle' : 'devices.reader.editTitle');
    // A device that reads for no door has no form to be edited in.
    if (!isBoard && !row.DoorId) return null;
    return (
      <>
        <Button variant="plain" size="xs" icon={<HiOutlinePencil />} title={editLabel} aria-label={editLabel}
          onClick={() => (isBoard ? openBoardForm(mapDeviceGridRow(row)) : doorForm.openEdit(row.DoorId, 'reader'))} />
        {isBoard && (
          <Button variant="plain" size="xs" icon={<HiOutlineTrash />} title={t('common.delete')} aria-label={t('common.delete')}
            onClick={() => {
              setDeleteError(null);
              setDeletingBoard({ id: row.Id, title: row.Title });
            }} />
        )}
      </>
    );
  };

  return (
    <Card>
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <h1>{t('devices.title')}</h1>
        <Button variant="solid" size="sm" icon={<HiOutlinePlus />} onClick={() => openBoardForm(null)}>
          {t('devices.addButton')}
        </Button>
      </div>
      <p className="mb-4 text-sm text-gray-500 dark:text-gray-400">{t('devices.readersHint')}</p>

      {doorForm.error && <Alert type="danger" className="mb-3">{t(`buildingDoors.errors.${doorForm.error}`)}</Alert>}

      <GridView<DeviceGridRow>
        ref={gridRef}
        dataUrl={DEVICE_ENDPOINTS.gridView}
        rowKey={(row) => row.Id}
        emptyText={t('devices.empty')}
        onRowClick={(row) => navigate(`/devices/${row.Id}`)}
        columns={[
          {
            propertyName: 'Title',
            header: t('devices.fields.title'),
            sortable: true,
            filterOperator: 'like',
          },
          {
            propertyName: 'DeviceNumber',
            header: t('devices.fields.deviceNumber'),
            sortable: true,
            filterOperator: 'equal',
          },
          {
            propertyName: 'ProducerNumber',
            header: t('devices.fields.producer'),
            sortable: true,
            filter: {
              type: 'multiSelect',
              options: DEVICE_PRODUCERS.map((producer) => ({ value: String(producer), label: t(`applicationInfo.producers.${producer}`) })),
            },
            render: (row) => t(`applicationInfo.producers.${row.ProducerNumber}`),
          },
          {
            propertyName: 'DeviceTypeTitle',
            header: t('devices.fields.deviceType'),
            sortable: true,
            filterOperator: 'like',
          },
          {
            propertyName: 'DoorTitle',
            header: t('devices.fields.door'),
            sortable: true,
            filterOperator: 'like',
            render: (row) => row.DoorTitle || '—',
          },
          {
            propertyName: 'BuildingTitle',
            header: t('installPlace.building'),
            sortable: true,
            filterOperator: 'like',
          },
          {
            propertyName: 'BuildingFloorTitle',
            header: t('installPlace.floor'),
            sortable: true,
            filterOperator: 'like',
            render: (row) => row.BuildingFloorTitle || '—',
          },
          {
            propertyName: 'ConnectionMode',
            header: t('devices.fields.connectionMode'),
            render: (row) => t(`devices.connectionModes.${row.ConnectionMode}`),
          },
          {
            propertyName: 'IsActive',
            header: t('devices.fields.isActive'),
            sortable: true,
            render: (row) => (row.IsActive ? t('persons.detail.yes') : t('persons.detail.no')),
          },
        ]}
        actions={rowActions}
      />

      <DeviceFormDialog
        isOpen={isFormOpen}
        kind="board"
        device={editingBoard}
        onClose={() => setIsFormOpen(false)}
        onSaved={() => gridRef.current?.reload()}
      />
      <BuildingDoorFormDialog {...doorForm.dialog} onSaved={() => gridRef.current?.reload()} />

      <ConfirmDialog
        isOpen={!!deletingBoard}
        message={t('devices.deleteConfirm', { title: deletingBoard?.title })}
        error={deleteError}
        isConfirming={isDeleting}
        onConfirm={confirmDelete}
        onClose={() => setDeletingBoard(null)}
      />
    </Card>
  );
}
