import { useCallback, useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type RefObject } from 'react';
import { autoUpdate, flip, FloatingFocusManager, FloatingPortal, offset, shift,
  useDismiss, useFloating, useInteractions, useRole } from '@floating-ui/react';
import { useTranslation } from 'react-i18next';
import { HiOutlineCalendarDays, HiOutlineChevronDoubleLeft, HiOutlineChevronLeft } from 'react-icons/hi2';
import classNames from 'classnames';
import { Input } from './ui';
import { SearchableSelect } from './SearchableSelect';
import {
  apiValueToIsoDate, apiValueToLocalDateTime, calendarOf, calendarToDayNumber, dateToLocalDateTime, dayNumberToIso, daysInCalendarMonth, formatDigits,
  formatIsoDate, formatLocalDateTime, isoToCalendar, isoToDayNumber, monthNames, parseTypedDate, parseTypedDateTime,
  todayIsoDate, weekdayNames, weekdayOfDayNumber, weekStartOf, type CalendarDate,
} from '../utils/dateTime';

export interface DateInputProps {
  id?: string;
  /** "yyyy-MM-dd" (DateInput) or local "yyyy-MM-ddTHH:mm" (DateTimeInput); '' when empty. */
  value: string;
  onChange: (value: string) => void;
  required?: boolean;
  disabled?: boolean;
  invalid?: boolean;
  /** Earliest / latest allowed value, in the same shape as `value`. */
  min?: string;
  max?: string;
  placeholder?: string;
  className?: string;
  'aria-label'?: string;
  /** Bare field for a GridView filter cell, which draws the border itself. */
  plain?: boolean;
}

interface PickerProps extends DateInputProps {
  withTime: boolean;
}

/** A date field in the UI language's calendar (Solar Hijri / Umm al-Qura / Gregorian); the value stays Gregorian ISO. */
export function DateInput(props: DateInputProps) {
  return <CalendarField {...props} withTime={false} />;
}

/** Date and time field (local wall time) in the UI language's calendar. */
export function DateTimeInput(props: DateInputProps) {
  return <CalendarField {...props} withTime />;
}

function CalendarField({
  id, value: rawValue, onChange, required, disabled, invalid, min, max, placeholder, className, plain, withTime,
  'aria-label': ariaLabel,
}: PickerProps) {
  const { t, i18n } = useTranslation();
  const language = i18n.resolvedLanguage;
  const inputRef = useRef<HTMLInputElement>(null);
  const fieldRef = useRef<HTMLDivElement>(null);
  const format = (next: string) => (withTime ? formatLocalDateTime(next, language) : formatIsoDate(next, language));
  const parse = (text: string) => (withTime ? parseTypedDateTime(text, language) : parseTypedDate(text, language));
  // Tolerate a full API value ("…T00:00:00", "…Z") passed in; the field works with the short shapes.
  const value = withTime
    ? (rawValue.length > 16 ? apiValueToLocalDateTime(rawValue) : rawValue)
    : (rawValue.length > 10 ? apiValueToIsoDate(rawValue) : rawValue);

  // Text the user is typing; null shows the formatted value. A value set from outside (form reset, picker) drops it.
  const [draft, setDraft] = useState<string | null>(null);
  const [shownValue, setShownValue] = useState(value);
  if (shownValue !== value) {
    setShownValue(value);
    if (draft !== null && (draft.trim() === '' ? '' : parse(draft)) !== value) setDraft(null);
  }
  const typed = draft === null ? value : draft.trim() === '' ? '' : parse(draft);
  const errorMessage = typed === null
    ? t(withTime ? 'datePicker.invalidDateTime' : 'datePicker.invalidDate')
    : typed && min && typed < min ? t('datePicker.beforeMin', { date: format(min) })
      : typed && max && typed > max ? t('datePicker.afterMax', { date: format(max) })
        : '';

  useEffect(() => {
    inputRef.current?.setCustomValidity(errorMessage);
  }, [errorMessage]);

  const typeText = (text: string) => {
    setDraft(text);
    const next = text.trim() === '' ? '' : parse(text);
    if (next === null || next === value) return;
    if (next && ((min && next < min) || (max && next > max))) return;
    onChange(next);
  };

  const [open, setOpen] = useState(false);
  const [portalRoot, setPortalRoot] = useState<HTMLElement | null>(null);
  const { refs: { setReference, setFloating, setPositionReference }, floatingStyles, context } = useFloating({
    open,
    onOpenChange: setOpen,
    placement: 'bottom-start',
    strategy: 'fixed',
    whileElementsMounted: autoUpdate,
    middleware: [offset(4), flip({ padding: 8 }), shift({ padding: 8 })],
  });
  const dismiss = useDismiss(context, { escapeKey: false });
  const role = useRole(context, { role: 'dialog' });
  const { getReferenceProps, getFloatingProps } = useInteractions([dismiss, role]);
  // Stable, so React does not detach and re-attach it (and floating-ui re-render) on every render.
  const setField = useCallback((element: HTMLDivElement | null) => {
    fieldRef.current = element;
    setPositionReference(element);
  }, [setPositionReference]);

  const openPicker = () => {
    if (disabled) return;
    // Inside a dialog (or a popover such as the grid's date range filter) the calendar is rendered in it, so its focus
    // trap, outside-click and Escape handling treat the calendar as part of it.
    setPortalRoot(fieldRef.current?.closest<HTMLElement>('[data-picker-root], .dialog-content') ?? document.body);
    setOpen(true);
  };
  const closePicker = () => {
    setOpen(false);
    inputRef.current?.focus();
  };

  const button = (
    <button ref={setReference} {...getReferenceProps({
      type: 'button',
      disabled,
      'aria-label': t('datePicker.openCalendar'),
      title: t('datePicker.openCalendar'),
      className: 'date-input-button flex items-center rounded p-0.5 text-gray-500 hover:text-primary focus-visible:outline-2 focus-visible:outline-primary disabled:cursor-not-allowed disabled:opacity-50 dark:text-gray-400',
    })} onClick={() => (open ? setOpen(false) : openPicker())}>
      <HiOutlineCalendarDays aria-hidden="true" className="text-lg" />
    </button>
  );
  const inputProps = {
    id,
    ref: inputRef,
    type: 'text',
    // "date time" is typed and shown in reading order (date first) in right-to-left languages too.
    dir: withTime ? 'ltr' : undefined,
    autoComplete: 'off',
    spellCheck: false,
    required,
    disabled,
    value: draft ?? format(value),
    placeholder: placeholder ?? t(withTime ? 'datePicker.dateTimePlaceholder' : 'datePicker.datePlaceholder'),
    title: errorMessage || undefined,
    'aria-label': ariaLabel,
    'aria-invalid': invalid || Boolean(errorMessage) || undefined,
    onChange: (event: { target: { value: string } }) => typeText(event.target.value),
    onBlur: () => {
      // A valid typed value is shown again in the canonical form.
      if (draft !== null && typed !== null && typed === value) setDraft(null);
    },
    onKeyDown: (event: KeyboardEvent<HTMLInputElement>) => {
      if ((event.altKey && event.key === 'ArrowDown') || (!plain && event.key === 'ArrowDown')) {
        event.preventDefault();
        openPicker();
      }
    },
  };

  return (
    <>
      {plain ? (
        <div ref={setField} className={classNames('date-input', className)}>
          <input {...inputProps} />
          {button}
        </div>
      ) : (
        <div ref={setField} className={classNames('date-input w-full', className)}>
          <Input {...inputProps} invalid={invalid || Boolean(errorMessage)} suffix={button} />
        </div>
      )}
      {open && portalRoot && (
        <FloatingPortal root={portalRoot}>
          <CalendarPopover
            floatingRef={setFloating}
            floatingStyles={floatingStyles}
            context={context}
            floatingProps={getFloatingProps}
            value={value}
            withTime={withTime}
            min={min}
            max={max}
            language={language}
            onSelect={(next, close) => {
              setDraft(null);
              onChange(next);
              if (close) closePicker();
            }}
            onClose={closePicker}
          />
        </FloatingPortal>
      )}
    </>
  );
}

interface CalendarPopoverProps {
  floatingRef: (element: HTMLElement | null) => void;
  floatingStyles: CSSProperties;
  context: ReturnType<typeof useFloating>['context'];
  floatingProps: ReturnType<typeof useInteractions>['getFloatingProps'];
  value: string;
  withTime: boolean;
  min?: string;
  max?: string;
  language: string | undefined;
  onSelect: (value: string, close: boolean) => void;
  onClose: () => void;
}

function CalendarPopover({
  floatingRef, floatingStyles, context, floatingProps, value, withTime, min, max, language, onSelect, onClose,
}: CalendarPopoverProps) {
  const { t, i18n } = useTranslation();
  const calendar = calendarOf(language);
  const isRtl = i18n.dir(language) === 'rtl';
  const valueDay = value ? isoToDayNumber(value.slice(0, 10)) : null;
  const todayDay = isoToDayNumber(todayIsoDate()) as number;
  const time = withTime && value ? value.slice(11, 16) : '';
  const minDay = min ? isoToDayNumber(min.slice(0, 10)) : null;
  const maxDay = max ? isoToDayNumber(max.slice(0, 10)) : null;

  const [focusDay, setFocusDay] = useState(valueDay ?? todayDay);
  const [view, setView] = useState<CalendarDate>(() => calendarOfDay(valueDay ?? todayDay, calendar));
  const focusedButton = useRef<HTMLButtonElement>(null);
  const moveFocusToGrid = useRef(false);

  useEffect(() => {
    if (!moveFocusToGrid.current) return;
    moveFocusToGrid.current = false;
    focusedButton.current?.focus();
  }, [focusDay]);

  const names = monthNames(language);
  const weekdays = weekdayNames(language);
  const monthStart = calendarToDayNumber({ year: view.year, month: view.month, day: 1 }, calendar) ?? todayDay;
  const monthLength = daysInCalendarMonth(view.year, view.month, calendar);
  const firstCell = monthStart - ((weekdayOfDayNumber(monthStart) - weekStartOf(language) + 7) % 7);
  const weeks = Array.from({ length: 6 }, (_, week) => Array.from({ length: 7 }, (__, day) => firstCell + week * 7 + day));
  const outOfRange = (day: number) => (minDay !== null && day < minDay) || (maxDay !== null && day > maxDay);
  const digits = (number: number, minDigits = 1) => formatDigits(number, language, minDigits);
  const longLabel = (day: number) => {
    const date = calendarOfDay(day, calendar);
    return `${digits(date.day)} ${names[date.month - 1]} ${digits(date.year)}`;
  };

  const showMonth = (year: number, month: number) => {
    const target = { year, month, day: 1 };
    const start = calendarToDayNumber(target, calendar);
    if (start === null) return;
    setView(target);
    const length = daysInCalendarMonth(year, month, calendar);
    const offsetInMonth = Math.min(calendarOfDay(focusDay, calendar).day, length) - 1;
    setFocusDay(start + offsetInMonth);
  };
  const shiftMonth = (delta: number) => {
    const index = view.year * 12 + (view.month - 1) + delta;
    showMonth(Math.floor(index / 12), (index % 12) + 1);
  };
  const focusOn = (day: number) => {
    moveFocusToGrid.current = true;
    setFocusDay(day);
    const date = calendarOfDay(day, calendar);
    if (date.year !== view.year || date.month !== view.month) setView({ ...date, day: 1 });
  };

  const choose = (day: number) => {
    if (outOfRange(day)) return;
    const iso = dayNumberToIso(day);
    onSelect(withTime ? `${iso}T${time || '00:00'}` : iso, !withTime);
  };

  const gridKeyDown = (event: KeyboardEvent<HTMLTableElement>) => {
    const forward = isRtl ? 'ArrowLeft' : 'ArrowRight';
    const backward = isRtl ? 'ArrowRight' : 'ArrowLeft';
    const steps: Record<string, number> = { [forward]: 1, [backward]: -1, ArrowDown: 7, ArrowUp: -7 };
    if (event.key in steps) {
      event.preventDefault();
      focusOn(focusDay + steps[event.key]);
    } else if (event.key === 'Home' || event.key === 'End') {
      event.preventDefault();
      const column = (weekdayOfDayNumber(focusDay) - weekStartOf(language) + 7) % 7;
      focusOn(event.key === 'Home' ? focusDay - column : focusDay + 6 - column);
    } else if (event.key === 'PageUp' || event.key === 'PageDown') {
      event.preventDefault();
      moveFocusToGrid.current = true;
      shiftMonth((event.key === 'PageDown' ? 1 : -1) * (event.shiftKey ? 12 : 1));
    }
  };

  const yearOptions = Array.from({ length: 151 }, (_, index) => view.year - 100 + index);
  const navButton = 'flex size-8 items-center justify-center rounded-lg text-gray-600 hover:bg-gray-100 focus-visible:outline-2 focus-visible:outline-primary dark:text-gray-300 dark:hover:bg-gray-700';
  const selectClass = 'h-8 rounded-lg px-1.5 text-xs';

  return (
    <FloatingFocusManager context={context} initialFocus={focusedButton as RefObject<HTMLElement | null>} modal={false}>
      <div ref={floatingRef} style={floatingStyles} data-select-portal {...floatingProps({
        'aria-label': t(withTime ? 'datePicker.chooseDateTime' : 'datePicker.chooseDate'),
        className: 'date-picker z-50 w-72 rounded-xl border border-gray-200 bg-white p-3 text-gray-900 shadow-lg dark:border-gray-600 dark:bg-gray-800 dark:text-gray-100',
        onKeyDown: (event) => {
          if (event.key !== 'Escape') return;
          event.stopPropagation();
          onClose();
        },
      })}>
        <div className="mb-2 flex items-center justify-between gap-1">
          <div className="flex">
            <button type="button" className={navButton} aria-label={t('datePicker.previousYear')} title={t('datePicker.previousYear')}
              onClick={() => shiftMonth(-12)}>
              <HiOutlineChevronDoubleLeft aria-hidden="true" className="rtl:rotate-180" />
            </button>
            <button type="button" className={navButton} aria-label={t('datePicker.previousMonth')} title={t('datePicker.previousMonth')}
              onClick={() => shiftMonth(-1)}>
              <HiOutlineChevronLeft aria-hidden="true" className="rtl:rotate-180" />
            </button>
          </div>
          <div className="flex min-w-0 flex-1 gap-1">
            <SearchableSelect className="min-w-0 flex-1" buttonClassName={selectClass} aria-label={t('datePicker.month')}
              value={view.month} allowEmpty={false} onChange={(month) => showMonth(view.year, Number(month))}>
              {names.map((name, index) => <option key={name} value={index + 1}>{name}</option>)}
            </SearchableSelect>
            <SearchableSelect className="w-16 shrink-0" buttonClassName={selectClass} aria-label={t('datePicker.year')}
              value={view.year} allowEmpty={false} onChange={(year) => showMonth(Number(year), view.month)}>
              {yearOptions.map((year) => <option key={year} value={year}>{digits(year)}</option>)}
            </SearchableSelect>
          </div>
          <div className="flex">
            <button type="button" className={navButton} aria-label={t('datePicker.nextMonth')} title={t('datePicker.nextMonth')}
              onClick={() => shiftMonth(1)}>
              <HiOutlineChevronLeft aria-hidden="true" className="ltr:rotate-180" />
            </button>
            <button type="button" className={navButton} aria-label={t('datePicker.nextYear')} title={t('datePicker.nextYear')}
              onClick={() => shiftMonth(12)}>
              <HiOutlineChevronDoubleLeft aria-hidden="true" className="ltr:rotate-180" />
            </button>
          </div>
        </div>

        <table role="grid" className="w-full table-fixed border-collapse text-center text-sm" onKeyDown={gridKeyDown}
          aria-label={`${names[view.month - 1]} ${digits(view.year)}`}>
          <thead>
            <tr>
              {weekdays.map((weekday) => (
                <th key={weekday.long} scope="col" abbr={weekday.long} title={weekday.long}
                  className="pb-1 text-xs font-medium text-gray-500 dark:text-gray-400">{weekday.short}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {weeks.map((week) => (
              <tr key={week[0]}>
                {week.map((day) => {
                  const inMonth = day >= monthStart && day < monthStart + monthLength;
                  const selected = day === valueDay;
                  const disabledDay = outOfRange(day);
                  return (
                    <td key={day} className="p-0.5">
                      <button type="button" ref={day === focusDay ? focusedButton : undefined}
                        tabIndex={day === focusDay ? 0 : -1} data-day={dayNumberToIso(day)}
                        aria-label={longLabel(day)} aria-pressed={selected} aria-current={day === todayDay ? 'date' : undefined}
                        aria-disabled={disabledDay || undefined}
                        onClick={() => choose(day)}
                        onFocus={() => setFocusDay(day)}
                        className={classNames(
                          'mx-auto flex size-8 items-center justify-center rounded-full focus-visible:outline-2 focus-visible:outline-primary',
                          selected ? 'bg-primary font-semibold text-white'
                            : disabledDay ? 'cursor-not-allowed text-gray-300 dark:text-gray-600'
                              : 'hover:bg-gray-100 dark:hover:bg-gray-700',
                          !selected && !disabledDay && (inMonth ? '' : 'text-gray-400 dark:text-gray-500'),
                          day === todayDay && !selected && 'ring-1 ring-primary',
                        )}>
                        {digits(calendarOfDay(day, calendar).day)}
                      </button>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>

        {withTime && (
          <label className="mt-2 flex items-center justify-between gap-2 text-sm">
            <span>{t('datePicker.time')}</span>
            <input type="time" className={selectClass} value={time} disabled={!value}
              onChange={(event) => event.target.value && onSelect(`${value.slice(0, 10)}T${event.target.value}`, false)} />
          </label>
        )}

        <div className="mt-2 flex items-center justify-between gap-2 border-t border-gray-100 pt-2 text-sm dark:border-gray-700">
          <div className="flex gap-1">
            <button type="button" className="rounded-lg px-2 py-1 font-medium text-primary hover:bg-gray-100 dark:hover:bg-gray-700"
              disabled={outOfRange(todayDay)}
              onClick={() => {
                if (!withTime) return choose(todayDay);
                setFocusDay(todayDay);
                setView(calendarOfDay(todayDay, calendar));
                onSelect(dateToLocalDateTime(new Date()), false);
              }}>
              {t(withTime ? 'datePicker.now' : 'datePicker.today')}
            </button>
            <button type="button" className="rounded-lg px-2 py-1 text-gray-600 hover:bg-gray-100 dark:text-gray-300 dark:hover:bg-gray-700"
              onClick={() => onSelect('', true)}>
              {t('datePicker.clear')}
            </button>
          </div>
          {withTime && (
            <button type="button" className="rounded-lg bg-primary px-3 py-1 font-medium text-white hover:opacity-90"
              onClick={onClose}>
              {t('datePicker.done')}
            </button>
          )}
        </div>
      </div>
    </FloatingFocusManager>
  );
}

function calendarOfDay(day: number, calendar: ReturnType<typeof calendarOf>): CalendarDate {
  return isoToCalendar(dayNumberToIso(day), calendar) as CalendarDate;
}
