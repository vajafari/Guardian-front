import { useEffect, useId, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { saveDevice } from '../api/deviceService';
import type { InstallPlace } from '../types/building';
import { DeviceError, type Device, type DeviceErrorCode, type DeviceKind, type DevicePayload } from '../types/device';
import { Alert, Button, Dialog, FormContainer } from './ui';
import { DeviceFields } from './DeviceFields';
import { FormTabList, FormTabPanel } from './FormTabs';
import { useDeviceFields, type ReservedDevice } from '../hooks/useDeviceFields';
import { useFormTabs } from '../hooks/useFormTabs';
import { withObjectName } from '../utils/objectTitle';

interface DeviceFormDialogProps {
  isOpen: boolean;
  /** A board is saved here; a reader is only filled in (`onPrepare`) and saved with its door. */
  kind: DeviceKind;
  /** The saved device to edit, with the name of its type. */
  device: (Device & { deviceTypeTitle?: string }) | null;
  onClose: () => void;
  onSaved?: () => void;
  /** Hands the filled-in device over instead of saving it (board designer). */
  onPrepare?: (device: DevicePayload) => void;
  /** A device that was handed over before and is not saved yet. */
  draft?: DevicePayload;
  /** The title and the place that a new device starts with. */
  defaultTitle?: string;
  defaultPlace?: InstallPlace;
  allowedDeviceTypeIds?: readonly string[];
  reservedDevices?: readonly ReservedDevice[];
}

const DEVICE_TABS = ['identity', 'connection', 'configuration'] as const;
const CONNECTION_ERRORS: ReadonlySet<DeviceErrorCode> = new Set([
  'ip-invalid', 'tcp-port-invalid', 'connection-mode-invalid', 'connect-timeout-invalid', 'device-password-too-long',
]);
const IDENTITY_ERRORS: ReadonlySet<DeviceErrorCode> = new Set([
  'missing-fields', 'number-invalid', 'title-invalid', 'device-type-not-licensed', 'device-type-not-found', 'building-not-found', 'floor-not-in-building',
  'device-number-already-exists', 'serial-number-must-be-unique', 'serial-number-too-long', 'description-too-long', 'board-model-does-not-fit',
]);

export function DeviceFormDialog({
  isOpen, kind, device, onClose, onSaved, onPrepare, draft, defaultTitle, defaultPlace, allowedDeviceTypeIds, reservedDevices,
}: DeviceFormDialogProps) {
  const { t } = useTranslation();
  const titleId = useId();
  const tabs = useFormTabs(titleId, DEVICE_TABS);
  const fields = useDeviceFields({
    isOpen, kind, device, draft, defaultTitle, defaultPlace, allowedDeviceTypeIds, reservedDevices, savedTypeTitle: device?.deviceTypeTitle,
  });
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<DeviceErrorCode | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    tabs.setActiveTab('identity');
    setError(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, device, draft]);

  const showError = (code: DeviceErrorCode) => {
    setError(code);
    if (CONNECTION_ERRORS.has(code)) tabs.setActiveTab('connection');
    else if (IDENTITY_ERRORS.has(code)) tabs.setActiveTab('identity');
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    const { payload, issue } = fields.build();
    if (issue) return showError(issue);

    if (onPrepare) {
      onPrepare(payload);
      onClose();
      return;
    }

    setIsSubmitting(true);
    try {
      await saveDevice(payload, device !== null);
      onSaved?.();
      onClose();
    } catch (err) {
      showError(err instanceof DeviceError ? err.code : 'unknown');
    } finally {
      setIsSubmitting(false);
    }
  };

  const edited = device ?? draft;
  return (
    <Dialog isOpen={isOpen} onClose={onClose} onRequestClose={onClose} width={660}
      aria={{ labelledby: titleId }}
      contentClassName="my-4 flex h-[min(38rem,calc(100dvh-2rem))] flex-col p-4 sm:my-6 sm:h-[min(39rem,calc(100dvh-3rem))] sm:p-6">
      <h4 id={titleId} className="mb-3 shrink-0 pe-9">
        {edited ? withObjectName(t(`devices.${kind}.editTitle`), edited.title) : t(`devices.${kind}.addTitle`)}
      </h4>

      <form onSubmit={handleSubmit} onInvalid={tabs.revealInvalidField} className="flex min-h-0 flex-1 flex-col">
        <FormTabList state={tabs} labelledBy={titleId} label={(tab) => t(`devices.sections.${tab}`)} />
        {DEVICE_TABS.map((tab) => (
          <FormTabPanel key={tab} state={tabs} tab={tab}>
            <FormContainer size="sm" className="@container">
              <div className="grid min-w-0 gap-x-5 gap-y-4 @sm:grid-cols-2 [&>.form-item]:mb-0 [&>.form-item]:min-w-0">
                <DeviceFields state={fields} section={tab} idPrefix="device" error={error} onErrorFixed={() => setError(null)} />
              </div>
            </FormContainer>
          </FormTabPanel>
        ))}

        <div className="mt-4 shrink-0 border-t border-gray-200 pt-4 dark:border-gray-700">
          {error && <Alert type="danger" className="mb-3">{t(`devices.errors.${error}`)}</Alert>}
          <div className="flex flex-wrap justify-end gap-2">
            <Button type="button" disabled={isSubmitting} onClick={onClose}>{t('common.cancel')}</Button>
            <Button variant="solid" type="submit" loading={isSubmitting}>
              {t(onPrepare ? 'boardDesigner.useDevice' : isSubmitting ? 'devices.saving' : 'devices.save')}
            </Button>
          </div>
        </div>
      </form>
    </Dialog>
  );
}
