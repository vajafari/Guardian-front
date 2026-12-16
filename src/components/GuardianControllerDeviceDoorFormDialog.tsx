import { useEffect, useState, type FormEvent } from 'react';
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
import { MultiSelectDropdown } from './MultiSelectDropdown';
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

const DOOR_TYPE_OPTIONS: GuardianDoorType[] = [1, 2, 3];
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
  const [doorNumber, setDoorNumber] = useState('');
  const [title, setTitle] = useState('');
  const [isActive, setIsActive] = useState(true);
  const [readerDeviceId, setReaderDeviceId] = useState('');
  const [openDoorDelay, setOpenDoorDelay] = useState('3');
  const [doorType, setDoorType] = useState<GuardianDoorType>(1);
  const [doorHeldTimeoutInSecond, setDoorHeldTimeoutInSecond] = useState('');
  const [matchOnServerEnabled, setMatchOnServerEnabled] = useState(false);
  const [matchOnServerLocalCheckEnabled, setMatchOnServerLocalCheckEnabled] = useState(false);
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
    setDoorNumber(door ? String(door.doorNumber) : '');
    setTitle(door?.title ?? '');
    setIsActive(door?.isActive ?? true);
    setReaderDeviceId(door?.readerDeviceId ?? '');
    setOpenDoorDelay(door ? String(door.openDoorDelay) : '3');
    setDoorType(door?.doorType ?? 1);
    setDoorHeldTimeoutInSecond(door?.doorHeldTimeoutInSecond != null ? String(door.doorHeldTimeoutInSecond) : '');
    setMatchOnServerEnabled(door?.matchOnServerEnabled ?? false);
    setMatchOnServerLocalCheckEnabled(door?.matchOnServerLocalCheckEnabled ?? false);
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
          matchOnServerEnabled,
          matchOnServerLocalCheckEnabled,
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
      setError(err instanceof GuardianControllerDeviceDoorError ? err.code : 'unknown');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog isOpen={isOpen} onClose={onClose} onRequestClose={onClose} width={680}>
      <h4 className="mb-4">{isEdit ? withObjectName(t('guardianDoors.editTitle'), door?.title) : t('guardianDoors.addTitle')}</h4>

      <form onSubmit={handleSubmit}>
        <FormContainer>
          {error && (
            <Alert type="danger" className="mb-4">
              {t(`guardianDoors.errors.${error}`)}
            </Alert>
          )}

          <div className="grid grid-cols-2 gap-3">
            <FormItem label={t('guardianDoors.fields.doorNumber')} htmlFor="guardianDoorNumber">
              <Input id="guardianDoorNumber" type="number" value={doorNumber} onChange={(event) => setDoorNumber(event.target.value)} disabled={isEdit} required />
            </FormItem>
            <FormItem label={t('guardianDoors.fields.title')} htmlFor="guardianDoorTitle">
              <Input id="guardianDoorTitle" value={title} onChange={(event) => setTitle(event.target.value)} required />
            </FormItem>
            <FormItem label={t('guardianDoors.fields.readerDevice')} htmlFor="guardianDoorReader">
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
            <FormItem label={t('guardianDoors.fields.openDoorDelay')} htmlFor="guardianDoorOpenDelay">
              <Input id="guardianDoorOpenDelay" type="number" value={openDoorDelay} onChange={(event) => setOpenDoorDelay(event.target.value)} required />
            </FormItem>
            <FormItem label={t('guardianDoors.fields.doorType')} htmlFor="guardianDoorType">
              <select id="guardianDoorType" className="input" value={doorType} onChange={(event) => setDoorType(Number(event.target.value) as GuardianDoorType)}>
                {DOOR_TYPE_OPTIONS.map((value) => (
                  <option key={value} value={value}>
                    {t(`guardianDoors.doorTypes.${value}`)}
                  </option>
                ))}
              </select>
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
          </div>

          <FormItem label={t('guardianDoors.fields.accessFeature')} htmlFor="guardianDoorAccessFeature" className="mt-3">
            <select
              id="guardianDoorAccessFeature"
              className="input"
              value={doorAccessFeature}
              onChange={(event) => setDoorAccessFeature(event.target.value as DoorAccessFeature)}
            >
              <option value="none">{t('guardianDoors.accessFeatures.none')}</option>
              <option value="calendar">{t('guardianDoors.accessFeatures.calendar')}</option>
              <option value="masterAccessPrimer">{t('guardianDoors.accessFeatures.masterAccessPrimer')}</option>
            </select>
          </FormItem>
          <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">{t('guardianDoors.accessFeatureHint')}</p>

          {doorAccessFeature === 'calendar' && (
            <div className="mt-3 flex flex-col gap-3">
              <FormItem label={t('guardianDoors.fields.openCalendars')} htmlFor="guardianDoorOpenCalendars">
                <MultiSelectDropdown
                  id="guardianDoorOpenCalendars"
                  options={generalCalendars.map((calendar) => ({ value: calendar.id, label: calendar.title }))}
                  selectedValues={openCalendarIds}
                  onChange={setOpenCalendarIds}
                />
              </FormItem>

              <div>
                <div className="text-sm font-semibold mb-2">{t('guardianDoors.fields.closeCalendars')}</div>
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
                            <Button type="button" variant="plain" size="xs" icon={<HiOutlineTrash />} onClick={() => removeCloseRow(row.rowId)} />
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
            </div>
          )}

          {doorAccessFeature === 'masterAccessPrimer' && (
            <div className="mt-3 flex flex-col gap-3">
              <div className="grid grid-cols-2 gap-3">
                <FormItem label={t('guardianDoors.fields.masterAccessPrimerResetPeriod')} htmlFor="guardianDoorResetPeriod">
                  <select
                    id="guardianDoorResetPeriod"
                    className="input"
                    value={masterAccessPrimerResetPeriod}
                    onChange={(event) => setMasterAccessPrimerResetPeriod(Number(event.target.value) as MasterAccessPrimerResetPeriod)}
                  >
                    {RESET_PERIOD_OPTIONS.map((value) => (
                      <option key={value} value={value}>
                        {t(`guardianDoors.resetPeriods.${value}`)}
                      </option>
                    ))}
                  </select>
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
              </div>

              <label className="flex items-center gap-2 text-sm text-gray-600 dark:text-gray-300 select-none">
                <input
                  type="checkbox"
                  checked={masterAccessPrimerToggleMode}
                  onChange={(event) => setMasterAccessPrimerToggleMode(event.target.checked)}
                  className="accent-primary"
                />
                {t('guardianDoors.fields.masterAccessPrimerToggleMode')}
              </label>
              <label className="flex items-center gap-2 text-sm text-gray-600 dark:text-gray-300 select-none">
                <input
                  type="checkbox"
                  checked={masterAccessPrimerApplyToEnterOnly}
                  onChange={(event) => setMasterAccessPrimerApplyToEnterOnly(event.target.checked)}
                  className="accent-primary"
                />
                {t('guardianDoors.fields.masterAccessPrimerApplyToEnterOnly')}
              </label>

              <FormItem label={t('guardianDoors.fields.masterAccessPrimerGroups')} htmlFor="guardianDoorMasterAccessPrimerGroups">
                <MultiSelectDropdown
                  id="guardianDoorMasterAccessPrimerGroups"
                  options={accessGroups.map((group) => ({ value: group.id, label: group.title }))}
                  selectedValues={masterAccessPrimerGroupIds}
                  onChange={setMasterAccessPrimerGroupIds}
                />
              </FormItem>
            </div>
          )}

          <div className="flex flex-col gap-2 mt-3">
            <label className="flex items-center gap-2 text-sm text-gray-600 dark:text-gray-300 select-none">
              <input type="checkbox" checked={isActive} onChange={(event) => setIsActive(event.target.checked)} className="accent-primary" />
              {t('guardianDoors.fields.isActive')}
            </label>
            <label className="flex items-center gap-2 text-sm text-gray-600 dark:text-gray-300 select-none">
              <input type="checkbox" checked={matchOnServerEnabled} onChange={(event) => setMatchOnServerEnabled(event.target.checked)} className="accent-primary" />
              {t('guardianDoors.fields.matchOnServerEnabled')}
            </label>
            {matchOnServerEnabled && (
              <label className="flex items-center gap-2 text-sm text-gray-600 dark:text-gray-300 select-none ps-6">
                <input
                  type="checkbox"
                  checked={matchOnServerLocalCheckEnabled}
                  onChange={(event) => setMatchOnServerLocalCheckEnabled(event.target.checked)}
                  className="accent-primary"
                />
                {t('guardianDoors.fields.matchOnServerLocalCheckEnabled')}
              </label>
            )}
          </div>

          <Button variant="solid" block type="submit" loading={isSubmitting} className="mt-5">
            {isSubmitting ? t('guardianDoors.saving') : t('guardianDoors.save')}
          </Button>
        </FormContainer>
      </form>
    </Dialog>
  );
}
