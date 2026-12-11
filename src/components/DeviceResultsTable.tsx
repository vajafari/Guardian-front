import { useTranslation } from 'react-i18next';
import { OPERATION_RESULT_MESSAGES } from '../data/operationResultMessages';
import type { PersonAndDeviceOperationResult } from '../types/guardianControllerBoard';

export const SUCCESSFUL_OPERATION = 0;

interface DeviceResultsTableProps {
  results: readonly PersonAndDeviceOperationResult[];
}

/** Per-person, per-device sync outcomes: a "x of y failed" line and the rows, failures first. */
export function DeviceResultsTable({ results }: DeviceResultsTableProps) {
  const { t, i18n } = useTranslation();

  const describe = (code: number): string => {
    if (code === SUCCESSFUL_OPERATION) return t('deviceResults.success');
    const known = OPERATION_RESULT_MESSAGES[code];
    if (!known) return t('deviceResults.code', { code });
    return i18n.language === 'fa' ? known.fa : `${known.name} (${code})`;
  };

  const rows = [...results].sort((a, b) =>
    Number(a.operationResult === SUCCESSFUL_OPERATION) - Number(b.operationResult === SUCCESSFUL_OPERATION));
  const failed = results.filter((row) => row.operationResult !== SUCCESSFUL_OPERATION).length;

  return (
    <>
      <p className="text-sm text-gray-500 dark:text-gray-400 mb-3">
        {t('deviceResults.summary', { total: results.length, failed })}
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
            {rows.map((row, index) => (
              <tr key={`${row.personId}-${row.deviceId}-${index}`} className="border-b border-gray-100 dark:border-gray-800 last:border-0">
                <td className="py-1.5 px-2">
                  {[row.firstName, row.lastName].filter(Boolean).join(' ') || '—'}
                  {row.personNumberOnDevice > 0 && <span className="text-xs text-gray-400"> ({row.personNumberOnDevice})</span>}
                </td>
                <td className="py-1.5 px-2">{row.deviceTitle || '—'}</td>
                <td className={`py-1.5 px-2 ${row.operationResult === SUCCESSFUL_OPERATION ? 'text-green-600' : 'text-red-600'}`}>
                  {describe(row.operationResult)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
