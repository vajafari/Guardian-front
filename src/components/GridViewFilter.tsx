import { useTranslation } from 'react-i18next';
import { HiOutlineAdjustmentsHorizontal } from 'react-icons/hi2';
import { isValueFreeOperator } from '../api/gridViewProtocol';
import type { GridViewColumn, GridViewOperator } from '../types/gridView';
import { EMPTY_DRAFT, getGridViewColumnFilter, getGridViewFilterError, getGridViewFilterOperator, isRange, type GridViewFilterDraft } from '../utils/gridViewFilters';
import { DateInput, DateTimeInput } from './DateInput';
import { GridViewDateRangeFilter } from './GridViewDateRangeFilter';
import { GridViewMultiSelectFilter } from './GridViewMultiSelectFilter';

export function GridViewFilter<TRow extends object>({
  column, value = EMPTY_DRAFT, onChange, onSubmit,
}: {
  column: GridViewColumn<TRow>;
  value?: GridViewFilterDraft;
  onChange: (value: GridViewFilterDraft) => void;
  /** Searches at once: Enter in a text filter (no argument), a new operator of one, or the applied choice of a list. */
  onSubmit: (value?: GridViewFilterDraft) => void;
}) {
  const { t } = useTranslation();
  const filter = getGridViewColumnFilter(column);
  if (!filter) return null;

  const label = t('gridView.filterColumn', { column: column.header });
  const error = getGridViewFilterError(column, value);
  const operator = getGridViewFilterOperator(column, value);
  const operatorChoices = 'operators' in filter ? filter.operators : undefined;
  const setValues = (values: string[]) => onChange({ ...value, values });
  const setValue = (index: number, next: string) => {
    const values = [...value.values];
    values[index] = next;
    setValues([values[0] ?? '', values[1] ?? '']);
  };
  const renderInput = (index: number, type: string, inputLabel: string, placeholder?: string) => (
    // Dates are typed and picked in the UI language's calendar.
    type === 'date' || type === 'datetime-local' ? (
      <Picker
        withTime={type === 'datetime-local'}
        plain
        aria-label={inputLabel}
        invalid={Boolean(error)}
        value={value.values[index] ?? ''}
        onChange={(next) => setValue(index, next)}
      />
    ) : <input
      type={type}
      step={type === 'number' ? 'any' : undefined}
      aria-label={inputLabel}
      aria-invalid={Boolean(error)}
      placeholder={placeholder}
      value={value.values[index] ?? ''}
      onChange={(event) => setValue(index, event.target.value)}
      enterKeyHint={type === 'text' ? 'search' : undefined}
      onKeyDown={type === 'text' ? (event) => {
        if (event.key !== 'Enter' || event.nativeEvent.isComposing) return;
        event.preventDefault();
        onSubmit();
      } : undefined}
    />
  );

  if (filter.type === 'multiSelect') {
    return (
      <div>
        <GridViewMultiSelectFilter header={column.header} options={filter.options} values={value.values.filter(Boolean)}
          invalid={Boolean(error)} onApply={(values) => onSubmit({ ...value, values })} />
        {error && <span className="text-xs text-error">{t(error)}</span>}
      </div>
    );
  }

  if (filter.type === 'select') {
    return (
      <div>
        <div className="grid-view-filter-field" data-input="select" data-invalid={Boolean(error)}>
          <select
            aria-label={label}
            aria-invalid={Boolean(error)}
            value={value.values[0] ?? ''}
            onChange={(event) => setValues([event.currentTarget.value])}
          >
            <option value="">{t('gridView.allValues')}</option>
            {filter.options.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
          </select>
        </div>
        {error && <span className="text-xs text-error">{t(error)}</span>}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-1">
      {filter.type === 'dateRange' || filter.type === 'dateTimeRange' ? (
        <GridViewDateRangeFilter header={column.header} withTime={filter.type === 'dateTimeRange'} values={value.values}
          invalid={Boolean(error)} onChange={setValues} />
      ) : isRange(filter.type) ? (
        <div className="grid grid-cols-2 gap-1">
          {(['rangeStart', 'rangeEnd'] as const).map((rangeKey, index) => (
            <div key={rangeKey} className="grid-view-filter-field" data-input="number" data-invalid={Boolean(error)}>
              {renderInput(index, 'number', t(`gridView.${rangeKey}`, { column: column.header }),
                t(index === 0 ? 'gridView.fromValue' : 'gridView.toValue'))}
            </div>
          ))}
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
                onChange={(event) => {
                  const next = { ...value, operator: event.target.value as GridViewOperator };
                  if (filter.type === 'text') onSubmit(next);
                  else onChange(next);
                }}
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

function Picker({ withTime, ...props }: { withTime: boolean } & Parameters<typeof DateInput>[0]) {
  return withTime ? <DateTimeInput {...props} /> : <DateInput {...props} />;
}
