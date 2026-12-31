import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { HiOutlinePencil, HiOutlinePlus, HiOutlineTrash } from 'react-icons/hi';
import { deleteCamera, listCameras, mapCameraGridRow, type CameraGridRow } from '../api/cameraService';
import { CAMERA_ENDPOINTS } from '../api/config';
import { CameraError, type CameraErrorCode, type CameraFullInfo } from '../types/camera';
import { Button, Card } from '../components/ui';
import { CameraFormDialog } from '../components/CameraFormDialog';
import { CameraServiceSync } from '../components/CameraServiceSync';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { GridView, type GridViewHandle } from '../components/GridView';
import { useFilterRecords } from '../hooks/useFilterRecords';
import { cameraGridColumns, toCameraCells } from '../utils/cameraGrid';

export function CamerasPage() {
  const { t } = useTranslation();
  const gridRef = useRef<GridViewHandle>(null);
  const [revision, setRevision] = useState(0);
  const cameras = useFilterRecords(listCameras, revision);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingCamera, setEditingCamera] = useState<CameraFullInfo | null>(null);
  const [deletingCamera, setDeletingCamera] = useState<CameraFullInfo | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<CameraErrorCode | null>(null);

  const reload = () => {
    gridRef.current?.reload();
    setRevision((value) => value + 1);
  };

  const openAdd = () => {
    setEditingCamera(null);
    setIsFormOpen(true);
  };

  const openEdit = (row: CameraGridRow) => {
    setEditingCamera(mapCameraGridRow(row));
    setIsFormOpen(true);
  };

  const confirmDelete = async () => {
    if (!deletingCamera) return;
    setIsDeleting(true);
    setDeleteError(null);
    try {
      await deleteCamera(deletingCamera.id);
      setDeletingCamera(null);
      reload();
    } catch (err) {
      setDeleteError(err instanceof CameraError ? err.code : 'unknown');
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <Card>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <h1 className="me-auto">{t('cameras.title')}</h1>
        <CameraServiceSync list="cameras" />
        <Button variant="solid" size="sm" icon={<HiOutlinePlus />} onClick={openAdd}>
          {t('cameras.addButton')}
        </Button>
      </div>

      <GridView<CameraGridRow>
        ref={gridRef}
        dataUrl={CAMERA_ENDPOINTS.gridView}
        rowKey={(row) => row.Id}
        emptyText={t('cameras.empty')}
        columns={cameraGridColumns(t, cameras.map(toCameraCells))}
        actions={(row) => (
          <>
            <Button variant="plain" size="xs" icon={<HiOutlinePencil />}
              aria-label={t('cameras.editTitle')} title={t('cameras.editTitle')} onClick={() => openEdit(row)} />
            <Button
              variant="plain"
              size="xs"
              icon={<HiOutlineTrash />}
              aria-label={t('common.delete')}
              title={t('common.delete')}
              onClick={() => {
                setDeleteError(null);
                setDeletingCamera(mapCameraGridRow(row));
              }}
            />
          </>
        )}
      />

      <CameraFormDialog
        isOpen={isFormOpen}
        camera={editingCamera}
        onClose={() => setIsFormOpen(false)}
        onSaved={reload}
      />

      <ConfirmDialog
        isOpen={!!deletingCamera}
        message={t('cameras.deleteConfirm', { title: deletingCamera?.title })}
        error={deleteError && t(`cameras.errors.${deleteError}`)}
        isConfirming={isDeleting}
        onConfirm={confirmDelete}
        onClose={() => setDeletingCamera(null)}
      />
    </Card>
  );
}
