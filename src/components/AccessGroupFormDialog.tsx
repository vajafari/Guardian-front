import { useEffect, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { HiOutlineTrash } from 'react-icons/hi';
import { getFirstUnusedAccessGroupNumber, saveAccessGroup } from '../api/guardianControllerAccessGroupService';
import { getAllAccessLevels } from '../api/guardianControllerAccessLevelService';
import { getAllCalendars } from '../api/calendarService';
import { searchPersonsByFullName } from '../api/personService';
import { listAllCars } from '../api/carService';
import { AccessGroupError, type AccessGroupErrorCode, type AccessGroupFullInfo } from '../types/guardianControllerAccessGroup';
import type { AccessLevelListItem } from '../types/guardianControllerAccessLevel';
import type { CalendarListItem } from '../types/calendar';
import type { PersonSummary } from '../types/person';
import type { CarFullInfo } from '../types/car';
import { Alert, Button, Dialog, FormContainer, FormItem, Input } from './ui';
import { MultiSelectDropdown } from './MultiSelectDropdown';
import { isolateLtr } from '../utils/dateTime';
import { plateDisplayText } from '../utils/carPlate';

interface AccessGroupFormDialogProps {
  isOpen: boolean;
  accessGroup: AccessGroupFullInfo | null;
  onClose: () => void;
  onSaved: () => void;
}

interface AccessDataRow {
  rowId: string;
  accessLevelId: string;
  calendarId: string;
}

function createEmptyAccessDataRow(): AccessDataRow {
  return { rowId: crypto.randomUUID(), accessLevelId: '', calendarId: '' };
}

export function AccessGroupFormDialog({ isOpen, accessGroup, onClose, onSaved }: AccessGroupFormDialogProps) {
  const { t } = useTranslation();
  const [accessGroupNumber, setAccessGroupNumber] = useState('');
  const [title, setTitle] = useState('');
  const [isActive, setIsActive] = useState(true);
  const [accessDataRows, setAccessDataRows] = useState<AccessDataRow[]>([createEmptyAccessDataRow()]);
  const [personIds, setPersonIds] = useState<string[]>([]);
  const [carIds, setCarIds] = useState<string[]>([]);

  const [accessLevels, setAccessLevels] = useState<AccessLevelListItem[]>([]);
  const [calendars, setCalendars] = useState<CalendarListItem[]>([]);
  const [persons, setPersons] = useState<PersonSummary[]>([]);
  const [cars, setCars] = useState<CarFullInfo[]>([]);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<AccessGroupErrorCode | null>(null);

  const isEdit = accessGroup !== null;

  const reset = () => {
    setAccessGroupNumber(accessGroup ? String(accessGroup.accessGroupNumber) : '');
    setTitle(accessGroup?.title ?? '');
    setIsActive(accessGroup?.isActive ?? true);
    setAccessDataRows(
      accessGroup && accessGroup.accessGroupAccessDataFullInfo.length > 0
        ? accessGroup.accessGroupAccessDataFullInfo.map((row) => ({ rowId: crypto.randomUUID(), accessLevelId: row.accessLevelId, calendarId: row.calendarId }))
        : [createEmptyAccessDataRow()],
    );
    setPersonIds(accessGroup ? accessGroup.accessGroupPersonsFullInfo.map((row) => row.personId) : []);
    setCarIds(accessGroup ? accessGroup.accessGroupCarsFullInfo.map((row) => row.carId) : []);
    setError(null);
  };

  useEffect(() => {
    if (isOpen) {
      reset();
      Promise.all([getAllAccessLevels(), getAllCalendars(), searchPersonsByFullName('', { itemsPerPage: 500 }), listAllCars()]).then(
        ([accessLevelsResult, calendarsResult, personsResult, carsResult]) => {
          setAccessLevels(accessLevelsResult);
          setCalendars(calendarsResult);
          setPersons(personsResult);
          setCars(carsResult);
        },
      );
      if (!accessGroup) {
        getFirstUnusedAccessGroupNumber()
          .then((n) => setAccessGroupNumber(String(n)))
          .catch(() => {
            // Non-critical — the field stays empty and editable if this fails.
          });
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, accessGroup]);

  const updateAccessDataRow = (rowId: string, patch: Partial<AccessDataRow>) => {
    setAccessDataRows((rows) => rows.map((row) => (row.rowId === rowId ? { ...row, ...patch } : row)));
  };
  const addAccessDataRow = () => setAccessDataRows((rows) => [...rows, createEmptyAccessDataRow()]);
  const removeAccessDataRow = (rowId: string) => setAccessDataRows((rows) => rows.filter((row) => row.rowId !== rowId));

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    setIsSubmitting(true);

    try {
      await saveAccessGroup(
        {
          id: accessGroup?.id ?? crypto.randomUUID(),
          accessGroupNumber: Number(accessGroupNumber),
          title,
          isActive,
          accessGroupAccessData: accessDataRows
            .filter((row) => row.accessLevelId && row.calendarId)
            .map((row) => ({ accessLevelId: row.accessLevelId, calendarId: row.calendarId })),
          accessGroupPersons: personIds.map((personId) => ({ personId })),
          accessGroupCars: carIds.map((carId) => ({ carId })),
        },
        isEdit,
      );
      onSaved();
      onClose();
    } catch (err) {
      setError(err instanceof AccessGroupError ? err.code : 'unknown');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog isOpen={isOpen} onClose={onClose} onRequestClose={onClose} width={860}>
      <h4 className="mb-4">{isEdit ? t('accessGroups.editTitle') : t('accessGroups.addTitle')}</h4>

      <form onSubmit={handleSubmit}>
        <FormContainer>
          {error && (
            <Alert type="danger" className="mb-4">
              {t(`accessGroups.errors.${error}`)}
            </Alert>
          )}

          <div className="grid grid-cols-3 gap-3">
            <FormItem label={t('accessGroups.fields.accessGroupNumber')} htmlFor="accessGroupNumber">
              <Input
                id="accessGroupNumber"
                type="number"
                value={accessGroupNumber}
                onChange={(event) => setAccessGroupNumber(event.target.value)}
                disabled={isEdit}
                required
              />
            </FormItem>
            <FormItem label={t('accessGroups.fields.title')} htmlFor="accessGroupTitle">
              <Input id="accessGroupTitle" value={title} onChange={(event) => setTitle(event.target.value)} required />
            </FormItem>
            <div className="flex items-end pb-2">
              <label className="flex items-center gap-2 text-sm text-gray-600 dark:text-gray-300 select-none">
                <input type="checkbox" checked={isActive} onChange={(event) => setIsActive(event.target.checked)} className="accent-primary" />
                {t('accessGroups.fields.isActive')}
              </label>
            </div>
          </div>

          <div className="mt-4">
            <div className="text-sm font-semibold mb-2">{t('accessGroups.fields.accessData')}</div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-gray-200 dark:border-gray-700 text-start">
                    <th className="py-2 px-2 text-start font-semibold text-gray-500 dark:text-gray-400">{t('accessGroups.fields.accessLevel')}</th>
                    <th className="py-2 px-2 text-start font-semibold text-gray-500 dark:text-gray-400">{t('accessGroups.fields.calendar')}</th>
                    <th className="py-2 px-2 w-10" />
                  </tr>
                </thead>
                <tbody>
                  {accessDataRows.map((row) => (
                    <tr key={row.rowId} className="border-b border-gray-100 dark:border-gray-800 last:border-0">
                      <td className="py-1 px-2">
                        <select
                          className="input"
                          value={row.accessLevelId}
                          onChange={(event) => updateAccessDataRow(row.rowId, { accessLevelId: event.target.value })}
                          required
                        >
                          <option value="">—</option>
                          {accessLevels.map((level) => (
                            <option key={level.id} value={level.id}>
                              {level.title}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="py-1 px-2">
                        <select
                          className="input"
                          value={row.calendarId}
                          onChange={(event) => updateAccessDataRow(row.rowId, { calendarId: event.target.value })}
                          required
                        >
                          <option value="">—</option>
                          {calendars.map((calendar) => (
                            <option key={calendar.id} value={calendar.id}>
                              {calendar.title}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="py-1 px-2">
                        <Button type="button" variant="plain" size="xs" icon={<HiOutlineTrash />} onClick={() => removeAccessDataRow(row.rowId)} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Button type="button" size="sm" className="mt-2" onClick={addAccessDataRow}>
              {t('accessGroups.addRow')}
            </Button>
          </div>

          <div className="grid grid-cols-2 gap-3 mt-4">
            <FormItem label={t('accessGroups.fields.persons')} htmlFor="accessGroupPersons">
              <MultiSelectDropdown
                id="accessGroupPersons"
                options={persons.map((person) => ({ value: person.id, label: [person.firstName, person.lastName].filter(Boolean).join(' ') }))}
                selectedValues={personIds}
                onChange={setPersonIds}
              />
            </FormItem>
            <FormItem label={t('accessGroups.fields.cars')} htmlFor="accessGroupCars">
              <MultiSelectDropdown
                id="accessGroupCars"
                options={cars.map((car) => ({ value: car.id, label: `${car.title} — ${isolateLtr(plateDisplayText(car.plateString))}` }))}
                selectedValues={carIds}
                onChange={setCarIds}
              />
            </FormItem>
          </div>

          <Button variant="solid" block type="submit" loading={isSubmitting} className="mt-5">
            {isSubmitting ? t('accessGroups.saving') : t('accessGroups.save')}
          </Button>
        </FormContainer>
      </form>
    </Dialog>
  );
}
