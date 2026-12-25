import { useMemo, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { HiOutlineUsers } from 'react-icons/hi';
import { addLocation, updateLocation } from '../api/locationService';
import { LocationError, type Location, type LocationErrorCode, type LocationPayload, type LocationPeopleChanges } from '../types/location';
import { getLocationSubtreeIds } from '../utils/locationHierarchy';
import { Alert, Button, FormContainer, FormItem, Input } from './ui';
import { SearchableSelect } from './SearchableSelect';

interface LocationFormProps {
  location?: Location;
  parentLocation?: Location;
  locations: Location[];
  readOnly?: boolean;
  onCancel: () => void;
  onSaved: () => void;
  onPeople?: () => void;
  peopleChanges?: LocationPeopleChanges;
}

export function LocationForm({
  location, parentLocation, locations, readOnly = false, onCancel, onSaved, onPeople, peopleChanges,
}: LocationFormProps) {
  const { t } = useTranslation();
  const [title, setTitle] = useState(location?.title ?? '');
  const [locationNumber, setLocationNumber] = useState(location ? String(location.locationNumber) : '');
  const [description, setDescription] = useState(location?.description ?? '');
  const [parentLocationId, setParentLocationId] = useState(location?.parentLocationId ?? parentLocation?.id ?? '');
  const [isAutoSyncDisabled, setIsAutoSyncDisabled] = useState(location?.isAutoSyncDisabled ?? false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<LocationErrorCode | null>(null);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (readOnly || isSubmitting) return;
    setError(null);
    setIsSubmitting(true);

    const payload: LocationPayload = {
      id: location?.id ?? crypto.randomUUID(),
      locationNumber: Number(locationNumber),
      title,
      description: description || null,
      parentLocationId: (parentLocation?.id ?? parentLocationId) || null,
      isAutoSyncDisabled,
      personLocations: [],
      buildingUnitLocations: [],
      buildingSpaceLocations: [],
    };

    try {
      if (location) {
        await updateLocation(payload, peopleChanges);
      } else {
        await addLocation(payload);
      }
      onSaved();
    } catch (err) {
      setError(err instanceof LocationError ? err.code : 'unknown');
    } finally {
      setIsSubmitting(false);
    }
  };

  const parentOptions = useMemo(() => {
    if (!location) return locations;
    const excluded = getLocationSubtreeIds(locations, location.id);
    return locations.filter((candidate) => !excluded.has(candidate.id));
  }, [location, locations]);
  const missingParent = parentLocationId && !parentOptions.some((candidate) => candidate.id === parentLocationId);

  return (
    <form onSubmit={handleSubmit}>
      {error && (
        <Alert type="danger" className="mb-4">
          {t(`locations.errors.${error}`)}
        </Alert>
      )}

      <fieldset disabled={readOnly || isSubmitting} className="min-w-0">
        <FormContainer className={location ? 'grid gap-x-5 @xl:grid-cols-2' : undefined}>
          <div className={location ? 'contents' : 'grid grid-cols-2 gap-3'}>
            <FormItem label={t('locations.fields.locationNumber')} htmlFor="locationNumber">
              <Input
                id="locationNumber"
                type="number"
                value={locationNumber}
                onChange={(event) => setLocationNumber(event.target.value)}
                required
              />
            </FormItem>
            <FormItem label={t('locations.fields.title')} htmlFor="locationTitle">
              <Input id="locationTitle" value={title} onChange={(event) => setTitle(event.target.value)} required />
            </FormItem>
          </div>

          <FormItem label={t('locations.fields.parentLocationId')} htmlFor="locationParent">
            {parentLocation ? (
              <Input id="locationParent" value={parentLocation.title} readOnly />
            ) : (
              <SearchableSelect
                id="locationParent"
                value={parentLocationId}
                onChange={(value) => setParentLocationId(value)}
              >
                <option value="">—</option>
                {missingParent && <option value={parentLocationId} disabled>{t('locations.currentParent')}</option>}
                {parentOptions.map((candidate) => (
                  <option key={candidate.id} value={candidate.id}>{candidate.title}</option>
                ))}
              </SearchableSelect>
            )}
          </FormItem>

          <FormItem label={t('locations.fields.description')} htmlFor="locationDescription" className={location ? '@xl:col-span-2' : undefined}>
            <Input
              id="locationDescription"
              textArea
              rows={2}
              value={description}
              onChange={(event) => setDescription(event.target.value)}
            />
          </FormItem>

          <label className="flex items-center gap-2 text-sm text-gray-600 dark:text-gray-300 select-none mb-5">
            <input
              type="checkbox"
              checked={isAutoSyncDisabled}
              onChange={(event) => setIsAutoSyncDisabled(event.target.checked)}
              className="accent-primary"
            />
            {t('locations.fields.isAutoSyncDisabled')}
          </label>
        </FormContainer>
      </fieldset>
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-gray-200 pt-4 dark:border-gray-700">
        {onPeople && (
          <div className="flex flex-wrap items-center gap-3">
            <Button type="button" icon={<HiOutlineUsers />} disabled={isSubmitting} onClick={onPeople}>
              {t(readOnly ? 'locations.people.viewButton' : 'locations.people.editButton')}
            </Button>
            {peopleChanges && (
              <span className="text-sm text-gray-600 dark:text-gray-300" role="status">{t('locations.people.pending')}</span>
            )}
          </div>
        )}
        {!readOnly && (
          <div className="ms-auto flex flex-wrap gap-2">
            <Button type="button" disabled={isSubmitting} onClick={onCancel}>{t('common.cancel')}</Button>
            <Button variant="solid" type="submit" loading={isSubmitting}>
              {t(isSubmitting ? 'locations.saving' : 'locations.save')}
            </Button>
          </div>
        )}
      </div>
    </form>
  );
}
