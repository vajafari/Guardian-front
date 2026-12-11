import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { searchPersonsByFullName } from '../api/personService';
import { notificationPersonLabel } from '../utils/notificationEvents';
import { Input } from './ui';

export interface NotificationPerson {
  id: string;
  label: string;
}

export function NotificationPersonPicker({ selected, onChange, disabled }: {
  selected: NotificationPerson[];
  onChange: (selection: NotificationPerson[]) => void;
  disabled?: boolean;
}) {
  const { t } = useTranslation();
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<{ query: string; people: NotificationPerson[]; error?: boolean }>();
  const search = query.trim();
  useEffect(() => {
    if (!search || disabled) return;
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      searchPersonsByFullName(search, { itemsPerPage: 20, signal: controller.signal })
        .then((people) => {
          if (!controller.signal.aborted) setResults({ query: search, people: people.map(
            (person) => ({ id: person.id, label: notificationPersonLabel(person) }),
          ) });
        })
        .catch(() => {
          if (!controller.signal.aborted) setResults({ query: search, people: [], error: true });
        });
    }, 250);
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [search, disabled]);

  const current = results?.query === search ? results : undefined;
  const selectedIds = new Set(selected.map(({ id }) => id));
  const options = search
    ? [...(current?.people ?? []), ...selected.filter(({ id }) => !current?.people.some((person) => person.id === id))]
    : selected;

  return (
    <div className="min-w-0 @sm:col-span-2">
      <Input type="search" value={query} disabled={disabled} aria-label={t('notifications.peopleSearch')}
        placeholder={t('notifications.peopleSearch')} onChange={(event) => setQuery(event.target.value)} />
      {search && (!current || current.error || current.people.length === 0) && (
        <p role="status" className="mt-2 text-sm text-gray-500">
          {t(!current ? 'notifications.loading' : current.error ? 'notifications.loadError' : 'notifications.noMatches')}
        </p>
      )}
      {options.length > 0 && (
        <ul className="mt-2 max-h-48 divide-y divide-gray-200 overflow-auto overscroll-contain rounded-lg border border-gray-200 dark:divide-gray-700 dark:border-gray-700">
          {options.map((person) => (
            <li key={person.id}>
              <label className="flex cursor-pointer items-center gap-2 px-3 py-2 text-sm hover:bg-gray-50 dark:hover:bg-gray-700">
                <input type="checkbox" className="shrink-0 accent-primary" checked={selectedIds.has(person.id)} disabled={disabled}
                  onChange={(event) => onChange(event.target.checked ? [...selected, person] : selected.filter(({ id }) => id !== person.id))} />
                <span className="min-w-0 break-words">{person.label}</span>
              </label>
            </li>
          ))}
        </ul>
      )}
      <p className="mt-2 text-xs text-gray-500">{t('common.selectedCount', { count: selected.length })}</p>
    </div>
  );
}
