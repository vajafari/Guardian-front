import { useTranslation } from 'react-i18next';
import type { GridViewSortValue } from '../api/gridViewProtocol';
import type { GridViewColumn } from '../types/gridView';
import { Button } from './ui';

export interface GridViewColumnPreferences {
  order: string[];
  hidden: string[];
  pageSize?: number;
  sort?: GridViewSortValue[];
}

export function GridViewColumnSettings<TRow extends object>({
  columns, hidden, onVisibilityChange, onMove, onReset,
}: {
  columns: GridViewColumn<TRow>[];
  hidden: readonly string[];
  onVisibilityChange: (propertyName: string) => void;
  onMove: (propertyName: string, targetIndex: number) => void;
  onReset: () => void;
}) {
  const { t } = useTranslation();
  const visibleCount = columns.filter((column) => !hidden.includes(column.propertyName)).length;

  return (
    <details className="relative">
      <summary className="cursor-pointer rounded-lg border border-gray-200 px-3 py-1.5 text-sm dark:border-gray-700">
        {t('gridView.columns')}
      </summary>
      <div className="absolute end-0 z-30 mt-1 w-72 max-w-[calc(100vw-2rem)] rounded-xl border border-gray-200 bg-white p-2 shadow-lg dark:border-gray-700 dark:bg-gray-800">
        <ul className="max-h-72 overflow-y-auto">
          {columns.map(({ propertyName, header }, index) => {
            const visible = !hidden.includes(propertyName);
            return (
              <li
                key={propertyName}
                className="flex items-center justify-between gap-2 px-2 py-1"
                draggable
                onDragStart={(event) => {
                  event.dataTransfer.effectAllowed = 'move';
                  event.dataTransfer.setData('text/plain', propertyName);
                }}
                onDragOver={(event) => event.preventDefault()}
                onDrop={(event) => {
                  event.preventDefault();
                  onMove(event.dataTransfer.getData('text/plain'), index);
                }}
              >
                <label className="flex min-w-0 items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={visible}
                    disabled={visible && visibleCount === 1}
                    onChange={() => onVisibilityChange(propertyName)}
                  />
                  <span>{header}</span>
                </label>
                <div className="flex shrink-0">
                  <Button type="button" size="xs" variant="plain" disabled={index === 0}
                    aria-label={t('gridView.moveUp', { column: header })} onClick={() => onMove(propertyName, index - 1)}>↑</Button>
                  <Button type="button" size="xs" variant="plain" disabled={index === columns.length - 1}
                    aria-label={t('gridView.moveDown', { column: header })} onClick={() => onMove(propertyName, index + 1)}>↓</Button>
                </div>
              </li>
            );
          })}
        </ul>
        <Button type="button" size="xs" variant="plain" onClick={onReset}>{t('gridView.resetColumns')}</Button>
      </div>
    </details>
  );
}
