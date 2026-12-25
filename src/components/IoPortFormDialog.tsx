import { useEffect, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { getIoPortsByDevice, saveIoPort } from '../api/guardianControllerPortService';
import { listAllDevices } from '../api/deviceService';
import { listDeviceTypes } from '../api/deviceTypeService';
import { searchDeviceDoorsByDevice } from '../api/deviceDoorBaseService';
import { PRODUCER_GUARDIAN, type DeviceFullInfo } from '../types/device';
import { IoPortError, type ContactType, type GpioType, type IoPort, type IoPortErrorCode } from '../types/guardianControllerPort';
import type { DeviceDoorBaseFullInfo } from '../types/deviceDoorBase';
import { GUARDIAN_C3_CAPACITY, firstUnusedPortNumber } from '../utils/guardianControllerBoardCapacity';
import { Alert, Button, Dialog, FormContainer, FormItem, Input } from './ui';
import { withObjectName } from '../utils/objectTitle';
import { SearchableSelect } from './SearchableSelect';

interface IoPortFormDialogProps {
  isOpen: boolean;
  ioPort: IoPort | null;
  onClose: () => void;
  onSaved: () => void;
}

const DOOR_REQUIRED_GPIO_TYPES: GpioType[] = [1, 4]; // DoorContact, ExitButton
const GPIO_TYPE_OPTIONS: GpioType[] = [1, 2, 3, 4, 5, 6];
const CONTACT_TYPE_OPTIONS: ContactType[] = [1, 2];

export function IoPortFormDialog({ isOpen, ioPort, onClose, onSaved }: IoPortFormDialogProps) {
  const { t } = useTranslation();
  const [boards, setBoards] = useState<DeviceFullInfo[]>([]);
  const [deviceId, setDeviceId] = useState('');
  const [doors, setDoors] = useState<DeviceDoorBaseFullInfo[]>([]);
  const [doorId, setDoorId] = useState('');
  const [ioNumber, setIoNumber] = useState('');
  const [title, setTitle] = useState('');
  const [gpioType, setGpioType] = useState<GpioType>(1);
  const [contactType, setContactType] = useState<ContactType>(1);
  const [description, setDescription] = useState('');
  const [isActive, setIsActive] = useState(true);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<IoPortErrorCode | null>(null);

  const isEdit = ioPort !== null;
  const isDoorRequired = DOOR_REQUIRED_GPIO_TYPES.includes(gpioType);

  const reset = () => {
    setDeviceId(ioPort?.deviceId ?? '');
    setDoorId(ioPort?.doorId ?? '');
    setIoNumber(ioPort ? String(ioPort.ioNumber) : '');
    setTitle(ioPort?.title ?? '');
    setGpioType(ioPort?.gpioType ?? 1);
    setContactType(ioPort?.contactType ?? 1);
    setDescription(ioPort?.description ?? '');
    setIsActive(ioPort?.isActive ?? true);
    setDoors([]);
    setError(null);
  };

  useEffect(() => {
    if (isOpen) {
      reset();
      Promise.all([listDeviceTypes(), listAllDevices()]).then(([deviceTypes, devices]) => {
        const guardianDeviceTypeIds = new Set(deviceTypes.filter((type) => type.producerNumber === PRODUCER_GUARDIAN).map((type) => type.id));
        setBoards(devices.filter((device) => guardianDeviceTypeIds.has(device.deviceTypeId)));
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, ioPort]);

  useEffect(() => {
    if (!deviceId) {
      setDoors([]);
      return;
    }
    searchDeviceDoorsByDevice(deviceId).then(setDoors);
    if (!ioPort) {
      getIoPortsByDevice(deviceId).then((existing) => {
        const firstFree = firstUnusedPortNumber(existing.map((p) => p.ioNumber), GUARDIAN_C3_CAPACITY.ioPortCount);
        if (firstFree) setIoNumber(String(firstFree));
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [deviceId]);

  const handleDeviceChange = (newDeviceId: string) => {
    setDeviceId(newDeviceId);
    setDoorId('');
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    setIsSubmitting(true);

    try {
      await saveIoPort(
        {
          id: ioPort?.id ?? crypto.randomUUID(),
          deviceId,
          doorId: doorId || null,
          ioNumber: Number(ioNumber),
          title,
          gpioType,
          contactType,
          description: description || null,
          isActive,
        },
        isEdit,
      );
      onSaved();
      onClose();
    } catch (err) {
      setError(err instanceof IoPortError ? err.code : 'unknown');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog isOpen={isOpen} onClose={onClose} onRequestClose={onClose} width={640}>
      <h4 className="mb-4">{isEdit ? withObjectName(t('ioPorts.editTitle'), ioPort?.title) : t('ioPorts.addTitle')}</h4>

      <form onSubmit={handleSubmit}>
        <FormContainer>
          {error && (
            <Alert type="danger" className="mb-4">
              {t(`ioPorts.errors.${error}`)}
            </Alert>
          )}

          <div className="grid grid-cols-2 gap-3">
            <FormItem label={t('ioPorts.fields.board')} htmlFor="ioPortDevice">
              <SearchableSelect
                id="ioPortDevice"
                value={deviceId}
                onChange={(value) => handleDeviceChange(value)}
                disabled={isEdit}
                required
              >
                <option value="">—</option>
                {boards.map((board) => (
                  <option key={board.id} value={board.id}>
                    {board.title}
                  </option>
                ))}
              </SearchableSelect>
            </FormItem>
            <FormItem label={t('ioPorts.fields.ioNumber')} htmlFor="ioPortNumber">
              <Input id="ioPortNumber" type="number" value={ioNumber} onChange={(event) => setIoNumber(event.target.value)} disabled={isEdit} required />
            </FormItem>
            <FormItem label={t('ioPorts.fields.title')} htmlFor="ioPortTitle">
              <Input id="ioPortTitle" value={title} onChange={(event) => setTitle(event.target.value)} required />
            </FormItem>
            <FormItem label={t('ioPorts.fields.gpioType')} htmlFor="ioPortGpioType">
              <SearchableSelect id="ioPortGpioType" value={gpioType} onChange={(nextValue) => setGpioType(Number(nextValue) as GpioType)} allowEmpty={false}>
                {GPIO_TYPE_OPTIONS.map((value) => (
                  <option key={value} value={value}>
                    {t(`ioPorts.gpioTypes.${value}`)}
                  </option>
                ))}
              </SearchableSelect>
            </FormItem>
            <FormItem label={t('ioPorts.fields.contactType')} htmlFor="ioPortContactType">
              <SearchableSelect id="ioPortContactType" value={contactType} onChange={(nextValue) => setContactType(Number(nextValue) as ContactType)} allowEmpty={false}>
                {CONTACT_TYPE_OPTIONS.map((value) => (
                  <option key={value} value={value}>
                    {t(`ioPorts.contactTypes.${value}`)}
                  </option>
                ))}
              </SearchableSelect>
            </FormItem>
            <FormItem label={t('ioPorts.fields.door')} htmlFor="ioPortDoor">
              <SearchableSelect
                id="ioPortDoor"
                value={doorId}
                onChange={(value) => setDoorId(value)}
                disabled={!deviceId}
                required={isDoorRequired}
              >
                <option value="">—</option>
                {doors.map((door) => (
                  <option key={door.id} value={door.id}>
                    {door.title}
                  </option>
                ))}
              </SearchableSelect>
            </FormItem>
          </div>

          <FormItem label={t('ioPorts.fields.description')} htmlFor="ioPortDescription" className="mt-3">
            <Input id="ioPortDescription" textArea rows={2} value={description} onChange={(event) => setDescription(event.target.value)} />
          </FormItem>

          <div className="flex items-center gap-2 mt-3">
            <input id="ioPortIsActive" type="checkbox" checked={isActive} onChange={(event) => setIsActive(event.target.checked)} />
            <label htmlFor="ioPortIsActive" className="text-sm text-gray-600 dark:text-gray-300 select-none">
              {t('ioPorts.fields.isActive')}
            </label>
          </div>

          <Button variant="solid" block type="submit" loading={isSubmitting} className="mt-5">
            {isSubmitting ? t('ioPorts.saving') : t('ioPorts.save')}
          </Button>
        </FormContainer>
      </form>
    </Dialog>
  );
}
