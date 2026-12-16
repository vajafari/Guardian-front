import { useTranslation } from 'react-i18next';
import { Alert, Button, Input, Spinner } from './ui';
import type { Tag } from '../types/tag';
import { SearchableSelect } from './SearchableSelect';

/** Value of a check-box tag. */
const TAG_CHECKED = 'true';
const TAG_UNCHECKED = 'false';

/** The choices of a combo-box / radio tag: its TagValues split on new lines, commas or semicolons. */
function tagChoices(tagValues: string | null): string[] {
  return [...new Set((tagValues ?? '').split(/[\n\r,،;؛]+/).map((choice) => choice.trim()).filter(Boolean))];
}

/**
 * The person's tags: every active person tag with a switch, and while it is on, its value (a text, one of its choices or a
 * check box). Inactive tags show only while the person still has a value on them, so it can be removed.
 * `values` holds the switched-on tags (tag id → value); the form saves them with the person (Tag/SaveTagValue).
 */
export function PersonTagsTab({ tags, values, onChange, readOnly, loadError, onRetry }: {
  /** Null while loading. */
  tags: Tag[] | null;
  values: Record<string, string>;
  onChange: (values: Record<string, string>) => void;
  readOnly: boolean;
  loadError: string | null;
  onRetry: () => void;
}) {
  const { t } = useTranslation();

  if (loadError) {
    return (
      <Alert type="danger">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <span>{loadError}</span>
          <Button type="button" size="xs" onClick={onRetry}>{t('persons.retry')}</Button>
        </div>
      </Alert>
    );
  }
  if (!tags) {
    return <div className="flex justify-center py-10"><Spinner size={28} /></div>;
  }

  const shown = tags
    .filter((tag) => tag.isActive || tag.id in values)
    .sort((a, b) => a.tagNumber - b.tagNumber);
  if (shown.length === 0) {
    return <p className="py-8 text-center text-gray-500 dark:text-gray-400">{t('persons.tags.empty')}</p>;
  }

  const setValue = (tagId: string, value: string) => onChange({ ...values, [tagId]: value });
  const toggle = (tag: Tag, on: boolean) => {
    if (on) {
      setValue(tag.id, tag.tagType === 2 ? TAG_CHECKED : '');
    } else {
      const next = { ...values };
      delete next[tag.id];
      onChange(next);
    }
  };

  return (
    <div>
      <p className="mb-3 text-sm text-gray-500 dark:text-gray-400">{t('persons.tags.hint')}</p>
      <ul className="divide-y divide-gray-200 rounded-xl border border-gray-200 dark:divide-gray-700 dark:border-gray-700">
        {shown.map((tag) => {
          const on = tag.id in values;
          const value = values[tag.id] ?? '';
          const controlId = `personTag-${tag.id}`;
          return (
            <li key={tag.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3">
              <label className="flex min-w-0 basis-64 cursor-pointer items-center gap-2">
                <input type="checkbox" className="size-4 shrink-0 accent-primary" checked={on} disabled={readOnly}
                  aria-label={t('persons.tags.enable', { title: tag.title })} onChange={(event) => toggle(tag, event.target.checked)} />
                <span className="min-w-0 font-medium [overflow-wrap:anywhere]"><bdi>{tag.title}</bdi></span>
                {!tag.isActive && (
                  <span className="shrink-0 rounded bg-gray-100 px-1.5 py-0.5 text-xs text-gray-500 dark:bg-gray-700 dark:text-gray-300">
                    {t('persons.tags.inactive')}
                  </span>
                )}
              </label>
              {on && (
                <div className="min-w-0 flex-1 basis-64">
                  <TagValueControl tag={tag} id={controlId} value={value} readOnly={readOnly} onChange={(next) => setValue(tag.id, next)} />
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function TagValueControl({ tag, id, value, readOnly, onChange }: {
  tag: Tag;
  id: string;
  value: string;
  readOnly: boolean;
  onChange: (value: string) => void;
}) {
  const { t } = useTranslation();
  const label = t('persons.tags.valueOf', { title: tag.title });
  const choices = tagChoices(tag.tagValues);
  // A value saved before the choices changed stays selectable.
  const options = value && !choices.includes(value) && tag.tagType !== 0 && tag.tagType !== 2 ? [value, ...choices] : choices;

  // A combo box / radio tag without choices takes a typed value.
  const type = (tag.tagType === 1 || tag.tagType === 3) && options.length === 0 ? 0 : tag.tagType;
  switch (type) {
    case 1:
      return (
        <SearchableSelect
          id={id}
          aria-label={label}
          value={value}
          disabled={readOnly}
          required
          onChange={(value) => onChange(value)}
        >
          <option value="">—</option>
          {options.map((choice) => <option key={choice} value={choice}>{choice}</option>)}
        </SearchableSelect>
      );
    case 2:
      return (
        <label className="flex cursor-pointer items-center gap-2 text-sm">
          <input id={id} type="checkbox" className="size-4 accent-primary" checked={value === TAG_CHECKED} disabled={readOnly}
            onChange={(event) => onChange(event.target.checked ? TAG_CHECKED : TAG_UNCHECKED)} />
          {t('persons.tags.checked')}
        </label>
      );
    case 3:
      return (
        <div role="radiogroup" aria-label={label} className="flex flex-wrap gap-x-4 gap-y-1">
          {options.map((choice) => (
            <label key={choice} className="flex cursor-pointer items-center gap-1.5 text-sm">
              <input type="radio" name={id} className="accent-primary" value={choice} checked={value === choice} disabled={readOnly}
                required onChange={() => onChange(choice)} />
              <bdi>{choice}</bdi>
            </label>
          ))}
        </div>
      );
    default:
      return <Input id={id} aria-label={label} value={value} disabled={readOnly} required onChange={(event) => onChange(event.target.value)} />;
  }
}
