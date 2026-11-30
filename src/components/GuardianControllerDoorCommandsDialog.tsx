import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { HiOutlineLockClosed, HiOutlineLockOpen, HiOutlineRefresh } from 'react-icons/hi';
import {
  lockGuardianControllerDoorPermanent,
  openGuardianControllerDoorPermanent,
  returnGuardianControllerDoorToNormal,
} from '../api/guardianControllerBoardService';
import { GuardianControllerBoardError } from '../types/guardianControllerBoard';
import type { DeviceDoorBaseFullInfo } from '../types/deviceDoorBase';
import { Alert, Button, Dialog } from './ui';

interface GuardianControllerDoorCommandsDialogProps {
  door: DeviceDoorBaseFullInfo | null;
  onClose: () => void;
}

type Command = 'open' | 'lock' | 'normal';

const COMMANDS: Record<Command, (doorId: string) => Promise<void>> = {
  open: openGuardianControllerDoorPermanent,
  lock: lockGuardianControllerDoorPermanent,
  normal: returnGuardianControllerDoorToNormal,
};

export function GuardianControllerDoorCommandsDialog({ door, onClose }: GuardianControllerDoorCommandsDialogProps) {
  const { t } = useTranslation();
  const [running, setRunning] = useState<Command | null>(null);
  const [result, setResult] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const close = () => {
    setResult(null);
    setError(null);
    onClose();
  };

  const run = async (command: Command) => {
    if (!door) return;
    setRunning(command);
    setResult(null);
    setError(null);
    try {
      await COMMANDS[command](door.id);
      setResult(t(`guardianBoard.doorCommands.done.${command}`));
    } catch (err) {
      setError(t(`guardianBoard.errors.${err instanceof GuardianControllerBoardError ? err.code : 'unknown'}`));
    } finally {
      setRunning(null);
    }
  };

  return (
    <Dialog isOpen={!!door} onClose={close} onRequestClose={close} width={480}>
      <h4 className="mb-1">{t('guardianBoard.doorCommands.title')}</h4>
      <p className="text-sm text-gray-500 dark:text-gray-400 mb-4">{door?.title}</p>
      {error && (
        <Alert type="danger" className="mb-3">
          {error}
        </Alert>
      )}
      {result && (
        <Alert type="success" className="mb-3">
          {result}
        </Alert>
      )}
      <div className="flex flex-wrap gap-2">
        <Button icon={<HiOutlineLockOpen />} loading={running === 'open'} disabled={running !== null} onClick={() => run('open')}>
          {t('guardianBoard.doorCommands.open')}
        </Button>
        <Button icon={<HiOutlineLockClosed />} loading={running === 'lock'} disabled={running !== null} onClick={() => run('lock')}>
          {t('guardianBoard.doorCommands.lock')}
        </Button>
        <Button variant="solid" icon={<HiOutlineRefresh />} loading={running === 'normal'} disabled={running !== null} onClick={() => run('normal')}>
          {t('guardianBoard.doorCommands.normal')}
        </Button>
      </div>
      <p className="text-xs text-gray-500 dark:text-gray-400 mt-3">{t('guardianBoard.doorCommands.hint')}</p>
    </Dialog>
  );
}
