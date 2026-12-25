import { useEffect, useLayoutEffect, useRef, useState, type ChangeEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { Input, type InputProps } from './ui';
import { caretAfterSignificant, formatMoney, moneyInputText, parseMoneyText, significantCount } from '../utils/money';

export interface MoneyInputProps
  extends Omit<InputProps, 'value' | 'onChange' | 'type' | 'min' | 'max' | 'step' | 'inputMode' | 'textArea' | 'asElement' | 'ref' | 'prefix'> {
  /** The amount kept in state: ASCII digits ("1500000"), '' when empty. A number is accepted too. */
  value: string | number;
  /** Gets the plain value (ASCII digits, "." for a fraction, no group marks), '' when emptied. */
  onValueChange: (value: string) => void;
  /** Smallest / largest amount the field accepts (a typed value outside them makes the field invalid, like a number input). */
  min?: number;
  max?: number;
  /** Digits allowed after the decimal mark. Default 0: a whole amount. */
  maxFractionDigits?: number;
}

/**
 * A text box for an amount of money: what is typed or pasted is shown with its digits grouped by thousands ("1,234,567"),
 * while the value kept in state stays plain. The caret keeps its place among the digits, Persian / Arabic digits and pasted
 * group marks are understood, and Backspace / Delete next to a group mark removes the digit beside it. `required`, `min`
 * and `max` make the field invalid the way a number input would, so a form's own validation still works.
 * Use it for money only — other numbers (counts, areas, percentages) stay a plain number input.
 */
export function MoneyInput({ value, onValueChange, min, max, maxFractionDigits = 0, invalid, ...rest }: MoneyInputProps) {
  const { t } = useTranslation();
  const inputRef = useRef<HTMLInputElement>(null);
  const nextCaret = useRef<number | null>(null);
  const [, redraw] = useState(0);

  const kept = parseMoneyText(String(value ?? ''), maxFractionDigits);
  const amount = kept === '' ? null : Number(kept);
  const errorMessage = amount === null ? ''
    : min !== undefined && amount < min ? t('money.min', { min: formatMoney(min) })
      : max !== undefined && amount > max ? t('money.max', { max: formatMoney(max) })
        : '';

  useEffect(() => {
    inputRef.current?.setCustomValidity(errorMessage);
  }, [errorMessage]);

  // The text is rewritten after every change (grouped again), which moves the caret to the end: put it back among the digits.
  useLayoutEffect(() => {
    if (nextCaret.current === null) return;
    inputRef.current?.setSelectionRange(nextCaret.current, nextCaret.current);
    nextCaret.current = null;
  });

  const handleChange = (event: ChangeEvent<HTMLInputElement>) => {
    const typed = event.target.value;
    let digitsBefore = significantCount(typed, event.target.selectionStart ?? typed.length, maxFractionDigits);
    let next = parseMoneyText(typed, maxFractionDigits);
    const { inputType } = event.nativeEvent as InputEvent;
    if (next === kept && (inputType === 'deleteContentBackward' || inputType === 'deleteContentForward')) {
      // Only a group mark was deleted: the digits are the same, so the key would do nothing. Delete the digit beside it.
      const index = inputType === 'deleteContentBackward' ? digitsBefore - 1 : digitsBefore;
      if (index >= 0 && index < next.length) {
        next = parseMoneyText(next.slice(0, index) + next.slice(index + 1), maxFractionDigits);
        if (inputType === 'deleteContentBackward') digitsBefore -= 1;
      }
    }
    nextCaret.current = caretAfterSignificant(moneyInputText(next, maxFractionDigits), digitsBefore);
    onValueChange(next);
    // Also when the value did not change (a letter was typed): the typed character has to be taken out of the box again.
    redraw((count) => count + 1);
  };

  return (
    <Input
      autoComplete="off"
      spellCheck={false}
      title={errorMessage || undefined}
      {...rest}
      ref={inputRef}
      type="text"
      inputMode={maxFractionDigits > 0 ? 'decimal' : 'numeric'}
      invalid={invalid || Boolean(errorMessage)}
      value={moneyInputText(value, maxFractionDigits)}
      onChange={handleChange}
    />
  );
}
