import { useTranslation } from 'react-i18next';
import { HiOutlineBars2, HiOutlineChevronDown, HiOutlineChevronUp, HiOutlineViewColumns } from 'react-icons/hi2';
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
  label, resetLabel, isWideOnPhone = false, columns, hidden, onVisibilityChange, onMove, onReset,
}: {
  /** Text of the button; default «ستون‌ها». */
  label?: string;
  /** Text of the reset button; default «بازنشانی ستون‌ها». */
  resetLabel?: string;
  /** For a button that may stand at either side: on a phone the list is as wide as the toolbar (the nearest `relative` box). */
  isWideOnPhone?: boolean;
  columns: readonly GridViewColumn<TRow>[];
  hidden: readonly string[];
  onVisibilityChange: (propertyName: string) => void;
  onMove: (propertyName: string, targetIndex: number) => void;
  onReset: () => void;
}) {
  const { t } = useTranslation();
  const visibleCount = columns.filter((column) => !hidden.includes(column.propertyName)).length;

  return (
    <details className={isWideOnPhone ? 'relative max-sm:static' : 'relative'}>
      <summary className="grid-view-control cursor-pointer list-none">
        <HiOutlineViewColumns aria-hidden="true" />
        {label ?? t('gridView.columns')}
        <HiOutlineChevronDown aria-hidden="true" />
      </summary>
      <div className={`absolute end-0 z-30 mt-1 w-72 max-w-[calc(100vw-2rem)] rounded-xl border border-gray-200 bg-white p-2 shadow-lg dark:border-gray-700 dark:bg-gray-800 ${
        isWideOnPhone ? 'max-sm:start-0 max-sm:w-auto max-sm:max-w-none' : ''}`}>
        <ul className="max-h-72 overflow-y-auto">
          {columns.map(({ propertyName, header }, index) => {
            const visible = !hidden.includes(propertyName);
            return (
              <li
                key={propertyName}
                className="flex items-center justify-between gap-2 rounded-md px-2 py-1 hover:bg-gray-50 dark:hover:bg-gray-700"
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
                  <HiOutlineBars2 className="shrink-0 cursor-grab text-gray-400" aria-hidden="true" />
                  <input
                    className="grid-view-checkbox"
                    type="checkbox"
                    checked={visible}
                    disabled={visible && visibleCount === 1}
                    onChange={() => onVisibilityChange(propertyName)}
                  />
                  <span>{header}</span>
                </label>
                <div className="flex shrink-0">
                  <Button type="button" size="xs" variant="plain" icon={<HiOutlineChevronUp />} disabled={index === 0}
                    aria-label={t('gridView.moveUp', { column: header })} onClick={() => onMove(propertyName, index - 1)} />
                  <Button type="button" size="xs" variant="plain" icon={<HiOutlineChevronDown />} disabled={index === columns.length - 1}
                    aria-label={t('gridView.moveDown', { column: header })} onClick={() => onMove(propertyName, index + 1)} />
                </div>
              </li>
            );
          })}
        </ul>
        <Button type="button" size="xs" variant="plain" onClick={onReset}>{resetLabel ?? t('gridView.resetColumns')}</Button>
      </div>
    </details>
  );
}
