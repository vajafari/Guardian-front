import { HiOutlineMagnifyingGlass } from 'react-icons/hi2';
import { Spinner } from './ui';

/**
 * The search box in the toolbar of a grid. What is typed is searched when Enter is pressed, so a search costs one query and
 * not one per typed character (the same rule as a text filter in the grid's filter row).
 */
export function GridViewSearchBox({ value, label, invalid, busy, onChange, onSearch }: {
  value: string;
  /** Accessible name and placeholder. */
  label: string;
  invalid?: boolean;
  /** A lookup of the searched text is running. */
  busy?: boolean;
  onChange: (value: string) => void;
  onSearch: () => void;
}) {
  return (
    <label className="grid-view-search">
      <HiOutlineMagnifyingGlass aria-hidden="true" />
      <input value={value} onChange={(event) => onChange(event.target.value)} aria-invalid={invalid} aria-label={label}
        placeholder={label} enterKeyHint="search"
        onKeyDown={(event) => {
          if (event.key !== 'Enter' || event.nativeEvent.isComposing) return;
          event.preventDefault();
          onSearch();
        }} />
      {busy && <Spinner size={15} />}
    </label>
  );
}
