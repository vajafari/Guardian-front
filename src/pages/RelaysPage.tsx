import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { HiOutlinePencil, HiOutlinePlus, HiOutlineTrash } from 'react-icons/hi';
import { deleteRelay, getRelayById } from '../api/guardianControllerPortService';
import { GUARDIAN_CONTROLLER_RELAY_ENDPOINTS } from '../api/config';
import { RelayError, type Relay, type RelayGridRow } from '../types/guardianControllerPort';
import { Alert, Button, Card } from '../components/ui';
import { RelayFormDialog } from '../components/RelayFormDialog';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { GridView, type GridViewHandle } from '../components/GridView';

export function RelaysPage() {
  const { t } = useTranslation();
  const gridRef = useRef<GridViewHandle>(null);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editing, setEditing] = useState<Relay | null>(null);
  const [deleting, setDeleting] = useState<{ id: string; title: string } | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [hasError, setHasError] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const openAdd = () => {
    setEditing(null);
    setIsFormOpen(true);
  };

  const openEdit = async (row: RelayGridRow) => {
    setHasError(false);
    try {
      const full = await getRelayById(row.Id);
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
      await deleteRelay(deleting.id);
      setDeleting(null);
      gridRef.current?.reload();
    } catch (err) {
      setDeleteError(t(`relays.errors.${err instanceof RelayError ? err.code : 'unknown'}`));
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <Card>
      <div className="flex items-center justify-between mb-4">
        <h1>{t('relays.title')}</h1>
        <Button variant="solid" size="sm" icon={<HiOutlinePlus />} onClick={openAdd}>
          {t('relays.addButton')}
        </Button>
      </div>

      <GridView<RelayGridRow>
        ref={gridRef}
        dataUrl={GUARDIAN_CONTROLLER_RELAY_ENDPOINTS.gridView}
        rowKey={(row) => row.Id}
        emptyText={t('relays.empty')}
        columns={[
          { propertyName: 'DeviceTitle', header: t('relays.fields.board'), sortable: true, filterOperator: 'like' },
          { propertyName: 'RelayNumber', header: t('relays.fields.relayNumber'), sortable: true },
          { propertyName: 'Title', header: t('relays.fields.title'), sortable: true, filterOperator: 'like' },
          { propertyName: 'RelayType', header: t('relays.fields.relayType'), render: (row) => t(`relays.relayTypes.${row.RelayType}`) },
          { propertyName: 'ActivationDuration', header: t('relays.fields.activationDuration'), sortable: true, render: (row) => row.ActivationDuration || t('relays.sameAsDoor') },
          { propertyName: 'DoorTitle', header: t('relays.fields.door'), render: (row) => row.DoorTitle || '—' },
          { propertyName: 'IsActive', header: t('relays.fields.isActive'), render: (row) => (row.IsActive ? t('common.yes') : t('common.no')) },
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
          {t('relays.loadError')}
        </Alert>
      )}

      <RelayFormDialog isOpen={isFormOpen} relay={editing} onClose={() => setIsFormOpen(false)} onSaved={() => gridRef.current?.reload()} />

      <ConfirmDialog
        isOpen={!!deleting}
        message={t('relays.deleteConfirm', { title: deleting?.title })}
        error={deleteError}
        isConfirming={isDeleting}
        onConfirm={confirmDelete}
        onClose={() => setDeleting(null)}
      />
    </Card>
  );
}
