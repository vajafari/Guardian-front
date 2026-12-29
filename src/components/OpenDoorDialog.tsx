import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { HiOutlineLockOpen } from 'react-icons/hi';
import { openGuardianControllerDoor } from '../api/guardianControllerBoardService';
import type { BuildingDoorFullInfo } from '../types/buildingDoor';
import { GuardianControllerBoardError } from '../types/guardianControllerBoard';
import { SearchableSelect } from './SearchableSelect';
import { Alert, Button, Dialog, FormItem } from './ui';

interface OpenDoorDialogProps {
  doors: readonly BuildingDoorFullInfo[];
  /** The door it was opened for; `''` = the user chooses one. */
  initialDoorId: string;
  onClose: () => void;
}

/** Opens a door for one passage. The dialog is also the confirmation of the button on a traffic. */
export function OpenDoorDialog({ doors, initialDoorId, onClose }: OpenDoorDialogProps) {
  const { t } = useTranslation();
  const [doorId, setDoorId] = useState(initialDoorId);
  const [isSending, setIsSending] = useState(false);
  const [sentDoor, setSentDoor] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  // A door that is off is not on its board.
  const activeDoors = doors.filter(({ isActive }) => isActive);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isSending || !doorId) return;
    setIsSending(true);
    setSentDoor(null);
    setError(null);
    try {
      await openGuardianControllerDoor(doorId);
      setSentDoor(activeDoors.find(({ id }) => id === doorId)?.title ?? '');
    } catch (err) {
      setError(t(`guardianBoard.errors.${err instanceof GuardianControllerBoardError ? err.code : 'unknown'}`));
    } finally {
      setIsSending(false);
    }
  };

  return (
    <Dialog isOpen onClose={onClose} onRequestClose={onClose} width={480}>
      <h4 className="mb-1">{t('trafficMonitoring.openDoor.title')}</h4>
      <p className="mb-4 text-sm text-gray-500 dark:text-gray-400">{t('trafficMonitoring.openDoor.hint')}</p>
      <form onSubmit={handleSubmit}>
        <FormItem label={t('attendanceReports.fields.door')} htmlFor="openDoorDoor">
          <SearchableSelect id="openDoorDoor" required value={doorId} onChange={(value) => { setDoorId(value); setSentDoor(null); setError(null); }}
            options={activeDoors.map(({ id, title, buildingTitle }) => ({ value: id, label: title, description: buildingTitle }))} />
        </FormItem>
        {sentDoor !== null && (
          <Alert type="success" className="mb-4">
            <span role="status">{t('trafficMonitoring.openDoor.sent', { door: sentDoor })}</span>
          </Alert>
        )}
        {error && <Alert type="danger" className="mb-4"><span role="alert">{error}</span></Alert>}
        <div className="flex justify-end gap-2">
          <Button type="button" onClick={onClose}>{t('attendanceReports.details.close')}</Button>
          <Button type="submit" variant="solid" icon={<HiOutlineLockOpen aria-hidden="true" />} loading={isSending} disabled={!doorId}>
            {t('trafficMonitoring.openDoor.button')}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
