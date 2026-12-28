import { useTranslation } from 'react-i18next';
import type { AccessLevelDoors } from '../hooks/useAccessLevelDoors';
import { COUNTING_IO_TYPE_OPTIONS, type CountingDoorFullInfo, type CountingIoType } from '../types/countingDoor';
import { isDoorCounted } from '../utils/countingDoors';
import { Alert, FormItem } from './ui';
import { MultiSelectDropdown } from './MultiSelectDropdown';
import { SearchableSelect } from './SearchableSelect';

interface CountingDoorsFieldProps {
  id: string;
  /** Of the chosen access level (`useAccessLevelDoors`). */
  accessLevelId: string;
  levelDoors: AccessLevelDoors;
  /** The saved counting doors: they keep their names while the level's doors are read, and when they cannot be read. */
  savedDoors: readonly CountingDoorFullInfo[];
  selectedIds: string[];
  onChange: (doorIds: string[]) => void;
  /** The chosen counted direction: a door that it never counts is named in a warning. */
  countingIoType: CountingIoType;
  /** There is nothing to choose, e.g. the only door of the level is taken by itself. */
  disabled?: boolean;
}

/**
 * «درب‌های شمارش» of a temporary access or a space, chosen from the doors of its access level: only passes of these doors take from the
 * traffic count. It spans the row of a `FormSection`.
 */
export function CountingDoorsField({ id, accessLevelId, levelDoors, savedDoors, selectedIds, onChange, countingIoType, disabled }: CountingDoorsFieldProps) {
  const { t, i18n } = useTranslation();
  const { doors, failed } = levelDoors;
  const boardOfDoor = new Map([...savedDoors, ...(doors ?? [])].map((door) => [door.doorId, door.deviceId]));
  const boardCount = new Set(selectedIds.map((doorId) => boardOfDoor.get(doorId))).size;
  const options = doors
    ? doors.map((door) => {
        const title = `${door.deviceTitle} — ${door.doorTitle} (${t(`countingDoors.ioTypes.${door.doorIoType}`)})`;
        return { value: door.doorId, label: door.doorIsActive ? title : t('accessLevels.picker.inactive', { title }) };
      })
    : savedDoors.map((door) => ({ value: door.doorId, label: `${door.deviceTitle} — ${door.doorTitle}` }));
  const isReading = doors === null && !failed;
  const uncounted = (doors ?? []).filter((door) => selectedIds.includes(door.doorId) && !isDoorCounted(door, countingIoType));

  return (
    <FormItem label={t('countingDoors.doors')} htmlFor={id} className="@sm:col-span-2">
      <MultiSelectDropdown id={id} inline disabled={disabled || isReading || options.length === 0} options={options} selectedValues={selectedIds} onChange={onChange}
        emptyText={!accessLevelId ? t('countingDoors.chooseLevelFirst') : isReading ? t('countingDoors.loading') : options.length === 0 ? t('countingDoors.noDoors') : undefined} />
      {failed && <Alert type="warning" showIcon className="mt-3">{t('countingDoors.loadError')}</Alert>}
      {uncounted.length > 0 && (
        <Alert type="warning" showIcon className="mt-3">
          {t('countingDoors.uncountedDoors', {
            ioType: t(`countingDoors.ioTypes.${countingIoType}`),
            doors: uncounted.map((door) => door.doorTitle).join(i18n.dir() === 'rtl' ? '، ' : ', '),
          })}
        </Alert>
      )}
      <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
        {t('countingDoors.hint')}
        {boardCount > 1 && ` ${t('countingDoors.severalBoardsHint')}`}
      </p>
    </FormItem>
  );
}

interface CountingIoTypeFieldProps {
  id: string;
  value: CountingIoType;
  onChange: (ioType: CountingIoType) => void;
}

/** «نوع تردد» of a traffic count: which passes of the counting doors take from it. */
export function CountingIoTypeField({ id, value, onChange }: CountingIoTypeFieldProps) {
  const { t } = useTranslation();
  return (
    <FormItem label={t('countingDoors.ioType')} htmlFor={id}>
      <SearchableSelect id={id} value={value} onChange={(nextValue) => onChange(Number(nextValue) as CountingIoType)} allowEmpty={false}>
        {COUNTING_IO_TYPE_OPTIONS.map((ioType) => (
          <option key={ioType} value={ioType}>{t(`countingDoors.ioTypes.${ioType}`)}</option>
        ))}
      </SearchableSelect>
      <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">{t('countingDoors.ioTypeHint')}</p>
    </FormItem>
  );
}
