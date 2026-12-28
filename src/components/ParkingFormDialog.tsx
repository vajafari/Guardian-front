import { useEffect, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { searchBuildings } from '../api/buildingService';
import { addParking, updateParking } from '../api/parkingService';
import type { Building } from '../types/building';
import { ParkingError, type Parking, type ParkingErrorCode } from '../types/parking';
import { Alert, Button, Dialog, FormContainer, FormItem, Input } from './ui';
import { withObjectName } from '../utils/objectTitle';
import { SearchableSelect } from './SearchableSelect';

interface ParkingFormDialogProps {
  isOpen: boolean;
  parking: Parking | null;
  onClose: () => void;
  onSaved: () => void;
}

export function ParkingFormDialog({ isOpen, parking, onClose, onSaved }: ParkingFormDialogProps) {
  const { t } = useTranslation();
  const [title, setTitle] = useState('');
  const [buildingId, setBuildingId] = useState('');
  const [buildings, setBuildings] = useState<Building[]>([]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<ParkingErrorCode | null>(null);

  const isEdit = parking !== null;

  const reset = () => {
    setTitle(parking?.title ?? '');
    setBuildingId(parking?.buildingId ?? '');
    setError(null);
  };

  useEffect(() => {
    if (isOpen) {
      reset();
      searchBuildings().then(setBuildings);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, parking]);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    setIsSubmitting(true);

    const payload = {
      id: parking?.id ?? crypto.randomUUID(),
      buildingId,
      title,
    };

    try {
      if (isEdit) {
        await updateParking(payload);
      } else {
        await addParking(payload);
      }
      onSaved();
      onClose();
    } catch (err) {
      setError(err instanceof ParkingError ? err.code : 'unknown');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog isOpen={isOpen} onClose={onClose} onRequestClose={onClose} width={480}>
      <h4 className="mb-4">{isEdit ? withObjectName(t('parkings.editTitle'), parking?.title) : t('parkings.addTitle')}</h4>

      <form onSubmit={handleSubmit}>
        <FormContainer>
          {error && (
            <Alert type="danger" className="mb-4">
              {t(`parkings.errors.${error}`)}
            </Alert>
          )}

          <FormItem label={t('parkings.fields.title')} htmlFor="parkingTitle">
            <Input id="parkingTitle" value={title} onChange={(event) => setTitle(event.target.value)} required />
          </FormItem>

          <FormItem label={t('parkings.fields.building')} htmlFor="parkingBuilding">
            <SearchableSelect id="parkingBuilding" value={buildingId} onChange={setBuildingId} required
              options={buildings.map((building) => ({ value: building.id, label: building.title }))} />
          </FormItem>

          <Button variant="solid" block type="submit" loading={isSubmitting}>
            {isSubmitting ? t('parkings.saving') : t('parkings.save')}
          </Button>
        </FormContainer>
      </form>
    </Dialog>
  );
}
