import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { PersonError, type PersonErrorCode } from '../types/person';
import type { PersonAndDeviceOperationResult } from '../types/guardianControllerBoard';
import { DeviceResultsTable } from './DeviceResultsTable';
import { Alert, Button, Dialog, Spinner } from './ui';

/** A running SyncPerson call: started by the caller's click, so it is sent once whatever React re-runs. */
export interface PersonSyncRequest {
  personName: string;
  request: Promise<PersonAndDeviceOperationResult[]>;
}

interface PersonSyncDialogProps {
  /** The sync to show; null keeps the dialog closed. */
  sync: PersonSyncRequest | null;
  onClose: () => void;
}

interface SyncOutcome {
  request: PersonSyncRequest['request'];
  results?: PersonAndDeviceOperationResult[];
  error?: PersonErrorCode;
}

/** Shows the outcome of syncing one person with the devices: every row, success included, or why there is none. */
export function PersonSyncDialog({ sync, onClose }: PersonSyncDialogProps) {
  const { t } = useTranslation();
  const [outcome, setOutcome] = useState<SyncOutcome | null>(null);

  useEffect(() => {
    if (!sync) return;
    let active = true;
    const { request } = sync;
    request.then(
      (results) => active && setOutcome({ request, results }),
      (err: unknown) => active && setOutcome({ request, error: err instanceof PersonError ? err.code : 'unknown' }),
    );
    return () => {
      active = false;
    };
  }, [sync]);

  // An outcome of an earlier sync is never shown for this one.
  const current = sync && outcome?.request === sync.request ? outcome : null;

  return (
    <Dialog isOpen={Boolean(sync)} onClose={onClose} onRequestClose={onClose} width={760}>
      <h4 className="mb-1">{t('persons.sync.title', { name: sync?.personName ?? '' })}</h4>
      {!current ? (
        <div className="flex items-center gap-3 py-8 justify-center text-gray-500 dark:text-gray-400" aria-busy="true">
          <Spinner size={24} />
          <span>{t('persons.sync.running')}</span>
        </div>
      ) : current.error ? (
        <Alert type="danger" className="mt-3">{t(`persons.errors.${current.error}`)}</Alert>
      ) : current.results?.length ? (
        <DeviceResultsTable results={current.results} />
      ) : (
        <Alert type="info" className="mt-3">{t('persons.sync.noResults')}</Alert>
      )}
      <div className="flex justify-end mt-4">
        <Button variant="solid" onClick={onClose}>
          {t('deviceResults.close')}
        </Button>
      </div>
    </Dialog>
  );
}
