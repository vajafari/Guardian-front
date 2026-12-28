import { useTranslation } from 'react-i18next';
import { HiOutlineTrash } from 'react-icons/hi';
import type { MasterAccessPrimerResetPeriod } from '../types/buildingDoor';
import type { CalendarListItem } from '../types/calendar';
import type { AccessGroupListItem } from '../types/guardianControllerAccessGroup';
import { hhmmToTimeNumber, timeNumberToHHMM } from '../utils/calendarTime';
import { createCloseCalendarRow, type CloseCalendarRow, type DoorAccessFeature } from '../utils/doorAccessFeature';
import { CheckTile } from './FormSection';
import { MultiSelectDropdown } from './MultiSelectDropdown';
import { SearchableSelect } from './SearchableSelect';
import { Button, FormItem, Input } from './ui';

const RESET_PERIOD_NEVER: MasterAccessPrimerResetPeriod = 1;
const RESET_PERIOD_DURATION: MasterAccessPrimerResetPeriod = 2;
const RESET_PERIOD_OPTIONS: readonly MasterAccessPrimerResetPeriod[] = [1, 2, 3, 4];
const HEADER_CELL_CLASS = 'px-2 py-2 text-start font-semibold text-gray-500 dark:text-gray-400';

interface DoorAccessFeatureFieldsProps {
  value: DoorAccessFeature;
  onChange: (value: DoorAccessFeature) => void;
  /** The general calendars; the calendar of a space is not for a door. */
  calendars: readonly CalendarListItem[];
  accessGroups: readonly AccessGroupListItem[];
}

/** «ویژگی ویژه درب» of the door form: the calendars that keep the door open or closed, or the groups that must enter first. */
export function DoorAccessFeatureFields({ value, onChange, calendars, accessGroups }: DoorAccessFeatureFieldsProps) {
  const { t } = useTranslation();
  const change = (patch: Partial<DoorAccessFeature>) => onChange({ ...value, ...patch });
  const changeCloseRow = (rowId: string, patch: Partial<CloseCalendarRow>) =>
    change({ closeRows: value.closeRows.map((row) => (row.rowId === rowId ? { ...row, ...patch } : row)) });
  const groupOptions = accessGroups.map((group) => ({ value: group.id, label: group.title }));
  const calendarOptions = calendars.map((calendar) => ({ value: calendar.id, label: calendar.title }));

  return (
    <>
      <FormItem label={t('buildingDoors.fields.accessFeature')} htmlFor="doorAccessFeature" className="@sm:col-span-2">
        <SearchableSelect id="doorAccessFeature" value={value.kind} onChange={(kind) => change({ kind: kind as DoorAccessFeature['kind'] })} allowEmpty={false}>
          <option value="none">{t('buildingDoors.accessFeatures.none')}</option>
          <option value="calendar">{t('buildingDoors.accessFeatures.calendar')}</option>
          <option value="masterAccessPrimer">{t('buildingDoors.accessFeatures.masterAccessPrimer')}</option>
        </SearchableSelect>
        <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">{t('buildingDoors.accessFeatureHint')}</p>
      </FormItem>

      {value.kind === 'calendar' && (
        <>
          <FormItem label={t('buildingDoors.fields.openCalendars')} htmlFor="doorOpenCalendars" className="@sm:col-span-2">
            <MultiSelectDropdown id="doorOpenCalendars" inline options={calendarOptions} selectedValues={value.openCalendarIds}
              onChange={(openCalendarIds) => change({ openCalendarIds })} />
          </FormItem>

          <div className="min-w-0 @sm:col-span-2">
            <div className="mb-2 text-sm font-semibold">{t('buildingDoors.fields.closeCalendars')}</div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-gray-200 text-start dark:border-gray-700">
                    <th className={HEADER_CELL_CLASS}>{t('buildingDoors.fields.calendar')}</th>
                    <th className={HEADER_CELL_CLASS}>{t('buildingDoors.fields.accessGroup')}</th>
                    <th className="w-10 px-2 py-2" />
                  </tr>
                </thead>
                <tbody>
                  {value.closeRows.map((row) => (
                    <tr key={row.rowId} className="border-b border-gray-100 last:border-0 dark:border-gray-800">
                      <td className="px-2 py-1">
                        <SearchableSelect aria-label={t('buildingDoors.fields.calendar')} options={calendarOptions} value={row.calendarId}
                          required={!!row.accessGroupId} allowEmpty onChange={(calendarId) => changeCloseRow(row.rowId, { calendarId })} />
                      </td>
                      <td className="px-2 py-1">
                        <SearchableSelect aria-label={t('buildingDoors.fields.accessGroup')} options={groupOptions} value={row.accessGroupId}
                          required={!!row.calendarId} allowEmpty onChange={(accessGroupId) => changeCloseRow(row.rowId, { accessGroupId })} />
                      </td>
                      <td className="px-2 py-1">
                        <Button type="button" variant="plain" size="xs" icon={<HiOutlineTrash />} aria-label={t('common.delete')}
                          onClick={() => change({ closeRows: value.closeRows.filter((other) => other.rowId !== row.rowId) })} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Button type="button" size="sm" className="mt-2" onClick={() => change({ closeRows: [...value.closeRows, createCloseCalendarRow()] })}>
              {t('buildingDoors.addRow')}
            </Button>
          </div>
        </>
      )}

      {value.kind === 'masterAccessPrimer' && (
        <>
          <FormItem label={t('buildingDoors.fields.masterAccessPrimerGroups')} htmlFor="doorMasterGroups" className="@sm:col-span-2">
            <MultiSelectDropdown id="doorMasterGroups" inline options={groupOptions} selectedValues={value.masterGroupIds}
              onChange={(masterGroupIds) => change({ masterGroupIds })} />
          </FormItem>
          <FormItem label={t('buildingDoors.fields.masterAccessPrimerResetPeriod')} htmlFor="doorResetPeriod">
            <SearchableSelect id="doorResetPeriod" value={value.resetPeriod} allowEmpty={false}
              onChange={(period) => change({ resetPeriod: Number(period) as MasterAccessPrimerResetPeriod })}>
              {RESET_PERIOD_OPTIONS.map((period) => <option key={period} value={period}>{t(`buildingDoors.resetPeriods.${period}`)}</option>)}
            </SearchableSelect>
          </FormItem>

          {value.resetPeriod !== RESET_PERIOD_NEVER && (
            <FormItem label={t('buildingDoors.fields.masterAccessPrimerResetTime')} htmlFor="doorResetTime">
              {value.resetPeriod === RESET_PERIOD_DURATION ? (
                <div className="flex items-center gap-2">
                  <Input id="doorResetTime" type="number" min={0} value={Math.floor(value.resetTime / 100)} placeholder={t('buildingDoors.fields.hours')}
                    onChange={(event) => change({ resetTime: Number(event.target.value) * 100 + (value.resetTime % 100) })} />
                  <Input type="number" min={0} max={59} value={value.resetTime % 100} placeholder={t('buildingDoors.fields.minutes')}
                    aria-label={t('buildingDoors.fields.minutes')}
                    onChange={(event) => change({ resetTime: Math.floor(value.resetTime / 100) * 100 + Number(event.target.value) })} />
                </div>
              ) : (
                <Input id="doorResetTime" type="time" value={timeNumberToHHMM(value.resetTime)}
                  onChange={(event) => change({ resetTime: hhmmToTimeNumber(event.target.value) })} />
              )}
            </FormItem>
          )}

          <CheckTile checked={value.toggleMode} onChange={(toggleMode) => change({ toggleMode })}>
            {t('buildingDoors.fields.masterAccessPrimerToggleMode')}
          </CheckTile>
          <CheckTile checked={value.applyToEnterOnly} onChange={(applyToEnterOnly) => change({ applyToEnterOnly })}>
            {t('buildingDoors.fields.masterAccessPrimerApplyToEnterOnly')}
          </CheckTile>
        </>
      )}
    </>
  );
}
