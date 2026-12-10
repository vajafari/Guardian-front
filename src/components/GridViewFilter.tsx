import { useTranslation } from 'react-i18next';
import { HiOutlineAdjustmentsHorizontal } from 'react-icons/hi2';
import { isValueFreeOperator } from '../api/gridViewProtocol';
import type { GridViewColumn, GridViewOperator } from '../types/gridView';
import { EMPTY_DRAFT, getGridViewColumnFilter, getGridViewFilterConditions, getGridViewFilterError, isRange, type GridViewFilterDraft } from '../utils/gridViewFilters';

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
  const operatorChoices = 'operators' in filter ? filter.operators : undefined;
  const setValues = (values: string[]) => onChange({ ...value, values });
  const renderInput = (index: number, type: string, inputLabel: string, placeholder?: string) => (
    <input
      type={type}
      step={type === 'number' ? 'any' : undefined}
      aria-label={inputLabel}
      aria-invalid={Boolean(error)}
      placeholder={placeholder}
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
        <div className="grid-view-filter-field" data-invalid={Boolean(error)}>
          <select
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
        </div>
        {error && <span className="text-xs text-error">{t(error)}</span>}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-1">
      {isRange(filter.type) ? (
        <div className={filter.type === 'numberRange' ? 'grid grid-cols-2 gap-1' : 'grid gap-1'}>
          {(['rangeStart', 'rangeEnd'] as const).map((rangeKey, index) => {
            const type = filter.type === 'numberRange' ? 'number' : filter.type === 'dateRange' ? 'date' : 'datetime-local';
            return (
              <div key={rangeKey} className="grid-view-filter-field" data-input={type} data-invalid={Boolean(error)}>
                {renderInput(index, type, t(`gridView.${rangeKey}`, { column: column.header }),
                  type === 'number' ? t(index === 0 ? 'gridView.fromValue' : 'gridView.toValue') : undefined)}
              </div>
            );
          })}
        </div>
      ) : (
        <div className="grid-view-filter-field" data-input={filter.type} data-invalid={Boolean(error)}>
          {operatorChoices && operatorChoices.length > 1 && (
            <div className="grid-view-filter-operator" title={t(`gridView.operators.${operator}`)}>
              <HiOutlineAdjustmentsHorizontal aria-hidden="true" />
              {isValueFreeOperator(operator) && <span>{t(`gridView.operators.${operator}`)}</span>}
              <select
                aria-label={t('gridView.filterOperator', { column: column.header })}
                value={operator}
                onChange={(event) => onChange({ ...value, operator: event.target.value as GridViewOperator })}
              >
                {operatorChoices.map((item) => <option key={item} value={item}>{t(`gridView.operators.${item}`)}</option>)}
              </select>
            </div>
          )}
          {!isValueFreeOperator(operator) && renderInput(0, filter.type, label, filter.type === 'text' ? t('gridView.filterPlaceholder') : undefined)}
          {isValueFreeOperator(operator) && (!operatorChoices || operatorChoices.length < 2) && (
            <span className="px-2 py-1.5 text-xs">{t(`gridView.operators.${operator}`)}</span>
          )}
        </div>
      )}
      {error && <span className="text-xs text-error">{t(error)}</span>}
    </div>
  );
}
