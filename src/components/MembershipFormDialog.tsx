import { useEffect, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { addMembership } from '../api/membershipService';
import { getMembershipSetting } from '../api/rsvSettingService';
import { searchBuildingSpaces } from '../api/buildingSpaceService';
import { searchBuildingUnitsByBuilding } from '../api/buildingUnitService';
import { MembershipError, type MembershipErrorCode } from '../types/membership';
import type { MembershipPlan } from '../types/rsvSetting';
import type { PersonAndDeviceOperationResult } from '../types/guardianControllerBoard';
import type { BuildingSpace } from '../types/buildingSpace';
import type { BuildingUnit } from '../types/buildingUnit';
import { Alert, Button, Dialog, FormContainer, FormItem, Input } from './ui';
import { DateInput } from './DateInput';
import { PersonPickerField } from './PersonPickerField';
import { SearchableSelect } from './SearchableSelect';

interface MembershipFormDialogProps {
  isOpen: boolean;
  onClose: () => void;
  onSaved: (results: PersonAndDeviceOperationResult[]) => void;
}

function MembershipFormBody({ onClose, onSaved }: Omit<MembershipFormDialogProps, 'isOpen'>) {
  const { t } = useTranslation();
  const [spaces, setSpaces] = useState<BuildingSpace[]>([]);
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
    searchBuildingSpaces({ spaceNatures: [2], isActive: true }).then((spacesResult) => {
      setSpaces(spacesResult.filter((space) => space.isMembershipEnabled));
    });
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
            <SearchableSelect
              id="membershipSpace"
              value={buildingSpaceId}
              onChange={(value) => handleSpaceChange(value)}
              required
            >
              <option value="">—</option>
              {spaces.map((space) => (
                <option key={space.id} value={space.id}>
                  {space.title}
                </option>
              ))}
            </SearchableSelect>
          </FormItem>
          <FormItem label={t('memberships.fields.plan')} htmlFor="membershipPlan">
            <SearchableSelect
              id="membershipPlan"
              value={membershipPlanId}
              onChange={(value) => setMembershipPlanId(value)}
              required
            >
              <option value="">—</option>
              {plans.map((plan) => (
                <option key={plan.id} value={plan.id}>
                  {plan.title}
                </option>
              ))}
            </SearchableSelect>
          </FormItem>
          <FormItem label={t('memberships.fields.person')} htmlFor="membershipPerson">
            <PersonPickerField id="membershipPerson" mode="single" required title={t('memberships.fields.person')}
              profileKey="membership-person" value={personId ? [personId] : []} onChange={(ids) => setPersonId(ids[0] ?? '')} />
          </FormItem>
          <FormItem label={t('memberships.fields.unit')} htmlFor="membershipUnit">
            <SearchableSelect
              id="membershipUnit"
              value={buildingUnitId}
              onChange={(value) => setBuildingUnitId(value)}
              required
            >
              <option value="">—</option>
              {units.map((unit) => (
                <option key={unit.id} value={unit.id}>
                  {unit.title}
                </option>
              ))}
            </SearchableSelect>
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
