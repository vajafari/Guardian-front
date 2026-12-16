import { useEffect, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { saveElevatorFloorBuildingSpaces } from '../api/elevatorService';
import { searchBuildingSpaces } from '../api/buildingSpaceService';
import { ElevatorError, type ElevatorErrorCode } from '../types/elevator';
import type { BuildingSpace } from '../types/buildingSpace';
import { Alert, Button, Dialog, FormContainer, FormItem } from './ui';
import { BuildingPlacePickerField, type BuildingPlace } from './BuildingPlacePickerField';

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
  const [places, setPlaces] = useState<BuildingPlace[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<ElevatorErrorCode | null>(null);

  useEffect(() => {
    if (isOpen && elevatorFloorId) {
      setError(null);
      // The current spaces by id until their titles are read.
      setPlaces(currentBuildingSpaceIds.map((id) => ({ id, label: '…' })));
      setIsLoading(true);
      searchBuildingSpaces({ buildingIds: [buildingId] })
        .then((spaces) => {
          const byId = new Map(spaces.map((space: BuildingSpace) => [space.id, space]));
          setPlaces(currentBuildingSpaceIds.map((id) => {
            const space = byId.get(id);
            return { id, label: space?.title ?? '…', detail: space ? t(`buildingSpaces.spaceTypes.${space.spaceType}`) : undefined };
          }));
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
      await saveElevatorFloorBuildingSpaces(elevatorFloorId, places.map(({ id }) => id));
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
            <BuildingPlacePickerField id="elevatorFloorBuildingSpaces" kind="space" mode="multiple" buildingId={buildingId}
              value={places} onChange={setPlaces} title={t('elevators.floorBuildingSpaces.spaces')} profileKey="elevator-floor-space-picker"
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
