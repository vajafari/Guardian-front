import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { HiOutlineUpload } from 'react-icons/hi';
import { registerCameras } from '../api/cameraService';
import { registerNetworkVideoRecorders } from '../api/networkVideoRecorderService';
import { CameraError } from '../types/camera';
import { NetworkVideoRecorderError } from '../types/networkVideoRecorder';
import { ConfirmDialog } from './ConfirmDialog';
import { Alert, Button } from './ui';

const SEND_LIST = { cameras: registerCameras, networkVideoRecorders: registerNetworkVideoRecorders };

/**
 * Sends the whole list of its page to the camera service. The list also goes by itself after every save; the button is for a camera
 * service that was off or was installed again. It sits in a wrapping header row, where the result takes a line of its own.
 */
export function CameraServiceSync({ list }: { list: keyof typeof SEND_LIST }) {
  const { t } = useTranslation();
  const [isConfirmOpen, setIsConfirmOpen] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const [isSent, setIsSent] = useState(false);
  const [error, setError] = useState<'network-error' | 'unknown' | null>(null);

  const openConfirm = () => {
    setIsSent(false);
    setError(null);
    setIsConfirmOpen(true);
  };

  const send = async () => {
    setIsSending(true);
    setError(null);
    try {
      await SEND_LIST[list]();
      setIsSent(true);
      setIsConfirmOpen(false);
    } catch (err) {
      const isServerUnreachable = (err instanceof CameraError || err instanceof NetworkVideoRecorderError) && err.code === 'network-error';
      // Every other failure is the camera service itself: it is off, not set up, or refused the list.
      setError(isServerUnreachable ? 'network-error' : 'unknown');
    } finally {
      setIsSending(false);
    }
  };

  return (
    <>
      {/* A long text: on a narrow page it breaks into lines instead of leaving the card. */}
      <Button size="sm" className="h-auto min-h-10 max-w-full whitespace-normal" icon={<HiOutlineUpload />} onClick={openConfirm}>{t('cameraService.syncButton')}</Button>
      {isSent && <Alert type="success" showIcon className="order-last basis-full">{t(`cameraService.done.${list}`)}</Alert>}
      <ConfirmDialog
        isOpen={isConfirmOpen}
        title={t('cameraService.syncButton')}
        message={t(`cameraService.confirm.${list}`)}
        error={error && t(`cameraService.errors.${error}`)}
        confirmText={t('cameraService.send')}
        isConfirming={isSending}
        onConfirm={send}
        onClose={() => setIsConfirmOpen(false)}
      />
    </>
  );
}
