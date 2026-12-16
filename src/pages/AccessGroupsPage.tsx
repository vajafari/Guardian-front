import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { HiOutlinePencil, HiOutlinePlus, HiOutlineTrash, HiOutlineUpload } from 'react-icons/hi';
import { deleteAccessGroup, getAccessGroupById, sendAccessGroupToDevice } from '../api/guardianControllerAccessGroupService';
import { GUARDIAN_CONTROLLER_ACCESS_GROUP_ENDPOINTS } from '../api/config';
import { listAllDevices } from '../api/deviceService';
import { listDeviceTypes } from '../api/deviceTypeService';
import { PRODUCER_GUARDIAN, type DeviceFullInfo } from '../types/device';
import { AccessGroupError, type AccessGroupFullInfo, type AccessGroupGridRow } from '../types/guardianControllerAccessGroup';
import { Alert, Button, Card, Dialog } from '../components/ui';
import { AccessGroupFormDialog } from '../components/AccessGroupFormDialog';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { GridView, type GridViewHandle } from '../components/GridView';
import { SearchableSelect } from '../components/SearchableSelect';

export function AccessGroupsPage() {
  const { t } = useTranslation();
  const gridRef = useRef<GridViewHandle>(null);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editing, setEditing] = useState<AccessGroupFullInfo | null>(null);
  const [deleting, setDeleting] = useState<{ id: string; title: string } | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [hasError, setHasError] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const [sending, setSending] = useState<{ id: string } | null>(null);
  const [boards, setBoards] = useState<DeviceFullInfo[]>([]);
  const [sendDeviceId, setSendDeviceId] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);

  const openAdd = () => {
    setEditing(null);
    setIsFormOpen(true);
  };

  const openEdit = async (row: AccessGroupGridRow) => {
    setHasError(false);
    try {
      const full = await getAccessGroupById(row.Id);
      if (full) {
        setEditing(full);
        setIsFormOpen(true);
      }
    } catch {
      setHasError(true);
    }
  };

  const openSend = async (row: AccessGroupGridRow) => {
    setHasError(false);
    setSendError(null);
    setSendDeviceId('');
    try {
      const [deviceTypes, devices] = await Promise.all([listDeviceTypes(), listAllDevices()]);
      const guardianDeviceTypeIds = new Set(deviceTypes.filter((type) => type.producerNumber === PRODUCER_GUARDIAN).map((type) => type.id));
      setBoards(devices.filter((device) => guardianDeviceTypeIds.has(device.deviceTypeId)));
      setSending({ id: row.Id });
    } catch {
      setHasError(true);
    }
  };

  const confirmSend = async () => {
    if (!sending || !sendDeviceId) return;
    setIsSending(true);
    setSendError(null);
    try {
      await sendAccessGroupToDevice(sendDeviceId, sending.id);
      setSending(null);
    } catch (err) {
      setSendError(t(`accessGroups.errors.${err instanceof AccessGroupError ? err.code : 'unknown'}`));
    } finally {
      setIsSending(false);
    }
  };

  const confirmDelete = async () => {
    if (!deleting) return;
    setIsDeleting(true);
    setDeleteError(null);
    try {
      await deleteAccessGroup(deleting.id);
      setDeleting(null);
      gridRef.current?.reload();
    } catch (err) {
      setDeleteError(t(`accessGroups.errors.${err instanceof AccessGroupError ? err.code : 'unknown'}`));
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <Card>
      <div className="flex items-center justify-between mb-4">
        <h1>{t('accessGroups.title')}</h1>
        <Button variant="solid" size="sm" icon={<HiOutlinePlus />} onClick={openAdd}>
          {t('accessGroups.addButton')}
        </Button>
      </div>

      <GridView<AccessGroupGridRow>
        ref={gridRef}
        dataUrl={GUARDIAN_CONTROLLER_ACCESS_GROUP_ENDPOINTS.gridView}
        rowKey={(row) => row.Id}
        emptyText={t('accessGroups.empty')}
        columns={[
          { propertyName: 'AccessGroupNumber', header: t('accessGroups.fields.accessGroupNumber'), sortable: true },
          { propertyName: 'Title', header: t('accessGroups.fields.title'), sortable: true, filterOperator: 'like' },
          { propertyName: 'AccessDataCount', header: t('accessGroups.fields.accessDataCount') },
          { propertyName: 'PersonCount', header: t('accessGroups.fields.personCount') },
          { propertyName: 'CarCount', header: t('accessGroups.fields.carCount') },
          { propertyName: 'IsActive', header: t('accessGroups.fields.isActive'), render: (row) => (row.IsActive ? t('common.yes') : t('common.no')) },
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
          {t('accessGroups.loadError')}
        </Alert>
      )}

      <AccessGroupFormDialog isOpen={isFormOpen} accessGroup={editing} onClose={() => setIsFormOpen(false)} onSaved={() => gridRef.current?.reload()} />

      <ConfirmDialog
        isOpen={!!deleting}
        message={t('accessGroups.deleteConfirm', { title: deleting?.title })}
        error={deleteError}
        isConfirming={isDeleting}
        onConfirm={confirmDelete}
        onClose={() => setDeleting(null)}
      />

      <Dialog isOpen={!!sending} onClose={() => setSending(null)} onRequestClose={() => setSending(null)} width={420}>
        <h4 className="mb-4">{t('accessGroups.sendToDevice.title')}</h4>
        {sendError && (
          <Alert type="danger" className="mb-3">
            {sendError}
          </Alert>
        )}
        {boards.length === 0 ? (
          <p className="text-gray-500 dark:text-gray-400">{t('accessGroups.sendToDevice.noBoards')}</p>
        ) : (
          <>
            <SearchableSelect
              className="mb-4 w-full"
              value={sendDeviceId}
              onChange={(value) => setSendDeviceId(value)}
            >
              <option value="">—</option>
              {boards.map((board) => (
                <option key={board.id} value={board.id}>
                  {board.title}
                </option>
              ))}
            </SearchableSelect>
            <Button variant="solid" block loading={isSending} disabled={!sendDeviceId} onClick={confirmSend}>
              {t('accessGroups.sendToDevice.confirm')}
            </Button>
          </>
        )}
      </Dialog>
    </Card>
  );
}
