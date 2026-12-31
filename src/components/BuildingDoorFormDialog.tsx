import { useEffect, useEffectEvent, useId, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { saveBuildingDoor, searchBuildingDoorsByBoards } from '../api/buildingDoorService';
import { getAllCalendars } from '../api/calendarService';
import { getAllAccessGroups } from '../api/guardianControllerAccessGroupService';
import { useDoorChoices } from '../hooks/useDoorChoices';
import { useFormTabs } from '../hooks/useFormTabs';
import {
  boardKindOf, BuildingDoorError, defaultDoorIoType, doorIoTypeOptions, ELEVATOR_DOOR, fitsBoard, NO_DIRECTION, NORMAL_DOOR, PARKING_DOOR,
  type BoardKind, type BuildingDoor, type BuildingDoorErrorCode, type BuildingDoorFullInfo, type DoorIoType, type DoorUsage,
} from '../types/buildingDoor';
import type { CalendarListItem } from '../types/calendar';
import { STANDALONE_CONNECTION } from '../types/device';
import type { AccessGroupListItem } from '../types/guardianControllerAccessGroup';
import { readDoorAccessFeature, toDoorAccessFeaturePayload } from '../utils/doorAccessFeature';
import { needsReaderDevice, savedEquipment } from '../utils/doorEquipment';
import { firstUnusedPortNumber, GUARDIAN_C3_DOOR_COUNT } from '../utils/guardianControllerBoardCapacity';
import { withObjectName } from '../utils/objectTitle';
import { BoardKindHint } from './BoardKindHint';
import { DoorAccessFeatureFields } from './DoorAccessFeatureFields';
import { EquipmentPickerField } from './EquipmentPicker';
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
  onClose: () => void;
  onSaved: () => void;
}

const DOOR_TABS = ['details', 'accessFeature', 'accessLevels'] as const;
const DEFAULT_DOOR_UNLOCK_DURATION = '3';
const TITLE_MAX_LENGTH = 200;
const LEVEL_HEADER_CLASS = 'px-2 py-2 text-start font-semibold text-gray-500 dark:text-gray-400';
const HINT_CLASS = 'text-xs text-gray-500 dark:text-gray-400 @sm:col-span-2';

const ACCESS_FEATURE_ERRORS: ReadonlySet<BuildingDoorErrorCode> = new Set([
  'calendar-not-found', 'space-calendar-not-allowed', 'calendar-mode-invalid', 'open-close-same-calendar', 'close-needs-access-group',
  'open-can-not-have-access-group', 'conflicting-features', 'access-group-not-found', 'master-access-primer-reset-period-invalid',
  'master-access-primer-reset-time-invalid',
]);
/** Errors that belong to no field, so the open tab stays. */
const GENERAL_ERRORS: ReadonlySet<BuildingDoorErrorCode> = new Set(['not-found', 'network-error', 'unknown']);

/**
 * A door with everything that belongs to it: its number on the board, what it is used for, its reader, the elevator of an elevator
 * door, the plate camera of a parking door and its access feature. Readers, cameras and elevators are only chosen here.
 */
export function BuildingDoorFormDialog({ isOpen, door, board, onClose, onSaved }: BuildingDoorFormDialogProps) {
  const { t } = useTranslation();
  const titleId = useId();
  const tabs = useFormTabs(titleId, DOOR_TABS);
  const fixedBoard = door ? { id: door.deviceId, title: door.deviceTitle } : board;

  const [boardId, setBoardId] = useState('');
  const [doorNumber, setDoorNumber] = useState('');
  const [isBoardFull, setIsBoardFull] = useState(false);
  /** What the other doors of the board are. Null too while they are being read or could not be read; the server then says what does not fit. */
  const [boardKind, setBoardKind] = useState<BoardKind | null>(null);
  const [title, setTitle] = useState('');
  const [ioType, setIoType] = useState(defaultDoorIoType(NORMAL_DOOR));
  const [doorUsage, setDoorUsage] = useState<DoorUsage>(NORMAL_DOOR);
  const [elevatorId, setElevatorId] = useState('');
  const [parkingId, setParkingId] = useState('');
  const [doorUnlockDuration, setDoorUnlockDuration] = useState(DEFAULT_DOOR_UNLOCK_DURATION);
  const [doorHeldTimeout, setDoorHeldTimeout] = useState('');
  const [isActive, setIsActive] = useState(true);
  const [readerDeviceId, setReaderDeviceId] = useState('');
  const [readerCameraId, setReaderCameraId] = useState('');
  const [accessFeature, setAccessFeature] = useState(() => readDoorAccessFeature(null));

  const [lists, setLists] = useState<{ calendars: CalendarListItem[]; accessGroups: AccessGroupListItem[] }>({ calendars: [], accessGroups: [] });
  const [listStatus, setListStatus] = useState<'loading' | 'ready' | 'failed'>('loading');
  const [listAttempt, setListAttempt] = useState(0);
  const choices = useDoorChoices(isOpen);
  const { usages, parkings } = choices.of(door);
  const usageOptions = usages.filter((usage) => usage === door?.doorUsage || fitsBoard(usage, boardKind));
  /** A saved door that does not fit the other doors stands on an older board with both kinds. */
  const hintKind = door?.isActive && !fitsBoard(door.doorUsage, boardKind) ? 'mixed' : boardKind;
  const noUsageText = usageOptions.length ? undefined : t(`buildingDoors.boardKinds.${boardKind}`);
  const pickers = choices.pickers(({ title: readerTitle, doorId, doorTitle }, kind) => (doorId ? {
    id: doorId,
    title: doorTitle ?? '—',
    refusal: doorId === door?.id ? undefined : t(`equipmentPicker.${kind}.taken`, { title: readerTitle, door: doorTitle ?? '—' }),
  } : null));

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<BuildingDoorErrorCode | null>(null);

  const isEdit = door !== null;
  const isParking = doorUsage === PARKING_DOOR;
  const isBoardStandalone = choices.boards.find((entry) => entry.id === boardId)?.connectionMode === STANDALONE_CONNECTION;

  useEffect(() => {
    if (!isOpen) return;
    tabs.setActiveTab('details');
    setBoardId(fixedBoard?.id ?? '');
    setDoorNumber(door ? String(door.doorNumber) : '');
    setIsBoardFull(false);
    setBoardKind(null);
    setTitle(door?.title ?? '');
    setIoType(door?.ioType ?? defaultDoorIoType(NORMAL_DOOR));
    setDoorUsage(door?.doorUsage ?? NORMAL_DOOR);
    setElevatorId(door?.elevatorId ?? '');
    setParkingId(door?.parkingId ?? '');
    setDoorUnlockDuration(door ? String(door.doorUnlockDuration) : DEFAULT_DOOR_UNLOCK_DURATION);
    setDoorHeldTimeout(door?.doorHeldTimeoutInSecond != null ? String(door.doorHeldTimeoutInSecond) : '');
    setIsActive(door?.isActive ?? true);
    setReaderDeviceId(door?.readerDeviceId ?? '');
    setReaderCameraId(door?.readerCameraId ?? '');
    setAccessFeature(readDoorAccessFeature(door));
    setError(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, door, board?.id]);

  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    setListStatus('loading');
    Promise.all([getAllCalendars(), getAllAccessGroups()]).then(([calendars, accessGroups]) => {
      if (!active) return;
      setLists({ calendars: calendars.filter((calendar) => !calendar.buildingSpaceId), accessGroups });
      setListStatus('ready');
    }).catch(() => {
      if (active) setListStatus('failed');
    });
    return () => { active = false; };
  }, [isOpen, listAttempt]);

  const changeBoard = (id: string) => {
    setBoardId(id);
    setDoorNumber('');
    setIsBoardFull(false);
    setBoardKind(null);
  };

  /** A door that becomes an elevator door has no direction at first. When it gets another usage, it has a direction again. */
  const changeUsage = (usage: DoorUsage) => {
    setDoorUsage(usage);
    setIoType((current) => (usage === ELEVATOR_DOOR ? NO_DIRECTION : current || door?.ioType || defaultDoorIoType(usage)));
  };

  /** A new door gets the first free number of its board. When the board does not take its usage, it gets the first usage that the board takes. */
  const applyBoardDoors = useEffectEvent((doors: BuildingDoorFullInfo[]) => {
    const kind = boardKindOf(doors.filter(({ id }) => id !== door?.id));
    setBoardKind(kind);
    if (door) return;
    const firstFree = firstUnusedPortNumber(doors.map((entry) => entry.doorNumber), GUARDIAN_C3_DOOR_COUNT);
    setDoorNumber((current) => current || (firstFree ? String(firstFree) : ''));
    setIsBoardFull(firstFree === null);
    const fitting = usages.filter((usage) => fitsBoard(usage, kind));
    if (fitting.length && !fitting.includes(doorUsage)) changeUsage(fitting[0]);
  });
  useEffect(() => {
    if (!isOpen || !boardId) return;
    let active = true;
    searchBuildingDoorsByBoards([boardId]).then((doors) => {
      if (active) applyBoardDoors(doors);
    }).catch(() => {
      // The number stays empty and editable if the doors could not be read, and every usage can be chosen.
    });
    return () => { active = false; };
  }, [isOpen, door, boardId]);

  const showError = (code: BuildingDoorErrorCode) => {
    setError(code);
    if (!GENERAL_ERRORS.has(code)) tabs.setActiveTab(ACCESS_FEATURE_ERRORS.has(code) ? 'accessFeature' : 'details');
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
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
        readerDeviceId: readerDeviceId || null,
        readerCameraId: isParking ? readerCameraId || null : null,
        doorUnlockDuration: Number(doorUnlockDuration),
        doorHeldTimeoutInSecond: doorHeldTimeout === '' ? null : Number(doorHeldTimeout),
        ...toDoorAccessFeaturePayload(accessFeature),
      }, isEdit);
      onSaved();
      onClose();
    } catch (err) {
      showError(err instanceof BuildingDoorError ? err.code : 'unknown');
    } finally {
      setIsSubmitting(false);
    }
  };

  const isLoadingLists = listStatus === 'loading' || choices.status === 'loading';
  const isReaderRequired = needsReaderDevice({ doorUsage, readerCameraId });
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
            <div className="grid gap-4">
              <FormSection title={t('buildingDoors.tabs.details')}>
                <FormItem label={t('buildingDoors.fields.board')} htmlFor="doorBoard" asterisk>
                  <SearchableSelect id="doorBoard" value={boardId} onChange={changeBoard} disabled={!!fixedBoard} loading={!fixedBoard && isLoadingLists} required
                    options={(fixedBoard ? [fixedBoard] : choices.boards).map((entry) => ({ value: entry.id, label: entry.title }))} />
                </FormItem>
                <FormItem label={t('buildingDoors.fields.doorNumber')} htmlFor="doorNumber" asterisk>
                  <Input id="doorNumber" type="number" min={1} value={doorNumber} onChange={(event) => setDoorNumber(event.target.value)} disabled={isEdit} required />
                  {isBoardFull && <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">{t('buildingDoors.boardIsFull')}</p>}
                </FormItem>
                <FormItem label={t('buildingDoors.fields.title')} htmlFor="doorTitle" asterisk>
                  <Input id="doorTitle" value={title} maxLength={TITLE_MAX_LENGTH} onChange={(event) => setTitle(event.target.value)} required />
                </FormItem>
                <FormItem label={t('buildingDoors.fields.ioType')} htmlFor="doorIoType">
                  <SearchableSelect id="doorIoType" value={ioType} onChange={(value) => setIoType(Number(value) as DoorIoType)} allowEmpty={false}
                    options={doorIoTypeOptions(doorUsage).map((value) => ({ value: String(value), label: t(`buildingDoors.ioTypes.${value}`) }))} />
                </FormItem>
                <FormItem label={t('buildingDoors.fields.doorUnlockDuration')} htmlFor="doorUnlockDuration" asterisk>
                  <Input id="doorUnlockDuration" type="number" min={0} value={doorUnlockDuration} onChange={(event) => setDoorUnlockDuration(event.target.value)} required />
                </FormItem>
                <FormItem label={t('buildingDoors.fields.doorHeldTimeoutInSecond')} htmlFor="doorHeldTimeout">
                  <Input id="doorHeldTimeout" type="number" min={0} value={doorHeldTimeout} placeholder={t('buildingDoors.fields.doorHeldTimeoutDefault')}
                    onChange={(event) => setDoorHeldTimeout(event.target.value)} />
                </FormItem>
                <CheckTile checked={isActive} onChange={setIsActive}>{t('buildingDoors.fields.isActive')}</CheckTile>
              </FormSection>

              <FormSection title={t('buildingDoors.equipmentSection')}>
                <FormItem label={t('buildingDoors.fields.usage')} htmlFor="doorUsage">
                  <SearchableSelect id="doorUsage" value={doorUsage} onChange={(value) => changeUsage(Number(value) as DoorUsage)} allowEmpty={false}
                    validationMessage={noUsageText} emptyText={noUsageText}
                    options={usageOptions.map((value) => ({ value: String(value), label: t(`buildingDoors.usages.${value}`) }))} />
                  <BoardKindHint boardKind={hintKind} usages={usages} className="mt-1" />
                </FormItem>
                {isParking && (
                  <FormItem label={t('buildingDoors.fields.parking')} htmlFor="doorParking" asterisk>
                    <SearchableSelect id="doorParking" options={parkings} value={parkingId} onChange={setParkingId} loading={isLoadingLists} required />
                  </FormItem>
                )}
                {doorUsage === ELEVATOR_DOOR && (
                  <FormItem label={t('buildingDoors.fields.elevator')} htmlFor="doorElevator" asterisk>
                    <EquipmentPickerField id="doorElevator" kind="elevator" choices={pickers.elevator} title={t('buildingDoors.fields.elevator')} required
                      value={elevatorId ? [elevatorId] : []} saved={savedEquipment(door, 'elevator')} onChange={([id = '']) => setElevatorId(id)} />
                  </FormItem>
                )}
                <FormItem label={t('buildingDoors.fields.readerDevice')} htmlFor="doorReader" asterisk={isReaderRequired}>
                  <EquipmentPickerField id="doorReader" kind="reader" choices={pickers.reader} title={t('buildingDoors.fields.readerDevice')}
                    required={isReaderRequired} requiredMessage={isParking ? t('buildingDoors.readerOrCameraRequired') : undefined}
                    value={readerDeviceId ? [readerDeviceId] : []} saved={savedEquipment(door, 'reader')} onChange={([id = '']) => setReaderDeviceId(id)} />
                </FormItem>
                {isParking && (
                  <FormItem label={t('buildingDoors.fields.readerCamera')} htmlFor="doorReaderCamera" asterisk={!readerDeviceId}>
                    <EquipmentPickerField id="doorReaderCamera" kind="camera" choices={pickers.camera} title={t('buildingDoors.fields.readerCamera')}
                      required={!readerDeviceId} requiredMessage={t('buildingDoors.readerOrCameraRequired')}
                      value={readerCameraId ? [readerCameraId] : []} saved={savedEquipment(door, 'camera')} onChange={([id = '']) => setReaderCameraId(id)} />
                  </FormItem>
                )}
                {doorUsage === ELEVATOR_DOOR && <p className={HINT_CLASS}>{t('buildingDoors.elevatorHint')}</p>}
                {isParking && <p className={HINT_CLASS}>{t('buildingDoors.parkingReadersHint')}</p>}
                {isParking && (readerDeviceId && isBoardStandalone
                  ? <StandaloneBoardAlert className="@sm:col-span-2" />
                  : <p className={HINT_CLASS}>{t('buildingDoors.parkingHint')}</p>)}
              </FormSection>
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
          {error && <Alert type="danger" className="mb-3">{t(`buildingDoors.errors.${error}`)}</Alert>}
          <div className="flex flex-wrap justify-end gap-2">
            <Button type="button" disabled={isSubmitting} onClick={onClose}>{t('common.cancel')}</Button>
            <Button variant="solid" type="submit" loading={isSubmitting}>{t(isSubmitting ? 'buildingDoors.saving' : 'buildingDoors.save')}</Button>
          </div>
        </div>
      </form>
    </Dialog>
  );
}
