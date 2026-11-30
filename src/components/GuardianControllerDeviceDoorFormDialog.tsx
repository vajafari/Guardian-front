import { useEffect, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { saveGuardianControllerDeviceDoor } from '../api/guardianControllerDeviceDoorService';
import { getAllCalendars } from '../api/calendarService';
import { searchDeviceDoorsByDevice } from '../api/deviceDoorBaseService';
import { GuardianControllerDeviceDoorError, type GuardianControllerDeviceDoor, type GuardianControllerDeviceDoorErrorCode, type GuardianDoorType } from '../types/guardianControllerDeviceDoor';
import type { Device } from '../types/device';
import type { CalendarListItem } from '../types/calendar';
import { GUARDIAN_C3_CAPACITY, firstUnusedPortNumber } from '../utils/guardianControllerBoardCapacity';
import { Alert, Button, Dialog, FormContainer, FormItem, Input } from './ui';
import { MultiSelectDropdown } from './MultiSelectDropdown';

interface GuardianControllerDeviceDoorFormDialogProps {
  isOpen: boolean;
  deviceId: string;
  /** Candidate reader devices — every other device, never the door's own device (same convention as the generic door form). */
  readerDeviceOptions: Device[];
  door: GuardianControllerDeviceDoor | null;
  onClose: () => void;
  onSaved: () => void;
}

const DOOR_TYPE_OPTIONS: GuardianDoorType[] = [1, 2, 3];
const OPEN_MODE = 1;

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
  const [generalCalendars, setGeneralCalendars] = useState<CalendarListItem[]>([]);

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
    setError(null);
  };

  useEffect(() => {
    if (isOpen) {
      reset();
      getAllCalendars().then((calendars) => setGeneralCalendars(calendars.filter((calendar) => !calendar.buildingSpaceId)));
      if (!door) {
        searchDeviceDoorsByDevice(deviceId).then((existing) => {
          const firstFree = firstUnusedPortNumber(existing.map((d) => d.doorNumber), GUARDIAN_C3_CAPACITY.doorCount);
          if (firstFree) setDoorNumber(String(firstFree));
        });
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, door, deviceId]);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    setIsSubmitting(true);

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
          masterAccessPrimerToggleMode: false,
          masterAccessPrimerResetPeriod: 3,
          masterAccessPrimerResetTime: 0,
          masterAccessPrimerApplyToEnterOnly: true,
          matchOnServerEnabled,
          matchOnServerLocalCheckEnabled,
          doorHeldTimeoutInSecond: doorHeldTimeoutInSecond ? Number(doorHeldTimeoutInSecond) : null,
          calendarCodes: openCalendarIds.map((calendarId) => ({ calendarMode: OPEN_MODE, calendarId, accessGroupId: null })),
          masterAccessPrimerGroups: [],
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
      <h4 className="mb-4">{isEdit ? t('guardianDoors.editTitle') : t('guardianDoors.addTitle')}</h4>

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
              <select id="guardianDoorReader" className="input" value={readerDeviceId} onChange={(event) => setReaderDeviceId(event.target.value)} required>
                <option value="">—</option>
                {readerDeviceOptions.map((device) => (
                  <option key={device.id} value={device.id}>
                    {device.title}
                  </option>
                ))}
              </select>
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

          <FormItem label={t('guardianDoors.fields.openCalendars')} htmlFor="guardianDoorOpenCalendars" className="mt-3">
            <MultiSelectDropdown
              id="guardianDoorOpenCalendars"
              options={generalCalendars.map((calendar) => ({ value: calendar.id, label: calendar.title }))}
              selectedValues={openCalendarIds}
              onChange={setOpenCalendarIds}
            />
          </FormItem>
          <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">{t('guardianDoors.openCalendarsHint')}</p>
          <p className="text-xs text-gray-400 dark:text-gray-500 mt-2">{t('guardianDoors.masterAccessPrimerNotBuiltYet')}</p>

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
