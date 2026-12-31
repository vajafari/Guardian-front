import { useEffect, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { getRelaysByDevice, saveRelay } from '../api/guardianControllerPortService';
import { searchBuildingDoorsByBoards } from '../api/buildingDoorService';
import { listAllDevices } from '../api/deviceService';
import { listDeviceTypes } from '../api/deviceTypeService';
import { PRODUCER_GUARDIAN, type DeviceFullInfo } from '../types/device';
import {
  CONTACT_TYPE_OPTIONS, RELAY_TYPE_OPTIONS, RelayError, type ContactType, type Relay, type RelayErrorCode, type RelayType,
} from '../types/guardianControllerPort';
import type { BuildingDoorFullInfo } from '../types/buildingDoor';
import { GUARDIAN_C3_CAPACITY, firstUnusedPortNumber } from '../utils/guardianControllerBoardCapacity';
import { Alert, Button, Dialog, FormContainer, FormItem, Input } from './ui';
import { withObjectName } from '../utils/objectTitle';
import { SearchableSelect } from './SearchableSelect';

interface RelayFormDialogProps {
  isOpen: boolean;
  relay: Relay | null;
  onClose: () => void;
  onSaved: () => void;
}

export function RelayFormDialog({ isOpen, relay, onClose, onSaved }: RelayFormDialogProps) {
  const { t } = useTranslation();
  const [boards, setBoards] = useState<DeviceFullInfo[]>([]);
  const [deviceId, setDeviceId] = useState('');
  const [doors, setDoors] = useState<BuildingDoorFullInfo[]>([]);
  const [doorId, setDoorId] = useState('');
  const [relayNumber, setRelayNumber] = useState('');
  const [title, setTitle] = useState('');
  const [relayType, setRelayType] = useState<RelayType>(1);
  const [contactType, setContactType] = useState<ContactType>(1);
  const [activationDuration, setActivationDuration] = useState('');
  const [description, setDescription] = useState('');
  const [isActive, setIsActive] = useState(true);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<RelayErrorCode | null>(null);

  const isEdit = relay !== null;
  const doorUnlockDuration = doors.find((door) => door.id === doorId)?.doorUnlockDuration;

  const reset = () => {
    setDeviceId(relay?.deviceId ?? '');
    setDoorId(relay?.doorId ?? '');
    setRelayNumber(relay ? String(relay.relayNumber) : '');
    setTitle(relay?.title ?? '');
    setRelayType(relay?.relayType ?? 1);
    setContactType(relay?.contactType ?? 1);
    setActivationDuration(relay?.activationDuration ? String(relay.activationDuration) : '');
    setDescription(relay?.description ?? '');
    setIsActive(relay?.isActive ?? true);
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
  }, [isOpen, relay]);

  useEffect(() => {
    if (!isOpen || !deviceId) {
      setDoors([]);
      return;
    }
    // The answer for a board is not used any more when another board has been chosen in the meantime.
    let isCurrent = true;
    searchBuildingDoorsByBoards([deviceId]).then((rows) => {
      if (isCurrent) setDoors(rows);
    });
    if (!relay) {
      getRelaysByDevice(deviceId).then((existing) => {
        const firstFree = firstUnusedPortNumber(existing.map((r) => r.relayNumber), GUARDIAN_C3_CAPACITY.relayCount);
        if (isCurrent && firstFree) setRelayNumber(String(firstFree));
      });
    }
    return () => { isCurrent = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, deviceId]);

  const handleDeviceChange = (newDeviceId: string) => {
    setDeviceId(newDeviceId);
    setDoorId('');
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    setIsSubmitting(true);

    try {
      await saveRelay(
        {
          id: relay?.id ?? crypto.randomUUID(),
          deviceId,
          doorId,
          relayNumber: Number(relayNumber),
          title,
          relayType,
          contactType,
          activationDuration: activationDuration ? Number(activationDuration) : null,
          description: description || null,
          isActive,
        },
        isEdit,
      );
      onSaved();
      onClose();
    } catch (err) {
      setError(err instanceof RelayError ? err.code : 'unknown');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog isOpen={isOpen} onClose={onClose} onRequestClose={onClose} width={640}>
      <h4 className="mb-4">{isEdit ? withObjectName(t('relays.editTitle'), relay?.title) : t('relays.addTitle')}</h4>

      <form onSubmit={handleSubmit}>
        <FormContainer>
          {error && (
            <Alert type="danger" className="mb-4">
              {t(`relays.errors.${error}`)}
            </Alert>
          )}

          <div className="grid grid-cols-2 gap-3">
            <FormItem label={t('relays.fields.board')} htmlFor="relayDevice">
              <SearchableSelect
                id="relayDevice"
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
            <FormItem label={t('relays.fields.door')} htmlFor="relayDoor">
              <SearchableSelect
                id="relayDoor"
                value={doorId}
                onChange={(value) => setDoorId(value)}
                disabled={!deviceId}
                required
              >
                <option value="">—</option>
                {doors.map((door) => (
                  <option key={door.id} value={door.id}>
                    {door.title}
                  </option>
                ))}
              </SearchableSelect>
            </FormItem>
            <FormItem label={t('relays.fields.relayNumber')} htmlFor="relayNumber">
              <Input id="relayNumber" type="number" value={relayNumber} onChange={(event) => setRelayNumber(event.target.value)} disabled={isEdit} required />
            </FormItem>
            <FormItem label={t('relays.fields.title')} htmlFor="relayTitle">
              <Input id="relayTitle" value={title} onChange={(event) => setTitle(event.target.value)} required />
            </FormItem>
            <FormItem label={t('relays.fields.relayType')} htmlFor="relayType">
              <SearchableSelect id="relayType" value={relayType} onChange={(nextValue) => setRelayType(Number(nextValue) as RelayType)} allowEmpty={false}>
                {RELAY_TYPE_OPTIONS.map((value) => (
                  <option key={value} value={value}>
                    {t(`relays.relayTypes.${value}`)}
                  </option>
                ))}
              </SearchableSelect>
            </FormItem>
            <FormItem label={t('relays.fields.contactType')} htmlFor="relayContactType">
              <SearchableSelect id="relayContactType" value={contactType} onChange={(nextValue) => setContactType(Number(nextValue) as ContactType)} allowEmpty={false}>
                {CONTACT_TYPE_OPTIONS.map((value) => (
                  <option key={value} value={value}>
                    {t(`relays.contactTypes.${value}`)}
                  </option>
                ))}
              </SearchableSelect>
            </FormItem>
            <FormItem label={t('relays.fields.activationDuration')} htmlFor="relayActivationDuration">
              <Input id="relayActivationDuration" type="number" min={1} value={activationDuration} onChange={(event) => setActivationDuration(event.target.value)}
                placeholder={doorUnlockDuration === undefined ? t('relays.sameAsDoor') : t('relays.sameAsDoorTime', { seconds: doorUnlockDuration })} />
            </FormItem>
          </div>

          <FormItem label={t('relays.fields.description')} htmlFor="relayDescription" className="mt-3">
            <Input id="relayDescription" textArea rows={2} value={description} onChange={(event) => setDescription(event.target.value)} />
          </FormItem>

          <div className="flex items-center gap-2 mt-3">
            <input id="relayIsActive" type="checkbox" checked={isActive} onChange={(event) => setIsActive(event.target.checked)} />
            <label htmlFor="relayIsActive" className="text-sm text-gray-600 dark:text-gray-300 select-none">
              {t('relays.fields.isActive')}
            </label>
          </div>

          <Button variant="solid" block type="submit" loading={isSubmitting} className="mt-5">
            {isSubmitting ? t('relays.saving') : t('relays.save')}
          </Button>
        </FormContainer>
      </form>
    </Dialog>
  );
}
