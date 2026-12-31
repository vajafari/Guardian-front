import { useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { HiOutlinePencil, HiOutlinePlus, HiOutlineTrash } from 'react-icons/hi';
import { searchAllBuildingDoors } from '../api/buildingDoorService';
import { deleteCameraAction, mapCameraActionGridRow, type CameraActionGridRow } from '../api/cameraActionService';
import { CAMERA_ACTION_ENDPOINTS } from '../api/config';
import { CAMERA_ACTION_EVENTS } from '../data/deviceEvents';
import { useFilterRecords } from '../hooks/useFilterRecords';
import type { CameraFullInfo } from '../types/camera';
import { CAMERA_ACTION_TYPE_OPTIONS, CameraActionError, type CameraAction, type CameraActionErrorCode } from '../types/cameraAction';
import type { GridViewColumn } from '../types/gridView';
import { buildingOfFilter, doorFilter } from '../utils/recordFilters';
import { CameraActionFormDialog } from './CameraActionFormDialog';
import { ConfirmDialog } from './ConfirmDialog';
import { GridView, type GridViewHandle } from './GridView';
import { Button } from './ui';

/**
 * What one camera does when something happens at a door: the rules «this event of this door → take a photo or record a movie», with
 * add, edit and delete. Every change is saved at once. The user sees the rules of the doors that they may see.
 */
export function CameraActionsTab({ camera }: { camera: Pick<CameraFullInfo, 'id' | 'networkVideoRecorderId'> }) {
  const { t } = useTranslation();
  const gridRef = useRef<GridViewHandle>(null);
  const doors = useFilterRecords(searchAllBuildingDoors);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingAction, setEditingAction] = useState<CameraAction | null>(null);
  const [deletingAction, setDeletingAction] = useState<CameraAction | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<CameraActionErrorCode | null>(null);

  const openForm = (action: CameraAction | null) => {
    setEditingAction(action);
    setIsFormOpen(true);
  };

  const confirmDelete = async () => {
    if (!deletingAction) return;
    setIsDeleting(true);
    setDeleteError(null);
    try {
      await deleteCameraAction(deletingAction.id);
      setDeletingAction(null);
      gridRef.current?.reload();
    } catch (err) {
      setDeleteError(err instanceof CameraActionError ? err.code : 'unknown');
    } finally {
      setIsDeleting(false);
    }
  };

  const columns = useMemo<GridViewColumn<CameraActionGridRow>[]>(() => [
    { propertyName: 'Title', header: t('cameraActions.fields.title'), sortable: true, filterOperator: 'like', className: 'font-semibold' },
    { propertyName: 'DoorTitle', header: t('cameraActions.fields.door'), sortable: true, filter: doorFilter(doors) },
    {
      propertyName: 'EventType', header: t('cameraActions.fields.eventKind'), sortable: true,
      filter: { type: 'multiSelect', options: CAMERA_ACTION_EVENTS.map((value) => ({ value: String(value), label: t(`deviceEvents.${value}`) })) },
      render: (row) => t(`deviceEvents.${row.EventType}`),
    },
    {
      propertyName: 'CameraActionType', header: t('cameraActions.fields.actionType'), sortable: true,
      filter: { type: 'multiSelect', options: CAMERA_ACTION_TYPE_OPTIONS.map((value) => ({ value: String(value), label: t(`cameraActions.actionTypes.${value}`) })) },
      render: (row) => t(`cameraActions.actionTypes.${row.CameraActionType}`),
    },
    // The seconds of a movie; a photo has none ("").
    { propertyName: 'DurationBeforeInSecond', header: t('cameraActions.fields.before'), sortable: true, className: 'tabular-nums',
      render: (row) => (row.DurationBeforeInSecond === '' ? '—' : row.DurationBeforeInSecond) },
    { propertyName: 'DurationAfterInSecond', header: t('cameraActions.fields.after'), sortable: true, className: 'tabular-nums',
      render: (row) => (row.DurationAfterInSecond === '' ? '—' : row.DurationAfterInSecond) },
    { propertyName: 'BuildingTitle', header: t('cameraActions.fields.building'), sortable: true, filter: buildingOfFilter(doors) },
  ], [t, doors]);

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center justify-end gap-2">
        <p className="me-auto min-w-64 flex-1 text-sm text-gray-500 dark:text-gray-400">{t('cameraActions.intro')}</p>
        <Button type="button" variant="solid" size="sm" icon={<HiOutlinePlus />} onClick={() => openForm(null)}>
          {t('cameraActions.addButton')}
        </Button>
      </div>

      <GridView<CameraActionGridRow>
        ref={gridRef}
        dataUrl={CAMERA_ACTION_ENDPOINTS.gridView}
        profileKey="camera-actions"
        externalFilters={[{ propertyName: 'CameraId', operator: 'equal', value: camera.id }]}
        rowKey={(row) => row.Id}
        emptyText={t('cameraActions.empty')}
        defaultSort={[{ propertyName: 'Title', direction: 'asc' }]}
        columns={columns}
        actions={(row) => (
          <>
            <Button type="button" variant="plain" size="xs" icon={<HiOutlinePencil />}
              aria-label={t('cameraActions.editTitle')} title={t('cameraActions.editTitle')} onClick={() => openForm(mapCameraActionGridRow(row))} />
            <Button type="button" variant="plain" size="xs" icon={<HiOutlineTrash />}
              aria-label={t('common.delete')} title={t('common.delete')}
              onClick={() => {
                setDeleteError(null);
                setDeletingAction(mapCameraActionGridRow(row));
              }} />
          </>
        )}
      />

      <CameraActionFormDialog
        isOpen={isFormOpen}
        camera={camera}
        action={editingAction}
        onClose={() => setIsFormOpen(false)}
        onSaved={() => gridRef.current?.reload()}
      />

      <ConfirmDialog
        isOpen={!!deletingAction}
        message={t('cameraActions.deleteConfirm', { title: deletingAction?.title })}
        error={deleteError && t(`cameraActions.errors.${deleteError}`)}
        isConfirming={isDeleting}
        onConfirm={confirmDelete}
        onClose={() => setDeletingAction(null)}
      />
    </div>
  );
}
