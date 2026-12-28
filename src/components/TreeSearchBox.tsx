import { useRef } from 'react';
import { HiOutlineSearch, HiOutlineX } from 'react-icons/hi';
import { Spinner } from './ui';

/**
 * The search box above a tree (the buildings page, `CheckTree`). It filters the tree in the browser, so it works on every typed character;
 * Escape and the × button clear it (the × gives the focus back to the box). In a form, Escape with a text and Enter stay in the box: the form is
 * neither closed nor saved. `busy` shows a spinner while the data to search is still being read.
 */
export function TreeSearchBox({ value, label, clearLabel, busy, className = 'sm:w-96', onChange }: {
  value: string;
  /** Accessible name and placeholder. */
  label: string;
  clearLabel: string;
  busy?: boolean;
  /** Width of the box (default: a wide box above a page's tree). */
  className?: string;
  onChange: (value: string) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <label className={`grid-view-search ${className}`}>
      <HiOutlineSearch aria-hidden="true" />
      <input ref={input} type="text" value={value} onChange={(event) => onChange(event.target.value)}
        onKeyDown={(event) => {
          // Enter in the box must not submit the form the tree is in.
          if (event.key === 'Enter') event.preventDefault();
          // Escape clears the box only, not the dialog the tree is in. Escape that ends an IME composition is not a request to clear the box.
          if (event.key === 'Escape' && value && !event.nativeEvent.isComposing) {
            event.preventDefault();
            event.stopPropagation();
            onChange('');
          }
        }}
        aria-label={label} placeholder={label} enterKeyHint="search" />
      {busy && <Spinner size={15} />}
      {value && (
        <button type="button" className="grid size-5 shrink-0 place-items-center rounded hover:text-primary"
          aria-label={clearLabel} title={clearLabel}
          onClick={() => {
            onChange('');
            input.current?.focus();
          }}>
          <HiOutlineX aria-hidden="true" />
        </button>
      )}
    </label>
  );
}
