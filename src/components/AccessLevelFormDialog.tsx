import { useEffect, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { getFirstUnusedAccessLevelNumber, saveAccessLevel } from '../api/guardianControllerAccessLevelService';
import { listAllDevices } from '../api/deviceService';
import { listDeviceTypes } from '../api/deviceTypeService';
import { searchDeviceDoorsByDevices } from '../api/deviceDoorBaseService';
import { PRODUCER_GUARDIAN } from '../types/device';
import { AccessLevelError, type AccessLevelErrorCode, type AccessLevelFullInfo } from '../types/guardianControllerAccessLevel';
import type { DeviceDoorBaseFullInfo } from '../types/deviceDoorBase';
import { Alert, Button, Dialog, FormContainer, FormItem, Input } from './ui';
import { MultiSelectDropdown } from './MultiSelectDropdown';
import { withObjectName } from '../utils/objectTitle';

interface AccessLevelFormDialogProps {
  isOpen: boolean;
  accessLevel: AccessLevelFullInfo | null;
  onClose: () => void;
  onSaved: () => void;
}

export function AccessLevelFormDialog({ isOpen, accessLevel, onClose, onSaved }: AccessLevelFormDialogProps) {
  const { t } = useTranslation();
  const [accessLevelNumber, setAccessLevelNumber] = useState('');
  const [title, setTitle] = useState('');
  const [isActive, setIsActive] = useState(true);
  const [doorIds, setDoorIds] = useState<string[]>([]);
  const [boardDoors, setBoardDoors] = useState<(DeviceDoorBaseFullInfo & { boardTitle: string })[]>([]);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<AccessLevelErrorCode | null>(null);

  const isEdit = accessLevel !== null;

  const reset = () => {
    setAccessLevelNumber(accessLevel ? String(accessLevel.accessLevelNumber) : '');
    setTitle(accessLevel?.title ?? '');
    setIsActive(accessLevel?.isActive ?? true);
    setDoorIds(accessLevel ? accessLevel.accessLevelDoorsFullInfo.map((door) => door.doorId) : []);
    setError(null);
  };

  useEffect(() => {
    if (isOpen) {
      reset();
      Promise.all([listDeviceTypes(), listAllDevices()]).then(([deviceTypes, devices]) => {
        const guardianDeviceTypeIds = new Set(deviceTypes.filter((type) => type.producerNumber === PRODUCER_GUARDIAN).map((type) => type.id));
        const boards = devices.filter((device) => guardianDeviceTypeIds.has(device.deviceTypeId));
        const boardTitleByDeviceId = new Map(boards.map((board) => [board.id, board.title]));
        searchDeviceDoorsByDevices(boards.map((board) => board.id)).then((doors) => {
          setBoardDoors(doors.map((door) => ({ ...door, boardTitle: boardTitleByDeviceId.get(door.deviceId) ?? '' })));
        });
      });
      if (!accessLevel) {
        getFirstUnusedAccessLevelNumber()
          .then((n) => setAccessLevelNumber(String(n)))
          .catch(() => {
            // Non-critical — the field stays empty and editable if this fails.
          });
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    setIsSubmitting(true);

    try {
      await saveAccessLevel(
        {
          id: accessLevel?.id ?? crypto.randomUUID(),
          accessLevelNumber: Number(accessLevelNumber),
          title,
          isActive,
          accessLevelDoors: doorIds.map((doorId) => ({ doorId })),
        },
        isEdit,
      );
      onSaved();
      onClose();
    } catch (err) {
      setError(err instanceof AccessLevelError ? err.code : 'unknown');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog isOpen={isOpen} onClose={onClose} onRequestClose={onClose} width={680}>
      <h4 className="mb-4">{isEdit ? withObjectName(t('accessLevels.editTitle'), accessLevel?.title) : t('accessLevels.addTitle')}</h4>

      <form onSubmit={handleSubmit}>
        <FormContainer>
          {error && (
            <Alert type="danger" className="mb-4">
              {t(`accessLevels.errors.${error}`)}
            </Alert>
          )}

          <div className="grid grid-cols-3 gap-3">
            <FormItem label={t('accessLevels.fields.accessLevelNumber')} htmlFor="accessLevelNumber">
              <Input
                id="accessLevelNumber"
                type="number"
                value={accessLevelNumber}
                onChange={(event) => setAccessLevelNumber(event.target.value)}
                disabled={isEdit}
                required
              />
            </FormItem>
            <FormItem label={t('accessLevels.fields.title')} htmlFor="accessLevelTitle">
              <Input id="accessLevelTitle" value={title} onChange={(event) => setTitle(event.target.value)} required />
            </FormItem>
            <div className="flex items-end pb-2">
              <label className="flex items-center gap-2 text-sm text-gray-600 dark:text-gray-300 select-none">
                <input type="checkbox" checked={isActive} onChange={(event) => setIsActive(event.target.checked)} className="accent-primary" />
                {t('accessLevels.fields.isActive')}
              </label>
            </div>
          </div>

          <FormItem label={t('accessLevels.fields.doors')} htmlFor="accessLevelDoors" className="mt-3">
            <MultiSelectDropdown
              id="accessLevelDoors"
              options={boardDoors.map((door) => ({ value: door.id, label: `${door.boardTitle} — ${door.title}` }))}
              selectedValues={doorIds}
              onChange={setDoorIds}
            />
          </FormItem>

          <Button variant="solid" block type="submit" loading={isSubmitting} className="mt-5">
            {isSubmitting ? t('accessLevels.saving') : t('accessLevels.save')}
          </Button>
        </FormContainer>
      </form>
    </Dialog>
  );
}
