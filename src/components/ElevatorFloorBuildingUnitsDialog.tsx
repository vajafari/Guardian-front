import { useEffect, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { saveElevatorFloorBuildingUnits } from '../api/elevatorService';
import { searchBuildingUnitsByBuilding } from '../api/buildingUnitService';
import { ElevatorError, type ElevatorErrorCode } from '../types/elevator';
import type { BuildingUnit } from '../types/buildingUnit';
import { Alert, Button, Dialog, FormContainer, FormItem } from './ui';
import { MultiSelectDropdown } from './MultiSelectDropdown';

interface ElevatorFloorBuildingUnitsDialogProps {
  isOpen: boolean;
  elevatorFloorId: string | null;
  floorTitle: string;
  buildingId: string;
  currentBuildingUnitIds: string[];
  onClose: () => void;
  onSaved: () => void;
}

export function ElevatorFloorBuildingUnitsDialog({
  isOpen,
  elevatorFloorId,
  floorTitle,
  buildingId,
  currentBuildingUnitIds,
  onClose,
  onSaved,
}: ElevatorFloorBuildingUnitsDialogProps) {
  const { t } = useTranslation();
  const [units, setUnits] = useState<BuildingUnit[]>([]);
  const [buildingUnitIds, setBuildingUnitIds] = useState<string[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<ElevatorErrorCode | null>(null);

  useEffect(() => {
    if (isOpen && elevatorFloorId) {
      setError(null);
      setBuildingUnitIds(currentBuildingUnitIds);
      setIsLoading(true);
      searchBuildingUnitsByBuilding(buildingId)
        .then(setUnits)
        .finally(() => setIsLoading(false));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, elevatorFloorId]);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!elevatorFloorId) return;
    setError(null);
    setIsSubmitting(true);

    try {
      await saveElevatorFloorBuildingUnits(elevatorFloorId, buildingUnitIds);
      onSaved();
      onClose();
    } catch (err) {
      setError(err instanceof ElevatorError ? err.code : 'unknown');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog isOpen={isOpen} onClose={onClose} onRequestClose={onClose} width={520}>
      <h4 className="mb-4">{t('elevators.floorBuildingUnits.title', { floor: floorTitle })}</h4>

      <form onSubmit={handleSubmit}>
        <FormContainer>
          {error && (
            <Alert type="danger" className="mb-4">
              {t(`elevators.errors.${error}`)}
            </Alert>
          )}

          <FormItem label={t('elevators.floorBuildingUnits.units')} htmlFor="elevatorFloorBuildingUnits">
            <MultiSelectDropdown
              id="elevatorFloorBuildingUnits"
              options={units.map((unit) => ({ value: unit.id, label: String(unit.title) }))}
              selectedValues={buildingUnitIds}
              onChange={setBuildingUnitIds}
            />
          </FormItem>

          <Button variant="solid" block type="submit" loading={isSubmitting || isLoading} disabled={isLoading}>
            {isSubmitting ? t('elevators.saving') : t('elevators.save')}
          </Button>
        </FormContainer>
      </form>
    </Dialog>
  );
}
