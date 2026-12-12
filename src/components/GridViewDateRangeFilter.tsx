import { useCallback, useId, useRef, useState, type FormEvent } from 'react';
import { autoUpdate, flip, FloatingFocusManager, FloatingPortal, offset, shift,
  useDismiss, useFloating, useInteractions, useRole } from '@floating-ui/react';
import { useTranslation } from 'react-i18next';
import { HiOutlineCalendarDays, HiOutlineXMark } from 'react-icons/hi2';
import { formatIsoDate, formatLocalDateTime, isolateLtr } from '../utils/dateTime';
import { DateInput } from './DateInput';
import { FormContainer, FormItem, Input } from './ui';

interface GridViewDateRangeFilterProps {
  header: string;
  withTime: boolean;
  /** [from, to]: "yyyy-MM-dd" or local "yyyy-MM-ddTHH:mm", '' when open-ended. */
  values: string[];
  invalid: boolean;
  onChange: (values: string[]) => void;
}

/** The time a range end takes when its date is chosen and no time is typed: the whole first / last minute of the day. */
const START_TIME = '00:00';
const END_TIME = '23:59';

/** "yyyy-MM-ddTHH:mm" → [date, time]; a date alone → [date, '']. */
const splitValue = (value: string) => [value.slice(0, 10), value.slice(11, 16)] as const;

/**
 * A date (or date-time) range filter in one grid filter cell: the cell shows the chosen range, and a small popover on
 * that column holds the start and end fields. With time, each end has a date field and a time field of its own; a chosen
 * start date starts at 00:00 and an end date at 23:59 until another time is typed. The range is applied with Apply.
 */
export function GridViewDateRangeFilter({ header, withTime, values, invalid, onChange }: GridViewDateRangeFilterProps) {
  const { t, i18n } = useTranslation();
  const language = i18n.resolvedLanguage;
  const fieldId = useId();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const [portalRoot, setPortalRoot] = useState<HTMLElement | null>(null);
  const [fromDate, setFromDate] = useState('');
  const [fromTime, setFromTime] = useState('');
  const [toDate, setToDate] = useState('');
  const [toTime, setToTime] = useState('');
  const compose = (date: string, time: string, fallback: string) => (!date ? '' : withTime ? `${date}T${time || fallback}` : date);
  const from = compose(fromDate, fromTime, START_TIME);
  const to = compose(toDate, toTime, END_TIME);
  const [applied = '', appliedTo = ''] = values;

  const { refs: { setReference, setFloating }, floatingStyles, context } = useFloating({
    open,
    onOpenChange: setOpen,
    placement: 'bottom-start',
    strategy: 'fixed',
    // top/left instead of a transform, so the calendars rendered inside are positioned against the viewport
    transform: false,
    whileElementsMounted: autoUpdate,
    middleware: [offset(4), flip({ padding: 8 }), shift({ padding: 8 })],
  });
  const setTrigger = useCallback((element: HTMLButtonElement | null) => {
    triggerRef.current = element;
    setReference(element);
  }, [setReference]);
  const dismiss = useDismiss(context, { escapeKey: false });
  const role = useRole(context, { role: 'dialog' });
  const { getReferenceProps, getFloatingProps } = useInteractions([dismiss, role]);

  const format = (value: string) => (withTime ? isolateLtr(formatLocalDateTime(value, language)) : formatIsoDate(value, language));
  const summary = applied && appliedTo ? `${format(applied)} – ${format(appliedTo)}`
    : applied ? `${t('gridView.fromValue')} ${format(applied)}`
      : appliedTo ? `${t('gridView.toValue')} ${format(appliedTo)}` : '';
  const reversed = Boolean(from && to && from > to);
  const label = t('gridView.filterColumn', { column: header });

  const openPopover = () => {
    const [startDate, startTime] = splitValue(applied);
    const [endDate, endTime] = splitValue(appliedTo);
    setFromDate(startDate);
    setFromTime(startTime);
    setToDate(endDate);
    setToTime(endTime);
    setPortalRoot(triggerRef.current?.closest<HTMLElement>('.dialog-content') ?? document.body);
    setOpen(true);
  };
  const closePopover = () => {
    setOpen(false);
    triggerRef.current?.focus();
  };
  const apply = (event: FormEvent<HTMLFormElement>) => {
    // The popover may be rendered inside a dialog's form: keep this submit from reaching it.
    event.preventDefault();
    event.stopPropagation();
    if (reversed) return;
    onChange([from, to]);
    closePopover();
  };

  // A newly chosen date brings its end's default time; clearing the date clears the time.
  const changeDate = (date: string, current: string, setDate: (value: string) => void, setTime: (value: string) => void,
    time: string, fallback: string) => {
    setDate(date);
    if (!withTime) return;
    if (!date) setTime('');
    else if (!current || !time) setTime(time || fallback);
  };

  return (
    <>
      <div className="grid-view-filter-field" data-input={withTime ? 'dateTimeRange' : 'dateRange'} data-invalid={invalid}>
        <button
          ref={setTrigger}
          {...getReferenceProps({
            type: 'button',
            className: 'grid-view-filter-trigger',
            'aria-label': summary ? `${label}: ${summary}` : label,
            title: summary || undefined,
          })}
          onClick={() => (open ? setOpen(false) : openPopover())}
        >
          <HiOutlineCalendarDays aria-hidden="true" className="shrink-0" />
          <span className={summary ? 'truncate' : 'truncate grid-view-filter-placeholder'}>{summary || t('gridView.allValues')}</span>
        </button>
        {summary && (
          <button type="button" className="grid-view-filter-clear" aria-label={t('datePicker.clear')} title={t('datePicker.clear')}
            onClick={() => onChange(['', ''])}>
            <HiOutlineXMark aria-hidden="true" />
          </button>
        )}
      </div>
      {open && portalRoot && (
        <FloatingPortal root={portalRoot}>
          <FloatingFocusManager context={context} modal={false}>
            <div ref={setFloating} style={floatingStyles} data-picker-root="" {...getFloatingProps({
              'aria-label': label,
              className: `z-50 rounded-xl border border-gray-200 bg-white p-3 text-gray-900 shadow-lg dark:border-gray-600 dark:bg-gray-800 dark:text-gray-100 ${withTime ? 'w-[23rem] max-w-[calc(100vw-1rem)]' : 'w-72'}`,
            })} onKeyDown={(event) => {
              if (event.key !== 'Escape') return;
              event.stopPropagation();
              closePopover();
            }}>
              <form onSubmit={apply}>
                <p className="mb-2 text-sm font-semibold">{header}</p>
                <FormContainer size="sm" className="[&_.form-item]:mb-3">
                  <FormItem label={t('gridView.fromValue')} htmlFor={`${fieldId}-from`}>
                    <div className={withTime ? 'grid grid-cols-[1fr_7rem] gap-2' : undefined}>
                      <DateInput id={`${fieldId}-from`} value={fromDate} max={toDate || undefined}
                        onChange={(date) => changeDate(date, fromDate, setFromDate, setFromTime, fromTime, START_TIME)}
                        aria-label={t('gridView.rangeStart', { column: header })} />
                      {withTime && (
                        <Input type="time" dir="ltr" value={fromTime} disabled={!fromDate} onChange={(event) => setFromTime(event.target.value)}
                          aria-label={t('gridView.rangeStartTime', { column: header })} />
                      )}
                    </div>
                  </FormItem>
                  <FormItem label={t('gridView.toValue')} htmlFor={`${fieldId}-to`}>
                    <div className={withTime ? 'grid grid-cols-[1fr_7rem] gap-2' : undefined}>
                      <DateInput id={`${fieldId}-to`} value={toDate} min={fromDate || undefined}
                        onChange={(date) => changeDate(date, toDate, setToDate, setToTime, toTime, END_TIME)}
                        aria-label={t('gridView.rangeEnd', { column: header })} />
                      {withTime && (
                        <Input type="time" dir="ltr" value={toTime} disabled={!toDate} onChange={(event) => setToTime(event.target.value)}
                          aria-label={t('gridView.rangeEndTime', { column: header })} />
                      )}
                    </div>
                  </FormItem>
                </FormContainer>
                {reversed && <p role="alert" className="mb-2 text-xs text-error">{t('gridView.invalidRange')}</p>}
                <div className="flex items-center justify-between gap-2 border-t border-gray-100 pt-2 text-sm dark:border-gray-700">
                  <button type="button" className="rounded-lg px-2 py-1 text-gray-600 hover:bg-gray-100 dark:text-gray-300 dark:hover:bg-gray-700"
                    onClick={() => {
                      onChange(['', '']);
                      closePopover();
                    }}>
                    {t('datePicker.clear')}
                  </button>
                  <button type="submit" disabled={reversed}
                    className="rounded-lg bg-primary px-3 py-1 font-medium text-white hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50">
                    {t('gridView.applyFilter')}
                  </button>
                </div>
              </form>
            </div>
          </FloatingFocusManager>
        </FloatingPortal>
      )}
    </>
  );
}
