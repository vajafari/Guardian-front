import { useEffect, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { saveElevatorFloorBuildingSpaces } from '../api/elevatorService';
import { searchBuildingSpaces } from '../api/buildingSpaceService';
import { ElevatorError, type ElevatorErrorCode } from '../types/elevator';
import type { BuildingSpace } from '../types/buildingSpace';
import { Alert, Button, Dialog, FormContainer, FormItem } from './ui';
import { MultiSelectDropdown } from './MultiSelectDropdown';

interface ElevatorFloorBuildingSpacesDialogProps {
  isOpen: boolean;
  elevatorFloorId: string | null;
  floorTitle: string;
  buildingId: string;
  currentBuildingSpaceIds: string[];
  onClose: () => void;
  onSaved: () => void;
}

export function ElevatorFloorBuildingSpacesDialog({
  isOpen,
  elevatorFloorId,
  floorTitle,
  buildingId,
  currentBuildingSpaceIds,
  onClose,
  onSaved,
}: ElevatorFloorBuildingSpacesDialogProps) {
  const { t } = useTranslation();
  const [spaces, setSpaces] = useState<BuildingSpace[]>([]);
  const [buildingSpaceIds, setBuildingSpaceIds] = useState<string[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<ElevatorErrorCode | null>(null);

  useEffect(() => {
    if (isOpen && elevatorFloorId) {
      setError(null);
      setBuildingSpaceIds(currentBuildingSpaceIds);
      setIsLoading(true);
      searchBuildingSpaces({ buildingIds: [buildingId] })
        .then(setSpaces)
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
      await saveElevatorFloorBuildingSpaces(elevatorFloorId, buildingSpaceIds);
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
      <h4 className="mb-4">{t('elevators.floorBuildingSpaces.title', { floor: floorTitle })}</h4>

      <form onSubmit={handleSubmit}>
        <FormContainer>
          {error && (
            <Alert type="danger" className="mb-4">
              {t(`elevators.errors.${error}`)}
            </Alert>
          )}

          <FormItem label={t('elevators.floorBuildingSpaces.spaces')} htmlFor="elevatorFloorBuildingSpaces">
            <MultiSelectDropdown
              id="elevatorFloorBuildingSpaces"
              options={spaces.map((space) => ({ value: space.id, label: space.title }))}
              selectedValues={buildingSpaceIds}
              onChange={setBuildingSpaceIds}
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
