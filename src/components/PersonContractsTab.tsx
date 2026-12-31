import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { HiOutlinePencil, HiOutlinePlus, HiOutlineTrash } from 'react-icons/hi';
import { searchBuildings } from '../api/buildingService';
import { CONTRACT_ENDPOINTS } from '../api/config';
import {
  deleteContract,
  getContractById,
  mapContractGridRow,
  searchContractPersonsOfPerson,
  type ContractGridRow,
} from '../api/contractService';
import { ContractError, type ContractEditModel, type ContractFullInfo, type ContractPayload, type ContractPerson } from '../types/contract';
import type { GridViewColumn } from '../types/gridView';
import { ConfirmDialog } from './ConfirmDialog';
import { ContractFormDialog } from './ContractFormDialog';
import { GridView, type GridViewHandle } from './GridView';
import { Alert, Button, Spinner } from './ui';
import { useDateFormat } from '../hooks/useDateFormat';
import { useFilterRecords } from '../hooks/useFilterRecords';
import { buildingFilter } from '../utils/recordFilters';

/** A contract of a new person, kept until the person is saved: the body to send, and the same contract to show and edit. */
export interface PendingContract {
  payload: ContractPayload;
  draft: ContractEditModel;
}

/** The person id a new person's contracts use until the person is saved and has an id. */
export const NEW_PERSON_ID = '00000000-0000-0000-0000-000000000000';

/**
 * The contracts the person is in (as principal, family member, ...), on the contract grid filtered to their ids, with add
 * (the person starts as principal), edit and delete as on the contracts page; every change is saved at once.
 * A new person (`personId` null) is in no saved contract yet: new contracts go to `pendingContracts` (the person as
 * NEW_PERSON_ID), saved after the person.
 * `canEdit`: the user may change contracts (building management menu).
 */
export function PersonContractsTab({ personId, personName, canEdit, pendingContracts = [], onPendingContractsChange }: {
  personId: string | null;
  personName: string;
  canEdit: boolean;
  pendingContracts?: PendingContract[];
  onPendingContractsChange?: (contracts: PendingContract[]) => void;
}) {
  const { t } = useTranslation();
  const { formatDate } = useDateFormat();
  const isPending = personId === null;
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
    if (personId === null) return;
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

  const buildings = useFilterRecords(searchBuildings);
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
    if (isPending) {
      onPendingContractsChange?.(pendingContracts.filter((item) => item.payload.id !== deleting.id));
      setDeleting(null);
      return;
    }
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
    { propertyName: 'BuildingTitle', header: t('contracts.fields.building'), sortable: true, filter: buildingFilter(buildings) },
    {
      propertyName: 'BuildingUnitTitle', header: t('contracts.fields.target'),
      render: (row) => row.BuildingUnitTitle || row.BuildingSpaceTitle || '—',
    },
    // Contract.StartDate / EndDate are SQL `date`: a date-only range filter.
    { propertyName: 'StartDate', dataType: 'date', header: t('contracts.fields.startDate'), sortable: true, filter: { type: 'dateRange' } },
    { propertyName: 'EndDate', dataType: 'date', header: t('contracts.fields.endDate'), sortable: true, filter: { type: 'dateRange' } },
  ], [t, rolesByContract, buildings]);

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
        <p className="text-sm text-gray-500 dark:text-gray-400">
          {t(!canEdit ? 'persons.contracts.hintReadOnly' : isPending ? 'persons.contracts.pendingHint' : 'persons.contracts.hint')}
        </p>
        {canEdit && (
          <Button type="button" variant="solid" size="sm" icon={<HiOutlinePlus />} onClick={openAdd}>
            {t('contracts.addButton')}
          </Button>
        )}
      </div>

      {openError && <Alert type="danger" className="mb-3">{t('contracts.loadError')}</Alert>}

      {isPending ? (
        pendingContracts.length === 0 ? (
          <p className="rounded-xl border border-dashed border-gray-300 py-10 text-center text-gray-500 dark:border-gray-600 dark:text-gray-400">
            {t('persons.contracts.empty')}
          </p>
        ) : (
          <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {pendingContracts.map(({ draft }) => {
              const roles = draft.contractPersonsFullInfo.filter((row) => row.personId === NEW_PERSON_ID)
                .map((row) => t(`contracts.contractPersonRoles.${row.personRole}`)).join(t('applicationInfo.listSeparator'));
              const target = draft.buildingUnitTitle || draft.buildingSpaceTitle;
              return (
                <li key={draft.id} className="flex min-w-0 flex-col gap-3 rounded-xl border border-gray-200 p-4 dark:border-gray-600">
                  <div className="min-w-0">
                    <p className="font-semibold [overflow-wrap:anywhere]"><bdi>{draft.title}</bdi></p>
                    <p className="text-xs text-gray-500 dark:text-gray-400">
                      {t(`contracts.contractTypes.${draft.contractType}`)} · <bdi>{draft.contractNumber}</bdi>
                    </p>
                  </div>
                  <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-xs">
                    <dt className="text-gray-500 dark:text-gray-400">{t('persons.contracts.role')}</dt>
                    <dd>{roles || '—'}</dd>
                    <dt className="text-gray-500 dark:text-gray-400">{t('contracts.fields.building')}</dt>
                    <dd className="[overflow-wrap:anywhere]">{[draft.buildingTitle, target].filter(Boolean).join(' — ') || '—'}</dd>
                    <dt className="text-gray-500 dark:text-gray-400">{t('contracts.fields.startDate')}</dt>
                    <dd>{formatDate(draft.startDate)}</dd>
                    <dt className="text-gray-500 dark:text-gray-400">{t('contracts.fields.endDate')}</dt>
                    <dd>{draft.endDate ? formatDate(draft.endDate) : '—'}</dd>
                  </dl>
                  {canEdit && (
                    <div className="mt-auto flex flex-wrap gap-1 border-t border-gray-100 pt-2 dark:border-gray-700">
                      <Button type="button" variant="plain" size="xs" icon={<HiOutlinePencil />}
                        onClick={() => { setEditingContract(draft); setIsFormOpen(true); }}>
                        {t('persons.contracts.edit')}
                      </Button>
                      <Button type="button" variant="plain" size="xs" icon={<HiOutlineTrash />}
                        onClick={() => { setDeleteError(null); setDeleting(draft); }}>
                        {t('common.delete')}
                      </Button>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )
      ) : !memberships ? (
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
        presetPerson={{ id: personId ?? NEW_PERSON_ID, label: personName }}
        save={isPending ? async (payload, draft) => {
          const item = { payload, draft };
          onPendingContractsChange?.(pendingContracts.some((row) => row.payload.id === payload.id)
            ? pendingContracts.map((row) => (row.payload.id === payload.id ? item : row))
            : [...pendingContracts, item]);
        } : undefined}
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
