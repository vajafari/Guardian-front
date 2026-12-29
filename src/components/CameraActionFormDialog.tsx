import { useEffect, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { searchAllBuildingDoors } from '../api/buildingDoorService';
import { saveCameraAction } from '../api/cameraActionService';
import { DOOR_EVENTS, READER_EVENTS, REFUSED_PASSAGE_EVENT, VALID_PASSAGE_EVENT } from '../data/deviceEvents';
import type { BuildingDoorFullInfo } from '../types/buildingDoor';
import type { CameraFullInfo } from '../types/camera';
import {
  CAMERA_ACTION_DEFAULT_SECONDS,
  CAMERA_ACTION_MAX_SECONDS,
  CAMERA_ACTION_TYPE_OPTIONS,
  CameraActionError,
  RECORD_MOVIE,
  TAKE_PHOTO,
  type CameraAction,
  type CameraActionErrorCode,
  type CameraActionType,
} from '../types/cameraAction';
import { installPlaceTitle } from '../utils/installPlace';
import { withObjectName } from '../utils/objectTitle';
import { FormDialogFrame } from './FormDialogFrame';
import { FormSection } from './FormSection';
import { NativeSelect } from './NativeSelect';
import { SearchableSelect } from './SearchableSelect';
import { Alert, FormItem, Input } from './ui';

/** The three parts of the event choice: a passage, a refused passage, or one of the other events of the door and its reader. */
type EventKind = 'attendance' | 'invalidAttendance' | 'deviceEvent';
const EVENT_KINDS: readonly EventKind[] = ['attendance', 'invalidAttendance', 'deviceEvent'];

function eventKindOf(eventType: number | undefined): EventKind {
  if (eventType === undefined || eventType === VALID_PASSAGE_EVENT) return 'attendance';
  return eventType === REFUSED_PASSAGE_EVENT ? 'invalidAttendance' : 'deviceEvent';
}

interface CameraActionFormDialogProps {
  isOpen: boolean;
  /** The camera that takes the photo or records the movie. */
  camera: Pick<CameraFullInfo, 'id' | 'networkVideoRecorderId'>;
  action: CameraAction | null;
  onClose: () => void;
  onSaved: () => void;
}

/** Add / edit form of one rule of a camera: at which event of which door it takes a photo or records a movie. */
export function CameraActionFormDialog({ isOpen, camera, action, onClose, onSaved }: CameraActionFormDialogProps) {
  const { t } = useTranslation();
  const [title, setTitle] = useState('');
  const [doorId, setDoorId] = useState('');
  const [eventKind, setEventKind] = useState<EventKind>('attendance');
  const [deviceEvent, setDeviceEvent] = useState('');
  const [actionType, setActionType] = useState<CameraActionType>(TAKE_PHOTO);
  const [secondsBefore, setSecondsBefore] = useState('');
  const [secondsAfter, setSecondsAfter] = useState('');
  const [doors, setDoors] = useState<BuildingDoorFullInfo[]>([]);
  const [doorsStatus, setDoorsStatus] = useState<'loading' | 'ready' | 'failed'>('loading');
  const [doorsAttempt, setDoorsAttempt] = useState(0);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<CameraActionErrorCode | null>(null);

  const isEdit = action !== null;
  const isMovie = actionType === RECORD_MOVIE;

  const reset = () => {
    const kind = eventKindOf(action?.eventType);
    setTitle(action?.title ?? '');
    setDoorId(action?.doorId ?? '');
    setEventKind(kind);
    setDeviceEvent(action && kind === 'deviceEvent' ? String(action.eventType) : '');
    setActionType(action?.cameraActionType ?? TAKE_PHOTO);
    setSecondsBefore(String(action?.durationBeforeInSecond ?? CAMERA_ACTION_DEFAULT_SECONDS));
    setSecondsAfter(String(action?.durationAfterInSecond ?? CAMERA_ACTION_DEFAULT_SECONDS));
    setError(null);
  };

  useEffect(() => {
    if (isOpen) reset();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, action]);

  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    searchAllBuildingDoors().then((result) => {
      if (!active) return;
      setDoors(result);
      setDoorsStatus('ready');
    }).catch(() => {
      if (active) setDoorsStatus('failed');
    });
    return () => {
      active = false;
      // The next opening, or another attempt, starts reading again.
      setDoorsStatus('loading');
    };
  }, [isOpen, doorsAttempt]);

  const doorOptions = doors.map((door) => ({
    value: door.id,
    label: door.isActive ? door.title : t('accessLevels.picker.inactive', { title: door.title }),
    description: [door.deviceTitle, installPlaceTitle(door)].filter(Boolean).join(' · '),
  }));
  if (action && !doors.some(({ id }) => id === action.doorId)) {
    doorOptions.unshift({ value: action.doorId, label: action.doorTitle, description: '' });
  }

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isSubmitting) return;
    setError(null);
    setIsSubmitting(true);
    try {
      await saveCameraAction({
        id: action?.id ?? crypto.randomUUID(),
        title: title.trim(),
        doorId,
        eventType: eventKind === 'attendance' ? VALID_PASSAGE_EVENT : eventKind === 'invalidAttendance' ? REFUSED_PASSAGE_EVENT : Number(deviceEvent),
        cameraId: camera.id,
        cameraActionType: actionType,
        durationBeforeInSecond: isMovie ? Number(secondsBefore) : null,
        durationAfterInSecond: isMovie ? Number(secondsAfter) : null,
      }, isEdit);
      onSaved();
      onClose();
    } catch (err) {
      setError(err instanceof CameraActionError ? err.code : 'unknown');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <FormDialogFrame isOpen={isOpen} onClose={onClose} width={640} onSubmit={handleSubmit}
      title={isEdit ? withObjectName(t('cameraActions.editTitle'), action.title) : t('cameraActions.addTitle')}
      error={error && t(`cameraActions.errors.${error}`)}
      submitLabel={t(isSubmitting ? 'cameraActions.saving' : 'cameraActions.save')} isSubmitting={isSubmitting}>
      <FormSection title={t('cameraActions.formSections.event')}>
        <FormItem label={t('cameraActions.fields.title')} htmlFor="cameraActionTitle" className="@sm:col-span-2" asterisk>
          <Input id="cameraActionTitle" value={title} maxLength={500} onChange={(event) => setTitle(event.target.value)} required />
        </FormItem>
        <FormItem label={t('cameraActions.fields.door')} htmlFor="cameraActionDoor" className="@sm:col-span-2" asterisk>
          <SearchableSelect id="cameraActionDoor" value={doorId} onChange={setDoorId} loading={doorsStatus === 'loading'} required options={doorOptions} />
          {doorsStatus === 'failed' && (
            <div className="mt-1 flex flex-wrap items-center gap-x-2 text-xs">
              <span>{t('cameraActions.doorsLoadError')}</span>
              <button className="text-primary underline" type="button" onClick={() => setDoorsAttempt((current) => current + 1)}>{t('devices.retry')}</button>
            </div>
          )}
        </FormItem>
        <FormItem label={t('cameraActions.fields.eventKind')} htmlFor="cameraActionEventKind"
          className={eventKind === 'deviceEvent' ? undefined : '@sm:col-span-2'} asterisk>
          <NativeSelect id="cameraActionEventKind" value={eventKind} onChange={(event) => setEventKind(event.target.value as EventKind)}>
            {EVENT_KINDS.map((kind) => <option key={kind} value={kind}>{t(`cameraActions.eventKinds.${kind}`)}</option>)}
          </NativeSelect>
        </FormItem>
        {eventKind === 'deviceEvent' && (
          <>
            <FormItem label={t('cameraActions.fields.event')} htmlFor="cameraActionEvent" asterisk>
              <SearchableSelect id="cameraActionEvent" value={deviceEvent} onChange={setDeviceEvent} required
                options={[
                  ...DOOR_EVENTS.map((value) => ({ value: String(value), label: t(`deviceEvents.${value}`), description: t('cameraActions.eventSources.door') })),
                  ...READER_EVENTS.map((value) => ({ value: String(value), label: t(`deviceEvents.${value}`), description: t('cameraActions.eventSources.reader') })),
                ]} />
            </FormItem>
            <p className="text-xs text-gray-500 dark:text-gray-400 @sm:col-span-2">{t('cameraActions.eventHint')}</p>
          </>
        )}
      </FormSection>

      <FormSection title={t('cameraActions.formSections.action')}>
        <FormItem label={t('cameraActions.fields.actionType')} htmlFor="cameraActionType" className="@sm:col-span-2" asterisk>
          <NativeSelect id="cameraActionType" value={actionType} onChange={(event) => setActionType(Number(event.target.value) as CameraActionType)}>
            {CAMERA_ACTION_TYPE_OPTIONS.map((value) => <option key={value} value={value}>{t(`cameraActions.actionTypes.${value}`)}</option>)}
          </NativeSelect>
        </FormItem>
        {isMovie && (
          <>
            <FormItem label={t('cameraActions.fields.before')} htmlFor="cameraActionBefore" asterisk>
              <Input id="cameraActionBefore" type="number" min={0} max={CAMERA_ACTION_MAX_SECONDS} step={1} value={secondsBefore}
                onChange={(event) => setSecondsBefore(event.target.value)} required />
              <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">{t('cameraActions.durationHint', { max: CAMERA_ACTION_MAX_SECONDS })}</p>
            </FormItem>
            <FormItem label={t('cameraActions.fields.after')} htmlFor="cameraActionAfter" asterisk>
              <Input id="cameraActionAfter" type="number" min={0} max={CAMERA_ACTION_MAX_SECONDS} step={1} value={secondsAfter}
                onChange={(event) => setSecondsAfter(event.target.value)} required />
              <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">{t('cameraActions.durationHint', { max: CAMERA_ACTION_MAX_SECONDS })}</p>
            </FormItem>
          </>
        )}
        {!camera.networkVideoRecorderId && (
          <Alert type="warning" showIcon className="@sm:col-span-2">
            {t('cameraActions.noRecorder')}{isMovie && ` ${t('cameraActions.recorderForPast')}`}
          </Alert>
        )}
      </FormSection>
    </FormDialogFrame>
  );
}
