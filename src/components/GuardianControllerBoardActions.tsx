import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { HiOutlineRefresh, HiOutlineUpload } from 'react-icons/hi';
import { fullSyncGuardianControllerBoard, sendGuardianControllerHardwareConfig } from '../api/guardianControllerBoardService';
import { GuardianControllerBoardError } from '../types/guardianControllerBoard';
import { Alert, Button } from './ui';
import { ConfirmDialog } from './ConfirmDialog';

interface GuardianControllerBoardActionsProps {
  deviceId: string;
}

type Feedback = { type: 'success' | 'danger' | 'warning'; text: string };

export function GuardianControllerBoardActions({ deviceId }: GuardianControllerBoardActionsProps) {
  const { t } = useTranslation();
  const [isSending, setIsSending] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);
  const [isConfirmOpen, setIsConfirmOpen] = useState(false);
  const [feedback, setFeedback] = useState<Feedback | null>(null);

  const describeError = (err: unknown): string => {
    const code = err instanceof GuardianControllerBoardError ? err.code : 'unknown';
    const details = err instanceof GuardianControllerBoardError ? err.details : null;
    const message = t(`guardianBoard.errors.${code}`);
    return code === 'door-settings-required' || code === 'main-lock-relay-required' ? `${message} (${details ?? '—'})` : message;
  };

  const sendConfig = async () => {
    setIsSending(true);
    setFeedback(null);
    try {
      await sendGuardianControllerHardwareConfig(deviceId);
      setFeedback({ type: 'success', text: t('guardianBoard.hardwareConfigSent') });
    } catch (err) {
      setFeedback({ type: 'danger', text: describeError(err) });
    } finally {
      setIsSending(false);
    }
  };

  const fullSync = async () => {
    setIsSyncing(true);
    setFeedback(null);
    try {
      const results = await fullSyncGuardianControllerBoard(deviceId);
      setIsConfirmOpen(false);
      const failed = results.filter((row) => row.operationResult !== 0).length;
      setFeedback({
        type: failed > 0 ? 'warning' : 'success',
        text: t('guardianBoard.fullSyncDone', { total: results.length, failed }),
      });
    } catch (err) {
      setIsConfirmOpen(false);
      setFeedback({ type: 'danger', text: describeError(err) });
    } finally {
      setIsSyncing(false);
    }
  };

  return (
    <>
      <div className="flex items-center gap-2">
        <Button size="sm" icon={<HiOutlineUpload />} loading={isSending} disabled={isSyncing} onClick={sendConfig}>
          {t('guardianBoard.sendHardwareConfig')}
        </Button>
        <Button size="sm" icon={<HiOutlineRefresh />} disabled={isSending || isSyncing} onClick={() => setIsConfirmOpen(true)}>
          {t('guardianBoard.fullSync')}
        </Button>
      </div>

      {feedback && (
        <Alert type={feedback.type} className="mb-3 mt-3">
          {feedback.text}
        </Alert>
      )}

      <ConfirmDialog
        isOpen={isConfirmOpen}
        title={t('guardianBoard.fullSync')}
        message={t('guardianBoard.fullSyncConfirm')}
        confirmText={t('guardianBoard.fullSyncStart')}
        isConfirming={isSyncing}
        onConfirm={fullSync}
        onClose={() => setIsConfirmOpen(false)}
      />
    </>
  );
}
