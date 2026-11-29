import { httpClient } from './httpClient';
import { JOURNAL_ENTRY_ENDPOINTS } from './config';
import type { JournalEntryDetail } from '../types/journalEntry';

export async function getJournalEntryById(id: string): Promise<JournalEntryDetail> {
  const { data } = await httpClient.get<JournalEntryDetail>(JOURNAL_ENTRY_ENDPOINTS.getById(id));
  return data;
}
