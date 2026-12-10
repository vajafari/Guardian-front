import { useEffect, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { addMembership } from '../api/membershipService';
import { getMembershipSetting } from '../api/rsvSettingService';
import { searchBuildingSpaces } from '../api/buildingSpaceService';
import { searchBuildingUnitsByBuilding } from '../api/buildingUnitService';
import { searchPersonsByFullName } from '../api/personService';
import { MembershipError, type MembershipErrorCode } from '../types/membership';
import type { MembershipPlan } from '../types/rsvSetting';
import type { PersonAndDeviceOperationResult } from '../types/guardianControllerBoard';
import type { BuildingSpace } from '../types/buildingSpace';
import type { BuildingUnit } from '../types/buildingUnit';
import type { PersonSummary } from '../types/person';
import { Alert, Button, Dialog, FormContainer, FormItem, Input } from './ui';
import { DateInput } from './DateInput';

interface MembershipFormDialogProps {
  isOpen: boolean;
  onClose: () => void;
  onSaved: (results: PersonAndDeviceOperationResult[]) => void;
}

function MembershipFormBody({ onClose, onSaved }: Omit<MembershipFormDialogProps, 'isOpen'>) {
  const { t } = useTranslation();
  const [spaces, setSpaces] = useState<BuildingSpace[]>([]);
  const [persons, setPersons] = useState<PersonSummary[]>([]);
  const [units, setUnits] = useState<BuildingUnit[]>([]);
  const [plans, setPlans] = useState<MembershipPlan[]>([]);

  const [buildingSpaceId, setBuildingSpaceId] = useState('');
  const [membershipPlanId, setMembershipPlanId] = useState('');
  const [personId, setPersonId] = useState('');
  const [buildingUnitId, setBuildingUnitId] = useState('');
  const [startDate, setStartDate] = useState('');
  const [description, setDescription] = useState('');

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<MembershipErrorCode | null>(null);

  useEffect(() => {
    Promise.all([searchBuildingSpaces({ spaceNatures: [2], isActive: true }), searchPersonsByFullName('', { itemsPerPage: 500 })]).then(
      ([spacesResult, personsResult]) => {
        setSpaces(spacesResult.filter((space) => space.isMembershipEnabled));
        setPersons(personsResult);
      },
    );
  }, []);

  const handleSpaceChange = (spaceId: string) => {
    setBuildingSpaceId(spaceId);
    setMembershipPlanId('');
    setBuildingUnitId('');
    setPlans([]);
    setUnits([]);
    const space = spaces.find((row) => row.id === spaceId);
    if (!space) return;
    searchBuildingUnitsByBuilding(space.buildingId).then(setUnits);
    getMembershipSetting(spaceId).then((setting) => setPlans((setting?.membershipPlans ?? []).filter((plan) => plan.isActive)));
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    setIsSubmitting(true);
    try {
      const results = await addMembership({
        buildingSpaceId,
        membershipPlanId,
        personId,
        buildingUnitId,
        startDate,
        description: description.trim() || null,
      });
      onSaved(results);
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
          <FormItem label={t('memberships.fields.space')} htmlFor="membershipSpace">
            <select id="membershipSpace" className="input" value={buildingSpaceId} onChange={(event) => handleSpaceChange(event.target.value)} required>
              <option value="">—</option>
              {spaces.map((space) => (
                <option key={space.id} value={space.id}>
                  {space.title}
                </option>
              ))}
            </select>
          </FormItem>
          <FormItem label={t('memberships.fields.plan')} htmlFor="membershipPlan">
            <select id="membershipPlan" className="input" value={membershipPlanId} onChange={(event) => setMembershipPlanId(event.target.value)} required>
              <option value="">—</option>
              {plans.map((plan) => (
                <option key={plan.id} value={plan.id}>
                  {plan.title}
                </option>
              ))}
            </select>
          </FormItem>
          <FormItem label={t('memberships.fields.person')} htmlFor="membershipPerson">
            <select id="membershipPerson" className="input" value={personId} onChange={(event) => setPersonId(event.target.value)} required>
              <option value="">—</option>
              {persons.map((person) => (
                <option key={person.id} value={person.id}>
                  {[person.firstName, person.lastName].filter(Boolean).join(' ')}
                </option>
              ))}
            </select>
          </FormItem>
          <FormItem label={t('memberships.fields.unit')} htmlFor="membershipUnit">
            <select id="membershipUnit" className="input" value={buildingUnitId} onChange={(event) => setBuildingUnitId(event.target.value)} required>
              <option value="">—</option>
              {units.map((unit) => (
                <option key={unit.id} value={unit.id}>
                  {unit.title}
                </option>
              ))}
            </select>
          </FormItem>
          <FormItem label={t('memberships.fields.startDate')} htmlFor="membershipStartDate">
            <DateInput id="membershipStartDate" value={startDate} onChange={setStartDate} required />
          </FormItem>
          <FormItem label={t('memberships.fields.description')} htmlFor="membershipDescription">
            <Input id="membershipDescription" value={description} onChange={(event) => setDescription(event.target.value)} />
          </FormItem>
        </div>
        <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">{t('memberships.managerHint')}</p>
        <Button variant="solid" block type="submit" loading={isSubmitting} className="mt-5">
          {t('memberships.save')}
        </Button>
      </FormContainer>
    </form>
  );
}

export function MembershipFormDialog({ isOpen, onClose, onSaved }: MembershipFormDialogProps) {
  const { t } = useTranslation();
  return (
    <Dialog isOpen={isOpen} onClose={onClose} onRequestClose={onClose} width={760}>
      <h4 className="mb-4">{t('memberships.addTitle')}</h4>
      {isOpen && <MembershipFormBody onClose={onClose} onSaved={onSaved} />}
    </Dialog>
  );
}
