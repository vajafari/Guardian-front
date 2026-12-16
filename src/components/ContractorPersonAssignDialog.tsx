import { useEffect, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { getPersonSummaries, setPersonContractorContract } from '../api/personService';
import type { ContractorContract } from '../types/contractorContract';
import { PersonError } from '../types/person';
import { contractorContractLabel } from '../utils/contractorContract';
import { withObjectName } from '../utils/objectTitle';
import { personDisplayName } from '../utils/personGrid';
import { PersonPickerField } from './PersonPickerField';
import { Alert, Button, Dialog, FormContainer, FormItem, Input } from './ui';
import { SearchableSelect } from './SearchableSelect';

/** A person already under the contractor, whose contract is changed. */
export interface ContractorPersonTarget {
  id: string;
  name: string;
  contractId: string | null;
}

interface FailedPerson {
  id: string;
  name: string;
  code: string;
}

/**
 * Puts people under one of the contractor's contracts: add mode chooses the people on the person grid (several at once) and
 * the contract; with `person` the contract of that one person is changed. Each person is saved on its own
 * (setPersonContractorContract); the people that could not be saved stay chosen, with the reason of each, to try again.
 * A contractor's people are always under one of its contracts — the backend has no link from a person to the contractor alone.
 */
export function ContractorPersonAssignDialog({ isOpen, contracts, person, onClose, onSaved }: {
  isOpen: boolean;
  /** The contractor's contracts (at least one). */
  contracts: readonly ContractorContract[];
  person: ContractorPersonTarget | null;
  onClose: () => void;
  /** At least one person was saved: the lists behind the dialog are read again. */
  onSaved: () => void;
}) {
  const { t } = useTranslation();
  const [contractId, setContractId] = useState('');
  const [personIds, setPersonIds] = useState<string[]>([]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [failures, setFailures] = useState<FailedPerson[]>([]);

  useEffect(() => {
    if (!isOpen) return;
    // With several contracts the user chooses on purpose; with one there is nothing to choose.
    setContractId(person?.contractId ?? (contracts.length === 1 ? contracts[0].id : ''));
    setPersonIds([]);
    setFailures([]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, person]);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const targetIds = person ? [person.id] : personIds;
    if (isSubmitting || !contractId || targetIds.length === 0) return;
    setIsSubmitting(true);
    setFailures([]);

    const failed: Array<{ id: string; code: string }> = [];
    for (const id of targetIds) {
      try {
        await setPersonContractorContract(id, contractId);
      } catch (err) {
        failed.push({ id, code: err instanceof PersonError ? err.code : 'unknown' });
      }
    }

    if (failed.length < targetIds.length) onSaved();
    if (failed.length === 0) {
      setIsSubmitting(false);
      onClose();
      return;
    }
    // The failed people stay chosen; their names come from the person summary.
    const names = new Map<string, string>(person ? [[person.id, person.name]] : []);
    if (!person) {
      try {
        for (const summary of await getPersonSummaries(failed.map((item) => item.id))) names.set(summary.id, personDisplayName(summary));
      } catch {
        // The reason of each failure is still shown, under «…».
      }
    }
    setPersonIds(failed.map((item) => item.id));
    setFailures(failed.map((item) => ({ ...item, name: names.get(item.id) ?? '…' })));
    setIsSubmitting(false);
  };

  return (
    <Dialog isOpen={isOpen} onClose={onClose} onRequestClose={onClose} width={520}>
      <h4 className="mb-4">
        {person ? withObjectName(t('contractors.persons.changeTitle'), person.name) : t('contractors.persons.addTitle')}
      </h4>

      <form onSubmit={handleSubmit}>
        <FormContainer>
          {failures.length > 0 && (
            <Alert type="danger" className="mb-4">
              <p className="mb-1">{t('contractors.persons.failed')}</p>
              <ul className="list-disc ps-5">
                {failures.map((item) => (
                  <li key={item.id}>{`${item.name}: ${t(`persons.errors.${item.code}`)}`}</li>
                ))}
              </ul>
            </Alert>
          )}

          <FormItem label={t('contractors.persons.contract')} htmlFor="contractorPersonContract" asterisk>
            <SearchableSelect
              id="contractorPersonContract"
              value={contractId}
              required
              onChange={(value) => setContractId(value)}
            >
              <option value="">{t('contractors.persons.chooseContract')}</option>
              {contracts.map((contract) => (
                <option key={contract.id} value={contract.id}>
                  {contractorContractLabel(contract)}{contract.isActive ? '' : ` — ${t('contractors.persons.inactiveContract')}`}
                </option>
              ))}
            </SearchableSelect>
          </FormItem>

          <FormItem label={t('contractors.persons.people')} htmlFor="contractorPersonPeople" asterisk>
            {person ? (
              <Input id="contractorPersonPeople" value={person.name} disabled />
            ) : (
              <PersonPickerField id="contractorPersonPeople" mode="multiple" required title={t('contractors.persons.people')}
                profileKey="contractor-person-picker" value={personIds} onChange={setPersonIds} />
            )}
          </FormItem>

          <p className="mb-5 text-xs text-gray-500 dark:text-gray-400">{t('contractors.persons.assignHint')}</p>

          <Button variant="solid" block type="submit" loading={isSubmitting}>
            {isSubmitting ? t('contractors.persons.saving') : t('contractors.persons.save')}
          </Button>
        </FormContainer>
      </form>
    </Dialog>
  );
}
