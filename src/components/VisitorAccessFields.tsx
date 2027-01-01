import { useTranslation } from 'react-i18next';
import type { ElevatorFloorGroup } from '../utils/elevatorFloorGroups';
import { AccessLevelSelect } from './AccessLevelSelect';
import { ElevatorFloorChecklist } from './ElevatorFloorChecklist';
import { FormSection } from './FormSection';
import { FormContainer, FormItem } from './ui';

interface VisitorAccessFieldsProps {
  /** Start of the element ids. */
  id: string;
  /** Where the texts are: a unit or a space. */
  module: 'buildingUnits' | 'buildingSpaces';
  accessLevelId: string;
  savedAccessLevelTitle?: string | null;
  onAccessLevelChange: (accessLevelId: string) => void;
  floorGroups: readonly ElevatorFloorGroup[];
  elevatorFloorIds: readonly string[];
  onElevatorFloorsChange: (elevatorFloorIds: string[]) => void;
  disabled: boolean;
  areFloorsLoading: boolean;
  elevatorsFailed: boolean;
}

/** What the guests of a unit or a space get: their access level (without one nobody can be invited) and their elevator floors. */
export function VisitorAccessFields({
  id, module, accessLevelId, savedAccessLevelTitle, onAccessLevelChange, floorGroups, elevatorFloorIds, onElevatorFloorsChange,
  disabled, areFloorsLoading, elevatorsFailed,
}: VisitorAccessFieldsProps) {
  const { t } = useTranslation();
  return (
    <FormContainer className="space-y-4">
      <FormSection title={t(`${module}.formSections.access`)} disabled={disabled}>
        <FormItem label={t(`${module}.fields.visitorAccessLevel`)} htmlFor={`${id}AccessLevel`} className="@sm:col-span-2">
          <AccessLevelSelect id={`${id}AccessLevel`} value={accessLevelId} savedTitle={savedAccessLevelTitle} onChange={onAccessLevelChange} />
          <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">{t(`${module}.visitorAccessLevelHint`)}</p>
        </FormItem>
      </FormSection>
      <div>
        <p className="mb-3 text-sm text-gray-500 dark:text-gray-400">{t(`${module}.visitorElevatorFloorsHint`)}</p>
        <ElevatorFloorChecklist
          id={`${id}ElevatorFloors`}
          label={t(`${module}.fields.visitorElevatorFloors`)}
          groups={floorGroups}
          selectedIds={elevatorFloorIds}
          onChange={onElevatorFloorsChange}
          isLoading={areFloorsLoading}
          emptyText={t(`${module}.elevatorFloorsEmpty`)}
          notice={elevatorsFailed ? t(`${module}.elevatorsLoadError`) : null}
        />
      </div>
    </FormContainer>
  );
}
