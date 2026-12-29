import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { listNetworkVideoRecorders } from '../api/networkVideoRecorderService';
import type { CameraFullInfo } from '../types/camera';
import type { NetworkVideoRecorderListItem } from '../types/networkVideoRecorder';
import { SearchableSelect } from './SearchableSelect';
import { FormItem, Input } from './ui';

interface CameraRecorderFieldsProps {
  /** The chosen video recorder, '' for none. */
  recorderId: string;
  /** The channel as it is typed. */
  channelNumber: string;
  /** What the camera is saved with: its recorder keeps its name in the field also when the list could not be read. */
  saved: Pick<CameraFullInfo, 'networkVideoRecorderId' | 'networkVideoRecorderTitle'> | null;
  onChange: (recorderId: string, channelNumber: string) => void;
}

/**
 * The video recorder (NVR) that a camera is connected to, if any, and its channel there, as two items of a form grid. The component
 * reads the recorders itself.
 */
export function CameraRecorderFields({ recorderId, channelNumber, saved, onChange }: CameraRecorderFieldsProps) {
  const { t } = useTranslation();
  const [recorders, setRecorders] = useState<NetworkVideoRecorderListItem[]>([]);
  const [status, setStatus] = useState<'loading' | 'ready' | 'failed'>('loading');
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    listNetworkVideoRecorders().then((result) => {
      if (!active) return;
      setRecorders(result);
      setStatus('ready');
    }).catch(() => {
      if (active) setStatus('failed');
    });
    return () => { active = false; };
  }, [attempt]);

  const retry = () => {
    setStatus('loading');
    setAttempt((current) => current + 1);
  };
  const options = recorders.map(({ id, title, isActive }) => ({
    value: id,
    label: isActive ? title : t('accessLevels.picker.inactive', { title }),
  }));
  if (saved?.networkVideoRecorderId && !recorders.some(({ id }) => id === saved.networkVideoRecorderId)) {
    options.unshift({ value: saved.networkVideoRecorderId, label: saved.networkVideoRecorderTitle ?? '' });
  }
  // A channel is a number on one recorder, so it goes away with its recorder.
  const changeRecorder = (nextId: string) => {
    if (nextId !== recorderId) onChange(nextId, '');
  };

  return (
    <>
      <FormItem label={t('cameras.fields.networkVideoRecorder')} htmlFor="cameraRecorder">
        <SearchableSelect id="cameraRecorder" value={recorderId} onChange={changeRecorder} loading={status === 'loading'}
          placeholder={t('cameras.recorder.none')} options={options} />
        {status === 'failed' && (
          <div className="mt-1 flex flex-wrap items-center gap-x-2 text-xs">
            <span>{t('cameras.recorder.loadError')}</span>
            <button className="text-primary underline" type="button" onClick={retry}>{t('devices.retry')}</button>
          </div>
        )}
      </FormItem>
      <FormItem label={t('cameras.fields.channelNumber')} htmlFor="cameraChannelNumber" asterisk={!!recorderId}>
        <Input id="cameraChannelNumber" type="number" min={1} step={1} value={channelNumber} disabled={!recorderId} required={!!recorderId}
          onChange={(event) => onChange(recorderId, event.target.value)} />
        <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">{t('cameras.recorder.channelHint')}</p>
      </FormItem>
    </>
  );
}
