import { useEffect, useId, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { HiOutlineTrash } from 'react-icons/hi';
import { getFirstUnusedAccessGroupNumber, saveAccessGroup } from '../api/guardianControllerAccessGroupService';
import { getAllAccessLevels } from '../api/guardianControllerAccessLevelService';
import { getAllCalendars } from '../api/calendarService';
import { listAllCars } from '../api/carService';
import { AccessGroupError, type AccessGroupErrorCode, type AccessGroupFullInfo } from '../types/guardianControllerAccessGroup';
import type { AccessLevelListItem } from '../types/guardianControllerAccessLevel';
import type { CalendarListItem } from '../types/calendar';
import type { CarFullInfo } from '../types/car';
import { Alert, Button, Dialog, FormContainer, FormItem, Input } from './ui';
import { MultiSelectDropdown } from './MultiSelectDropdown';
import { BuildingPlacePickerField, type BuildingPlace } from './BuildingPlacePickerField';
import { useMenuAccess } from '../context/useMenuAccess';
import { menuCodesForPath } from '../data/menuAccess';
import { useFormTabs } from '../hooks/useFormTabs';
import { isolateLtr } from '../utils/dateTime';
import { plateDisplayText } from '../utils/carPlate';
import { withObjectName } from '../utils/objectTitle';
import { SearchableSelect } from './SearchableSelect';
import { CheckTile, FormSection } from './FormSection';
import { FormTabList, FormTabPanel } from './FormTabs';

const ACCESS_GROUP_TABS = ['identity', 'rules', 'members'] as const;
const ERROR_TABS: Partial<Record<AccessGroupErrorCode, typeof ACCESS_GROUP_TABS[number]>> = {
  'title-invalid': 'identity',
  'number-invalid': 'identity',
  'number-duplicate': 'identity',
  'details-required': 'rules',
  'access-level-invalid': 'rules',
  'calendar-invalid': 'rules',
  'person-invalid': 'members',
  'car-invalid': 'members',
  'unit-invalid': 'members',
};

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
  const titleId = useId();
  const tabs = useFormTabs(titleId, ACCESS_GROUP_TABS);
  const { canAccess } = useMenuAccess();
  const canChooseUnits = canAccess(menuCodesForPath('/building-units'));
  const [accessGroupNumber, setAccessGroupNumber] = useState('');
  const [title, setTitle] = useState('');
  const [isActive, setIsActive] = useState(true);
  const [accessDataRows, setAccessDataRows] = useState<AccessDataRow[]>([createEmptyAccessDataRow()]);
  const [carIds, setCarIds] = useState<string[]>([]);
  const [units, setUnits] = useState<BuildingPlace[]>([]);

  const [accessLevels, setAccessLevels] = useState<AccessLevelListItem[]>([]);
  const [calendars, setCalendars] = useState<CalendarListItem[]>([]);
  const [cars, setCars] = useState<CarFullInfo[]>([]);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<AccessGroupErrorCode | null>(null);

  const isEdit = accessGroup !== null;

  const reset = () => {
    tabs.setActiveTab('identity');
    setAccessGroupNumber(accessGroup ? String(accessGroup.accessGroupNumber) : '');
    setTitle(accessGroup?.title ?? '');
    setIsActive(accessGroup?.isActive ?? true);
    setAccessDataRows(
      accessGroup && accessGroup.accessGroupAccessDataFullInfo.length > 0
        ? accessGroup.accessGroupAccessDataFullInfo.map((row) => ({ rowId: crypto.randomUUID(), accessLevelId: row.accessLevelId, calendarId: row.calendarId }))
        : [createEmptyAccessDataRow()],
    );
    setCarIds(accessGroup ? accessGroup.accessGroupCarsFullInfo.map((row) => row.carId) : []);
    setUnits((accessGroup?.accessGroupBuildingUnits ?? []).map(({ id, title, buildingTitle, floorTitle }) => ({
      id, label: title, detail: [buildingTitle, floorTitle].filter(Boolean).join(' · '),
    })));
    setError(null);
  };

  useEffect(() => {
    if (isOpen) {
      reset();
      Promise.all([getAllAccessLevels(), getAllCalendars(), listAllCars()]).then(
        ([accessLevelsResult, calendarsResult, carsResult]) => {
          setAccessLevels(accessLevelsResult);
          setCalendars(calendarsResult);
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
          // Older API versions still expect the visible manual members in a full edit payload.
          accessGroupPersons: accessGroup?.accessGroupPersonsFullInfo.map(({ personId }) => ({ personId })),
          preserveAccessGroupPersons: isEdit,
          accessGroupCars: carIds.map((carId) => ({ carId })),
          accessGroupBuildingUnitIds: canChooseUnits ? units.map(({ id }) => id) : undefined,
        },
        isEdit,
      );
      onSaved();
      onClose();
    } catch (err) {
      const code = err instanceof AccessGroupError ? err.code : 'unknown';
      setError(code);
      const tab = ERROR_TABS[code];
      if (tab) tabs.setActiveTab(tab);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog isOpen={isOpen} onClose={onClose} onRequestClose={onClose} width={860} aria={{ labelledby: titleId }}
      contentClassName="my-3 flex h-[min(35rem,calc(100dvh-1.5rem))] flex-col p-4 sm:px-6">
      <h4 id={titleId} className="mb-4 shrink-0 pe-9">{isEdit ? withObjectName(t('accessGroups.editTitle'), accessGroup?.title) : t('accessGroups.addTitle')}</h4>

      <form onSubmit={handleSubmit} onInvalid={tabs.revealInvalidField} className="flex min-h-0 flex-1 flex-col [&>[role=tablist]]:flex-wrap">
        <FormTabList state={tabs} labelledBy={titleId} label={(tab) => t(`accessGroups.tabs.${tab}`)} />
        <FormContainer size="sm" className="flex min-h-0 flex-1 flex-col">
          {error && (
            <Alert type="danger" className="mb-3 shrink-0">
              {t(`accessGroups.errors.${error}`)}
            </Alert>
          )}

          <FormTabPanel state={tabs} tab="identity">
            <FormSection title={t('accessGroups.identitySection')}>
              <FormItem label={t('accessGroups.fields.title')} htmlFor="accessGroupTitle" className="@sm:col-span-2" asterisk>
                <Input id="accessGroupTitle" value={title} onChange={(event) => setTitle(event.target.value)} required />
              </FormItem>
              <FormItem label={t('accessGroups.fields.accessGroupNumber')} htmlFor="accessGroupNumber" asterisk>
                <Input
                  id="accessGroupNumber"
                  type="number"
                  value={accessGroupNumber}
                  onChange={(event) => setAccessGroupNumber(event.target.value)}
                  disabled={isEdit}
                  required
                />
              </FormItem>
              <CheckTile checked={isActive} onChange={setIsActive}>{t('accessGroups.fields.isActive')}</CheckTile>
            </FormSection>
          </FormTabPanel>

          <FormTabPanel state={tabs} tab="rules">
            <FormSection title={t('accessGroups.fields.accessData')}>
              <div className="min-w-0 overflow-x-auto @sm:col-span-2">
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
                          <SearchableSelect
                            aria-label={t('accessGroups.fields.accessLevel')}
                            value={row.accessLevelId}
                            onChange={(value) => updateAccessDataRow(row.rowId, { accessLevelId: value })}
                            required
                          >
                            <option value="">—</option>
                            {accessLevels.map((level) => (
                              <option key={level.id} value={level.id}>
                                {level.title}
                              </option>
                            ))}
                          </SearchableSelect>
                        </td>
                        <td className="py-1 px-2">
                          <SearchableSelect
                            aria-label={t('accessGroups.fields.calendar')}
                            value={row.calendarId}
                            onChange={(value) => updateAccessDataRow(row.rowId, { calendarId: value })}
                            required
                          >
                            <option value="">—</option>
                            {calendars.map((calendar) => (
                              <option key={calendar.id} value={calendar.id}>
                                {calendar.title}
                              </option>
                            ))}
                          </SearchableSelect>
                        </td>
                        <td className="py-1 px-2">
                          <Button type="button" variant="plain" size="xs" icon={<HiOutlineTrash />}
                            aria-label={t('common.delete')} onClick={() => removeAccessDataRow(row.rowId)} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <Button type="button" size="sm" className="justify-self-start" onClick={addAccessDataRow}>
                {t('accessGroups.addRow')}
              </Button>
            </FormSection>
          </FormTabPanel>

          <FormTabPanel state={tabs} tab="members">
            <div className="space-y-4">
              {canChooseUnits && (
                <FormSection title={t('accessGroups.fields.units')}>
                  <FormItem label={t('buildingPlacePicker.unitTitle')} htmlFor="accessGroupUnits" className="col-span-full min-w-0">
                    <BuildingPlacePickerField id="accessGroupUnits" kind="unit" mode="multiple" title={t('accessGroups.fields.units')}
                      profileKey="access-group-units" value={units} onChange={setUnits} disabled={isSubmitting} showSelectedItems={false} />
                    {units.length > 0 && (
                      <div className="mt-2 max-h-40 overflow-auto rounded-lg border border-gray-200 dark:border-gray-700">
                        <table aria-label={t('accessGroups.fields.units')} className="w-full text-sm">
                          <thead className="sticky top-0 bg-gray-50 dark:bg-gray-800">
                            <tr>
                              <th scope="col" className="px-3 py-1.5 text-start">{t('buildingUnits.fields.title')}</th>
                              <th scope="col" className="px-3 py-1.5 text-start">{t('accessGroups.unitLocation')}</th>
                              <th scope="col" className="w-10"><span className="sr-only">{t('common.delete')}</span></th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-gray-200 dark:divide-gray-700">
                            {units.map((unit) => (
                              <tr key={unit.id}>
                                <td className="px-3 py-1.5">{unit.label}</td>
                                <td className="px-3 py-1.5 text-gray-500 dark:text-gray-400">{unit.detail || '—'}</td>
                                <td className="px-1 text-end">
                                  <Button type="button" variant="plain" size="xs" icon={<HiOutlineTrash />}
                                    aria-label={t('picker.remove', { name: unit.label })} disabled={isSubmitting}
                                    onClick={() => setUnits((current) => current.filter(({ id }) => id !== unit.id))} />
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                    <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">{t('accessGroups.unitAccessHint')}</p>
                  </FormItem>
                </FormSection>
              )}
              <FormSection title={t('accessGroups.fields.cars')}>
                <FormItem label={t('accessGroups.chooseCars')} htmlFor="accessGroupCars" className="col-span-full min-w-0">
                  <MultiSelectDropdown
                    id="accessGroupCars"
                    options={cars.map((car) => ({ value: car.id, label: `${car.title} — ${isolateLtr(plateDisplayText(car.plateString))}` }))}
                    selectedValues={carIds}
                    onChange={setCarIds}
                  />
                </FormItem>
              </FormSection>
            </div>
          </FormTabPanel>

          <div className="mt-3 shrink-0 border-t border-gray-200 pt-3 dark:border-gray-700">
            <Button variant="solid" block type="submit" loading={isSubmitting}>
              {isSubmitting ? t('accessGroups.saving') : t('accessGroups.save')}
            </Button>
          </div>
        </FormContainer>
      </form>
    </Dialog>
  );
}
