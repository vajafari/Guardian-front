import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { HiOutlineEye, HiOutlinePencil, HiOutlinePlus, HiOutlineTrash } from 'react-icons/hi';
import { deleteBuildingUnit, mapBuildingUnitGridRow, type BuildingUnitGridRow } from '../api/buildingUnitService';
import { BUILDING_UNIT_ENDPOINTS } from '../api/config';
import { BuildingUnitError, type BuildingUnitFullInfo } from '../types/buildingUnit';
import { Button, Card } from '../components/ui';
import { BuildingUnitFormDialog } from '../components/BuildingUnitFormDialog';
import { BuildingUnitViewDialog } from '../components/BuildingUnitViewDialog';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { GridView, type GridViewHandle } from '../components/GridView';

const UNIT_TYPES = [1, 2, 3, 4, 5] as const;

export function BuildingUnitsPage() {
  const { t } = useTranslation();
  const gridRef = useRef<GridViewHandle>(null);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingUnit, setEditingUnit] = useState<BuildingUnitFullInfo | null>(null);
  const [viewingUnit, setViewingUnit] = useState<BuildingUnitFullInfo | null>(null);
  const [deletingUnit, setDeletingUnit] = useState<BuildingUnitFullInfo | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const openAdd = () => {
    setEditingUnit(null);
    setIsFormOpen(true);
  };

  const openEdit = (row: BuildingUnitGridRow) => {
    setEditingUnit(mapBuildingUnitGridRow(row));
    setIsFormOpen(true);
  };

  const closeDelete = () => {
    setDeletingUnit(null);
    setDeleteError(null);
  };

  const confirmDelete = async () => {
    if (!deletingUnit) return;
    setIsDeleting(true);
    setDeleteError(null);
    try {
      await deleteBuildingUnit(deletingUnit.id);
      closeDelete();
      gridRef.current?.reload();
    } catch (err) {
      setDeleteError(t(`buildingUnits.errors.${err instanceof BuildingUnitError ? err.code : 'unknown'}`));
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <Card>
      <div className="flex items-center justify-between mb-4">
        <h1>{t('buildingUnits.title')}</h1>
        <Button variant="solid" size="sm" icon={<HiOutlinePlus />} onClick={openAdd}>
          {t('buildingUnits.addButton')}
        </Button>
      </div>

      <GridView<BuildingUnitGridRow>
        ref={gridRef}
        dataUrl={BUILDING_UNIT_ENDPOINTS.gridView}
        rowKey={(row) => row.Id}
        emptyText={t('buildingUnits.empty')}
        profileKey="building-units"
        // Buildings alphabetically, then their floors by floor number (not by title) and their units by number.
        defaultSort={[
          { propertyName: 'BuildingTitle', direction: 'asc' },
          { propertyName: 'FloorActualNumber', direction: 'asc' },
          { propertyName: 'Title', direction: 'asc' },
        ]}
        columns={[
          {
            propertyName: 'BuildingTitle',
            header: t('buildingUnits.fields.building'),
            sortable: true,
            filterOperator: 'like',
          },
          {
            // Shown by its title, but sorted and filtered by its number: sorted as text, "طبقه 10" would come before "طبقه 2".
            propertyName: 'FloorActualNumber',
            header: t('buildingUnits.fields.buildingFloor'),
            sortable: true,
            filter: { type: 'numberRange' },
            render: (row) => row.FloorTitle,
          },
          {
            propertyName: 'Title',
            header: t('buildingUnits.fields.title'),
            sortable: true,
            filterOperator: 'like',
          },
          {
            propertyName: 'UnitType',
            header: t('buildingUnits.fields.unitType'),
            sortable: true,
            filter: {
              type: 'select',
              options: UNIT_TYPES.map((value) => ({ value: String(value), label: t(`buildingUnits.unitTypes.${value}`) })),
            },
            render: (row) => t(`buildingUnits.unitTypes.${row.UnitType}`),
          },
          {
            propertyName: 'BuildingArea',
            header: t('buildingUnits.fields.buildingArea'),
            sortable: true,
            filter: { type: 'numberRange' },
            className: 'tabular-nums',
          },
          {
            propertyName: 'ResidancePersons',
            header: t('buildingUnits.fields.residancePersons'),
            sortable: true,
            filter: { type: 'numberRange' },
            className: 'tabular-nums',
          },
          {
            propertyName: 'IsEmpty',
            header: t('buildingUnits.fields.isEmpty'),
            sortable: true,
            filter: {
              type: 'select',
              options: [
                { value: '1', label: t('common.yes') },
                { value: '0', label: t('common.no') },
              ],
            },
            render: (row) => (row.IsEmpty ? t('persons.detail.yes') : t('persons.detail.no')),
          },
        ]}
        actions={(row) => (
          <>
            <Button variant="plain" size="xs" icon={<HiOutlineEye />} aria-label={t('buildingUnits.viewTitle')}
              title={t('buildingUnits.viewTitle')} onClick={() => setViewingUnit(mapBuildingUnitGridRow(row))} />
            <Button variant="plain" size="xs" icon={<HiOutlinePencil />} aria-label={t('buildingUnits.editTitle')}
              title={t('buildingUnits.editTitle')} onClick={() => openEdit(row)} />
            <Button
              variant="plain"
              size="xs"
              icon={<HiOutlineTrash />}
              aria-label={t('common.delete')}
              title={t('common.delete')}
              onClick={() => setDeletingUnit(mapBuildingUnitGridRow(row))}
            />
          </>
        )}
      />

      <BuildingUnitFormDialog
        isOpen={isFormOpen}
        unit={editingUnit}
        onClose={() => setIsFormOpen(false)}
        onSaved={() => gridRef.current?.reload()}
      />

      <BuildingUnitViewDialog isOpen={viewingUnit !== null} unit={viewingUnit} onClose={() => setViewingUnit(null)} />

      <ConfirmDialog
        isOpen={!!deletingUnit}
        message={t('buildingUnits.deleteConfirm', { title: deletingUnit?.title })}
        error={deleteError}
        isConfirming={isDeleting}
        onConfirm={confirmDelete}
        onClose={closeDelete}
      />
    </Card>
  );
}
