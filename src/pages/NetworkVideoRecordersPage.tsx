import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { HiOutlinePencil, HiOutlinePlus, HiOutlineTrash } from 'react-icons/hi';
import { NETWORK_VIDEO_RECORDER_ENDPOINTS } from '../api/config';
import {
  deleteNetworkVideoRecorder,
  mapNetworkVideoRecorderGridRow,
  type NetworkVideoRecorderGridRow,
} from '../api/networkVideoRecorderService';
import {
  NETWORK_VIDEO_RECORDER_VENDORS,
  NetworkVideoRecorderError,
  type NetworkVideoRecorder,
  type NetworkVideoRecorderErrorCode,
} from '../types/networkVideoRecorder';
import { CameraServiceSync } from '../components/CameraServiceSync';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { GridView, type GridViewHandle } from '../components/GridView';
import { NetworkVideoRecorderFormDialog } from '../components/NetworkVideoRecorderFormDialog';
import { Button, Card } from '../components/ui';

export function NetworkVideoRecordersPage() {
  const { t } = useTranslation();
  const gridRef = useRef<GridViewHandle>(null);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingRecorder, setEditingRecorder] = useState<NetworkVideoRecorder | null>(null);
  const [deletingRecorder, setDeletingRecorder] = useState<NetworkVideoRecorder | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<NetworkVideoRecorderErrorCode | null>(null);

  const openForm = (recorder: NetworkVideoRecorder | null) => {
    setEditingRecorder(recorder);
    setIsFormOpen(true);
  };

  const confirmDelete = async () => {
    if (!deletingRecorder) return;
    setIsDeleting(true);
    setDeleteError(null);
    try {
      await deleteNetworkVideoRecorder(deletingRecorder.id);
      setDeletingRecorder(null);
      gridRef.current?.reload();
    } catch (err) {
      setDeleteError(err instanceof NetworkVideoRecorderError ? err.code : 'unknown');
    } finally {
      setIsDeleting(false);
    }
  };

  const yesNoOptions = [{ value: '1', label: t('common.yes') }, { value: '0', label: t('common.no') }];

  return (
    <Card>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <h1 className="me-auto">{t('networkVideoRecorders.title')}</h1>
        <CameraServiceSync list="networkVideoRecorders" />
        <Button variant="solid" size="sm" icon={<HiOutlinePlus />} onClick={() => openForm(null)}>
          {t('networkVideoRecorders.addButton')}
        </Button>
      </div>

      <GridView<NetworkVideoRecorderGridRow>
        ref={gridRef}
        dataUrl={NETWORK_VIDEO_RECORDER_ENDPOINTS.gridView}
        rowKey={(row) => row.Id}
        emptyText={t('networkVideoRecorders.empty')}
        columns={[
          { propertyName: 'Title', header: t('networkVideoRecorders.fields.title'), sortable: true, filterOperator: 'like', className: 'font-semibold' },
          {
            propertyName: 'VendorType',
            header: t('networkVideoRecorders.fields.vendorType'),
            sortable: true,
            filter: {
              type: 'multiSelect',
              options: NETWORK_VIDEO_RECORDER_VENDORS.map((vendor) => ({ value: String(vendor), label: t(`networkVideoRecorders.vendors.${vendor}`) })),
            },
            render: (row) => t(`networkVideoRecorders.vendors.${row.VendorType}`),
          },
          { propertyName: 'IpAddress', header: t('networkVideoRecorders.fields.ipAddress'), sortable: true, filterOperator: 'like' },
          { propertyName: 'UserName', header: t('networkVideoRecorders.fields.userName'), sortable: true, filterOperator: 'like' },
          {
            propertyName: 'IsOnVifSupported',
            header: t('networkVideoRecorders.fields.isOnVifSupported'),
            sortable: true,
            filter: { type: 'select', options: yesNoOptions },
            render: (row) => (row.IsOnVifSupported ? t('common.yes') : t('common.no')),
          },
          {
            propertyName: 'IsActive',
            header: t('networkVideoRecorders.fields.isActive'),
            sortable: true,
            filter: { type: 'select', options: yesNoOptions },
            render: (row) => (row.IsActive ? t('common.yes') : t('common.no')),
          },
          {
            propertyName: 'Description',
            header: t('networkVideoRecorders.fields.description'),
            filterOperator: 'like',
            render: (row) => row.Description || '—',
          },
        ]}
        actions={(row) => (
          <>
            <Button variant="plain" size="xs" icon={<HiOutlinePencil />} aria-label={t('networkVideoRecorders.editTitle')}
              title={t('networkVideoRecorders.editTitle')} onClick={() => openForm(mapNetworkVideoRecorderGridRow(row))} />
            <Button variant="plain" size="xs" icon={<HiOutlineTrash />} aria-label={t('common.delete')} title={t('common.delete')}
              onClick={() => {
                setDeleteError(null);
                setDeletingRecorder(mapNetworkVideoRecorderGridRow(row));
              }} />
          </>
        )}
      />

      <NetworkVideoRecorderFormDialog
        isOpen={isFormOpen}
        recorder={editingRecorder}
        onClose={() => setIsFormOpen(false)}
        onSaved={() => gridRef.current?.reload()}
      />

      <ConfirmDialog
        isOpen={!!deletingRecorder}
        message={t('networkVideoRecorders.deleteConfirm', { title: deletingRecorder?.title })}
        error={deleteError && t(`networkVideoRecorders.errors.${deleteError}`)}
        isConfirming={isDeleting}
        onConfirm={confirmDelete}
        onClose={() => setDeletingRecorder(null)}
      />
    </Card>
  );
}
