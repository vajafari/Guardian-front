import { useId, useRef, useState, type KeyboardEvent } from 'react';
import { autoUpdate, flip, FloatingFocusManager, FloatingPortal, offset, shift, size,
  useClick, useDismiss, useFloating, useInteractions, useRole } from '@floating-ui/react';
import { HiOutlineChevronDown } from 'react-icons/hi';
import { Input } from './ui';

interface SearchableSelectProps {
  id: string;
  value: string;
  options: { value: string; label: string }[];
  onChange: (value: string) => void;
  placeholder: string;
  searchLabel: string;
  emptyText: string;
  portalRoot: HTMLElement | null;
  invalid?: boolean;
}

export function SearchableSelect({
  id, value, options, onChange, placeholder, searchLabel, emptyText, portalRoot, invalid,
}: SearchableSelectProps) {
  const listId = useId();
  const searchRef = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(-1);
  const search = query.trim().toLocaleLowerCase();
  const matches = options.filter((option) => option.label.toLocaleLowerCase().includes(search));
  const selected = options.find((option) => option.value === value);
  const optionId = (index: number) => `${listId}-${index}`;

  const changeOpen = (next: boolean) => {
    setOpen(next);
    setQuery('');
    setActiveIndex(-1);
  };
  const { refs: { setReference, setFloating, domReference }, floatingStyles, context } = useFloating<HTMLButtonElement>({
    open,
    onOpenChange: changeOpen,
    placement: 'bottom-start',
    whileElementsMounted: autoUpdate,
    middleware: [
      offset(4),
      flip({ padding: 8 }),
      shift({ padding: 8 }),
      size({
        padding: 8,
        apply({ rects, availableHeight, elements }) {
          elements.floating.style.width = `${rects.reference.width}px`;
          elements.floating.style.maxHeight = `${Math.max(0, availableHeight)}px`;
        },
      }),
    ],
  });
  const click = useClick(context);
  const dismiss = useDismiss(context, { escapeKey: false });
  const role = useRole(context, { role: 'dialog' });
  const { getReferenceProps, getFloatingProps } = useInteractions([click, dismiss, role]);

  const choose = (next: string) => {
    onChange(next);
    changeOpen(false);
    domReference.current?.focus();
  };

  const searchKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.nativeEvent.isComposing) return;
    if (event.key === 'Enter') {
      event.preventDefault();
      const option = matches[Math.max(0, activeIndex)];
      if (option) choose(option.value);
    } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      if (!matches.length) return;
      const next = event.key === 'ArrowDown'
        ? (activeIndex + 1) % matches.length
        : (activeIndex <= 0 ? matches.length - 1 : activeIndex - 1);
      setActiveIndex(next);
      document.getElementById(optionId(next))?.scrollIntoView({ block: 'nearest' });
    }
  };

  return (
    <>
      <button ref={setReference} {...getReferenceProps({
        id,
        type: 'button',
        'aria-invalid': invalid,
        className: 'input flex w-full items-center justify-between gap-2 text-start',
      })}>
        <span className="truncate">{selected?.label ?? placeholder}</span>
        <HiOutlineChevronDown aria-hidden="true" className={open ? 'shrink-0 rotate-180' : 'shrink-0'} />
      </button>
      {open && portalRoot && (
        <FloatingPortal root={portalRoot}>
          <FloatingFocusManager context={context} initialFocus={searchRef} modal={false}>
            <div ref={setFloating} style={floatingStyles} {...getFloatingProps({
              'aria-label': searchLabel,
              className: 'z-20 flex flex-col overflow-hidden rounded-lg border border-gray-200 bg-white shadow-lg dark:border-gray-600 dark:bg-gray-800',
              onKeyDown: (event) => {
                if (event.key !== 'Escape') return;
                event.stopPropagation();
                changeOpen(false);
                domReference.current?.focus();
              },
            })}>
              <div className="shrink-0 border-b border-gray-200 p-2 dark:border-gray-700">
                <Input ref={searchRef} type="search" role="combobox" aria-label={searchLabel}
                  aria-expanded="true" aria-controls={listId} aria-autocomplete="list"
                  aria-activedescendant={matches[activeIndex] ? optionId(activeIndex) : undefined}
                  placeholder={searchLabel} value={query} onKeyDown={searchKeyDown}
                  onChange={(event) => {
                    setQuery(event.target.value);
                    setActiveIndex(-1);
                  }} />
              </div>
              <ul id={listId} role="listbox" aria-label={searchLabel} className="max-h-52 min-h-0 overflow-y-auto p-1">
                {matches.map((option, index) => (
                  <li key={option.value} id={optionId(index)} role="option" aria-selected={value === option.value}
                    className={`cursor-pointer rounded px-3 py-2 text-sm hover:bg-gray-100 dark:hover:bg-gray-700 ${index === activeIndex ? 'bg-gray-100 dark:bg-gray-700' : ''}`}
                    onClick={() => choose(option.value)}>
                    {option.label}
                  </li>
                ))}
              </ul>
              {matches.length === 0 && <p role="status" className="px-3 pb-3 text-sm text-gray-500">{emptyText}</p>}
            </div>
          </FloatingFocusManager>
        </FloatingPortal>
      )}
    </>
  );
}
