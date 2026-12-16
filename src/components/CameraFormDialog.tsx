import { useEffect, useId, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { saveCamera } from '../api/cameraService';
import { listLocations } from '../api/locationService';
import {
  CameraError,
  type Camera,
  type CameraErrorCode,
  type CameraProducer,
  type CameraTask,
  type ModuleFlag,
} from '../types/camera';
import type { IoType } from '../types/device';
import type { Location } from '../types/location';
import { Alert, Button, Dialog, FormContainer, FormItem, Input } from './ui';
import { MultiSelectDropdown } from './MultiSelectDropdown';
import { FormTabList, FormTabPanel } from './FormTabs';
import { useFormTabs } from '../hooks/useFormTabs';
import { withObjectName } from '../utils/objectTitle';
import { SearchableSelect } from './SearchableSelect';

interface CameraFormDialogProps {
  isOpen: boolean;
  camera: Camera | null;
  onClose: () => void;
  onSaved: () => void;
}

const CAMERA_PRODUCER_OPTIONS: CameraProducer[] = [1, 2, 3];
const CAMERA_TASK_OPTIONS: CameraTask[] = [1, 2, 3];
const IO_TYPE_OPTIONS: IoType[] = [0, 1, 2, 3];
const MODULE_FLAG_VALUES: ModuleFlag[] = [1, 2, 4, 8, 16, 32, 64, 256];
const CAMERA_TABS = ['identity', 'connection', 'authentication', 'configuration'] as const;
const FIELD_GRID_CLASS = 'grid min-w-0 gap-x-5 gap-y-3 @sm:grid-cols-2 [&>.form-item]:mb-0 [&>.form-item]:min-w-0';

export function CameraFormDialog({ isOpen, camera, onClose, onSaved }: CameraFormDialogProps) {
  const { t } = useTranslation();
  const titleId = useId();
  const tabs = useFormTabs(titleId, CAMERA_TABS);
  const [title, setTitle] = useState('');
  const [ipAddress, setIpAddress] = useState('');
  const [port, setPort] = useState('554');
  const [userName, setUserName] = useState('');
  const [password, setPassword] = useState('');
  const [locationId, setLocationId] = useState('');
  const [cameraProducer, setCameraProducer] = useState<CameraProducer>(3);
  const [cameraTask, setCameraTask] = useState<CameraTask>(1);
  const [rtspString, setRtspString] = useState('');
  const [apiBasicAuthUsername, setApiBasicAuthUsername] = useState('');
  const [apiBasicAuthPassword, setApiBasicAuthPassword] = useState('');
  const [moduleFlags, setModuleFlags] = useState<string[]>(['1']);
  const [ioType, setIoType] = useState<IoType>(0);
  const [isActive, setIsActive] = useState(true);

  const [locations, setLocations] = useState<Location[]>([]);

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
    setLocationId(camera?.locationId ?? '');
    setCameraProducer(camera?.cameraProducer ?? 3);
    setCameraTask(camera?.cameraTask ?? 1);
    setRtspString(camera?.rtspString ?? '');
    setApiBasicAuthUsername(camera?.apiBasicAuthUsername ?? '');
    setApiBasicAuthPassword(camera?.apiBasicAuthPassword ?? '');
    setModuleFlags(
      camera ? MODULE_FLAG_VALUES.filter((flag) => (camera.moduleId & flag) === flag).map(String) : ['1'],
    );
    setIoType(camera?.ioType ?? 0);
    setIsActive(camera?.isActive ?? true);
    setError(null);
  };

  useEffect(() => {
    if (isOpen) {
      reset();
      listLocations().then(setLocations);
    }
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
      locationId,
      cameraProducer,
      cameraTask,
      rtspString: rtspString || null,
      apiBasicAuthUsername: apiBasicAuthUsername || null,
      apiBasicAuthPassword: apiBasicAuthPassword || null,
      cameraSettingsInJson: '{}',
      ioType,
      moduleId: moduleFlags.reduce((mask, flag) => mask | Number(flag), 0),
      isActive,
    };

    try {
      await saveCamera(payload, isEdit);
      onSaved();
      onClose();
    } catch (err) {
      const code = err instanceof CameraError ? err.code : 'unknown';
      setError(code);
      if (code === 'ip-invalid' || code === 'port-invalid') {
        tabs.setActiveTab('connection');
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog isOpen={isOpen} onClose={onClose} onRequestClose={onClose} width={760}
      aria={{ labelledby: titleId }}
      contentClassName="my-3 flex h-[min(34rem,calc(100dvh-1.5rem))] flex-col p-4 sm:px-6">
      <h4 id={titleId} className="mb-3 shrink-0 pe-9">{(isEdit ? withObjectName(t('cameras.editTitle'), camera?.title) : t('cameras.addTitle'))}</h4>

      <form onSubmit={handleSubmit} onInvalid={tabs.revealInvalidField}
        className="flex min-h-0 flex-1 flex-col [&>[role=tablist]]:flex-wrap">
        <FormTabList state={tabs} labelledBy={titleId} label={(tab) => t(`cameras.formSections.${tab}`)} />
        <FormContainer size="sm" className="@container flex min-h-0 flex-1 flex-col">
          <FormTabPanel state={tabs} tab="identity">
            <div className={FIELD_GRID_CLASS}>
              <FormItem label={t('cameras.fields.title')} htmlFor="cameraTitle" asterisk>
                <Input id="cameraTitle" value={title} onChange={(event) => setTitle(event.target.value)} required />
              </FormItem>
              <FormItem label={t('cameras.fields.location')} htmlFor="cameraLocation" asterisk>
                <SearchableSelect
                  id="cameraLocation"
                  value={locationId}
                  onChange={(value) => setLocationId(value)}
                  required
                >
                  <option value="">—</option>
                  {locations.map((location) => (
                    <option key={location.id} value={location.id}>
                      {location.title}
                    </option>
                  ))}
                </SearchableSelect>
              </FormItem>
              <FormItem label={t('cameras.fields.cameraProducer')} htmlFor="cameraProducer">
                <select
                  id="cameraProducer"
                  className="input"
                  value={cameraProducer}
                  onChange={(event) => setCameraProducer(Number(event.target.value) as CameraProducer)}
                >
                  {CAMERA_PRODUCER_OPTIONS.map((value) => (
                    <option key={value} value={value}>
                      {t(`cameras.cameraProducers.${value}`)}
                    </option>
                  ))}
                </select>
              </FormItem>
              <FormItem label={t('cameras.fields.cameraTask')} htmlFor="cameraTask">
                <select
                  id="cameraTask"
                  className="input"
                  value={cameraTask}
                  onChange={(event) => setCameraTask(Number(event.target.value) as CameraTask)}
                >
                  {CAMERA_TASK_OPTIONS.map((value) => (
                    <option key={value} value={value}>
                      {t(`cameras.cameraTasks.${value}`)}
                    </option>
                  ))}
                </select>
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

          <FormTabPanel state={tabs} tab="configuration">
            <div className={FIELD_GRID_CLASS}>
              <FormItem label={t('cameras.fields.ioType')} htmlFor="cameraIoType">
                <select id="cameraIoType" className="input" value={ioType} onChange={(event) => setIoType(Number(event.target.value) as IoType)}>
                  {IO_TYPE_OPTIONS.map((value) => (
                    <option key={value} value={value}>
                      {t(`cameras.ioTypes.${value}`)}
                    </option>
                  ))}
                </select>
              </FormItem>
              <FormItem label={t('cameras.fields.moduleId')} htmlFor="cameraModuleId">
                <MultiSelectDropdown
                  id="cameraModuleId"
                  inline
                  options={MODULE_FLAG_VALUES.map((value) => ({ value: String(value), label: t(`cameras.moduleFlags.${value}`) }))}
                  selectedValues={moduleFlags}
                  onChange={setModuleFlags}
                />
              </FormItem>
            </div>
          </FormTabPanel>
        </FormContainer>

        <div className="mt-3 shrink-0 border-t border-gray-200 pt-3 dark:border-gray-700">
          {error && <Alert type="danger" className="mb-3">{t(`cameras.errors.${error}`)}</Alert>}
          <div className="flex flex-wrap justify-end gap-2">
            <Button type="button" disabled={isSubmitting} onClick={onClose}>{t('common.cancel')}</Button>
            <Button variant="solid" type="submit" loading={isSubmitting}>
              {t(isSubmitting ? 'cameras.saving' : 'cameras.save')}
            </Button>
          </div>
        </div>
      </form>
    </Dialog>
  );
}
