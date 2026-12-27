import { useEffect, useId, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { HiOutlineTrash } from 'react-icons/hi';
import { saveGuardianControllerDeviceDoor } from '../api/guardianControllerDeviceDoorService';
import { getAllCalendars } from '../api/calendarService';
import { getAllAccessGroups } from '../api/guardianControllerAccessGroupService';
import { searchDeviceDoorsByDevice } from '../api/deviceDoorBaseService';
import {
  GuardianControllerDeviceDoorError,
  type DoorCalendarMode,
  type GuardianControllerDeviceDoor,
  type GuardianControllerDeviceDoorErrorCode,
  type GuardianDoorType,
  type MasterAccessPrimerResetPeriod,
} from '../types/guardianControllerDeviceDoor';
import type { Device } from '../types/device';
import type { CalendarListItem } from '../types/calendar';
import type { AccessGroupListItem } from '../types/guardianControllerAccessGroup';
import { GUARDIAN_C3_CAPACITY, firstUnusedPortNumber } from '../utils/guardianControllerBoardCapacity';
import { hhmmToTimeNumber, timeNumberToHHMM } from '../utils/calendarTime';
import { Alert, Button, Dialog, FormContainer, FormItem, Input } from './ui';
import { CheckTile, FormSection } from './FormSection';
import { FormTabList, FormTabPanel } from './FormTabs';
import { MultiSelectDropdown } from './MultiSelectDropdown';
import { useFormTabs } from '../hooks/useFormTabs';
import { withObjectName } from '../utils/objectTitle';
import { SearchableSelect } from './SearchableSelect';

interface GuardianControllerDeviceDoorFormDialogProps {
  isOpen: boolean;
  deviceId: string;
  /** Candidate reader devices — every other device, never the door's own device (same convention as the generic door form). */
  readerDeviceOptions: Device[];
  door: GuardianControllerDeviceDoor | null;
  onClose: () => void;
  onSaved: () => void;
}

interface CloseCalendarRow {
  rowId: string;
  calendarId: string;
  accessGroupId: string;
}

function createEmptyCloseRow(): CloseCalendarRow {
  return { rowId: crypto.randomUUID(), calendarId: '', accessGroupId: '' };
}

const DOOR_TABS = ['details', 'accessFeature', 'accessLevels'] as const;
/** Errors that a field of the first tab does not explain; every other field error belongs to the details. */
const ACCESS_FEATURE_ERRORS: ReadonlySet<GuardianControllerDeviceDoorErrorCode> = new Set([
  'calendar-not-found', 'space-calendar-not-allowed', 'calendar-mode-invalid', 'open-close-same-calendar', 'close-needs-access-group',
  'open-can-not-have-access-group', 'conflicting-features', 'access-group-not-found', 'master-access-primer-reset-period-invalid',
  'master-access-primer-reset-time-invalid',
]);
const DOOR_TYPE_OPTIONS: GuardianDoorType[] = [1, 2, 3];
const PARKING_DOOR: GuardianDoorType = 3;
const OPEN_MODE: DoorCalendarMode = 1;
const CLOSE_MODE: DoorCalendarMode = 2;

type DoorAccessFeature = 'none' | 'calendar' | 'masterAccessPrimer';

const RESET_PERIOD_NEVER: MasterAccessPrimerResetPeriod = 1;
const RESET_PERIOD_DURATION: MasterAccessPrimerResetPeriod = 2;
const RESET_PERIOD_OPTIONS: MasterAccessPrimerResetPeriod[] = [1, 2, 3, 4];

export function GuardianControllerDeviceDoorFormDialog({
  isOpen,
  deviceId,
  readerDeviceOptions,
  door,
  onClose,
  onSaved,
}: GuardianControllerDeviceDoorFormDialogProps) {
  const { t } = useTranslation();
  const titleId = useId();
  const tabs = useFormTabs(titleId, DOOR_TABS);
  const [doorNumber, setDoorNumber] = useState('');
  const [title, setTitle] = useState('');
  const [isActive, setIsActive] = useState(true);
  const [readerDeviceId, setReaderDeviceId] = useState('');
  const [openDoorDelay, setOpenDoorDelay] = useState('3');
  const [doorType, setDoorType] = useState<GuardianDoorType>(1);
  const [doorHeldTimeoutInSecond, setDoorHeldTimeoutInSecond] = useState('');
  const [matchOnServerEnabled, setMatchOnServerEnabled] = useState(false);
  const [openCalendarIds, setOpenCalendarIds] = useState<string[]>([]);
  const [closeRows, setCloseRows] = useState<CloseCalendarRow[]>([createEmptyCloseRow()]);
  const [generalCalendars, setGeneralCalendars] = useState<CalendarListItem[]>([]);

  const [doorAccessFeature, setDoorAccessFeature] = useState<DoorAccessFeature>('none');
  const [masterAccessPrimerToggleMode, setMasterAccessPrimerToggleMode] = useState(false);
  const [masterAccessPrimerResetPeriod, setMasterAccessPrimerResetPeriod] = useState<MasterAccessPrimerResetPeriod>(3);
  const [masterAccessPrimerResetTime, setMasterAccessPrimerResetTime] = useState(0);
  const [masterAccessPrimerApplyToEnterOnly, setMasterAccessPrimerApplyToEnterOnly] = useState(true);
  const [masterAccessPrimerGroupIds, setMasterAccessPrimerGroupIds] = useState<string[]>([]);
  const [accessGroups, setAccessGroups] = useState<AccessGroupListItem[]>([]);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<GuardianControllerDeviceDoorErrorCode | null>(null);

  const isEdit = door !== null;

  const reset = () => {
    tabs.setActiveTab('details');
    setDoorNumber(door ? String(door.doorNumber) : '');
    setTitle(door?.title ?? '');
    setIsActive(door?.isActive ?? true);
    setReaderDeviceId(door?.readerDeviceId ?? '');
    setOpenDoorDelay(door ? String(door.openDoorDelay) : '3');
    setDoorType(door?.doorType ?? 1);
    setDoorHeldTimeoutInSecond(door?.doorHeldTimeoutInSecond != null ? String(door.doorHeldTimeoutInSecond) : '');
    setMatchOnServerEnabled(door?.matchOnServerEnabled ?? false);
    setOpenCalendarIds(door ? door.calendarCodesFullInfo.filter((row) => row.calendarMode === OPEN_MODE).map((row) => row.calendarId) : []);
    const existingCloseRows = door
      ? door.calendarCodesFullInfo
          .filter((row) => row.calendarMode === CLOSE_MODE)
          .map((row) => ({ rowId: crypto.randomUUID(), calendarId: row.calendarId, accessGroupId: row.accessGroupId ?? '' }))
      : [];
    setCloseRows(existingCloseRows.length > 0 ? existingCloseRows : [createEmptyCloseRow()]);
    setMasterAccessPrimerToggleMode(door?.masterAccessPrimerToggleMode ?? false);
    setMasterAccessPrimerResetPeriod(door?.masterAccessPrimerResetPeriod ?? 3);
    setMasterAccessPrimerResetTime(door?.masterAccessPrimerResetTime ?? 0);
    setMasterAccessPrimerApplyToEnterOnly(door?.masterAccessPrimerApplyToEnterOnly ?? true);
    setMasterAccessPrimerGroupIds(door ? door.masterAccessPrimerGroupsFullInfo.map((row) => row.accessGroupId) : []);
    setDoorAccessFeature(
      door && door.masterAccessPrimerGroupsFullInfo.length > 0
        ? 'masterAccessPrimer'
        : door && door.calendarCodesFullInfo.length > 0
          ? 'calendar'
          : 'none',
    );
    setError(null);
  };

  useEffect(() => {
    if (isOpen) {
      reset();
      getAllCalendars().then((calendars) => setGeneralCalendars(calendars.filter((calendar) => !calendar.buildingSpaceId)));
      getAllAccessGroups().then(setAccessGroups);
      if (!door) {
        searchDeviceDoorsByDevice(deviceId).then((existing) => {
          const firstFree = firstUnusedPortNumber(existing.map((d) => d.doorNumber), GUARDIAN_C3_CAPACITY.doorCount);
          if (firstFree) setDoorNumber(String(firstFree));
        });
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, door, deviceId]);

  const updateCloseRow = (rowId: string, patch: Partial<CloseCalendarRow>) => {
    setCloseRows((rows) => rows.map((row) => (row.rowId === rowId ? { ...row, ...patch } : row)));
  };
  const addCloseRow = () => setCloseRows((rows) => [...rows, createEmptyCloseRow()]);
  const removeCloseRow = (rowId: string) => setCloseRows((rows) => rows.filter((row) => row.rowId !== rowId));

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    setIsSubmitting(true);

    const isCalendarFeature = doorAccessFeature === 'calendar';
    const isMasterAccessPrimerFeature = doorAccessFeature === 'masterAccessPrimer';

    try {
      await saveGuardianControllerDeviceDoor(
        {
          id: door?.id ?? crypto.randomUUID(),
          deviceId,
          doorNumber: Number(doorNumber),
          title,
          isActive,
          readerDeviceId: readerDeviceId || null,
          readerCameraId: null,
          openDoorDelay: Number(openDoorDelay),
          doorType,
          masterAccessPrimerToggleMode: isMasterAccessPrimerFeature ? masterAccessPrimerToggleMode : false,
          masterAccessPrimerResetPeriod: isMasterAccessPrimerFeature ? masterAccessPrimerResetPeriod : 3,
          masterAccessPrimerResetTime: isMasterAccessPrimerFeature ? masterAccessPrimerResetTime : 0,
          masterAccessPrimerApplyToEnterOnly: isMasterAccessPrimerFeature ? masterAccessPrimerApplyToEnterOnly : true,
          matchOnServerEnabled: doorType === PARKING_DOOR && matchOnServerEnabled,
          doorHeldTimeoutInSecond: doorHeldTimeoutInSecond ? Number(doorHeldTimeoutInSecond) : null,
          calendarCodes: isCalendarFeature
            ? [
                ...openCalendarIds.map((calendarId) => ({ calendarMode: OPEN_MODE, calendarId, accessGroupId: null })),
                ...closeRows
                  .filter((row) => row.calendarId && row.accessGroupId)
                  .map((row) => ({ calendarMode: CLOSE_MODE, calendarId: row.calendarId, accessGroupId: row.accessGroupId })),
              ]
            : [],
          masterAccessPrimerGroups: isMasterAccessPrimerFeature
            ? masterAccessPrimerGroupIds.map((accessGroupId) => ({ accessGroupId }))
            : [],
        },
        isEdit,
      );
      onSaved();
      onClose();
    } catch (err) {
      const code = err instanceof GuardianControllerDeviceDoorError ? err.code : 'unknown';
      setError(code);
      if (code !== 'network-error' && code !== 'unknown') tabs.setActiveTab(ACCESS_FEATURE_ERRORS.has(code) ? 'accessFeature' : 'details');
    } finally {
      setIsSubmitting(false);
    }
  };

  const accessLevels = door?.accessLevelDoorsFullInfo ?? [];

  return (
    <Dialog isOpen={isOpen} onClose={onClose} onRequestClose={onClose} width={860} aria={{ labelledby: titleId }}
      contentClassName="my-3 flex h-[min(38rem,calc(100dvh-1.5rem))] flex-col p-4 sm:px-6">
      <h4 id={titleId} className="mb-4 shrink-0 pe-9">{isEdit ? withObjectName(t('guardianDoors.editTitle'), door?.title) : t('guardianDoors.addTitle')}</h4>

      <form onSubmit={handleSubmit} onInvalid={tabs.revealInvalidField} className="flex min-h-0 flex-1 flex-col [&>[role=tablist]]:flex-wrap">
        <FormTabList state={tabs} labelledBy={titleId} label={(tab) => t(`guardianDoors.tabs.${tab}`)} />
        <FormContainer size="sm" className="flex min-h-0 flex-1 flex-col">
          {error && (
            <Alert type="danger" className="mb-3 shrink-0">
              {t(`guardianDoors.errors.${error}`)}
            </Alert>
          )}

          <FormTabPanel state={tabs} tab="details">
            <FormSection title={t('guardianDoors.tabs.details')}>
              <FormItem label={t('guardianDoors.fields.title')} htmlFor="guardianDoorTitle" asterisk>
                <Input id="guardianDoorTitle" value={title} onChange={(event) => setTitle(event.target.value)} required />
              </FormItem>
              <FormItem label={t('guardianDoors.fields.doorNumber')} htmlFor="guardianDoorNumber" asterisk>
                <Input id="guardianDoorNumber" type="number" value={doorNumber} onChange={(event) => setDoorNumber(event.target.value)} disabled={isEdit} required />
              </FormItem>
              <FormItem label={t('guardianDoors.fields.readerDevice')} htmlFor="guardianDoorReader" asterisk>
                <SearchableSelect
                  id="guardianDoorReader"
                  value={readerDeviceId}
                  onChange={(value) => setReaderDeviceId(value)}
                  required
                >
                  <option value="">—</option>
                  {readerDeviceOptions.map((device) => (
                    <option key={device.id} value={device.id}>
                      {device.title}
                    </option>
                  ))}
                </SearchableSelect>
              </FormItem>
              <FormItem label={t('guardianDoors.fields.doorType')} htmlFor="guardianDoorType">
                <SearchableSelect id="guardianDoorType" value={doorType} onChange={(nextValue) => setDoorType(Number(nextValue) as GuardianDoorType)} allowEmpty={false}>
                  {DOOR_TYPE_OPTIONS.map((value) => (
                    <option key={value} value={value}>
                      {t(`guardianDoors.doorTypes.${value}`)}
                    </option>
                  ))}
                </SearchableSelect>
              </FormItem>
              <FormItem label={t('guardianDoors.fields.openDoorDelay')} htmlFor="guardianDoorOpenDelay" asterisk>
                <Input id="guardianDoorOpenDelay" type="number" value={openDoorDelay} onChange={(event) => setOpenDoorDelay(event.target.value)} required />
              </FormItem>
              <FormItem label={t('guardianDoors.fields.doorHeldTimeoutInSecond')} htmlFor="guardianDoorHeldTimeout">
                <Input
                  id="guardianDoorHeldTimeout"
                  type="number"
                  min={0}
                  value={doorHeldTimeoutInSecond}
                  onChange={(event) => setDoorHeldTimeoutInSecond(event.target.value)}
                  placeholder={t('guardianDoors.fields.doorHeldTimeoutDefault')}
                />
              </FormItem>
              <CheckTile checked={isActive} onChange={setIsActive}>{t('guardianDoors.fields.isActive')}</CheckTile>
              {/* Only a parking door asks the server: the board checks the person itself, then the server checks the car and the parking rules. */}
              {doorType === PARKING_DOOR && (
                <>
                  <CheckTile checked={matchOnServerEnabled} onChange={setMatchOnServerEnabled}>{t('guardianDoors.fields.matchOnServerEnabled')}</CheckTile>
                  <p className="text-xs text-gray-500 dark:text-gray-400 @sm:col-span-2">{t('guardianDoors.matchOnServerHint')}</p>
                </>
              )}
            </FormSection>
          </FormTabPanel>

          <FormTabPanel state={tabs} tab="accessFeature">
            <FormSection title={t('guardianDoors.tabs.accessFeature')}>
              <FormItem label={t('guardianDoors.fields.accessFeature')} htmlFor="guardianDoorAccessFeature" className="@sm:col-span-2">
                <SearchableSelect
                  id="guardianDoorAccessFeature"
                  value={doorAccessFeature}
                  onChange={(nextValue) => setDoorAccessFeature(nextValue as DoorAccessFeature)} allowEmpty={false}>
                  <option value="none">{t('guardianDoors.accessFeatures.none')}</option>
                  <option value="calendar">{t('guardianDoors.accessFeatures.calendar')}</option>
                  <option value="masterAccessPrimer">{t('guardianDoors.accessFeatures.masterAccessPrimer')}</option>
                </SearchableSelect>
                <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">{t('guardianDoors.accessFeatureHint')}</p>
              </FormItem>

              {doorAccessFeature === 'calendar' && (
                <>
                  <FormItem label={t('guardianDoors.fields.openCalendars')} htmlFor="guardianDoorOpenCalendars" className="@sm:col-span-2">
                    <MultiSelectDropdown
                      id="guardianDoorOpenCalendars"
                      inline
                      options={generalCalendars.map((calendar) => ({ value: calendar.id, label: calendar.title }))}
                      selectedValues={openCalendarIds}
                      onChange={setOpenCalendarIds}
                    />
                  </FormItem>

                  <div className="min-w-0 @sm:col-span-2">
                    <div className="mb-2 text-sm font-semibold">{t('guardianDoors.fields.closeCalendars')}</div>
                    <div className="overflow-x-auto">
                      <table className="w-full text-sm">
                        <thead>
                          <tr className="border-b border-gray-200 dark:border-gray-700 text-start">
                            <th className="py-2 px-2 text-start font-semibold text-gray-500 dark:text-gray-400">{t('guardianDoors.fields.calendar')}</th>
                            <th className="py-2 px-2 text-start font-semibold text-gray-500 dark:text-gray-400">{t('guardianDoors.fields.accessGroup')}</th>
                            <th className="py-2 px-2 w-10" />
                          </tr>
                        </thead>
                        <tbody>
                          {closeRows.map((row) => (
                            <tr key={row.rowId} className="border-b border-gray-100 dark:border-gray-800 last:border-0">
                              <td className="py-1 px-2">
                                <SearchableSelect
                                  aria-label={t('guardianDoors.fields.calendar')}
                                  value={row.calendarId}
                                  onChange={(value) => updateCloseRow(row.rowId, { calendarId: value })}
                                >
                                  <option value="">—</option>
                                  {generalCalendars.map((calendar) => (
                                    <option key={calendar.id} value={calendar.id}>
                                      {calendar.title}
                                    </option>
                                  ))}
                                </SearchableSelect>
                              </td>
                              <td className="py-1 px-2">
                                <SearchableSelect
                                  aria-label={t('guardianDoors.fields.accessGroup')}
                                  value={row.accessGroupId}
                                  onChange={(value) => updateCloseRow(row.rowId, { accessGroupId: value })}
                                >
                                  <option value="">—</option>
                                  {accessGroups.map((group) => (
                                    <option key={group.id} value={group.id}>
                                      {group.title}
                                    </option>
                                  ))}
                                </SearchableSelect>
                              </td>
                              <td className="py-1 px-2">
                                <Button type="button" variant="plain" size="xs" icon={<HiOutlineTrash />}
                                  aria-label={t('common.delete')} onClick={() => removeCloseRow(row.rowId)} />
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                    <Button type="button" size="sm" className="mt-2" onClick={addCloseRow}>
                      {t('guardianDoors.addRow')}
                    </Button>
                  </div>
                </>
              )}

              {doorAccessFeature === 'masterAccessPrimer' && (
                <>
                  <FormItem label={t('guardianDoors.fields.masterAccessPrimerGroups')} htmlFor="guardianDoorMasterAccessPrimerGroups" className="@sm:col-span-2">
                    <MultiSelectDropdown
                      id="guardianDoorMasterAccessPrimerGroups"
                      inline
                      options={accessGroups.map((group) => ({ value: group.id, label: group.title }))}
                      selectedValues={masterAccessPrimerGroupIds}
                      onChange={setMasterAccessPrimerGroupIds}
                    />
                  </FormItem>
                  <FormItem label={t('guardianDoors.fields.masterAccessPrimerResetPeriod')} htmlFor="guardianDoorResetPeriod">
                    <SearchableSelect
                      id="guardianDoorResetPeriod"
                      value={masterAccessPrimerResetPeriod}
                      onChange={(nextValue) => setMasterAccessPrimerResetPeriod(Number(nextValue) as MasterAccessPrimerResetPeriod)} allowEmpty={false}>
                      {RESET_PERIOD_OPTIONS.map((value) => (
                        <option key={value} value={value}>
                          {t(`guardianDoors.resetPeriods.${value}`)}
                        </option>
                      ))}
                    </SearchableSelect>
                  </FormItem>

                  {masterAccessPrimerResetPeriod !== RESET_PERIOD_NEVER && (
                    <FormItem label={t('guardianDoors.fields.masterAccessPrimerResetTime')} htmlFor="guardianDoorResetTime">
                      {masterAccessPrimerResetPeriod === RESET_PERIOD_DURATION ? (
                        <div className="flex items-center gap-2">
                          <Input
                            id="guardianDoorResetTime"
                            type="number"
                            min={0}
                            value={Math.floor(masterAccessPrimerResetTime / 100)}
                            onChange={(event) =>
                              setMasterAccessPrimerResetTime(Number(event.target.value) * 100 + (masterAccessPrimerResetTime % 100))
                            }
                            placeholder={t('guardianDoors.fields.hours')}
                          />
                          <Input
                            type="number"
                            min={0}
                            max={59}
                            value={masterAccessPrimerResetTime % 100}
                            onChange={(event) =>
                              setMasterAccessPrimerResetTime(Math.floor(masterAccessPrimerResetTime / 100) * 100 + Number(event.target.value))
                            }
                            placeholder={t('guardianDoors.fields.minutes')}
                          />
                        </div>
                      ) : (
                        <Input
                          id="guardianDoorResetTime"
                          type="time"
                          value={timeNumberToHHMM(masterAccessPrimerResetTime)}
                          onChange={(event) => setMasterAccessPrimerResetTime(hhmmToTimeNumber(event.target.value))}
                        />
                      )}
                    </FormItem>
                  )}

                  <CheckTile checked={masterAccessPrimerToggleMode} onChange={setMasterAccessPrimerToggleMode}>
                    {t('guardianDoors.fields.masterAccessPrimerToggleMode')}
                  </CheckTile>
                  <CheckTile checked={masterAccessPrimerApplyToEnterOnly} onChange={setMasterAccessPrimerApplyToEnterOnly}>
                    {t('guardianDoors.fields.masterAccessPrimerApplyToEnterOnly')}
                  </CheckTile>
                </>
              )}
            </FormSection>
          </FormTabPanel>

          <FormTabPanel state={tabs} tab="accessLevels">
            <FormSection title={t('guardianDoors.accessLevels.title')}>
              <div className="min-w-0 @sm:col-span-2">
                <p className="mb-3 text-sm text-gray-500 dark:text-gray-400">{t('guardianDoors.accessLevels.hint')}</p>
                {accessLevels.length === 0 ? (
                  <p className="py-6 text-center text-sm text-gray-500 dark:text-gray-400">{t('guardianDoors.accessLevels.empty')}</p>
                ) : (
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-gray-200 text-start dark:border-gray-700">
                        <th className="px-2 py-2 text-start font-semibold text-gray-500 dark:text-gray-400">{t('accessLevels.fields.accessLevelNumber')}</th>
                        <th className="px-2 py-2 text-start font-semibold text-gray-500 dark:text-gray-400">{t('accessLevels.fields.title')}</th>
                        <th className="px-2 py-2 text-start font-semibold text-gray-500 dark:text-gray-400">{t('accessLevels.fields.isActive')}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {accessLevels.map((level) => (
                        <tr key={level.accessLevelId} className="border-b border-gray-100 last:border-0 dark:border-gray-800">
                          <td className="px-2 py-2 tabular-nums">{level.accessLevelNumber}</td>
                          <td className="px-2 py-2 [overflow-wrap:anywhere]"><bdi>{level.accessLevelTitle}</bdi></td>
                          <td className="px-2 py-2">{level.accessLevelIsActive ? t('common.yes') : t('common.no')}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            </FormSection>
          </FormTabPanel>

          <div className="mt-3 shrink-0 border-t border-gray-200 pt-3 dark:border-gray-700">
            <Button variant="solid" block type="submit" loading={isSubmitting}>
              {isSubmitting ? t('guardianDoors.saving') : t('guardianDoors.save')}
            </Button>
          </div>
        </FormContainer>
      </form>
    </Dialog>
  );
}
