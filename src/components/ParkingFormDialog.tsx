import { useEffect, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { addParking, updateParking } from '../api/parkingService';
import { listLocations } from '../api/locationService';
import { ParkingError, type Parking, type ParkingErrorCode } from '../types/parking';
import type { Location } from '../types/location';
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
  const [locationId, setLocationId] = useState('');
  const [locations, setLocations] = useState<Location[]>([]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<ParkingErrorCode | null>(null);

  const isEdit = parking !== null;

  const reset = () => {
    setTitle(parking?.title ?? '');
    setLocationId(parking?.locationId ?? '');
    setError(null);
  };

  useEffect(() => {
    if (isOpen) {
      reset();
      listLocations().then(setLocations);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, parking]);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    setIsSubmitting(true);

    const payload = {
      id: parking?.id ?? crypto.randomUUID(),
      locationId,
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

          <FormItem label={t('parkings.fields.location')} htmlFor="parkingLocation">
            <SearchableSelect
              id="parkingLocation"
              value={locationId}
              onChange={(value) => setLocationId(value)}
              required
            >
              <option value="">—</option>
              {locations.map((location) => (
                <option key={location.id} value={location.id}>
                  {location.title}
                </option>
              ))}
            </SearchableSelect>
          </FormItem>

          <Button variant="solid" block type="submit" loading={isSubmitting}>
            {isSubmitting ? t('parkings.saving') : t('parkings.save')}
          </Button>
        </FormContainer>
      </form>
    </Dialog>
  );
}
