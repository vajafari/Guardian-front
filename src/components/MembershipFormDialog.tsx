import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { addMembership } from '../api/membershipService';
import { getMembershipSetting } from '../api/rsvSettingService';
import { useMembershipContractEndWarning } from '../hooks/useMembershipContractEndWarning';
import { useSharedSpaceOptions } from '../hooks/useSharedSpaceOptions';
import { MembershipError, type MembershipErrorCode } from '../types/membership';
import type { MembershipPlan } from '../types/rsvSetting';
import type { PersonAndDeviceOperationResult } from '../types/guardianControllerBoard';
import { Alert, Button, Dialog, FormContainer, FormItem, Input } from './ui';
import { BuildingPlacePickerField, type BuildingPlace } from './BuildingPlacePickerField';
import { DateInput } from './DateInput';
import { MembershipContractEndAlert } from './MembershipContractEndAlert';
import { PersonPickerField } from './PersonPickerField';
import { SearchableSelect } from './SearchableSelect';

interface MembershipFormDialogProps {
  isOpen: boolean;
  onClose: () => void;
  onSaved: (results: PersonAndDeviceOperationResult[]) => void;
}

function MembershipFormBody({ onClose, onSaved }: Omit<MembershipFormDialogProps, 'isOpen'>) {
  const { t } = useTranslation();
  const spaces = useSharedSpaceOptions('isMembershipEnabled');
  const [plans, setPlans] = useState<MembershipPlan[]>([]);

  const [buildingSpaceId, setBuildingSpaceId] = useState('');
  const [membershipPlanId, setMembershipPlanId] = useState('');
  const [personId, setPersonId] = useState('');
  const [unit, setUnit] = useState<BuildingPlace | null>(null);
  const [startDate, setStartDate] = useState('');
  const [description, setDescription] = useState('');

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<MembershipErrorCode | null>(null);

  const payload = {
    buildingSpaceId,
    membershipPlanId,
    personId,
    buildingUnitId: unit?.id ?? '',
    startDate,
    description: description.trim() || null,
  };
  const { warning, confirmSave } = useMembershipContractEndWarning(payload, false);

  const handleSpaceChange = (spaceId: string) => {
    setBuildingSpaceId(spaceId);
    setMembershipPlanId('');
    setPlans([]);
    if (!spaceId) return;
    getMembershipSetting(spaceId).then((setting) => setPlans((setting?.membershipPlans ?? []).filter((plan) => plan.isActive)));
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    if (!unit) return;
    setIsSubmitting(true);
    try {
      if (!(await confirmSave())) return;
      const results = await addMembership(payload);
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
        {warning && <MembershipContractEndAlert warning={warning} isPaid={plans.some((plan) => plan.id === membershipPlanId && plan.price > 0)} />}
        <div className="grid grid-cols-2 gap-3">
          <FormItem label={t('memberships.fields.space')} htmlFor="membershipSpace">
            <SearchableSelect id="membershipSpace" options={spaces} value={buildingSpaceId} onChange={handleSpaceChange} required />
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
            <BuildingPlacePickerField id="membershipUnit" kind="unit" required title={t('memberships.fields.unit')}
              profileKey="membership-unit" value={unit ? [unit] : []} onChange={([place]) => setUnit(place ?? null)} />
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
          {t(warning ? 'memberships.saveWithWarning' : 'memberships.save')}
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
