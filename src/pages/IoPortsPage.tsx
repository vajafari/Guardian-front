import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { HiOutlinePencil, HiOutlinePlus, HiOutlineTrash } from 'react-icons/hi';
import { deleteIoPort, getIoPortById } from '../api/guardianControllerPortService';
import { GUARDIAN_CONTROLLER_IO_PORT_ENDPOINTS } from '../api/config';
import { IoPortError, type IoPort, type IoPortGridRow } from '../types/guardianControllerPort';
import { Alert, Button, Card } from '../components/ui';
import { IoPortFormDialog } from '../components/IoPortFormDialog';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { GridView, type GridViewHandle } from '../components/GridView';

export function IoPortsPage() {
  const { t } = useTranslation();
  const gridRef = useRef<GridViewHandle>(null);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editing, setEditing] = useState<IoPort | null>(null);
  const [deleting, setDeleting] = useState<{ id: string; title: string } | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [hasError, setHasError] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const openAdd = () => {
    setEditing(null);
    setIsFormOpen(true);
  };

  const openEdit = async (row: IoPortGridRow) => {
    setHasError(false);
    try {
      const full = await getIoPortById(row.Id);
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
      await deleteIoPort(deleting.id);
      setDeleting(null);
      gridRef.current?.reload();
    } catch (err) {
      setDeleteError(t(`ioPorts.errors.${err instanceof IoPortError ? err.code : 'unknown'}`));
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <Card>
      <div className="flex items-center justify-between mb-4">
        <h1>{t('ioPorts.title')}</h1>
        <Button variant="solid" size="sm" icon={<HiOutlinePlus />} onClick={openAdd}>
          {t('ioPorts.addButton')}
        </Button>
      </div>

      <GridView<IoPortGridRow>
        ref={gridRef}
        dataUrl={GUARDIAN_CONTROLLER_IO_PORT_ENDPOINTS.gridView}
        rowKey={(row) => row.Id}
        emptyText={t('ioPorts.empty')}
        columns={[
          { propertyName: 'DeviceTitle', header: t('ioPorts.fields.board'), sortable: true, filterOperator: 'like' },
          { propertyName: 'IoNumber', header: t('ioPorts.fields.ioNumber'), sortable: true },
          { propertyName: 'Title', header: t('ioPorts.fields.title'), sortable: true, filterOperator: 'like' },
          { propertyName: 'GpioType', header: t('ioPorts.fields.gpioType'), render: (row) => t(`ioPorts.gpioTypes.${row.GpioType}`) },
          { propertyName: 'IoDirection', header: t('ioPorts.fields.ioDirection'), render: (row) => t(`ioPorts.ioDirections.${row.IoDirection}`) },
          { propertyName: 'DoorTitle', header: t('ioPorts.fields.door'), render: (row) => row.DoorTitle || '—' },
          { propertyName: 'IsActive', header: t('ioPorts.fields.isActive'), render: (row) => (row.IsActive ? t('common.yes') : t('common.no')) },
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
          {t('ioPorts.loadError')}
        </Alert>
      )}

      <IoPortFormDialog isOpen={isFormOpen} ioPort={editing} onClose={() => setIsFormOpen(false)} onSaved={() => gridRef.current?.reload()} />

      <ConfirmDialog
        isOpen={!!deleting}
        message={t('ioPorts.deleteConfirm', { title: deleting?.title })}
        error={deleteError}
        isConfirming={isDeleting}
        onConfirm={confirmDelete}
        onClose={() => setDeleting(null)}
      />
    </Card>
  );
}
