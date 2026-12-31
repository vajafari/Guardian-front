import { useEffect, useId, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { saveCamera } from '../api/cameraService';
import type { InstallPlace } from '../types/building';
import {
  CameraError,
  type CameraErrorCode,
  type CameraFullInfo,
  type CameraProducer,
  type CameraTask,
} from '../types/camera';
import { Alert, Button, Dialog, FormContainer, FormItem, Input } from './ui';
import { FormTabList, FormTabPanel } from './FormTabs';
import { useFormTabs } from '../hooks/useFormTabs';
import { withObjectName } from '../utils/objectTitle';
import { CameraActionsTab } from './CameraActionsTab';
import { CameraRecorderFields } from './CameraRecorderFields';
import { InstallPlaceFields } from './InstallPlaceFields';
import { SearchableSelect } from './SearchableSelect';

interface CameraFormDialogProps {
  isOpen: boolean;
  camera: CameraFullInfo | null;
  onClose: () => void;
  onSaved: () => void;
}

const CAMERA_PRODUCER_OPTIONS: CameraProducer[] = [1, 2, 3];
const CAMERA_TASK_OPTIONS: CameraTask[] = [1, 2];
const FIELD_TABS = ['identity', 'connection', 'authentication'] as const;
const SAVED_CAMERA_TABS = [...FIELD_TABS, 'actions'] as const;
const IDENTITY_ERRORS: ReadonlySet<CameraErrorCode> = new Set([
  'title-invalid', 'camera-task-invalid', 'reads-for-a-door', 'building-not-found', 'floor-not-in-building', 'building-cannot-change',
]);
const CONNECTION_ERRORS: ReadonlySet<CameraErrorCode> = new Set(['ip-invalid', 'port-invalid', 'channel-invalid', 'recorder-not-found']);
const NO_PLACE: InstallPlace = { buildingId: '', buildingFloorId: null };
const FIELD_GRID_CLASS = 'grid min-w-0 gap-x-5 gap-y-3 @sm:grid-cols-2 [&>.form-item]:mb-0 [&>.form-item]:min-w-0';

/**
 * Add / edit form of a camera. A saved camera has one more tab, `actions`: the rules that make it take photos and record movies when
 * something happens at a door. They are saved at once, apart from the fields of the camera.
 */
export function CameraFormDialog({ isOpen, camera, onClose, onSaved }: CameraFormDialogProps) {
  const { t } = useTranslation();
  const titleId = useId();
  const formId = `${titleId}-form`;
  const tabs = useFormTabs<typeof SAVED_CAMERA_TABS[number]>(titleId, camera ? SAVED_CAMERA_TABS : FIELD_TABS);
  const [title, setTitle] = useState('');
  const [ipAddress, setIpAddress] = useState('');
  const [port, setPort] = useState('554');
  const [userName, setUserName] = useState('');
  const [password, setPassword] = useState('');
  const [place, setPlace] = useState(NO_PLACE);
  const [cameraProducer, setCameraProducer] = useState<CameraProducer>(3);
  const [cameraTask, setCameraTask] = useState<CameraTask>(1);
  const [rtspString, setRtspString] = useState('');
  const [recorderId, setRecorderId] = useState('');
  const [channelNumber, setChannelNumber] = useState('');
  const [apiBasicAuthUsername, setApiBasicAuthUsername] = useState('');
  const [apiBasicAuthPassword, setApiBasicAuthPassword] = useState('');
  const [isActive, setIsActive] = useState(true);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<CameraErrorCode | null>(null);

  const isEdit = camera !== null;

  const reset = () => {
    tabs.setActiveTab('identity');
    setTitle(camera?.title ?? '');
    setIpAddress(camera?.ipAddress ?? '');
    setPort(camera ? String(camera.port) : '554');
    setUserName(camera?.userName ?? '');
    setPassword(camera?.password ?? '');
    setPlace(camera ? { buildingId: camera.buildingId, buildingFloorId: camera.buildingFloorId } : NO_PLACE);
    setCameraProducer(camera?.cameraProducer ?? 3);
    setCameraTask(camera?.cameraTask ?? 1);
    setRtspString(camera?.rtspString ?? '');
    setRecorderId(camera?.networkVideoRecorderId ?? '');
    setChannelNumber(camera?.channelNumber != null ? String(camera.channelNumber) : '');
    setApiBasicAuthUsername(camera?.apiBasicAuthUsername ?? '');
    setApiBasicAuthPassword(camera?.apiBasicAuthPassword ?? '');
    setIsActive(camera?.isActive ?? true);
    setError(null);
  };

  useEffect(() => {
    if (isOpen) reset();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, camera]);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    setIsSubmitting(true);

    const payload = {
      id: camera?.id ?? crypto.randomUUID(),
      title,
      ipAddress,
      port: Number(port),
      userName,
      password,
      ...place,
      cameraProducer,
      cameraTask,
      rtspString: rtspString || null,
      apiBasicAuthUsername: apiBasicAuthUsername || null,
      apiBasicAuthPassword: apiBasicAuthPassword || null,
      cameraSettingsInJson: '{}',
      isActive,
      networkVideoRecorderId: recorderId || null,
      channelNumber: recorderId ? Number(channelNumber) : null,
    };

    try {
      await saveCamera(payload, isEdit);
      onSaved();
      onClose();
    } catch (err) {
      const code = err instanceof CameraError ? err.code : 'unknown';
      setError(code);
      if (CONNECTION_ERRORS.has(code)) tabs.setActiveTab('connection');
      else if (IDENTITY_ERRORS.has(code)) tabs.setActiveTab('identity');
    } finally {
      setIsSubmitting(false);
    }
  };

  const isOnActions = tabs.activeTab === 'actions';

  return (
    <Dialog isOpen={isOpen} onClose={onClose} onRequestClose={onClose} width={isEdit ? 1000 : 760}
      aria={{ labelledby: titleId }}
      contentClassName={`my-3 flex flex-col p-4 sm:px-6 ${isEdit ? 'h-[min(42rem,calc(100dvh-1.5rem))]' : 'h-[min(34rem,calc(100dvh-1.5rem))]'}`}>
      <h4 id={titleId} className="mb-3 shrink-0 pe-9">{(isEdit ? withObjectName(t('cameras.editTitle'), camera?.title) : t('cameras.addTitle'))}</h4>

      <div className="flex min-h-0 flex-1 flex-col [&>[role=tablist]]:flex-wrap">
        <FormTabList state={tabs} labelledBy={titleId} label={(tab) => t(`cameras.formSections.${tab}`)} />
        <form id={formId} onSubmit={handleSubmit} onInvalid={tabs.revealInvalidField}
          className={isOnActions ? 'hidden' : 'flex min-h-0 flex-1 flex-col'}>
          <FormContainer size="sm" className="@container flex min-h-0 flex-1 flex-col">
            <FormTabPanel state={tabs} tab="identity">
              <div className={FIELD_GRID_CLASS}>
                <FormItem label={t('cameras.fields.title')} htmlFor="cameraTitle" asterisk>
                  <Input id="cameraTitle" value={title} onChange={(event) => setTitle(event.target.value)} required />
                </FormItem>
                <InstallPlaceFields idPrefix="camera" value={place} onChange={setPlace} isBuildingFixed={isEdit}
                  buildingNote={t(isEdit ? 'cameras.errors.building-cannot-change' : 'cameras.fixedAfterSaveHint')} />
                <FormItem label={t('cameras.fields.cameraProducer')} htmlFor="cameraProducer">
                  <SearchableSelect
                    id="cameraProducer"
                    value={cameraProducer}
                    onChange={(nextValue) => setCameraProducer(Number(nextValue) as CameraProducer)} allowEmpty={false}>
                    {CAMERA_PRODUCER_OPTIONS.map((value) => (
                      <option key={value} value={value}>
                        {t(`cameras.cameraProducers.${value}`)}
                      </option>
                    ))}
                  </SearchableSelect>
                </FormItem>
                <FormItem label={t('cameras.fields.cameraTask')} htmlFor="cameraTask">
                  <SearchableSelect
                    id="cameraTask"
                    value={cameraTask}
                    onChange={(nextValue) => setCameraTask(Number(nextValue) as CameraTask)} allowEmpty={false}>
                    {CAMERA_TASK_OPTIONS.map((value) => (
                      <option key={value} value={value}>
                        {t(`cameras.cameraTasks.${value}`)}
                      </option>
                    ))}
                  </SearchableSelect>
                </FormItem>
                <label className="flex items-center gap-2 text-sm text-gray-600 dark:text-gray-300 @sm:col-span-2">
                  <input type="checkbox" checked={isActive} onChange={(event) => setIsActive(event.target.checked)} className="accent-primary" />
                  {t('cameras.fields.isActive')}
                </label>
              </div>
            </FormTabPanel>

            <FormTabPanel state={tabs} tab="connection">
              <div className={FIELD_GRID_CLASS}>
                <FormItem label={t('cameras.fields.ipAddress')} htmlFor="cameraIpAddress" asterisk>
                  <Input
                    id="cameraIpAddress"
                    value={ipAddress}
                    onChange={(event) => setIpAddress(event.target.value)}
                    placeholder="192.168.1.100"
                    required
                  />
                </FormItem>
                <FormItem label={t('cameras.fields.port')} htmlFor="cameraPort" asterisk>
                  <Input id="cameraPort" type="number" value={port} onChange={(event) => setPort(event.target.value)} required />
                </FormItem>
                <FormItem label={t('cameras.fields.rtspString')} htmlFor="cameraRtspString" className="@sm:col-span-2">
                  <Input id="cameraRtspString" value={rtspString} onChange={(event) => setRtspString(event.target.value)} />
                </FormItem>
                <CameraRecorderFields recorderId={recorderId} channelNumber={channelNumber} saved={camera}
                  onChange={(nextRecorderId, nextChannelNumber) => {
                    setRecorderId(nextRecorderId);
                    setChannelNumber(nextChannelNumber);
                  }} />
              </div>
            </FormTabPanel>

            <FormTabPanel state={tabs} tab="authentication">
              <div className={FIELD_GRID_CLASS}>
                <FormItem label={t('cameras.fields.userName')} htmlFor="cameraUserName" asterisk>
                  <Input id="cameraUserName" value={userName} onChange={(event) => setUserName(event.target.value)} required />
                </FormItem>
                <FormItem label={t('cameras.fields.password')} htmlFor="cameraPassword" asterisk>
                  <Input id="cameraPassword" value={password} onChange={(event) => setPassword(event.target.value)} required />
                </FormItem>
                <FormItem label={t('cameras.fields.apiBasicAuthUsername')} htmlFor="cameraApiBasicAuthUsername">
                  <Input
                    id="cameraApiBasicAuthUsername"
                    value={apiBasicAuthUsername}
                    onChange={(event) => setApiBasicAuthUsername(event.target.value)}
                  />
                </FormItem>
                <FormItem label={t('cameras.fields.apiBasicAuthPassword')} htmlFor="cameraApiBasicAuthPassword">
                  <Input
                    id="cameraApiBasicAuthPassword"
                    value={apiBasicAuthPassword}
                    onChange={(event) => setApiBasicAuthPassword(event.target.value)}
                  />
                </FormItem>
              </div>
            </FormTabPanel>
          </FormContainer>
        </form>
        {/* Outside the form: a submit of the action form, which is in a portal, would bubble to it. */}
        {camera && (
          <FormTabPanel state={tabs} tab="actions">
            <CameraActionsTab camera={camera} />
          </FormTabPanel>
        )}

        <div className="mt-3 shrink-0 border-t border-gray-200 pt-3 dark:border-gray-700">
          {error && !isOnActions && <Alert type="danger" className="mb-3">{t(`cameras.errors.${error}`)}</Alert>}
          <div className="flex flex-wrap justify-end gap-2">
            {isOnActions ? (
              <Button type="button" onClick={onClose}>{t('cameras.close')}</Button>
            ) : (
              <>
                <Button type="button" disabled={isSubmitting} onClick={onClose}>{t('common.cancel')}</Button>
                <Button variant="solid" type="submit" form={formId} loading={isSubmitting}>
                  {t(isSubmitting ? 'cameras.saving' : 'cameras.save')}
                </Button>
              </>
            )}
          </div>
        </div>
      </div>
    </Dialog>
  );
}
