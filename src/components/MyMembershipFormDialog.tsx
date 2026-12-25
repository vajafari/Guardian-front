import { useEffect, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { addMyMembership, getMyMembershipSpaces } from '../api/membershipService';
import { getMyContracts } from '../api/contractService';
import { MembershipError, type MembershipErrorCode, type MembershipStatus, type MyMembershipSpace } from '../types/membership';
import type { MyContract } from '../types/contract';
import { Alert, Button, Dialog, FormContainer, FormItem, Input } from './ui';
import { DateInput } from './DateInput';
import { todayIsoDate } from '../utils/dateTime';
import { SearchableSelect } from './SearchableSelect';

interface MyMembershipFormDialogProps {
  isOpen: boolean;
  onClose: () => void;
  onSaved: (status: MembershipStatus) => void;
}

function MyMembershipFormBody({ onClose, onSaved }: Omit<MyMembershipFormDialogProps, 'isOpen'>) {
  const { t } = useTranslation();
  const [spaces, setSpaces] = useState<MyMembershipSpace[]>([]);
  const [contracts, setContracts] = useState<MyContract[]>([]);

  const [buildingSpaceId, setBuildingSpaceId] = useState('');
  const [membershipPlanId, setMembershipPlanId] = useState('');
  const [contractId, setContractId] = useState('');
  const [personId, setPersonId] = useState('');
  const [startDate, setStartDate] = useState('');
  const [description, setDescription] = useState('');

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<MembershipErrorCode | null>(null);

  useEffect(() => {
    Promise.all([getMyMembershipSpaces(), getMyContracts()]).then(([spacesResult, contractsResult]) => {
      setSpaces(spacesResult);
      setContracts(contractsResult);
    });
  }, []);

  const selectedSpace = spaces.find((space) => space.buildingSpaceId === buildingSpaceId);
  const contractsOfBuilding = contracts.filter((contract) => contract.buildingId === selectedSpace?.buildingId && contract.buildingUnitId);
  const selectedContract = contracts.find((contract) => contract.id === contractId);
  const today = todayIsoDate();

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    if (!selectedContract?.buildingUnitId) return;
    setIsSubmitting(true);
    try {
      const status = await addMyMembership({
        buildingSpaceId,
        membershipPlanId,
        personId,
        buildingUnitId: selectedContract.buildingUnitId,
        startDate,
        description: description.trim() || null,
      });
      onSaved(status);
      onClose();
    } catch (err) {
      setError(err instanceof MembershipError ? err.code : 'unknown');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit}>
      <FormContainer>
        {error && (
          <Alert type="danger" className="mb-4">
            {t(`memberships.errors.${error}`)}
          </Alert>
        )}
        <div className="grid grid-cols-2 gap-3">
          <FormItem label={t('memberships.fields.space')} htmlFor="myMembershipSpace">
            <SearchableSelect
              id="myMembershipSpace"
              value={buildingSpaceId}
              onChange={(value) => {
                setBuildingSpaceId(value);
                setMembershipPlanId('');
                setContractId('');
                setPersonId('');
              }}
              required
            >
              <option value="">—</option>
              {spaces.map((space) => (
                <option key={space.buildingSpaceId} value={space.buildingSpaceId}>
                  {space.buildingSpaceTitle}
                </option>
              ))}
            </SearchableSelect>
          </FormItem>
          <FormItem label={t('memberships.fields.plan')} htmlFor="myMembershipPlan">
            <SearchableSelect
              id="myMembershipPlan"
              value={membershipPlanId}
              onChange={(value) => setMembershipPlanId(value)}
              required
            >
              <option value="">—</option>
              {(selectedSpace?.membershipPlans ?? []).map((plan) => (
                <option key={plan.id} value={plan.id}>
                  {plan.title}
                </option>
              ))}
            </SearchableSelect>
          </FormItem>
          <FormItem label={t('memberships.fields.unit')} htmlFor="myMembershipUnit">
            <SearchableSelect
              id="myMembershipUnit"
              value={contractId}
              onChange={(value) => {
                setContractId(value);
                setPersonId('');
              }}
              required
            >
              <option value="">—</option>
              {contractsOfBuilding.map((contract) => (
                <option key={contract.id} value={contract.id}>
                  {contract.buildingUnitTitle}
                </option>
              ))}
            </SearchableSelect>
          </FormItem>
          <FormItem label={t('memberships.fields.person')} htmlFor="myMembershipPerson">
            <SearchableSelect
              id="myMembershipPerson"
              value={personId}
              onChange={(value) => setPersonId(value)}
              required
            >
              <option value="">—</option>
              {(selectedContract?.contractPersonsFullInfo ?? []).map((person) => (
                <option key={person.personId} value={person.personId}>
                  {[person.firstName, person.lastName].filter(Boolean).join(' ')}
                </option>
              ))}
            </SearchableSelect>
          </FormItem>
          <FormItem label={t('memberships.fields.startDate')} htmlFor="myMembershipStartDate">
            <DateInput id="myMembershipStartDate" min={today} value={startDate} onChange={setStartDate} required />
          </FormItem>
          <FormItem label={t('memberships.fields.description')} htmlFor="myMembershipDescription">
            <Input id="myMembershipDescription" value={description} onChange={(event) => setDescription(event.target.value)} />
          </FormItem>
        </div>
        <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">{t('myMemberships.hint')}</p>
        <Button variant="solid" block type="submit" loading={isSubmitting} className="mt-5">
          {t('myMemberships.submit')}
        </Button>
      </FormContainer>
    </form>
  );
}

export function MyMembershipFormDialog({ isOpen, onClose, onSaved }: MyMembershipFormDialogProps) {
  const { t } = useTranslation();
  return (
    <Dialog isOpen={isOpen} onClose={onClose} onRequestClose={onClose} width={760}>
      <h4 className="mb-4">{t('myMemberships.addTitle')}</h4>
      {isOpen && <MyMembershipFormBody onClose={onClose} onSaved={onSaved} />}
    </Dialog>
  );
}
