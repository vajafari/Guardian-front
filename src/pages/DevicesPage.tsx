import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { HiOutlinePencil, HiOutlinePlus, HiOutlineTrash } from 'react-icons/hi';
import { deleteDevice, listAllDevices, mapDeviceGridRow, type DeviceGridRow } from '../api/deviceService';
import { DEVICE_ENDPOINTS } from '../api/config';
import { DeviceError, deviceKindOf, type DeviceFullInfo, type DeviceKind } from '../types/device';
import { Button, Card } from '../components/ui';
import { DeviceFormDialog } from '../components/DeviceFormDialog';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { GridView, type GridViewHandle } from '../components/GridView';
import { useFilterRecords } from '../hooks/useFilterRecords';
import { deviceGridColumns, toDeviceGridCells } from '../utils/deviceGrid';

/** The boards and the readers, each with its own form. Which reader a door has is chosen in the door form or in the board designer. */
export function DevicesPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const gridRef = useRef<GridViewHandle>(null);
  const [revision, setRevision] = useState(0);
  const devices = useFilterRecords(listAllDevices, revision);
  const [form, setForm] = useState<{ isOpen: boolean; kind: DeviceKind; device: DeviceFullInfo | null }>({ isOpen: false, kind: 'board', device: null });
  const [deleting, setDeleting] = useState<DeviceGridRow | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const reload = () => {
    gridRef.current?.reload();
    setRevision((value) => value + 1);
  };

  const openForm = (kind: DeviceKind, device: DeviceFullInfo | null) => setForm({ isOpen: true, kind, device });

  const confirmDelete = async () => {
    if (!deleting) return;
    setIsDeleting(true);
    setDeleteError(null);
    try {
      await deleteDevice(deleting.Id);
      setDeleting(null);
      reload();
    } catch (err) {
      const code = err instanceof DeviceError ? err.code : 'unknown';
      setDeleteError(code === 'in-use' && deleting.DoorTitle ? t('devices.readerOfDoor', { door: deleting.DoorTitle }) : t(`devices.errors.${code}`));
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <Card>
      <div className="mb-2 flex flex-wrap items-center gap-2">
        <h1 className="me-auto">{t('devices.title')}</h1>
        <Button variant="solid" size="sm" icon={<HiOutlinePlus />} onClick={() => openForm('board', null)}>{t('devices.board.addTitle')}</Button>
        <Button variant="solid" size="sm" icon={<HiOutlinePlus />} onClick={() => openForm('reader', null)}>{t('devices.reader.addTitle')}</Button>
      </div>
      <p className="mb-4 text-sm text-gray-500 dark:text-gray-400">{t('devices.readersHint')}</p>

      <GridView<DeviceGridRow>
        ref={gridRef}
        dataUrl={DEVICE_ENDPOINTS.gridView}
        rowKey={(row) => row.Id}
        emptyText={t('devices.empty')}
        onRowClick={(row) => navigate(`/devices/${row.Id}`)}
        columns={deviceGridColumns(t, devices.map(toDeviceGridCells))}
        actions={(row) => {
          const kind = deviceKindOf(row.ProducerNumber);
          const editLabel = t(`devices.${kind}.editTitle`);
          return (
            <>
              <Button variant="plain" size="xs" icon={<HiOutlinePencil />} title={editLabel} aria-label={editLabel}
                onClick={() => openForm(kind, mapDeviceGridRow(row))} />
              <Button variant="plain" size="xs" icon={<HiOutlineTrash />} title={t('common.delete')} aria-label={t('common.delete')}
                onClick={() => {
                  setDeleteError(null);
                  setDeleting(row);
                }} />
            </>
          );
        }}
      />

      <DeviceFormDialog
        isOpen={form.isOpen}
        kind={form.kind}
        device={form.device}
        onClose={() => setForm((current) => ({ ...current, isOpen: false }))}
        onSaved={reload}
      />

      <ConfirmDialog
        isOpen={!!deleting}
        message={t('devices.deleteConfirm', { title: deleting?.Title })}
        error={deleteError}
        isConfirming={isDeleting}
        onConfirm={confirmDelete}
        onClose={() => setDeleting(null)}
      />
    </Card>
  );
}
