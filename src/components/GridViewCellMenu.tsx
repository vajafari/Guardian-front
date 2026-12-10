import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from './ui';

export interface GridViewCellMenuItem {
  label: string;
  onSelect: () => void;
}

export function GridViewCellMenu({ x, y, text, items, onCopyError }: {
  x: number;
  y: number;
  text: string;
  items: GridViewCellMenuItem[];
  onCopyError: () => void;
}) {
  const { t } = useTranslation();
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const menu = ref.current;
    if (!menu) return;
    menu.showPopover();
    menu.style.left = `${Math.max(4, Math.min(x, window.innerWidth - menu.offsetWidth - 4))}px`;
    menu.style.top = `${Math.max(4, Math.min(y, window.innerHeight - menu.offsetHeight - 4))}px`;
    menu.querySelector('button')?.focus({ preventScroll: true });
  }, [x, y]);

  async function copy() {
    ref.current?.hidePopover();
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      onCopyError();
    }
  }

  return (
    <div
      ref={ref}
      popover="auto"
      className="fixed inset-auto m-0 max-h-[calc(100vh-0.5rem)] w-48 overflow-auto rounded-lg border border-gray-200 bg-white p-1 shadow-xl dark:border-gray-700 dark:bg-gray-800"
      aria-label={t('gridView.cellActions')}
    >
      <Button type="button" block variant="plain" size="sm" onClick={copy}>{t('gridView.copyCell')}</Button>
      {items.map((item) => (
        <Button type="button" key={item.label} block variant="plain" size="sm" onClick={() => {
          ref.current?.hidePopover();
          item.onSelect();
        }}>
          {item.label}
        </Button>
      ))}
    </div>
  );
}
