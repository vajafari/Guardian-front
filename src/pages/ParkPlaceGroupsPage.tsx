import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { HiOutlinePencil, HiOutlinePlus, HiOutlineTrash } from 'react-icons/hi';
import {
  deleteParkPlaceGroup,
  getParkPlaceGroupById,
  mapParkPlaceGroupGridRow,
  type ParkPlaceGroupGridRow,
} from '../api/parkPlaceGroupService';
import { listParkings } from '../api/parkingService';
import { PARK_PLACE_GROUP_ENDPOINTS } from '../api/config';
import { ParkPlaceGroupError, type ParkPlaceGroup, type ParkPlaceGroupErrorCode } from '../types/parkPlaceGroup';
import type { Parking } from '../types/parking';
import { Alert, Button, Card } from '../components/ui';
import { ParkPlaceGroupFormDialog } from '../components/ParkPlaceGroupFormDialog';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { GridView, type GridViewHandle } from '../components/GridView';

export function ParkPlaceGroupsPage() {
  const { t } = useTranslation();
  const gridRef = useRef<GridViewHandle>(null);
  const [parkings, setParkings] = useState<Parking[]>([]);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingGroup, setEditingGroup] = useState<ParkPlaceGroup | null>(null);
  const [deletingGroup, setDeletingGroup] = useState<ParkPlaceGroup | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [hasError, setHasError] = useState(false);
  const [deleteError, setDeleteError] = useState<ParkPlaceGroupErrorCode | null>(null);

  useEffect(() => {
    listParkings().then(setParkings);
  }, []);

  const parkingTitle = (parkingId: string) => parkings.find((parking) => parking.id === parkingId)?.title ?? '—';

  const openAdd = () => {
    setEditingGroup(null);
    setIsFormOpen(true);
  };

  const openEdit = async (row: ParkPlaceGroupGridRow) => {
    setHasError(false);
    try {
      const full = await getParkPlaceGroupById(row.Id);
      setEditingGroup(full ?? mapParkPlaceGroupGridRow(row));
      setIsFormOpen(true);
    } catch {
      setHasError(true);
    }
  };

  const confirmDelete = async () => {
    if (!deletingGroup) return;
    setIsDeleting(true);
    setDeleteError(null);
    try {
      await deleteParkPlaceGroup(deletingGroup.id);
      setDeletingGroup(null);
      gridRef.current?.reload();
    } catch (err) {
      setDeleteError(err instanceof ParkPlaceGroupError ? err.code : 'unknown');
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <Card>
      <div className="flex items-center justify-between mb-4">
        <h1>{t('parkPlaceGroups.title')}</h1>
        <Button variant="solid" size="sm" icon={<HiOutlinePlus />} onClick={openAdd}>
          {t('parkPlaceGroups.addButton')}
        </Button>
      </div>

      <GridView<ParkPlaceGroupGridRow>
        ref={gridRef}
        dataUrl={PARK_PLACE_GROUP_ENDPOINTS.gridView}
        rowKey={(row) => row.Id}
        emptyText={t('parkPlaceGroups.empty')}
        columns={[
          {
            propertyName: 'Title',
            header: t('parkPlaceGroups.fields.title'),
            sortable: true,
            filterOperator: 'like',
          },
          {
            propertyName: 'ParkingId',
            header: t('parkPlaceGroups.fields.parking'),
            render: (row) => parkingTitle(row.ParkingId),
          },
          {
            propertyName: 'SimultaneousCarCount',
            header: t('parkPlaceGroups.fields.simultaneousCarCount'),
            sortable: true,
          },
          {
            propertyName: 'Priority',
            header: t('parkPlaceGroups.fields.priority'),
            sortable: true,
          },
        ]}
        actions={(row) => (
          <>
            <Button variant="plain" size="xs" icon={<HiOutlinePencil />} onClick={() => openEdit(row)} />
            <Button
              variant="plain"
              size="xs"
              icon={<HiOutlineTrash />}
              onClick={() => {
                setDeleteError(null);
                setDeletingGroup(mapParkPlaceGroupGridRow(row));
              }}
            />
          </>
        )}
      />

      {hasError && (
        <Alert type="danger" className="mt-2">
          {t('parkPlaceGroups.loadError')}
        </Alert>
      )}

      <ParkPlaceGroupFormDialog
        isOpen={isFormOpen}
        parkPlaceGroup={editingGroup}
        onClose={() => setIsFormOpen(false)}
        onSaved={() => gridRef.current?.reload()}
      />

      <ConfirmDialog
        isOpen={!!deletingGroup}
        message={t('parkPlaceGroups.deleteConfirm', { title: deletingGroup?.title })}
        error={deleteError && t(`parkPlaceGroups.errors.${deleteError}`)}
        isConfirming={isDeleting}
        onConfirm={confirmDelete}
        onClose={() => setDeletingGroup(null)}
      />
    </Card>
  );
}
