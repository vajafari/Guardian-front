import { useEffect, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { saveNetworkVideoRecorder } from '../api/networkVideoRecorderService';
import {
  NETWORK_VIDEO_RECORDER_VENDORS,
  NetworkVideoRecorderError,
  type NetworkVideoRecorder,
  type NetworkVideoRecorderErrorCode,
} from '../types/networkVideoRecorder';
import { withObjectName } from '../utils/objectTitle';
import { FormDialogFrame } from './FormDialogFrame';
import { CheckTile, FormSection } from './FormSection';
import { SearchableSelect } from './SearchableSelect';
import { FormItem, Input } from './ui';

interface NetworkVideoRecorderFormDialogProps {
  isOpen: boolean;
  recorder: NetworkVideoRecorder | null;
  onClose: () => void;
  onSaved: () => void;
}

/** Add / edit form of a video recorder (NVR). The backend sends the recorders to the camera service itself after every save. */
export function NetworkVideoRecorderFormDialog({ isOpen, recorder, onClose, onSaved }: NetworkVideoRecorderFormDialogProps) {
  const { t } = useTranslation();
  const [title, setTitle] = useState('');
  const [vendorType, setVendorType] = useState('');
  const [ipAddress, setIpAddress] = useState('');
  const [userName, setUserName] = useState('');
  const [password, setPassword] = useState('');
  const [isOnVifSupported, setIsOnVifSupported] = useState(false);
  const [isActive, setIsActive] = useState(true);
  const [description, setDescription] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<NetworkVideoRecorderErrorCode | null>(null);

  const isEdit = recorder !== null;

  const reset = () => {
    setTitle(recorder?.title ?? '');
    setVendorType(recorder ? String(recorder.vendorType) : '');
    setIpAddress(recorder?.ipAddress ?? '');
    setUserName(recorder?.userName ?? '');
    setPassword(recorder?.password ?? '');
    setIsOnVifSupported(recorder?.isOnVifSupported ?? false);
    setIsActive(recorder?.isActive ?? true);
    setDescription(recorder?.description ?? '');
    setError(null);
  };

  useEffect(() => {
    if (isOpen) reset();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, recorder]);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isSubmitting) return;
    setError(null);
    setIsSubmitting(true);
    try {
      await saveNetworkVideoRecorder({
        id: recorder?.id ?? crypto.randomUUID(),
        title: title.trim(),
        vendorType: Number(vendorType),
        ipAddress: ipAddress.trim(),
        userName: userName.trim(),
        password,
        isOnVifSupported,
        isActive,
        description: description.trim() || null,
      }, isEdit);
      onSaved();
      onClose();
    } catch (err) {
      setError(err instanceof NetworkVideoRecorderError ? err.code : 'unknown');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <FormDialogFrame isOpen={isOpen} onClose={onClose} width={640} onSubmit={handleSubmit}
      title={isEdit ? withObjectName(t('networkVideoRecorders.editTitle'), recorder.title) : t('networkVideoRecorders.addTitle')}
      error={error && t(`networkVideoRecorders.errors.${error}`)}
      submitLabel={t(isSubmitting ? 'networkVideoRecorders.saving' : 'networkVideoRecorders.save')} isSubmitting={isSubmitting}>
      <FormSection title={t('networkVideoRecorders.formSections.identity')}>
        <FormItem label={t('networkVideoRecorders.fields.title')} htmlFor="recorderTitle" asterisk>
          <Input id="recorderTitle" value={title} maxLength={200} onChange={(event) => setTitle(event.target.value)} required />
        </FormItem>
        <FormItem label={t('networkVideoRecorders.fields.vendorType')} htmlFor="recorderVendor" asterisk>
          <SearchableSelect id="recorderVendor" value={vendorType} onChange={setVendorType} required
            options={NETWORK_VIDEO_RECORDER_VENDORS.map((vendor) => ({ value: String(vendor), label: t(`networkVideoRecorders.vendors.${vendor}`) }))} />
        </FormItem>
        <FormItem label={t('networkVideoRecorders.fields.description')} htmlFor="recorderDescription" className="@sm:col-span-2">
          <Input id="recorderDescription" textArea rows={2} className="min-h-16!" value={description} maxLength={1000}
            onChange={(event) => setDescription(event.target.value)} />
        </FormItem>
        <CheckTile checked={isActive} onChange={setIsActive}>{t('networkVideoRecorders.fields.isActive')}</CheckTile>
      </FormSection>
      <FormSection title={t('networkVideoRecorders.formSections.connection')}>
        <FormItem label={t('networkVideoRecorders.fields.ipAddress')} htmlFor="recorderIpAddress" asterisk>
          <Input id="recorderIpAddress" dir="ltr" value={ipAddress} maxLength={50} placeholder="192.168.1.10"
            onChange={(event) => setIpAddress(event.target.value)} required />
        </FormItem>
        <CheckTile checked={isOnVifSupported} onChange={setIsOnVifSupported}>{t('networkVideoRecorders.fields.isOnVifSupported')}</CheckTile>
        <FormItem label={t('networkVideoRecorders.fields.userName')} htmlFor="recorderUserName" asterisk>
          <Input id="recorderUserName" value={userName} maxLength={100} onChange={(event) => setUserName(event.target.value)} required />
        </FormItem>
        <FormItem label={t('networkVideoRecorders.fields.password')} htmlFor="recorderPassword" asterisk>
          <Input id="recorderPassword" value={password} maxLength={100} onChange={(event) => setPassword(event.target.value)} required />
        </FormItem>
      </FormSection>
    </FormDialogFrame>
  );
}
