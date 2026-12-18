import { useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { HiOutlinePencil, HiOutlinePlus, HiOutlineTrash } from 'react-icons/hi';
import { deleteContractor, mapContractorGridRow, type ContractorGridRow } from '../api/contractorService';
import { CONTRACTOR_ENDPOINTS } from '../api/config';
import { CONTACTOR_TYPE_OPTIONS, ContractorError, type Contractor } from '../types/contractor';
import type { GridViewColumn } from '../types/gridView';
import { Button, Card } from '../components/ui';
import { ContractorFormDialog } from '../components/ContractorFormDialog';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { GridView, type GridViewHandle } from '../components/GridView';

export function ContractorsPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const gridRef = useRef<GridViewHandle>(null);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingContractor, setEditingContractor] = useState<Contractor | null>(null);
  const [deletingContractor, setDeletingContractor] = useState<Contractor | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const openAdd = () => {
    setEditingContractor(null);
    setIsFormOpen(true);
  };

  const openEdit = (row: ContractorGridRow) => {
    setEditingContractor(mapContractorGridRow(row));
    setIsFormOpen(true);
  };

  const confirmDelete = async () => {
    if (!deletingContractor || isDeleting) return;
    setIsDeleting(true);
    setDeleteError(null);
    try {
      await deleteContractor(deletingContractor.id);
      setDeletingContractor(null);
      gridRef.current?.reload();
    } catch (err) {
      setDeleteError(t(`contractors.errors.${err instanceof ContractorError ? err.code : 'unknown'}`));
    } finally {
      setIsDeleting(false);
    }
  };

  const columns = useMemo<GridViewColumn<ContractorGridRow>[]>(() => [
    { propertyName: 'Title', header: t('contractors.fields.title'), sortable: true, filterOperator: 'like' },
    {
      propertyName: 'ContactorType', header: t('contractors.fields.contactorType'), sortable: true,
      filter: { type: 'multiSelect', options: CONTACTOR_TYPE_OPTIONS.map((value) => ({ value: String(value), label: t(`contractors.contactorTypes.${value}`) })) },
      render: (row) => t(`contractors.contactorTypes.${row.ContactorType}`, { defaultValue: String(row.ContactorType) }),
    },
    { propertyName: 'SubjectOfActivity', header: t('contractors.fields.subjectOfActivity'), sortable: true, filterOperator: 'like', render: (row) => row.SubjectOfActivity || '—' },
    { propertyName: 'PhoneNumber', header: t('contractors.fields.phoneNumber'), filterOperator: 'like', render: (row) => row.PhoneNumber || '—' },
    { propertyName: 'ContractCount', header: t('contractors.fields.contractCount'), sortable: true, className: 'tabular-nums' },
    { propertyName: 'PersonCount', header: t('contractors.fields.personCount'), sortable: true, className: 'tabular-nums' },
    { propertyName: 'IsActive', header: t('contractors.fields.isActive'), sortable: true, render: (row) => (row.IsActive ? t('common.yes') : t('common.no')) },
  ], [t]);

  return (
    <Card>
      <div className="flex items-center justify-between mb-4">
        <h1>{t('contractors.title')}</h1>
        <Button variant="solid" size="sm" icon={<HiOutlinePlus />} onClick={openAdd}>
          {t('contractors.addButton')}
        </Button>
      </div>

      <GridView<ContractorGridRow>
        ref={gridRef}
        dataUrl={CONTRACTOR_ENDPOINTS.gridView}
        rowKey={(row) => row.Id}
        emptyText={t('contractors.empty')}
        onRowClick={(row) => navigate(`/contractors/${row.Id}`)}
        columns={columns}
        actions={(row) => (
          <>
            <Button
              variant="plain"
              size="xs"
              icon={<HiOutlinePencil />}
              onClick={() => openEdit(row)}
            />
            <Button
              variant="plain"
              size="xs"
              icon={<HiOutlineTrash />}
              onClick={() => { setDeleteError(null); setDeletingContractor(mapContractorGridRow(row)); }}
            />
          </>
        )}
      />

      <ContractorFormDialog
        isOpen={isFormOpen}
        contractor={editingContractor}
        onClose={() => setIsFormOpen(false)}
        onSaved={() => gridRef.current?.reload()}
        onRelatedChanged={() => gridRef.current?.reload()}
      />

      <ConfirmDialog
        isOpen={!!deletingContractor}
        message={t('contractors.deleteConfirm', { title: deletingContractor?.title })}
        error={deleteError}
        isConfirming={isDeleting}
        onConfirm={confirmDelete}
        onClose={() => setDeletingContractor(null)}
      />
    </Card>
  );
}
