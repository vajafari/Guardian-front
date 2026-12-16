import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { HiOutlinePencil, HiOutlinePlus, HiOutlineTrash, HiOutlineUpload } from 'react-icons/hi';
import { deleteAccessLevel, getAccessLevelById, sendAccessLevelToDevice } from '../api/guardianControllerAccessLevelService';
import { GUARDIAN_CONTROLLER_ACCESS_LEVEL_ENDPOINTS } from '../api/config';
import { AccessLevelError, type AccessLevelFullInfo, type AccessLevelGridRow } from '../types/guardianControllerAccessLevel';
import { Alert, Button, Card, Dialog } from '../components/ui';
import { AccessLevelFormDialog } from '../components/AccessLevelFormDialog';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { GridView, type GridViewHandle } from '../components/GridView';
import { SearchableSelect } from '../components/SearchableSelect';

export function AccessLevelsPage() {
  const { t } = useTranslation();
  const gridRef = useRef<GridViewHandle>(null);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editing, setEditing] = useState<AccessLevelFullInfo | null>(null);
  const [deleting, setDeleting] = useState<{ id: string; title: string } | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [hasError, setHasError] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const [sending, setSending] = useState<AccessLevelFullInfo | null>(null);
  const [sendDeviceId, setSendDeviceId] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);

  const openAdd = () => {
    setEditing(null);
    setIsFormOpen(true);
  };

  const openEdit = async (row: AccessLevelGridRow) => {
    setHasError(false);
    try {
      const full = await getAccessLevelById(row.Id);
      if (full) {
        setEditing(full);
        setIsFormOpen(true);
      }
    } catch {
      setHasError(true);
    }
  };

  const openSend = async (row: AccessLevelGridRow) => {
    setHasError(false);
    try {
      const full = await getAccessLevelById(row.Id);
      if (full) {
        setSending(full);
        setSendDeviceId('');
        setSendError(null);
      }
    } catch {
      setHasError(true);
    }
  };

  const confirmSend = async () => {
    if (!sending || !sendDeviceId) return;
    setIsSending(true);
    setSendError(null);
    try {
      await sendAccessLevelToDevice(sendDeviceId, sending.id);
      setSending(null);
    } catch (err) {
      setSendError(t(`accessLevels.errors.${err instanceof AccessLevelError ? err.code : 'unknown'}`));
    } finally {
      setIsSending(false);
    }
  };

  const confirmDelete = async () => {
    if (!deleting) return;
    setIsDeleting(true);
    setDeleteError(null);
    try {
      await deleteAccessLevel(deleting.id);
      setDeleting(null);
      gridRef.current?.reload();
    } catch (err) {
      setDeleteError(t(`accessLevels.errors.${err instanceof AccessLevelError ? err.code : 'unknown'}`));
    } finally {
      setIsDeleting(false);
    }
  };

  const boardsForSending = sending
    ? Array.from(new Map(sending.accessLevelDoorsFullInfo.map((door) => [door.deviceId, door.deviceTitle])).entries())
    : [];

  return (
    <Card>
      <div className="flex items-center justify-between mb-4">
        <h1>{t('accessLevels.title')}</h1>
        <Button variant="solid" size="sm" icon={<HiOutlinePlus />} onClick={openAdd}>
          {t('accessLevels.addButton')}
        </Button>
      </div>

      <GridView<AccessLevelGridRow>
        ref={gridRef}
        dataUrl={GUARDIAN_CONTROLLER_ACCESS_LEVEL_ENDPOINTS.gridView}
        rowKey={(row) => row.Id}
        emptyText={t('accessLevels.empty')}
        columns={[
          { propertyName: 'AccessLevelNumber', header: t('accessLevels.fields.accessLevelNumber'), sortable: true },
          { propertyName: 'Title', header: t('accessLevels.fields.title'), sortable: true, filterOperator: 'like' },
          { propertyName: 'DoorsCount', header: t('accessLevels.fields.doorsCount') },
          { propertyName: 'IsActive', header: t('accessLevels.fields.isActive'), render: (row) => (row.IsActive ? t('common.yes') : t('common.no')) },
        ]}
        actions={(row) => (
          <>
            <Button variant="plain" size="xs" icon={<HiOutlineUpload />} onClick={() => openSend(row)} />
            <Button variant="plain" size="xs" icon={<HiOutlinePencil />} onClick={() => openEdit(row)} />
            <Button variant="plain" size="xs" icon={<HiOutlineTrash />} onClick={() => setDeleting({ id: row.Id, title: row.Title })} />
          </>
        )}
      />

      {hasError && (
        <Alert type="danger" className="mt-2">
          {t('accessLevels.loadError')}
        </Alert>
      )}

      <AccessLevelFormDialog isOpen={isFormOpen} accessLevel={editing} onClose={() => setIsFormOpen(false)} onSaved={() => gridRef.current?.reload()} />

      <ConfirmDialog
        isOpen={!!deleting}
        message={t('accessLevels.deleteConfirm', { title: deleting?.title })}
        error={deleteError}
        isConfirming={isDeleting}
        onConfirm={confirmDelete}
        onClose={() => setDeleting(null)}
      />

      <Dialog isOpen={!!sending} onClose={() => setSending(null)} onRequestClose={() => setSending(null)} width={420}>
        <h4 className="mb-4">{t('accessLevels.sendToDevice.title')}</h4>
        {sendError && (
          <Alert type="danger" className="mb-3">
            {sendError}
          </Alert>
        )}
        {boardsForSending.length === 0 ? (
          <p className="text-gray-500 dark:text-gray-400">{t('accessLevels.sendToDevice.noBoards')}</p>
        ) : (
          <>
            <SearchableSelect
              className="mb-4 w-full"
              value={sendDeviceId}
              onChange={(value) => setSendDeviceId(value)}
            >
              <option value="">—</option>
              {boardsForSending.map(([deviceId, deviceTitle]) => (
                <option key={deviceId} value={deviceId}>
                  {deviceTitle}
                </option>
              ))}
            </SearchableSelect>
            <Button variant="solid" block loading={isSending} disabled={!sendDeviceId} onClick={confirmSend}>
              {t('accessLevels.sendToDevice.confirm')}
            </Button>
          </>
        )}
      </Dialog>
    </Card>
  );
}
