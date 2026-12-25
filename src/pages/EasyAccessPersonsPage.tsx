import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { HiOutlineBan, HiOutlinePencil, HiOutlinePlus, HiOutlineRefresh, HiOutlineTrash, HiOutlineUpload } from 'react-icons/hi';
import {
  deleteEasyAccessPerson,
  deleteEasyAccessPersonsFromDevices,
  getEasyAccessPersonById,
  syncEasyAccessPersons,
} from '../api/guardianControllerEasyAccessService';
import { GUARDIAN_CONTROLLER_EASY_ACCESS_PERSON_ENDPOINTS } from '../api/config';
import { EasyAccessPersonError, type EasyAccessPersonFullInfo, type EasyAccessPersonGridRow } from '../types/guardianControllerEasyAccess';
import { Alert, Button, Card, Dialog } from '../components/ui';
import { EasyAccessPersonFormDialog } from '../components/EasyAccessPersonFormDialog';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { GridView, type GridViewHandle } from '../components/GridView';

export function EasyAccessPersonsPage() {
  const { t } = useTranslation();
  const gridRef = useRef<GridViewHandle>(null);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editing, setEditing] = useState<EasyAccessPersonFullInfo | null>(null);
  const [deleting, setDeleting] = useState<{ id: string } | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [hasError, setHasError] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const [syncing, setSyncing] = useState<{ id: string } | null>(null);
  const [isSyncRunning, setIsSyncRunning] = useState(false);
  const [isRemoveRunning, setIsRemoveRunning] = useState(false);
  const [syncResult, setSyncResult] = useState<string | null>(null);
  const [syncError, setSyncError] = useState<string | null>(null);

  const openAdd = () => {
    setEditing(null);
    setIsFormOpen(true);
  };

  const openEdit = async (row: EasyAccessPersonGridRow) => {
    setHasError(false);
    try {
      const full = await getEasyAccessPersonById(row.Id);
      if (full) {
        setEditing(full);
        setIsFormOpen(true);
      }
    } catch {
      setHasError(true);
    }
  };

  const openSync = (row: EasyAccessPersonGridRow) => {
    setSyncing({ id: row.Id });
    setSyncResult(null);
    setSyncError(null);
  };

  const confirmSync = async () => {
    if (!syncing) return;
    setIsSyncRunning(true);
    setSyncError(null);
    try {
      await syncEasyAccessPersons([syncing.id]);
      setSyncResult(t('easyAccessPersons.syncDialog.synced'));
    } catch (err) {
      setSyncError(t(`easyAccessPersons.errors.${err instanceof EasyAccessPersonError ? err.code : 'unknown'}`));
    } finally {
      setIsSyncRunning(false);
    }
  };

  const confirmDeleteFromDevices = async () => {
    if (!syncing) return;
    setIsRemoveRunning(true);
    setSyncError(null);
    try {
      await deleteEasyAccessPersonsFromDevices([syncing.id]);
      setSyncResult(t('easyAccessPersons.syncDialog.removed'));
    } catch (err) {
      setSyncError(t(`easyAccessPersons.errors.${err instanceof EasyAccessPersonError ? err.code : 'unknown'}`));
    } finally {
      setIsRemoveRunning(false);
    }
  };

  const confirmDelete = async () => {
    if (!deleting) return;
    setIsDeleting(true);
    setDeleteError(null);
    try {
      await deleteEasyAccessPerson(deleting.id);
      setDeleting(null);
      gridRef.current?.reload();
    } catch (err) {
      setDeleteError(t(`easyAccessPersons.errors.${err instanceof EasyAccessPersonError ? err.code : 'unknown'}`));
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <Card>
      <div className="flex items-center justify-between mb-4">
        <h1>{t('easyAccessPersons.title')}</h1>
        <Button variant="solid" size="sm" icon={<HiOutlinePlus />} onClick={openAdd}>
          {t('easyAccessPersons.addButton')}
        </Button>
      </div>

      <GridView<EasyAccessPersonGridRow>
        ref={gridRef}
        dataUrl={GUARDIAN_CONTROLLER_EASY_ACCESS_PERSON_ENDPOINTS.gridView}
        rowKey={(row) => row.Id}
        emptyText={t('easyAccessPersons.empty')}
        columns={[
          { propertyName: 'FirstName', header: t('easyAccessPersons.fields.person'), render: (row) => `${row.FirstName} ${row.LastName}` },
          { propertyName: 'AccessLevelTitle', header: t('easyAccessPersons.fields.accessLevel'), sortable: true },
          { propertyName: 'CalendarTitle', header: t('easyAccessPersons.fields.calendar'), render: (row) => row.CalendarTitle ?? t('easyAccessPersons.allHours') },
          { propertyName: 'StartDateTime', dataType: 'dateTime', header: t('easyAccessPersons.fields.startDateTime'), sortable: true },
          { propertyName: 'EndDateTime', dataType: 'dateTime', header: t('easyAccessPersons.fields.endDateTime'), sortable: true },
          { propertyName: 'AttendanceCount', header: t('easyAccessPersons.fields.attendanceCount'), render: (row) => row.AttendanceCount ?? '—' },
        ]}
        actions={(row) => (
          <>
            <Button variant="plain" size="xs" icon={<HiOutlineUpload />} onClick={() => openSync(row)} />
            <Button variant="plain" size="xs" icon={<HiOutlinePencil />} onClick={() => openEdit(row)} />
            <Button variant="plain" size="xs" icon={<HiOutlineTrash />} onClick={() => setDeleting({ id: row.Id })} />
          </>
        )}
      />

      {hasError && (
        <Alert type="danger" className="mt-2">
          {t('easyAccessPersons.loadError')}
        </Alert>
      )}

      <EasyAccessPersonFormDialog isOpen={isFormOpen} easyAccess={editing} onClose={() => setIsFormOpen(false)} onSaved={() => gridRef.current?.reload()} />

      <ConfirmDialog
        isOpen={!!deleting}
        message={t('easyAccessPersons.deleteConfirm')}
        error={deleteError}
        isConfirming={isDeleting}
        onConfirm={confirmDelete}
        onClose={() => setDeleting(null)}
      />

      <Dialog isOpen={!!syncing} onClose={() => setSyncing(null)} onRequestClose={() => setSyncing(null)} width={420}>
        <h4 className="mb-4">{t('easyAccessPersons.syncDialog.title')}</h4>
        {syncError && (
          <Alert type="danger" className="mb-3">
            {syncError}
          </Alert>
        )}
        {syncResult && (
          <Alert type="success" className="mb-3">
            {syncResult}
          </Alert>
        )}
        <div className="flex gap-2">
          <Button variant="solid" icon={<HiOutlineRefresh />} loading={isSyncRunning} disabled={isRemoveRunning} onClick={confirmSync}>
            {t('easyAccessPersons.syncDialog.sync')}
          </Button>
          <Button variant="default" icon={<HiOutlineBan />} loading={isRemoveRunning} disabled={isSyncRunning} onClick={confirmDeleteFromDevices}>
            {t('easyAccessPersons.syncDialog.removeFromDevices')}
          </Button>
        </div>
      </Dialog>
    </Card>
  );
}
