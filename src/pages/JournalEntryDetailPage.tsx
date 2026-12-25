import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate, useParams } from 'react-router-dom';
import { HiOutlineArrowLeft } from 'react-icons/hi';
import { getJournalEntryById } from '../api/journalEntryService';
import type { JournalEntryDetail, JournalLineFullInfo } from '../types/journalEntry';
import { Alert, Button, Card, Spinner } from '../components/ui';
import { useDateFormat } from '../hooks/useDateFormat';
import { formatMoney } from '../utils/money';

function lineBreakdown(line: JournalLineFullInfo): string {
  const parts = [
    line.partyDisplayName,
    line.buildingUnitTitle || line.buildingSpaceTitle,
    line.buildingTitle,
    line.fundTitle,
    line.costCategoryTitle,
    line.cashAccountTitle,
    line.chequeNumber ? `#${line.chequeNumber}` : null,
  ].filter(Boolean);
  return parts.length > 0 ? parts.join(' / ') : '—';
}

export function JournalEntryDetailPage() {
  const { t } = useTranslation();
  const { formatDate } = useDateFormat();
  const navigate = useNavigate();
  const { id } = useParams<{ id: string }>();
  const [entry, setEntry] = useState<JournalEntryDetail | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [hasError, setHasError] = useState(false);

  const load = async () => {
    if (!id) return;
    setIsLoading(true);
    setHasError(false);
    try {
      const result = await getJournalEntryById(id);
      setEntry(result);
    } catch {
      setHasError(true);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  const infoFields: Array<{ label: string; value: string }> = entry
    ? [
        { label: t('journalEntries.fields.accountingEntity'), value: entry.accountingEntityTitle },
        { label: t('journalEntries.fields.fiscalYear'), value: entry.fiscalYearTitle },
        { label: t('journalEntries.fields.entryDate'), value: formatDate(entry.entryDate) },
        { label: t('journalEntries.fields.entryKind'), value: t(`journalEntries.kinds.${entry.entryKind}`) },
        { label: t('journalEntries.fields.status'), value: t(`journalEntries.statuses.${entry.status}`) },
        { label: t('journalEntries.fields.postingRule'), value: entry.postingRuleTitle || '—' },
        { label: t('journalEntries.fields.totalDebit'), value: formatMoney(entry.totalDebit) },
        { label: t('journalEntries.fields.totalCredit'), value: formatMoney(entry.totalCredit) },
      ]
    : [];

  return (
    <Card>
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-3">
          <Button variant="plain" size="sm" icon={<HiOutlineArrowLeft />} onClick={() => navigate('/fin/journal-entries')}>
            {t('journalEntries.back')}
          </Button>
          <h1>{entry ? (entry.entryNumber ? `#${entry.entryNumber}` : t('journalEntries.draftTitle')) : t('journalEntries.title')}</h1>
        </div>
      </div>

      {isLoading ? (
        <div className="flex justify-center py-10">
          <Spinner size={28} />
        </div>
      ) : hasError ? (
        <Alert type="danger" className="mb-2">
          <div className="flex items-center justify-between gap-4">
            <span>{t('journalEntries.loadError')}</span>
            <Button size="sm" onClick={load}>
              {t('journalEntries.retry')}
            </Button>
          </div>
        </Alert>
      ) : !entry ? (
        <p className="text-gray-500 dark:text-gray-400 py-6 text-center">{t('journalEntries.notFound')}</p>
      ) : (
        <>
          {entry.reversalOfJournalEntryId && (
            <Alert type="info" className="mb-4">
              <span
                className="cursor-pointer underline"
                onClick={() => navigate(`/fin/journal-entries/${entry.reversalOfJournalEntryId}`)}
              >
                {t('journalEntries.isReversalOf')}
              </span>
            </Alert>
          )}
          {entry.reversedByJournalEntryId && (
            <Alert type="warning" className="mb-4">
              <span
                className="cursor-pointer underline"
                onClick={() => navigate(`/fin/journal-entries/${entry.reversedByJournalEntryId}`)}
              >
                {entry.reversedByEntryNumber
                  ? t('journalEntries.reversedByNumbered', { number: entry.reversedByEntryNumber })
                  : t('journalEntries.reversedBy')}
              </span>
            </Alert>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-x-6 gap-y-4 mb-6">
            {infoFields.map((field) => (
              <div key={field.label}>
                <div className="text-xs text-gray-500 dark:text-gray-400">{field.label}</div>
                <div className="text-sm">{field.value}</div>
              </div>
            ))}
            {entry.description && (
              <div className="sm:col-span-2 lg:col-span-4">
                <div className="text-xs text-gray-500 dark:text-gray-400">{t('journalEntries.fields.description')}</div>
                <div className="text-sm">{entry.description}</div>
              </div>
            )}
          </div>

          <h4 className="mb-3">{t('journalEntries.lines')}</h4>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-gray-200 dark:border-gray-700 text-start">
                  <th className="py-2 px-3 text-start font-semibold text-gray-500 dark:text-gray-400">{t('journalEntries.fields.lineNumber')}</th>
                  <th className="py-2 px-3 text-start font-semibold text-gray-500 dark:text-gray-400">{t('journalEntries.fields.account')}</th>
                  <th className="py-2 px-3 text-start font-semibold text-gray-500 dark:text-gray-400">{t('journalEntries.fields.debit')}</th>
                  <th className="py-2 px-3 text-start font-semibold text-gray-500 dark:text-gray-400">{t('journalEntries.fields.credit')}</th>
                  <th className="py-2 px-3 text-start font-semibold text-gray-500 dark:text-gray-400">{t('journalEntries.fields.description')}</th>
                  <th className="py-2 px-3 text-start font-semibold text-gray-500 dark:text-gray-400">{t('journalEntries.fields.breakdown')}</th>
                </tr>
              </thead>
              <tbody>
                {entry.linesFullInfo.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-6 text-center text-gray-500 dark:text-gray-400">
                      {t('journalEntries.empty')}
                    </td>
                  </tr>
                ) : (
                  entry.linesFullInfo
                    .slice()
                    .sort((a, b) => a.lineNumber - b.lineNumber)
                    .map((line) => (
                      <tr key={line.id} className="border-b border-gray-100 dark:border-gray-800 last:border-0">
                        <td className="py-2 px-3">{line.lineNumber}</td>
                        <td className="py-2 px-3">
                          {line.accountCode} — {line.accountTitle}
                        </td>
                        <td className="py-2 px-3">{line.debit ? formatMoney(line.debit) : '—'}</td>
                        <td className="py-2 px-3">{line.credit ? formatMoney(line.credit) : '—'}</td>
                        <td className="py-2 px-3">{line.description || '—'}</td>
                        <td className="py-2 px-3">{lineBreakdown(line)}</td>
                      </tr>
                    ))
                )}
              </tbody>
            </table>
          </div>
        </>
      )}
    </Card>
  );
}
