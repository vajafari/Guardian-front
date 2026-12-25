import { useEffect, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { saveElevatorFloorBuildingUnits } from '../api/elevatorService';
import { searchBuildingUnitsByBuilding } from '../api/buildingUnitService';
import { ElevatorError, type ElevatorErrorCode } from '../types/elevator';
import type { BuildingUnit } from '../types/buildingUnit';
import { Alert, Button, Dialog, FormContainer, FormItem } from './ui';
import { BuildingPlacePickerField, type BuildingPlace } from './BuildingPlacePickerField';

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
  const [places, setPlaces] = useState<BuildingPlace[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<ElevatorErrorCode | null>(null);

  useEffect(() => {
    if (isOpen && elevatorFloorId) {
      setError(null);
      // The current units by id until their titles are read.
      setPlaces(currentBuildingUnitIds.map((id) => ({ id, label: '…' })));
      setIsLoading(true);
      searchBuildingUnitsByBuilding(buildingId)
        .then((units) => {
          const titles = new Map(units.map((unit: BuildingUnit) => [unit.id, String(unit.title)]));
          setPlaces(currentBuildingUnitIds.map((id) => ({ id, label: titles.get(id) ?? '…' })));
        })
        .catch(() => {})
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
      await saveElevatorFloorBuildingUnits(elevatorFloorId, places.map(({ id }) => id));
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
            <BuildingPlacePickerField id="elevatorFloorBuildingUnits" kind="unit" mode="multiple" buildingId={buildingId}
              value={places} onChange={setPlaces} title={t('elevators.floorBuildingUnits.units')} profileKey="elevator-floor-unit-picker"
              disabled={isLoading} />
          </FormItem>

          <Button variant="solid" block type="submit" loading={isSubmitting || isLoading} disabled={isLoading}>
            {isSubmitting ? t('elevators.saving') : t('elevators.save')}
          </Button>
        </FormContainer>
      </form>
    </Dialog>
  );
}
