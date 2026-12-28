import { useEffect, useId, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { saveBuildingDoor, searchBuildingDoorsByBoards } from '../api/buildingDoorService';
import { getAllCalendars } from '../api/calendarService';
import { listAllDevices } from '../api/deviceService';
import { getAllAccessGroups } from '../api/guardianControllerAccessGroupService';
import { useDeviceFields } from '../hooks/useDeviceFields';
import { useDoorChoices } from '../hooks/useDoorChoices';
import { useFormTabs } from '../hooks/useFormTabs';
import {
  BuildingDoorError, DOOR_IO_TYPE_OPTIONS, ELEVATOR_DOOR, NORMAL_DOOR, PARKING_DOOR,
  type BuildingDoor, type BuildingDoorErrorCode, type DoorIoType, type DoorUsage,
} from '../types/buildingDoor';
import type { CalendarListItem } from '../types/calendar';
import { DeviceError, PRODUCER_GUARDIAN, STANDALONE_CONNECTION, type DeviceErrorCode, type DeviceFullInfo } from '../types/device';
import type { AccessGroupListItem } from '../types/guardianControllerAccessGroup';
import { readDoorAccessFeature, toDoorAccessFeaturePayload } from '../utils/doorAccessFeature';
import { firstUnusedPortNumber, GUARDIAN_C3_CAPACITY } from '../utils/guardianControllerBoardCapacity';
import { installPlaceTitle, newReaderPlace } from '../utils/installPlace';
import { withObjectName } from '../utils/objectTitle';
import { DeviceFields } from './DeviceFields';
import { DoorAccessFeatureFields } from './DoorAccessFeatureFields';
import { CheckTile, FormSection } from './FormSection';
import { FormTabList, FormTabPanel } from './FormTabs';
import { SearchableSelect } from './SearchableSelect';
import { StandaloneBoardAlert } from './StandaloneBoardAlert';
import { Alert, Button, Dialog, FormContainer, FormItem, Input } from './ui';

interface BuildingDoorFormDialogProps {
  isOpen: boolean;
  door: BuildingDoor | null;
  /** The board of a new door; without it the board is chosen in the form. */
  board?: { id: string; title: string };
  initialTab?: 'details' | 'reader';
  onClose: () => void;
  onSaved: () => void;
}

const DOOR_TABS = ['details', 'reader', 'accessFeature', 'accessLevels'] as const;
const READER_SECTIONS = ['identity', 'connection', 'configuration'] as const;
const DEFAULT_OPEN_DOOR_DELAY = '3';
const TITLE_MAX_LENGTH = 200;
const LEVEL_HEADER_CLASS = 'px-2 py-2 text-start font-semibold text-gray-500 dark:text-gray-400';
const HINT_CLASS = 'text-xs text-gray-500 dark:text-gray-400 @sm:col-span-2';

const READER_ERRORS: ReadonlySet<BuildingDoorErrorCode> = new Set([
  'reader-required', 'reader-is-board', 'camera-only-for-parking', 'camera-not-found', 'camera-not-plate-recognition',
  'camera-used-by-another-door', 'readers-not-in-same-place', 'in-use',
]);
const ACCESS_FEATURE_ERRORS: ReadonlySet<BuildingDoorErrorCode> = new Set([
  'calendar-not-found', 'space-calendar-not-allowed', 'calendar-mode-invalid', 'open-close-same-calendar', 'close-needs-access-group',
  'open-can-not-have-access-group', 'conflicting-features', 'access-group-not-found', 'master-access-primer-reset-period-invalid',
  'master-access-primer-reset-time-invalid',
]);
/** Errors that belong to no field, so the open tab stays. */
const GENERAL_ERRORS: ReadonlySet<BuildingDoorErrorCode> = new Set(['not-found', 'network-error', 'unknown']);

type FormError = { of: 'door'; code: BuildingDoorErrorCode } | { of: 'reader'; code: DeviceErrorCode };

/**
 * A door with everything that belongs to it: its number on the board, what it is used for, its reader device (registered here, never
 * on its own), the plate camera of a parking door and its access feature.
 */
export function BuildingDoorFormDialog({ isOpen, door, board, initialTab = 'details', onClose, onSaved }: BuildingDoorFormDialogProps) {
  const { t } = useTranslation();
  const titleId = useId();
  const tabs = useFormTabs(titleId, DOOR_TABS);
  const fixedBoard = door ? { id: door.deviceId, title: door.deviceTitle } : board;

  const [boardId, setBoardId] = useState('');
  const [doorNumber, setDoorNumber] = useState('');
  const [isBoardFull, setIsBoardFull] = useState(false);
  const [title, setTitle] = useState('');
  const [ioType, setIoType] = useState<DoorIoType>(1);
  const [doorUsage, setDoorUsage] = useState<DoorUsage>(NORMAL_DOOR);
  const [elevatorId, setElevatorId] = useState('');
  const [parkingId, setParkingId] = useState('');
  const [openDoorDelay, setOpenDoorDelay] = useState(DEFAULT_OPEN_DOOR_DELAY);
  const [doorHeldTimeout, setDoorHeldTimeout] = useState('');
  const [isActive, setIsActive] = useState(true);
  const [readerCameraId, setReaderCameraId] = useState('');
  const [hasReaderDevice, setHasReaderDevice] = useState(true);
  const [accessFeature, setAccessFeature] = useState(() => readDoorAccessFeature(null));

  const [lists, setLists] = useState<{ boards: Pick<DeviceFullInfo, 'id' | 'title' | 'connectionMode' | 'buildingId'>[]; calendars: CalendarListItem[]; accessGroups: AccessGroupListItem[] }>(
    { boards: [], calendars: [], accessGroups: [] });
  const [listStatus, setListStatus] = useState<'loading' | 'ready' | 'failed'>('loading');
  const [listAttempt, setListAttempt] = useState(0);
  const choices = useDoorChoices(isOpen);
  const { usages, elevators, parkings, cameras } = choices.of(door);

  const isParking = doorUsage === PARKING_DOOR;
  const chosenBoard = lists.boards.find((entry) => entry.id === boardId);
  const chosenCamera = isParking ? choices.plateCameras.find((camera) => camera.id === readerCameraId) : undefined;
  const savedReader = door?.readerDevice ?? null;
  const reader = useDeviceFields({
    isOpen, kind: 'reader', device: savedReader, defaultPlace: newReaderPlace(chosenCamera, chosenBoard), savedTypeTitle: door?.readerDeviceTypeTitle,
  });

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<FormError | null>(null);

  const isEdit = door !== null;
  // Only a parking door may be read by its camera alone.
  const withReaderDevice = !isParking || hasReaderDevice;
  const isBoardStandalone = chosenBoard?.connectionMode === STANDALONE_CONNECTION;

  useEffect(() => {
    if (!isOpen) return;
    tabs.setActiveTab(initialTab);
    setBoardId(fixedBoard?.id ?? '');
    setDoorNumber(door ? String(door.doorNumber) : '');
    setIsBoardFull(false);
    setTitle(door?.title ?? '');
    setIoType(door?.ioType ?? 1);
    setDoorUsage(door?.doorUsage ?? NORMAL_DOOR);
    setElevatorId(door?.elevatorId ?? '');
    setParkingId(door?.parkingId ?? '');
    setOpenDoorDelay(door ? String(door.openDoorDelay) : DEFAULT_OPEN_DOOR_DELAY);
    setDoorHeldTimeout(door?.doorHeldTimeoutInSecond != null ? String(door.doorHeldTimeoutInSecond) : '');
    setIsActive(door?.isActive ?? true);
    setReaderCameraId(door?.readerCameraId ?? '');
    setHasReaderDevice(!door || door.readerDevice !== null);
    setAccessFeature(readDoorAccessFeature(door));
    setError(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, door, board?.id]);

  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    setListStatus('loading');
    Promise.all([listAllDevices(), getAllCalendars(), getAllAccessGroups()]).then(([devices, calendars, accessGroups]) => {
      if (!active) return;
      setLists({
        boards: devices.filter((device) => device.producerNumber === PRODUCER_GUARDIAN)
          .map(({ id, title: boardTitle, connectionMode, buildingId }) => ({ id, title: boardTitle, connectionMode, buildingId })),
        calendars: calendars.filter((calendar) => !calendar.buildingSpaceId),
        accessGroups,
      });
      setListStatus('ready');
    }).catch(() => {
      if (active) setListStatus('failed');
    });
    return () => { active = false; };
  }, [isOpen, listAttempt]);

  // A new door gets the first free number of its board.
  useEffect(() => {
    if (!isOpen || door || !boardId) return;
    let active = true;
    searchBuildingDoorsByBoards([boardId]).then((doors) => {
      if (!active) return;
      const firstFree = firstUnusedPortNumber(doors.map((entry) => entry.doorNumber), GUARDIAN_C3_CAPACITY.doorCount);
      setDoorNumber((current) => current || (firstFree ? String(firstFree) : ''));
      setIsBoardFull(firstFree === null);
    }).catch(() => {
      // The field stays empty and editable if the doors could not be read.
    });
    return () => { active = false; };
  }, [isOpen, door, boardId]);

  const changeBoard = (id: string) => {
    setBoardId(id);
    setDoorNumber('');
    setIsBoardFull(false);
  };

  // The reader of a new door is named after the door until it gets a name of its own.
  const changeTitle = (value: string) => {
    setTitle(value);
    if (!reader.isSaved && reader.values.title === title) reader.change({ title: value });
  };

  const changeHasReaderDevice = (checked: boolean) => {
    setHasReaderDevice(checked);
    if (checked && !reader.values.title) reader.change({ title });
  };

  const showError = (next: FormError) => {
    setError(next);
    if (next.of === 'reader') {
      if (next.code !== 'network-error' && next.code !== 'unknown') tabs.setActiveTab('reader');
    } else if (!GENERAL_ERRORS.has(next.code)) {
      tabs.setActiveTab(READER_ERRORS.has(next.code) ? 'reader' : ACCESS_FEATURE_ERRORS.has(next.code) ? 'accessFeature' : 'details');
    }
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    const cameraId = isParking ? readerCameraId || null : null;
    if (!withReaderDevice && !cameraId) return showError({ of: 'door', code: 'reader-required' });
    const readerDevice = withReaderDevice ? reader.build() : null;
    if (readerDevice?.issue) return showError({ of: 'reader', code: readerDevice.issue });

    setIsSubmitting(true);
    try {
      await saveBuildingDoor({
        id: door?.id ?? crypto.randomUUID(),
        deviceId: boardId,
        doorNumber: Number(doorNumber),
        title: title.trim(),
        isActive,
        ioType,
        doorUsage,
        elevatorId: doorUsage === ELEVATOR_DOOR ? elevatorId || null : null,
        parkingId: isParking ? parkingId || null : null,
        readerDevice: readerDevice?.payload ?? null,
        readerCameraId: cameraId,
        openDoorDelay: Number(openDoorDelay),
        doorHeldTimeoutInSecond: doorHeldTimeout === '' ? null : Number(doorHeldTimeout),
        ...toDoorAccessFeaturePayload(accessFeature),
      }, isEdit);
      onSaved();
      onClose();
    } catch (err) {
      showError(err instanceof DeviceError ? { of: 'reader', code: err.code }
        : { of: 'door', code: err instanceof BuildingDoorError ? err.code : 'unknown' });
    } finally {
      setIsSubmitting(false);
    }
  };

  const isLoadingLists = listStatus === 'loading' || choices.status === 'loading';
  const accessLevels = door?.accessLevelDoorsFullInfo ?? [];

  return (
    <Dialog isOpen={isOpen} onClose={onClose} onRequestClose={onClose} width={860} aria={{ labelledby: titleId }}
      contentClassName="my-3 flex h-[min(42rem,calc(100dvh-1.5rem))] flex-col p-4 sm:px-6">
      <h4 id={titleId} className="mb-3 shrink-0 pe-9">
        {isEdit ? withObjectName(t('buildingDoors.editTitle'), door.title) : t('buildingDoors.addTitle')}
      </h4>

      <form onSubmit={handleSubmit} onInvalid={tabs.revealInvalidField} className="flex min-h-0 flex-1 flex-col [&>[role=tablist]]:flex-wrap">
        <FormTabList state={tabs} labelledBy={titleId} label={(tab) => t(`buildingDoors.tabs.${tab}`)} />
        <FormContainer size="sm" className="flex min-h-0 flex-1 flex-col">
          {(listStatus === 'failed' || choices.status === 'failed') && (
            <Alert type="danger" className="mb-3 shrink-0">
              <div className="flex flex-wrap items-center justify-between gap-2">
                {t('buildingDoors.listsError')}
                <Button type="button" size="xs" onClick={() => {
                  setListAttempt((attempt) => attempt + 1);
                  choices.retry();
                }}>
                  {t('devices.retry')}
                </Button>
              </div>
            </Alert>
          )}

          <FormTabPanel state={tabs} tab="details" busy={isLoadingLists}>
            <FormSection title={t('buildingDoors.tabs.details')}>
              <FormItem label={t('buildingDoors.fields.board')} htmlFor="doorBoard" asterisk>
                <SearchableSelect id="doorBoard" value={boardId} onChange={changeBoard} disabled={!!fixedBoard} loading={!fixedBoard && isLoadingLists} required
                  options={(fixedBoard ? [fixedBoard] : lists.boards).map((entry) => ({ value: entry.id, label: entry.title }))} />
              </FormItem>
              <FormItem label={t('buildingDoors.fields.doorNumber')} htmlFor="doorNumber" asterisk>
                <Input id="doorNumber" type="number" min={1} value={doorNumber} onChange={(event) => setDoorNumber(event.target.value)} disabled={isEdit} required />
                {isBoardFull && <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">{t('buildingDoors.boardIsFull')}</p>}
              </FormItem>
              <FormItem label={t('buildingDoors.fields.title')} htmlFor="doorTitle" asterisk>
                <Input id="doorTitle" value={title} maxLength={TITLE_MAX_LENGTH} onChange={(event) => changeTitle(event.target.value)} required />
              </FormItem>
              <FormItem label={t('buildingDoors.fields.ioType')} htmlFor="doorIoType">
                <SearchableSelect id="doorIoType" value={ioType} onChange={(value) => setIoType(Number(value) as DoorIoType)} allowEmpty={false}
                  options={DOOR_IO_TYPE_OPTIONS.map((value) => ({ value: String(value), label: t(`buildingDoors.ioTypes.${value}`) }))} />
              </FormItem>
              <FormItem label={t('buildingDoors.fields.usage')} htmlFor="doorUsage">
                <SearchableSelect id="doorUsage" value={doorUsage} onChange={(value) => setDoorUsage(Number(value) as DoorUsage)} allowEmpty={false}
                  options={usages.map((value) => ({ value: String(value), label: t(`buildingDoors.usages.${value}`) }))} />
              </FormItem>
              {doorUsage === ELEVATOR_DOOR && (
                <FormItem label={t('buildingDoors.fields.elevator')} htmlFor="doorElevator" asterisk>
                  <SearchableSelect id="doorElevator" options={elevators} value={elevatorId} onChange={setElevatorId} loading={isLoadingLists} required />
                </FormItem>
              )}
              {isParking && (
                <FormItem label={t('buildingDoors.fields.parking')} htmlFor="doorParking" asterisk>
                  <SearchableSelect id="doorParking" options={parkings} value={parkingId} onChange={setParkingId} loading={isLoadingLists} required />
                </FormItem>
              )}
              {doorUsage === ELEVATOR_DOOR && <p className={HINT_CLASS}>{t('buildingDoors.elevatorHint')}</p>}
              {isParking && (withReaderDevice && isBoardStandalone
                ? <StandaloneBoardAlert className="@sm:col-span-2" />
                : <p className={HINT_CLASS}>{t('buildingDoors.parkingHint')}</p>)}
              <FormItem label={t('buildingDoors.fields.openDoorDelay')} htmlFor="doorOpenDelay" asterisk>
                <Input id="doorOpenDelay" type="number" min={0} value={openDoorDelay} onChange={(event) => setOpenDoorDelay(event.target.value)} required />
              </FormItem>
              <FormItem label={t('buildingDoors.fields.doorHeldTimeoutInSecond')} htmlFor="doorHeldTimeout">
                <Input id="doorHeldTimeout" type="number" min={0} value={doorHeldTimeout} placeholder={t('buildingDoors.fields.doorHeldTimeoutDefault')}
                  onChange={(event) => setDoorHeldTimeout(event.target.value)} />
              </FormItem>
              <CheckTile checked={isActive} onChange={setIsActive}>{t('buildingDoors.fields.isActive')}</CheckTile>
            </FormSection>
          </FormTabPanel>

          <FormTabPanel state={tabs} tab="reader">
            <div className="grid gap-4">
              {isParking && (
                <FormSection title={t('buildingDoors.parkingReaders')}>
                  <FormItem label={t('buildingDoors.fields.readerCamera')} htmlFor="doorReaderCamera">
                    <SearchableSelect id="doorReaderCamera" options={cameras} value={readerCameraId} onChange={setReaderCameraId} loading={isLoadingLists}
                      placeholder={t('buildingDoors.noCamera')} />
                    {chosenCamera && (
                      <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">{t('buildingDoors.cameraPlace', { place: installPlaceTitle(chosenCamera) })}</p>
                    )}
                  </FormItem>
                  <CheckTile checked={hasReaderDevice} onChange={changeHasReaderDevice}>{t('buildingDoors.hasReaderDevice')}</CheckTile>
                  <p className={HINT_CLASS}>{t('buildingDoors.parkingReadersHint')}</p>
                </FormSection>
              )}
              {savedReader && !withReaderDevice && (
                <Alert type="warning">{t('buildingDoors.readerWillBeDeleted', { title: savedReader.title })}</Alert>
              )}
              {withReaderDevice && (
                <>
                  <p className="text-xs text-gray-500 dark:text-gray-400">{t(savedReader ? 'buildingDoors.savedReaderHint' : 'buildingDoors.newReaderHint')}</p>
                  {READER_SECTIONS.map((section) => (
                    <FormSection key={section} title={t(`devices.sections.${section}`)}>
                      <DeviceFields state={reader} section={section} idPrefix="doorReader" error={error?.of === 'reader' ? error.code : null}
                        onErrorFixed={() => setError(null)} />
                    </FormSection>
                  ))}
                </>
              )}
            </div>
          </FormTabPanel>

          <FormTabPanel state={tabs} tab="accessFeature" busy={isLoadingLists}>
            <FormSection title={t('buildingDoors.tabs.accessFeature')}>
              <DoorAccessFeatureFields value={accessFeature} onChange={setAccessFeature} calendars={lists.calendars} accessGroups={lists.accessGroups} />
            </FormSection>
          </FormTabPanel>

          <FormTabPanel state={tabs} tab="accessLevels">
            <FormSection title={t('buildingDoors.accessLevels.title')}>
              <div className="min-w-0 @sm:col-span-2">
                <p className="mb-3 text-sm text-gray-500 dark:text-gray-400">{t('buildingDoors.accessLevels.hint')}</p>
                {accessLevels.length === 0 ? (
                  <p className="py-6 text-center text-sm text-gray-500 dark:text-gray-400">{t('buildingDoors.accessLevels.empty')}</p>
                ) : (
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-gray-200 text-start dark:border-gray-700">
                        <th className={LEVEL_HEADER_CLASS}>{t('accessLevels.fields.accessLevelNumber')}</th>
                        <th className={LEVEL_HEADER_CLASS}>{t('accessLevels.fields.title')}</th>
                        <th className={LEVEL_HEADER_CLASS}>{t('accessLevels.fields.isActive')}</th>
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
        </FormContainer>

        <div className="mt-3 shrink-0 border-t border-gray-200 pt-3 dark:border-gray-700">
          {error && <Alert type="danger" className="mb-3">{t(`${error.of === 'reader' ? 'devices' : 'buildingDoors'}.errors.${error.code}`)}</Alert>}
          <div className="flex flex-wrap justify-end gap-2">
            <Button type="button" disabled={isSubmitting} onClick={onClose}>{t('common.cancel')}</Button>
            <Button variant="solid" type="submit" loading={isSubmitting}>{t(isSubmitting ? 'buildingDoors.saving' : 'buildingDoors.save')}</Button>
          </div>
        </div>
      </form>
    </Dialog>
  );
}
