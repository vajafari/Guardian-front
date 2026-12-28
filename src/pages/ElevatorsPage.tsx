import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { HiOutlineLightningBolt, HiOutlinePencil, HiOutlinePlus, HiOutlineTrash } from 'react-icons/hi';
import { deleteElevator, getElevatorById, mapElevatorGridRow, type ElevatorGridRow } from '../api/elevatorService';
import { ELEVATOR_ENDPOINTS } from '../api/config';
import { ElevatorError, type Elevator, type ElevatorFullInfo } from '../types/elevator';
import { Alert, Button, Card } from '../components/ui';
import { ElevatorFloorCommandsDialog } from '../components/ElevatorFloorCommandsDialog';
import { ElevatorFormDialog } from '../components/ElevatorFormDialog';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { GridView, type GridViewHandle } from '../components/GridView';
import { useMenuAccess } from '../context/useMenuAccess';
import { menuCodesForPath } from '../data/menuAccess';

export function ElevatorsPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { canEdit } = useMenuAccess();
  const gridRef = useRef<GridViewHandle>(null);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingElevator, setEditingElevator] = useState<Elevator | null>(null);
  const [commandElevator, setCommandElevator] = useState<{ id: string; title: string } | null>(null);
  const [deletingElevator, setDeletingElevator] = useState<ElevatorFullInfo | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [hasError, setHasError] = useState(false);
  const canCommand = canEdit(menuCodesForPath('/elevators'));

  const openAdd = () => {
    setEditingElevator(null);
    setIsFormOpen(true);
  };

  const openEdit = async (row: ElevatorGridRow) => {
    setHasError(false);
    try {
      const full = await getElevatorById(row.Id);
      setEditingElevator(full ?? mapElevatorGridRow(row));
      setIsFormOpen(true);
    } catch {
      setHasError(true);
    }
  };

  const confirmDelete = async () => {
    if (!deletingElevator) return;
    setIsDeleting(true);
    setDeleteError(null);
    try {
      await deleteElevator(deletingElevator.id);
      setDeletingElevator(null);
      gridRef.current?.reload();
    } catch (err) {
      setDeleteError(t(`elevators.errors.${err instanceof ElevatorError ? err.code : 'unknown'}`));
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <Card>
      <div className="flex items-center justify-between mb-4">
        <h1>{t('elevators.title')}</h1>
        <Button variant="solid" size="sm" icon={<HiOutlinePlus />} onClick={openAdd}>
          {t('elevators.addButton')}
        </Button>
      </div>

      <GridView<ElevatorGridRow>
        ref={gridRef}
        dataUrl={ELEVATOR_ENDPOINTS.gridView}
        rowKey={(row) => row.Id}
        emptyText={t('elevators.empty')}
        onRowClick={(row) => navigate(`/elevators/${row.Id}`)}
        columns={[
          {
            propertyName: 'Title',
            header: t('elevators.fields.title'),
            sortable: true,
            filterOperator: 'like',
          },
          {
            propertyName: 'FloorCount',
            header: t('elevators.fields.floorCount'),
            sortable: true,
          },
          {
            propertyName: 'BuildingTitle',
            header: t('elevators.fields.building'),
            sortable: true,
            filterOperator: 'like',
          },
        ]}
        actions={(row) => (
          <>
            {canCommand && (
              <Button variant="plain" size="xs" icon={<HiOutlineLightningBolt />} title={t('elevators.floorCommands.title')}
                aria-label={t('elevators.floorCommands.title')} onClick={() => setCommandElevator({ id: row.Id, title: row.Title })} />
            )}
            <Button variant="plain" size="xs" icon={<HiOutlinePencil />} title={t('elevators.editTitle')} aria-label={t('elevators.editTitle')}
              onClick={() => openEdit(row)} />
            <Button variant="plain" size="xs" icon={<HiOutlineTrash />} title={t('common.delete')} aria-label={t('common.delete')}
              onClick={() => {
                setDeleteError(null);
                setDeletingElevator(mapElevatorGridRow(row));
              }} />
          </>
        )}
      />

      {hasError && (
        <Alert type="danger" className="mt-2">
          {t('elevators.loadError')}
        </Alert>
      )}

      <ElevatorFormDialog
        isOpen={isFormOpen}
        elevator={editingElevator}
        onClose={() => setIsFormOpen(false)}
        onSaved={() => gridRef.current?.reload()}
      />

      <ElevatorFloorCommandsDialog elevator={commandElevator} onClose={() => setCommandElevator(null)} />

      <ConfirmDialog
        isOpen={!!deletingElevator}
        message={t('elevators.deleteConfirm', { title: deletingElevator?.title })}
        error={deleteError}
        isConfirming={isDeleting}
        onConfirm={confirmDelete}
        onClose={() => setDeletingElevator(null)}
      />
    </Card>
  );
}
