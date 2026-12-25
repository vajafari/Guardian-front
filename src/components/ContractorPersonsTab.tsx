import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { HiOutlinePencil, HiOutlinePlus, HiOutlineTrash } from 'react-icons/hi';
import { PERSON_ENDPOINTS } from '../api/config';
import { getContractorContracts } from '../api/contractorContractService';
import { setPersonContractorContract } from '../api/personService';
import type { ContractorContract } from '../types/contractorContract';
import type { GridViewColumn } from '../types/gridView';
import { PersonError } from '../types/person';
import { contractorContractLabel } from '../utils/contractorContract';
import { personDisplayName, personGridColumns, type PersonGridRow } from '../utils/personGrid';
import { ConfirmDialog } from './ConfirmDialog';
import { ContractorPersonAssignDialog, type ContractorPersonTarget } from './ContractorPersonAssignDialog';
import { GridView, type GridViewHandle } from './GridView';
import { Alert, Button, Spinner } from './ui';

/** A row of GET /api/core/Person/GridViewPersonFullInfo: PascalCase; the columns this grid shows. */
interface ContractorPersonGridRow extends PersonGridRow {
  PositionTitle: string | null;
  ContractorContractId: string | null;
  IsActive: boolean;
}

/**
 * Everyone who works for the contractor: the people under any of its contracts (a person's only link to a contractor is
 * Person.ContractorContractId), on the person grid filtered to the contractor's contract ids, with the contract of each
 * person. People are added by choosing them on the person grid and the contract they go under; a row can change the
 * person's contract or take the person out of it. Every change is saved at once.
 * `canEdit`: the user may change contractors and people (both menus).
 * `revision`: changes when the contracts of the contractor changed elsewhere (the contract tab), so they are read again.
 * `onChanged`: called after people were added, moved or removed.
 */
export function ContractorPersonsTab({ contractorId, canEdit, revision = 0, onChanged }: {
  contractorId: string;
  canEdit: boolean;
  revision?: number;
  onChanged?: () => void;
}) {
  const { t } = useTranslation();
  const gridRef = useRef<GridViewHandle>(null);
  const [contracts, setContracts] = useState<ContractorContract[] | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [isAssignOpen, setIsAssignOpen] = useState(false);
  const [target, setTarget] = useState<ContractorPersonTarget | null>(null);
  const [removing, setRemoving] = useState<ContractorPersonGridRow | null>(null);
  const [isRemoving, setIsRemoving] = useState(false);
  const [removeError, setRemoveError] = useState<string | null>(null);

  const load = async () => {
    setLoadFailed(false);
    try {
      setContracts(await getContractorContracts(contractorId));
    } catch {
      setLoadFailed(true);
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [contractorId, revision]);

  const contractIds = useMemo(() => (contracts ?? []).map((contract) => contract.id), [contracts]);
  const contractNames = useMemo(
    () => new Map((contracts ?? []).map((contract) => [contract.id, contractorContractLabel(contract)])), [contracts],
  );

  const reload = () => {
    gridRef.current?.reload();
    onChanged?.();
  };

  const confirmRemove = async () => {
    if (!removing || isRemoving) return;
    setIsRemoving(true);
    setRemoveError(null);
    try {
      await setPersonContractorContract(removing.Id, null);
      setRemoving(null);
      reload();
    } catch (err) {
      setRemoveError(t(`persons.errors.${err instanceof PersonError ? err.code : 'unknown'}`));
    } finally {
      setIsRemoving(false);
    }
  };

  const columns = useMemo<GridViewColumn<ContractorPersonGridRow>[]>(() => [
    ...personGridColumns(t),
    { propertyName: 'PositionTitle', header: t('contractors.persons.position'), sortable: true, filterOperator: 'like', render: (row) => row.PositionTitle || '—' },
    {
      propertyName: 'ContractorContractId', header: t('contractors.persons.contract'),
      filter: { type: 'multiSelect', options: (contracts ?? []).map((contract) => ({ value: contract.id, label: contractorContractLabel(contract) })) },
      render: (row) => contractNames.get(row.ContractorContractId ?? '') ?? '—',
    },
    {
      propertyName: 'IsActive', header: t('persons.fields.isActive'), sortable: true,
      filter: { type: 'select', options: [{ value: '1', label: t('common.yes') }, { value: '0', label: t('common.no') }] },
      render: (row) => (row.IsActive ? t('common.yes') : t('common.no')),
    },
  ], [contractNames, contracts, t]);

  if (loadFailed) {
    return (
      <Alert type="danger">
        <div className="flex items-center justify-between gap-4">
          <span>{t('contractors.persons.loadError')}</span>
          <Button type="button" size="sm" onClick={load}>{t('contractors.retry')}</Button>
        </div>
      </Alert>
    );
  }
  if (!contracts) {
    return <div className="flex justify-center py-10"><Spinner size={28} /></div>;
  }

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <p className="min-w-0 text-sm text-gray-500 dark:text-gray-400">
          {contracts.length === 0 ? t('contractors.persons.noContracts') : t('contractors.persons.hint')}
        </p>
        {canEdit && contracts.length > 0 && (
          <Button type="button" variant="solid" size="sm" icon={<HiOutlinePlus />}
            onClick={() => { setTarget(null); setIsAssignOpen(true); }}>
            {t('contractors.persons.addButton')}
          </Button>
        )}
      </div>

      {contracts.length > 0 && (
        <GridView<ContractorPersonGridRow>
          ref={gridRef}
          dataUrl={PERSON_ENDPOINTS.gridFullInfo}
          profileKey="contractor-persons"
          externalFilters={[{ propertyName: 'ContractorContractId', operator: 'contain', value: contractIds.join(',') }]}
          rowKey={(row) => row.Id}
          emptyText={t('contractors.persons.empty')}
          defaultSort={[{ propertyName: 'PersonNumberOnDevice', direction: 'asc' }]}
          columns={columns}
          actions={canEdit ? (row) => (
            <>
              <Button type="button" variant="plain" size="xs" icon={<HiOutlinePencil />}
                aria-label={t('contractors.persons.changeTitle')} title={t('contractors.persons.changeTitle')}
                onClick={() => {
                  setTarget({ id: row.Id, name: personDisplayName({ firstName: row.FirstName, lastName: row.LastName, personNumberOnDevice: row.PersonNumberOnDevice }), contractId: row.ContractorContractId });
                  setIsAssignOpen(true);
                }} />
              <Button type="button" variant="plain" size="xs" icon={<HiOutlineTrash />}
                aria-label={t('contractors.persons.remove')} title={t('contractors.persons.remove')}
                onClick={() => { setRemoveError(null); setRemoving(row); }} />
            </>
          ) : undefined}
        />
      )}

      <ContractorPersonAssignDialog
        isOpen={isAssignOpen}
        contracts={contracts}
        person={target}
        onClose={() => setIsAssignOpen(false)}
        onSaved={reload}
      />
      <ConfirmDialog
        isOpen={removing !== null}
        message={removing ? t('contractors.persons.removeConfirm', {
          name: personDisplayName({ firstName: removing.FirstName, lastName: removing.LastName, personNumberOnDevice: removing.PersonNumberOnDevice }),
          contract: contractNames.get(removing.ContractorContractId ?? '') ?? '—',
        }) : undefined}
        confirmText={t('contractors.persons.remove')}
        error={removeError}
        isConfirming={isRemoving}
        onConfirm={confirmRemove}
        onClose={() => setRemoving(null)}
      />
    </div>
  );
}
