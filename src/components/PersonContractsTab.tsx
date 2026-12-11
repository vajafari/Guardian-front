import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { HiOutlinePencil, HiOutlinePlus, HiOutlineTrash } from 'react-icons/hi';
import { CONTRACT_ENDPOINTS } from '../api/config';
import {
  deleteContract,
  getContractById,
  mapContractGridRow,
  searchContractPersonsOfPerson,
  type ContractGridRow,
} from '../api/contractService';
import { ContractError, type ContractEditModel, type ContractFullInfo, type ContractPerson } from '../types/contract';
import type { GridViewColumn } from '../types/gridView';
import { ConfirmDialog } from './ConfirmDialog';
import { ContractFormDialog } from './ContractFormDialog';
import { GridView, type GridViewHandle } from './GridView';
import { Alert, Button, Spinner } from './ui';

/**
 * The contracts the person is in (as principal, family member, ...), on the contract grid filtered to their ids, with add
 * (the person starts as principal), edit and delete as on the contracts page; every change is saved at once.
 * `canEdit`: the user may change contracts (building management menu).
 */
export function PersonContractsTab({ personId, personName, canEdit }: { personId: string; personName: string; canEdit: boolean }) {
  const { t } = useTranslation();
  const gridRef = useRef<GridViewHandle>(null);
  const [memberships, setMemberships] = useState<ContractPerson[] | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingContract, setEditingContract] = useState<ContractEditModel | null>(null);
  const [openError, setOpenError] = useState(false);
  const [deleting, setDeleting] = useState<ContractFullInfo | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const load = async () => {
    try {
      setMemberships(await searchContractPersonsOfPerson(personId));
      setLoadFailed(false);
    } catch {
      setLoadFailed(true);
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [personId]);

  // After a change the person may be in more or fewer contracts: reread the list, then the grid reloads with the new ids.
  const reload = async () => {
    await load();
    gridRef.current?.reload();
  };

  const contractIds = useMemo(() => [...new Set((memberships ?? []).map((row) => row.contractId))], [memberships]);
  const rolesByContract = useMemo(() => {
    const roles = new Map<string, number[]>();
    for (const row of memberships ?? []) roles.set(row.contractId, [...(roles.get(row.contractId) ?? []), row.personRole]);
    return roles;
  }, [memberships]);

  const openAdd = () => {
    setEditingContract(null);
    setIsFormOpen(true);
  };

  // As on the contracts page: the grid row plus the contract's people and payments from GetById.
  const openEdit = async (row: ContractGridRow) => {
    setOpenError(false);
    try {
      const detail = await getContractById(row.Id);
      setEditingContract({
        ...mapContractGridRow(row),
        contractPersonsFullInfo: detail?.contractPersonsFullInfo ?? [],
        contractPaymentDetailsFullInfo: detail?.contractPaymentDetailsFullInfo ?? [],
      });
      setIsFormOpen(true);
    } catch {
      setOpenError(true);
    }
  };

  const confirmDelete = async () => {
    if (!deleting || isDeleting) return;
    setIsDeleting(true);
    setDeleteError(null);
    try {
      await deleteContract(deleting.id);
      setDeleting(null);
      await reload();
    } catch (err) {
      setDeleteError(t(`contracts.errors.${err instanceof ContractError ? err.code : 'unknown'}`));
    } finally {
      setIsDeleting(false);
    }
  };

  const columns = useMemo<GridViewColumn<ContractGridRow>[]>(() => [
    { propertyName: 'Title', header: t('contracts.fields.title'), sortable: true, filterOperator: 'like' },
    { propertyName: 'ContractNumber', header: t('contracts.fields.contractNumber'), sortable: true, filterOperator: 'like' },
    {
      propertyName: 'Id', header: t('persons.contracts.role'),
      render: (row) => (rolesByContract.get(row.Id) ?? []).map((role) => t(`contracts.contractPersonRoles.${role}`)).join(t('applicationInfo.listSeparator')) || '—',
    },
    { propertyName: 'ContractType', header: t('contracts.fields.contractType'), render: (row) => t(`contracts.contractTypes.${row.ContractType}`) },
    { propertyName: 'BuildingTitle', header: t('contracts.fields.building'), sortable: true, filterOperator: 'like' },
    {
      propertyName: 'BuildingUnitTitle', header: t('contracts.fields.target'),
      render: (row) => row.BuildingUnitTitle || row.BuildingSpaceTitle || '—',
    },
    // Contract.StartDate / EndDate are SQL `date`: a date-only range filter.
    { propertyName: 'StartDate', dataType: 'date', header: t('contracts.fields.startDate'), sortable: true, filter: { type: 'dateRange' } },
    { propertyName: 'EndDate', dataType: 'date', header: t('contracts.fields.endDate'), sortable: true, filter: { type: 'dateRange' } },
  ], [t, rolesByContract]);

  if (loadFailed) {
    return (
      <Alert type="danger">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <span>{t('persons.contracts.loadError')}</span>
          <Button type="button" size="xs" onClick={load}>{t('persons.retry')}</Button>
        </div>
      </Alert>
    );
  }

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-gray-500 dark:text-gray-400">{t(canEdit ? 'persons.contracts.hint' : 'persons.contracts.hintReadOnly')}</p>
        {canEdit && (
          <Button type="button" variant="solid" size="sm" icon={<HiOutlinePlus />} onClick={openAdd}>
            {t('contracts.addButton')}
          </Button>
        )}
      </div>

      {openError && <Alert type="danger" className="mb-3">{t('contracts.loadError')}</Alert>}

      {!memberships ? (
        <div className="flex justify-center py-10"><Spinner size={28} /></div>
      ) : contractIds.length === 0 ? (
        <p className="rounded-xl border border-dashed border-gray-300 py-10 text-center text-gray-500 dark:border-gray-600 dark:text-gray-400">
          {t('persons.contracts.empty')}
        </p>
      ) : (
        <GridView<ContractGridRow>
          ref={gridRef}
          dataUrl={CONTRACT_ENDPOINTS.gridView}
          preferencesKey="person-contracts"
          externalFilters={[{ propertyName: 'Id', operator: 'contain', value: contractIds.join(',') }]}
          rowKey={(row) => row.Id}
          emptyText={t('contracts.empty')}
          defaultSort={[{ propertyName: 'StartDate', direction: 'desc' }]}
          columns={columns}
          actions={canEdit ? (row) => (
            <>
              <Button type="button" variant="plain" size="xs" icon={<HiOutlinePencil />}
                aria-label={t('persons.contracts.edit')} title={t('persons.contracts.edit')} onClick={() => openEdit(row)} />
              <Button type="button" variant="plain" size="xs" icon={<HiOutlineTrash />}
                aria-label={t('common.delete')} title={t('common.delete')}
                onClick={() => { setDeleteError(null); setDeleting(mapContractGridRow(row)); }} />
            </>
          ) : undefined}
        />
      )}

      <ContractFormDialog
        isOpen={isFormOpen}
        contract={editingContract}
        presetPerson={{ id: personId, label: personName }}
        onClose={() => setIsFormOpen(false)}
        onSaved={reload}
      />
      <ConfirmDialog
        isOpen={deleting !== null}
        message={deleting ? t('contracts.deleteConfirm', { title: deleting.title }) : undefined}
        error={deleteError}
        isConfirming={isDeleting}
        onConfirm={confirmDelete}
        onClose={() => setDeleting(null)}
      />
    </div>
  );
}
