import { useEffect, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { getWiegandsByDevice, saveWiegand } from '../api/guardianControllerPortService';
import { searchBuildingDoorsByBoards } from '../api/buildingDoorService';
import { listAllDevices } from '../api/deviceService';
import { listDeviceTypes } from '../api/deviceTypeService';
import { PRODUCER_GUARDIAN, type DeviceFullInfo } from '../types/device';
import { WiegandError, type Wiegand, type WiegandDataType, type WiegandErrorCode } from '../types/guardianControllerPort';
import type { BuildingDoorFullInfo } from '../types/buildingDoor';
import { GUARDIAN_C3_CAPACITY, firstUnusedPortNumber } from '../utils/guardianControllerBoardCapacity';
import { Alert, Button, Dialog, FormContainer, FormItem, Input } from './ui';
import { withObjectName } from '../utils/objectTitle';
import { SearchableSelect } from './SearchableSelect';

interface WiegandFormDialogProps {
  isOpen: boolean;
  wiegand: Wiegand | null;
  onClose: () => void;
  onSaved: () => void;
}

const WIEGAND_DATA_TYPE_OPTIONS: WiegandDataType[] = [1, 2];

export function WiegandFormDialog({ isOpen, wiegand, onClose, onSaved }: WiegandFormDialogProps) {
  const { t } = useTranslation();
  const [boards, setBoards] = useState<DeviceFullInfo[]>([]);
  const [deviceId, setDeviceId] = useState('');
  const [doors, setDoors] = useState<BuildingDoorFullInfo[]>([]);
  const [doorId, setDoorId] = useState('');
  const [wiegandNumber, setWiegandNumber] = useState('');
  const [title, setTitle] = useState('');
  const [wiegandDataType, setWiegandDataType] = useState<WiegandDataType>(1);
  const [description, setDescription] = useState('');
  const [isActive, setIsActive] = useState(true);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<WiegandErrorCode | null>(null);

  const isEdit = wiegand !== null;

  const reset = () => {
    setDeviceId(wiegand?.deviceId ?? '');
    setDoorId(wiegand?.doorId ?? '');
    setWiegandNumber(wiegand ? String(wiegand.wiegandNumber) : '');
    setTitle(wiegand?.title ?? '');
    setWiegandDataType(wiegand?.wiegandDataType ?? 1);
    setDescription(wiegand?.description ?? '');
    setIsActive(wiegand?.isActive ?? true);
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
  }, [isOpen, wiegand]);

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
    if (!wiegand) {
      getWiegandsByDevice(deviceId).then((existing) => {
        const firstFree = firstUnusedPortNumber(existing.map((w) => w.wiegandNumber), GUARDIAN_C3_CAPACITY.wiegandCount);
        if (isCurrent && firstFree) setWiegandNumber(String(firstFree));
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
      await saveWiegand(
        {
          id: wiegand?.id ?? crypto.randomUUID(),
          deviceId,
          doorId,
          wiegandNumber: Number(wiegandNumber),
          title,
          wiegandDataType,
          description: description || null,
          isActive,
        },
        isEdit,
      );
      onSaved();
      onClose();
    } catch (err) {
      setError(err instanceof WiegandError ? err.code : 'unknown');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog isOpen={isOpen} onClose={onClose} onRequestClose={onClose} width={640}>
      <h4 className="mb-4">{isEdit ? withObjectName(t('wiegands.editTitle'), wiegand?.title) : t('wiegands.addTitle')}</h4>

      <form onSubmit={handleSubmit}>
        <FormContainer>
          {error && (
            <Alert type="danger" className="mb-4">
              {t(`wiegands.errors.${error}`)}
            </Alert>
          )}

          <div className="grid grid-cols-2 gap-3">
            <FormItem label={t('wiegands.fields.board')} htmlFor="wiegandDevice">
              <SearchableSelect
                id="wiegandDevice"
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
            <FormItem label={t('wiegands.fields.door')} htmlFor="wiegandDoor">
              <SearchableSelect
                id="wiegandDoor"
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
            <FormItem label={t('wiegands.fields.wiegandNumber')} htmlFor="wiegandNumber">
              <Input id="wiegandNumber" type="number" value={wiegandNumber} onChange={(event) => setWiegandNumber(event.target.value)} disabled={isEdit} required />
            </FormItem>
            <FormItem label={t('wiegands.fields.title')} htmlFor="wiegandTitle">
              <Input id="wiegandTitle" value={title} onChange={(event) => setTitle(event.target.value)} required />
            </FormItem>
            <FormItem label={t('wiegands.fields.wiegandDataType')} htmlFor="wiegandDataType">
              <SearchableSelect
                id="wiegandDataType"
                value={wiegandDataType}
                onChange={(nextValue) => setWiegandDataType(Number(nextValue) as WiegandDataType)} allowEmpty={false}>
                {WIEGAND_DATA_TYPE_OPTIONS.map((value) => (
                  <option key={value} value={value}>
                    {t(`wiegands.dataTypes.${value}`)}
                  </option>
                ))}
              </SearchableSelect>
            </FormItem>
          </div>

          <FormItem label={t('wiegands.fields.description')} htmlFor="wiegandDescription" className="mt-3">
            <Input id="wiegandDescription" textArea rows={2} value={description} onChange={(event) => setDescription(event.target.value)} />
          </FormItem>

          <div className="flex items-center gap-2 mt-3">
            <input id="wiegandIsActive" type="checkbox" checked={isActive} onChange={(event) => setIsActive(event.target.checked)} />
            <label htmlFor="wiegandIsActive" className="text-sm text-gray-600 dark:text-gray-300 select-none">
              {t('wiegands.fields.isActive')}
            </label>
          </div>

          <Button variant="solid" block type="submit" loading={isSubmitting} className="mt-5">
            {isSubmitting ? t('wiegands.saving') : t('wiegands.save')}
          </Button>
        </FormContainer>
      </form>
    </Dialog>
  );
}
