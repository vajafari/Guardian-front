import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import type { JournalEntryGridRow } from '../types/journalEntry';
import { JOURNAL_ENTRY_ENDPOINTS } from '../api/config';
import { Card } from '../components/ui';
import { GridView } from '../components/GridView';

export function JournalEntriesPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();

  return (
    <Card>
      <h1 className="mb-4">{t('journalEntries.title')}</h1>

      <GridView<JournalEntryGridRow>
        dataUrl={JOURNAL_ENTRY_ENDPOINTS.gridView}
        rowKey={(row) => row.Id}
        emptyText={t('journalEntries.empty')}
        onRowClick={(row) => navigate(`/fin/journal-entries/${row.Id}`)}
        columns={[
          { propertyName: 'EntryNumber', header: t('journalEntries.fields.entryNumber'), sortable: true, render: (row) => row.EntryNumber ?? '—' },
          { propertyName: 'EntryDate', dataType: 'date', header: t('journalEntries.fields.entryDate'), sortable: true },
          { propertyName: 'AccountingEntityTitle', header: t('journalEntries.fields.accountingEntity'), sortable: true, filterOperator: 'like' },
          { propertyName: 'FiscalYearTitle', header: t('journalEntries.fields.fiscalYear'), sortable: true, filterOperator: 'like' },
          { propertyName: 'EntryKind', header: t('journalEntries.fields.entryKind'), render: (row) => t(`journalEntries.kinds.${row.EntryKind}`) },
          { propertyName: 'Status', header: t('journalEntries.fields.status'), render: (row) => t(`journalEntries.statuses.${row.Status}`) },
          { propertyName: 'Description', header: t('journalEntries.fields.description'), filterOperator: 'like' },
          { propertyName: 'TotalDebit', header: t('journalEntries.fields.totalDebit'), render: (row) => row.TotalDebit.toLocaleString() },
          { propertyName: 'TotalCredit', header: t('journalEntries.fields.totalCredit'), render: (row) => row.TotalCredit.toLocaleString() },
          { propertyName: 'LineCount', header: t('journalEntries.fields.lineCount') },
        ]}
      />
    </Card>
  );
}
