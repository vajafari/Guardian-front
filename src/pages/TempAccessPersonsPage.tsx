import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { HiOutlineBan, HiOutlinePencil, HiOutlinePlus, HiOutlineRefresh, HiOutlineTrash, HiOutlineUpload } from 'react-icons/hi';
import { searchAllBuildingDoors } from '../api/buildingDoorService';
import {
  deleteTempAccessPerson,
  deleteTempAccessPersonsFromDevices,
  getTempAccessPersonById,
  syncTempAccessPersons,
} from '../api/guardianControllerTempAccessService';
import { GUARDIAN_CONTROLLER_TEMP_ACCESS_PERSON_ENDPOINTS } from '../api/config';
import { COUNTING_IO_TYPE_OPTIONS } from '../types/countingDoor';
import { TempAccessPersonError, type TempAccessPersonFullInfo, type TempAccessPersonGridRow } from '../types/guardianControllerTempAccess';
import { Alert, Button, Card, Dialog } from '../components/ui';
import { TempAccessPersonFormDialog } from '../components/TempAccessPersonFormDialog';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { GridView, type GridViewHandle } from '../components/GridView';
import { useFilterRecords } from '../hooks/useFilterRecords';
import { anyOfFilter, doorFilter } from '../utils/recordFilters';

export function TempAccessPersonsPage() {
  const { t } = useTranslation();
  const gridRef = useRef<GridViewHandle>(null);
  const doors = useFilterRecords(searchAllBuildingDoors);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editing, setEditing] = useState<TempAccessPersonFullInfo | null>(null);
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

  const openEdit = async (row: TempAccessPersonGridRow) => {
    setHasError(false);
    try {
      const full = await getTempAccessPersonById(row.Id);
      if (full) {
        setEditing(full);
        setIsFormOpen(true);
      }
    } catch {
      setHasError(true);
    }
  };

  const openSync = (row: TempAccessPersonGridRow) => {
    setSyncing({ id: row.Id });
    setSyncResult(null);
    setSyncError(null);
  };

  const confirmSync = async () => {
    if (!syncing) return;
    setIsSyncRunning(true);
    setSyncError(null);
    try {
      await syncTempAccessPersons([syncing.id]);
      setSyncResult(t('tempAccessPersons.syncDialog.synced'));
    } catch (err) {
      setSyncError(t(`tempAccessPersons.errors.${err instanceof TempAccessPersonError ? err.code : 'unknown'}`));
    } finally {
      setIsSyncRunning(false);
    }
  };

  const confirmDeleteFromDevices = async () => {
    if (!syncing) return;
    setIsRemoveRunning(true);
    setSyncError(null);
    try {
      await deleteTempAccessPersonsFromDevices([syncing.id]);
      setSyncResult(t('tempAccessPersons.syncDialog.removed'));
    } catch (err) {
      setSyncError(t(`tempAccessPersons.errors.${err instanceof TempAccessPersonError ? err.code : 'unknown'}`));
    } finally {
      setIsRemoveRunning(false);
    }
  };

  const confirmDelete = async () => {
    if (!deleting) return;
    setIsDeleting(true);
    setDeleteError(null);
    try {
      await deleteTempAccessPerson(deleting.id);
      setDeleting(null);
      gridRef.current?.reload();
    } catch (err) {
      setDeleteError(t(`tempAccessPersons.errors.${err instanceof TempAccessPersonError ? err.code : 'unknown'}`));
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <Card>
      <div className="flex items-center justify-between mb-4">
        <h1>{t('tempAccessPersons.title')}</h1>
        <Button variant="solid" size="sm" icon={<HiOutlinePlus />} onClick={openAdd}>
          {t('tempAccessPersons.addButton')}
        </Button>
      </div>

      <GridView<TempAccessPersonGridRow>
        ref={gridRef}
        dataUrl={GUARDIAN_CONTROLLER_TEMP_ACCESS_PERSON_ENDPOINTS.gridView}
        rowKey={(row) => row.Id}
        emptyText={t('tempAccessPersons.empty')}
        columns={[
          { propertyName: 'FirstName', header: t('tempAccessPersons.fields.person'), render: (row) => `${row.FirstName} ${row.LastName}` },
          { propertyName: 'AccessLevelTitle', header: t('tempAccessPersons.fields.accessLevel'), sortable: true },
          { propertyName: 'CalendarTitle', header: t('tempAccessPersons.fields.calendar'), render: (row) => row.CalendarTitle || t('tempAccessPersons.allHours') },
          { propertyName: 'StartDateTime', dataType: 'dateTime', header: t('tempAccessPersons.fields.startDateTime'), sortable: true },
          { propertyName: 'EndDateTime', dataType: 'dateTime', header: t('tempAccessPersons.fields.endDateTime'), sortable: true },
          { propertyName: 'AttendanceCount', header: t('tempAccessPersons.fields.attendanceCount'), render: (row) => row.AttendanceCount || '—' },
          {
            propertyName: 'CountingIoType', header: t('countingDoors.ioType'),
            filter: { type: 'multiSelect', options: COUNTING_IO_TYPE_OPTIONS.map((value) => ({ value: String(value), label: t(`countingDoors.ioTypes.${value}`) })) },
            render: (row) => (row.CountingIoType ? t(`countingDoors.ioTypes.${row.CountingIoType}`) : '—'),
          },
          {
            propertyName: 'CountingDoorTitles', header: t('countingDoors.doors'),
            filter: anyOfFilter(doorFilter(doors), 'CountingDoors'), render: (row) => row.CountingDoorTitles || '—',
          },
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
          {t('tempAccessPersons.loadError')}
        </Alert>
      )}

      <TempAccessPersonFormDialog isOpen={isFormOpen} tempAccess={editing} onClose={() => setIsFormOpen(false)} onSaved={() => gridRef.current?.reload()} />

      <ConfirmDialog
        isOpen={!!deleting}
        message={t('tempAccessPersons.deleteConfirm')}
        error={deleteError}
        isConfirming={isDeleting}
        onConfirm={confirmDelete}
        onClose={() => setDeleting(null)}
      />

      <Dialog isOpen={!!syncing} onClose={() => setSyncing(null)} onRequestClose={() => setSyncing(null)} width={420}>
        <h4 className="mb-4">{t('tempAccessPersons.syncDialog.title')}</h4>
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
            {t('tempAccessPersons.syncDialog.sync')}
          </Button>
          <Button variant="default" icon={<HiOutlineBan />} loading={isRemoveRunning} disabled={isSyncRunning} onClick={confirmDeleteFromDevices}>
            {t('tempAccessPersons.syncDialog.removeFromDevices')}
          </Button>
        </div>
      </Dialog>
    </Card>
  );
}
