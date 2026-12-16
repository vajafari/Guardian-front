import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { HiOutlinePencil, HiOutlinePlus, HiOutlineTrash } from 'react-icons/hi';
import { CONTRACTOR_CONTRACT_ENDPOINTS } from '../api/config';
import {
  deleteContractorContract,
  mapContractorContractGridRow,
  type ContractorContractGridRow,
} from '../api/contractorContractService';
import { ContractorContractError, type ContractorContract } from '../types/contractorContract';
import type { GridViewColumn } from '../types/gridView';
import { ConfirmDialog } from './ConfirmDialog';
import { ContractorContractFormDialog } from './ContractorContractFormDialog';
import { GridView, type GridViewHandle } from './GridView';
import { Button } from './ui';

/**
 * The contracts of one contractor on the contract grid filtered to it, with add, edit and delete (the contract form and the
 * confirm dialog are the ones the contractor page used before); every change is saved at once.
 * `canEdit`: the user may change contractors (contractor management menu).
 * `revision`: changes when the people of the contractor changed elsewhere, so the grid's people counts are read again.
 * `onChanged`: called after a contract was added, edited or deleted.
 */
export function ContractorContractsTab({ contractorId, canEdit, revision = 0, onChanged }: {
  contractorId: string;
  canEdit: boolean;
  revision?: number;
  onChanged?: () => void;
}) {
  const { t } = useTranslation();
  const gridRef = useRef<GridViewHandle>(null);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingContract, setEditingContract] = useState<ContractorContract | null>(null);
  const [deleting, setDeleting] = useState<ContractorContract | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  // The people counts of the contracts change when people are put under or out of a contract (on the people tab).
  useEffect(() => {
    if (revision > 0) gridRef.current?.reload();
  }, [revision]);

  const reload = () => {
    gridRef.current?.reload();
    onChanged?.();
  };

  const openAdd = () => {
    setEditingContract(null);
    setIsFormOpen(true);
  };

  const openEdit = (row: ContractorContractGridRow) => {
    setEditingContract(mapContractorContractGridRow(row));
    setIsFormOpen(true);
  };

  const confirmDelete = async () => {
    if (!deleting || isDeleting) return;
    setIsDeleting(true);
    setDeleteError(null);
    try {
      await deleteContractorContract(deleting.id);
      setDeleting(null);
      reload();
    } catch (err) {
      setDeleteError(t(`contractorContracts.errors.${err instanceof ContractorContractError ? err.code : 'unknown'}`));
    } finally {
      setIsDeleting(false);
    }
  };

  const columns = useMemo<GridViewColumn<ContractorContractGridRow>[]>(() => [
    { propertyName: 'Title', header: t('contractorContracts.fields.title'), sortable: true, filterOperator: 'like', className: 'font-semibold' },
    { propertyName: 'ContractNumber', header: t('contractorContracts.fields.contractNumber'), sortable: true, filterOperator: 'like' },
    // ContractorContract.StartDate / EndDate are SQL `date`: a date-only range filter.
    { propertyName: 'StartDate', dataType: 'date', header: t('contractorContracts.fields.startDate'), sortable: true, filter: { type: 'dateRange' } },
    { propertyName: 'EndDate', dataType: 'date', header: t('contractorContracts.fields.endDate'), sortable: true, filter: { type: 'dateRange' } },
    { propertyName: 'PersonCount', header: t('contractorContracts.fields.personCount'), sortable: true, className: 'tabular-nums' },
    {
      propertyName: 'IsActive', header: t('contractorContracts.fields.isActive'), sortable: true,
      filter: { type: 'select', options: [{ value: '1', label: t('common.yes') }, { value: '0', label: t('common.no') }] },
      render: (row) => (row.IsActive ? t('common.yes') : t('common.no')),
    },
  ], [t]);

  return (
    <div>
      {canEdit && (
        <div className="mb-3 flex justify-end">
          <Button type="button" variant="solid" size="sm" icon={<HiOutlinePlus />} onClick={openAdd}>
            {t('contractorContracts.addButton')}
          </Button>
        </div>
      )}

      <GridView<ContractorContractGridRow>
        ref={gridRef}
        dataUrl={CONTRACTOR_CONTRACT_ENDPOINTS.gridView}
        profileKey="contractor-contracts"
        externalFilters={[{ propertyName: 'ContractorId', operator: 'equal', value: contractorId }]}
        rowKey={(row) => row.Id}
        emptyText={t('contractorContracts.empty')}
        defaultSort={[{ propertyName: 'ContractNumber', direction: 'asc' }]}
        columns={columns}
        actions={canEdit ? (row) => (
          <>
            <Button type="button" variant="plain" size="xs" icon={<HiOutlinePencil />}
              aria-label={t('contractorContracts.editTitle')} title={t('contractorContracts.editTitle')} onClick={() => openEdit(row)} />
            <Button type="button" variant="plain" size="xs" icon={<HiOutlineTrash />}
              aria-label={t('common.delete')} title={t('common.delete')}
              onClick={() => { setDeleteError(null); setDeleting(mapContractorContractGridRow(row)); }} />
          </>
        ) : undefined}
      />

      <ContractorContractFormDialog
        isOpen={isFormOpen}
        contractorId={contractorId}
        contract={editingContract}
        onClose={() => setIsFormOpen(false)}
        onSaved={reload}
      />
      <ConfirmDialog
        isOpen={deleting !== null}
        message={deleting ? t('contractorContracts.deleteConfirm', { title: deleting.title }) : undefined}
        error={deleteError}
        isConfirming={isDeleting}
        onConfirm={confirmDelete}
        onClose={() => setDeleting(null)}
      />
    </div>
  );
}
