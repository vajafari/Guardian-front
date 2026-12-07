import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { HiOutlinePencil, HiOutlinePlus, HiOutlineTrash } from 'react-icons/hi';
import { deleteWiegand, getWiegandById } from '../api/guardianControllerPortService';
import { GUARDIAN_CONTROLLER_WIEGAND_ENDPOINTS } from '../api/config';
import { WiegandError, type Wiegand, type WiegandGridRow } from '../types/guardianControllerPort';
import { Alert, Button, Card } from '../components/ui';
import { WiegandFormDialog } from '../components/WiegandFormDialog';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { GridView, type GridViewHandle } from '../components/GridView';

export function WiegandsPage() {
  const { t } = useTranslation();
  const gridRef = useRef<GridViewHandle>(null);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editing, setEditing] = useState<Wiegand | null>(null);
  const [deleting, setDeleting] = useState<{ id: string; title: string } | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [hasError, setHasError] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const openAdd = () => {
    setEditing(null);
    setIsFormOpen(true);
  };

  const openEdit = async (row: WiegandGridRow) => {
    setHasError(false);
    try {
      const full = await getWiegandById(row.Id);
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
      await deleteWiegand(deleting.id);
      setDeleting(null);
      gridRef.current?.reload();
    } catch (err) {
      setDeleteError(t(`wiegands.errors.${err instanceof WiegandError ? err.code : 'unknown'}`));
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <Card>
      <div className="flex items-center justify-between mb-4">
        <h1>{t('wiegands.title')}</h1>
        <Button variant="solid" size="sm" icon={<HiOutlinePlus />} onClick={openAdd}>
          {t('wiegands.addButton')}
        </Button>
      </div>

      <GridView<WiegandGridRow>
        ref={gridRef}
        dataUrl={GUARDIAN_CONTROLLER_WIEGAND_ENDPOINTS.gridView}
        rowKey={(row) => row.Id}
        emptyText={t('wiegands.empty')}
        columns={[
          { propertyName: 'DeviceTitle', header: t('wiegands.fields.board'), sortable: true, filterOperator: 'like' },
          { propertyName: 'WiegandNumber', header: t('wiegands.fields.wiegandNumber'), sortable: true },
          { propertyName: 'Title', header: t('wiegands.fields.title'), sortable: true, filterOperator: 'like' },
          { propertyName: 'WiegandDataType', header: t('wiegands.fields.wiegandDataType'), render: (row) => t(`wiegands.dataTypes.${row.WiegandDataType}`) },
          { propertyName: 'DoorTitle', header: t('wiegands.fields.door'), render: (row) => row.DoorTitle || '—' },
          { propertyName: 'IsActive', header: t('wiegands.fields.isActive'), render: (row) => (row.IsActive ? t('common.yes') : t('common.no')) },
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
          {t('wiegands.loadError')}
        </Alert>
      )}

      <WiegandFormDialog isOpen={isFormOpen} wiegand={editing} onClose={() => setIsFormOpen(false)} onSaved={() => gridRef.current?.reload()} />

      <ConfirmDialog
        isOpen={!!deleting}
        message={t('wiegands.deleteConfirm', { title: deleting?.title })}
        error={deleteError}
        isConfirming={isDeleting}
        onConfirm={confirmDelete}
        onClose={() => setDeleting(null)}
      />
    </Card>
  );
}
