import { useTranslation } from 'react-i18next';
import { isValueFreeOperator } from '../api/gridViewProtocol';
import type { GridViewColumn, GridViewOperator } from '../types/gridView';
import { EMPTY_DRAFT, getGridViewColumnFilter, getGridViewFilterConditions, getGridViewFilterError, isRange, type GridViewFilterDraft } from '../utils/gridViewFilters';
import { Input } from './ui';

const SELECT_CLASS = 'input min-h-8 min-w-0 px-2 py-1 text-sm';

export function GridViewFilter<TRow extends object>({
  column, value = EMPTY_DRAFT, onChange,
}: {
  column: GridViewColumn<TRow>;
  value?: GridViewFilterDraft;
  onChange: (value: GridViewFilterDraft) => void;
}) {
  const { t } = useTranslation();
  const filter = getGridViewColumnFilter(column);
  if (!filter) return null;

  const label = t('gridView.filterColumn', { column: column.header });
  const error = getGridViewFilterError(column, value);
  const operator = getGridViewFilterConditions(column, value)[0].operator;
  const setValues = (values: string[]) => onChange({ ...value, values });
  const renderInput = (index: number, type: string, inputLabel: string) => (
    <Input
      size="sm"
      type={type}
      step={type === 'number' ? 'any' : undefined}
      aria-label={inputLabel}
      aria-invalid={Boolean(error)}
      value={value.values[index] ?? ''}
      onChange={(event) => {
        const values = [...value.values];
        values[index] = event.target.value;
        setValues([values[0] ?? '', values[1] ?? '']);
      }}
    />
  );

  if (filter.type === 'select' || filter.type === 'multiSelect') {
    const multiple = filter.type === 'multiSelect';
    return (
      <div>
        <select
          className={SELECT_CLASS}
          aria-label={label}
          aria-invalid={Boolean(error)}
          multiple={multiple}
          size={multiple ? Math.min(4, Math.max(2, filter.options.length)) : undefined}
          value={multiple ? value.values : value.values[0] ?? ''}
          onChange={(event) => setValues(Array.from(event.currentTarget.selectedOptions, (option) => option.value))}
        >
          {!multiple && <option value="">{t('gridView.allValues')}</option>}
          {filter.options.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
        </select>
        {error && <span className="text-xs text-error">{t(error)}</span>}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-1">
      {isRange(filter.type) ? (
        <>
          {renderInput(0, filter.type === 'numberRange' ? 'number' : filter.type === 'dateRange' ? 'date' : 'datetime-local',
            t('gridView.rangeStart', { column: column.header }))}
          {renderInput(1, filter.type === 'numberRange' ? 'number' : filter.type === 'dateRange' ? 'date' : 'datetime-local',
            t('gridView.rangeEnd', { column: column.header }))}
        </>
      ) : (
        <>
          {'operators' in filter && filter.operators && filter.operators.length > 1 && (
            <select
              className={SELECT_CLASS}
              aria-label={t('gridView.filterOperator', { column: column.header })}
              value={operator}
              onChange={(event) => onChange({ ...value, operator: event.target.value as GridViewOperator })}
            >
              {filter.operators.map((item) => <option key={item} value={item}>{t(`gridView.operators.${item}`)}</option>)}
            </select>
          )}
          {!isValueFreeOperator(operator) && renderInput(0, filter.type, label)}
        </>
      )}
      {error && <span className="text-xs text-error">{t(error)}</span>}
    </div>
  );
}
