import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { subscribeDeviceResults } from '../api/deviceResultsBus';
import type { PersonAndDeviceOperationResult } from '../types/guardianControllerBoard';
import { DeviceResultsTable, SUCCESSFUL_OPERATION } from './DeviceResultsTable';
import { Button, Dialog } from './ui';

/**
 * Mounted once in the dashboard layout. Opens whenever a response carried per-device sync outcomes with at least one failure
 * (all-success results stay silent, like before), and lists every row — failures first.
 */
export function DeviceResultsDialog() {
  const { t } = useTranslation();
  const [results, setResults] = useState<PersonAndDeviceOperationResult[] | null>(null);

  useEffect(
    () =>
      subscribeDeviceResults((incoming) => {
        if (incoming.some((row) => row.operationResult !== SUCCESSFUL_OPERATION)) setResults(incoming);
      }),
    [],
  );

  const close = () => setResults(null);

  return (
    <Dialog isOpen={!!results} onClose={close} onRequestClose={close} width={760}>
      <h4 className="mb-1">{t('deviceResults.title')}</h4>
      <DeviceResultsTable results={results ?? []} />
      <div className="flex justify-end mt-4">
        <Button variant="solid" onClick={close}>
          {t('deviceResults.close')}
        </Button>
      </div>
    </Dialog>
  );
}
