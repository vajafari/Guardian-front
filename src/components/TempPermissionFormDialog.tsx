import { useEffect, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { saveTempPermission } from '../api/tempPermissionService';
import { searchPersonsByFullName } from '../api/personService';
import { listLocations } from '../api/locationService';
import { TempPermissionError, type TempPermissionErrorCode } from '../types/tempPermission';
import type { PersonSummary } from '../types/person';
import type { Location } from '../types/location';
import { Alert, Button, Dialog, FormContainer, FormItem, Input } from './ui';

interface TempPermissionFormDialogProps {
  isOpen: boolean;
  onClose: () => void;
  onSaved: () => void;
}

function personLabel(person: PersonSummary): string {
  return [person.firstName, person.lastName].filter(Boolean).join(' ') || person.personNumberOnDevice.toString();
}

export function TempPermissionFormDialog({ isOpen, onClose, onSaved }: TempPermissionFormDialogProps) {
  const { t } = useTranslation();
  const [personId, setPersonId] = useState('');
  const [locationId, setLocationId] = useState('');
  const [startDateTime, setStartDateTime] = useState('');
  const [endDateTime, setEndDateTime] = useState('');
  const [description, setDescription] = useState('');
  const [persons, setPersons] = useState<PersonSummary[]>([]);
  const [locations, setLocations] = useState<Location[]>([]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<TempPermissionErrorCode | null>(null);

  const reset = () => {
    setPersonId('');
    setLocationId('');
    setStartDateTime('');
    setEndDateTime('');
    setDescription('');
    setError(null);
  };

  useEffect(() => {
    if (isOpen) {
      reset();
      Promise.all([searchPersonsByFullName('', { itemsPerPage: 500 }), listLocations()]).then(([personsResult, locationsResult]) => {
        setPersons(personsResult);
        setLocations(locationsResult);
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    setIsSubmitting(true);

    try {
      await saveTempPermission({
        personId,
        locationId,
        startDateTime,
        endDateTime,
        description: description || null,
        accessGroupDataInJson: JSON.stringify({ elevatorFloorIds: [] }),
      });
      onSaved();
      onClose();
    } catch (err) {
      setError(err instanceof TempPermissionError ? err.code : 'unknown');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog isOpen={isOpen} onClose={onClose} onRequestClose={onClose} width={560}>
      <h4 className="mb-4">{t('tempPermissions.addTitle')}</h4>

      <form onSubmit={handleSubmit}>
        <FormContainer>
          {error && (
            <Alert type="danger" className="mb-4">
              {t(`tempPermissions.errors.${error}`)}
            </Alert>
          )}

          <div className="grid grid-cols-2 gap-3">
            <FormItem label={t('tempPermissions.fields.person')} htmlFor="tempPermissionPerson">
              <select id="tempPermissionPerson" className="input" value={personId} onChange={(event) => setPersonId(event.target.value)} required>
                <option value="">—</option>
                {persons.map((person) => (
                  <option key={person.id} value={person.id}>
                    {personLabel(person)}
                  </option>
                ))}
              </select>
            </FormItem>
            <FormItem label={t('tempPermissions.fields.location')} htmlFor="tempPermissionLocation">
              <select id="tempPermissionLocation" className="input" value={locationId} onChange={(event) => setLocationId(event.target.value)} required>
                <option value="">—</option>
                {locations.map((location) => (
                  <option key={location.id} value={location.id}>
                    {location.title}
                  </option>
                ))}
              </select>
            </FormItem>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <FormItem label={t('tempPermissions.fields.startDateTime')} htmlFor="tempPermissionStart">
              <Input
                id="tempPermissionStart"
                type="datetime-local"
                value={startDateTime}
                onChange={(event) => setStartDateTime(event.target.value)}
                required
              />
            </FormItem>
            <FormItem label={t('tempPermissions.fields.endDateTime')} htmlFor="tempPermissionEnd">
              <Input
                id="tempPermissionEnd"
                type="datetime-local"
                value={endDateTime}
                onChange={(event) => setEndDateTime(event.target.value)}
                required
              />
            </FormItem>
          </div>

          <FormItem label={t('tempPermissions.fields.description')} htmlFor="tempPermissionDescription">
            <Input id="tempPermissionDescription" textArea rows={2} value={description} onChange={(event) => setDescription(event.target.value)} />
          </FormItem>

          <Button variant="solid" block type="submit" loading={isSubmitting}>
            {isSubmitting ? t('tempPermissions.saving') : t('tempPermissions.save')}
          </Button>
        </FormContainer>
      </form>
    </Dialog>
  );
}
