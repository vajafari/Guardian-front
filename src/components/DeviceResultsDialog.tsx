import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { subscribeDeviceResults } from '../api/deviceResultsBus';
import { OPERATION_RESULT_MESSAGES } from '../data/operationResultMessages';
import type { PersonAndDeviceOperationResult } from '../types/guardianControllerBoard';
import { Button, Dialog } from './ui';

const SUCCESSFUL = 0;

/**
 * Mounted once in the dashboard layout. Opens whenever a response carried per-device sync outcomes with at least one failure
 * (all-success results stay silent, like before), and lists every row — failures first.
 */
export function DeviceResultsDialog() {
  const { t, i18n } = useTranslation();
  const [results, setResults] = useState<PersonAndDeviceOperationResult[] | null>(null);

  useEffect(
    () =>
      subscribeDeviceResults((incoming) => {
        if (incoming.some((row) => row.operationResult !== SUCCESSFUL)) {
          setResults([...incoming].sort((a, b) => Number(a.operationResult === SUCCESSFUL) - Number(b.operationResult === SUCCESSFUL)));
        }
      }),
    [],
  );

  const describe = (code: number): string => {
    if (code === SUCCESSFUL) return t('deviceResults.success');
    const known = OPERATION_RESULT_MESSAGES[code];
    if (!known) return t('deviceResults.code', { code });
    return i18n.language === 'fa' ? known.fa : `${known.name} (${code})`;
  };

  const failed = results?.filter((row) => row.operationResult !== SUCCESSFUL).length ?? 0;
  const close = () => setResults(null);

  return (
    <Dialog isOpen={!!results} onClose={close} onRequestClose={close} width={760}>
      <h4 className="mb-1">{t('deviceResults.title')}</h4>
      <p className="text-sm text-gray-500 dark:text-gray-400 mb-3">
        {t('deviceResults.summary', { total: results?.length ?? 0, failed })}
      </p>
      <div className="max-h-96 overflow-y-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-gray-200 dark:border-gray-700">
              {['person', 'device', 'result'].map((key) => (
                <th key={key} className="py-2 px-2 text-start font-semibold text-gray-500 dark:text-gray-400">
                  {t(`deviceResults.columns.${key}`)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {(results ?? []).map((row, index) => (
              <tr key={`${row.personId}-${row.deviceId}-${index}`} className="border-b border-gray-100 dark:border-gray-800 last:border-0">
                <td className="py-1.5 px-2">
                  {[row.firstName, row.lastName].filter(Boolean).join(' ') || '—'}
                  {row.personNumberOnDevice > 0 && <span className="text-xs text-gray-400"> ({row.personNumberOnDevice})</span>}
                </td>
                <td className="py-1.5 px-2">{row.deviceTitle || '—'}</td>
                <td className={`py-1.5 px-2 ${row.operationResult === SUCCESSFUL ? 'text-green-600' : 'text-red-600'}`}>{describe(row.operationResult)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="flex justify-end mt-4">
        <Button variant="solid" onClick={close}>
          {t('deviceResults.close')}
        </Button>
      </div>
    </Dialog>
  );
}
