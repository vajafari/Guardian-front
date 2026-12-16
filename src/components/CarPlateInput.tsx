import { useEffect, useRef, type KeyboardEvent, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';
import type { CarPlateType } from '../types/car';
import {
  DISABLED_PLATE_LETTER,
  FREE_ZONES,
  cleanPlateDigits,
  composePlate,
  hasProvinceBox,
  isPlateComplete,
  plateDisplayText,
  plateLayout,
  platePartError,
  type PlateSegment,
} from '../utils/carPlate';
import { Input } from './ui';
import { SearchableSelect } from './SearchableSelect';

interface CarPlateInputProps {
  /** Id of the first part (the label's `htmlFor`); the other parts get `${id}-${index}`. */
  id: string;
  plateType: CarPlateType;
  parts: string[];
  onChange: (parts: string[]) => void;
}

const partClass = 'h-11 rounded-md border border-gray-300 bg-transparent text-center text-lg font-semibold tracking-widest '
  + 'outline-none focus:border-primary focus:ring-1 focus:ring-primary dark:border-gray-600';

function partValidation(t: TFunction, segment: PlateSegment, value: string) {
  const error = platePartError(segment, value);
  return error ? t(`cars.plate.errors.${error}`, {
    part: t(`cars.plate.parts.${segment.part}`),
    length: segment.kind === 'digits' ? segment.length : 0,
  }) : '';
}

/**
 * A plate typed in parts, drawn like the plate itself (left to right in every language): national-like plates as
 * «12 ب 345 | ایران 67», a motorcycle plate in two rows, free zone / historic / protocol plates with their printed word.
 * Digit parts take Persian or Latin digits, move to the next part when full and back on Backspace in an empty part.
 * Each part reports its own problem through native validity, so the form's submit stops on it with a clear message.
 */
export function CarPlateInput({ id, plateType, parts, onChange }: CarPlateInputProps) {
  const { t } = useTranslation();
  const layout = plateLayout(plateType);
  const fields = useRef<(HTMLInputElement | HTMLButtonElement | null)[]>([]);
  const fieldId = (index: number) => (index === 0 ? id : `${id}-${index}`);

  useEffect(() => {
    layout.forEach((segment, index) => {
      const field = fields.current[index];
      if (field instanceof HTMLInputElement) field.setCustomValidity(partValidation(t, segment, parts[index] ?? ''));
    });
  }, [layout, parts, t]);

  const focusPart = (index: number) => {
    const field = fields.current[index];
    field?.focus();
    if (field instanceof HTMLInputElement) field.select();
  };
  // The next part that can be typed in (a fixed letter is skipped).
  const nextIndex = (index: number, step: 1 | -1) => {
    let next = index + step;
    while (layout[next]?.kind === 'fixed') next += step;
    return layout[next] ? next : null;
  };

  const setPart = (index: number, value: string) => {
    onChange(layout.map((_, partIndex) => (partIndex === index ? value : parts[partIndex] ?? '')));
  };

  const renderPart = (segment: PlateSegment, index: number): ReactNode => {
    const label = t(`cars.plate.parts.${segment.part}`);
    const ref = (element: HTMLInputElement | HTMLButtonElement | null) => { fields.current[index] = element; };
    const value = parts[index] ?? '';
    switch (segment.kind) {
      case 'digits': {
        const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
          const previous = nextIndex(index, -1);
          if (event.key === 'Backspace' && !value && previous !== null) {
            event.preventDefault();
            focusPart(previous);
          }
        };
        return (
          <input key={index} ref={ref} id={fieldId(index)} aria-label={label} title={label}
            className={partClass} style={{ width: `${segment.length * 1.4 + 2}ch` }}
            dir="ltr" inputMode="numeric" autoComplete="off" required maxLength={segment.length}
            placeholder={'0'.repeat(segment.length)} value={value} onKeyDown={onKeyDown}
            onChange={(event) => {
              const digits = cleanPlateDigits(event.target.value, segment.length);
              setPart(index, digits);
              const next = nextIndex(index, 1);
              if (digits.length === segment.length && digits !== value && next !== null) focusPart(next);
            }} />
        );
      }
      case 'choice':
        return (
          <SearchableSelect key={index} ref={ref} id={fieldId(index)} aria-label={label} title={label} required allowEmpty
            className={segment.part === 'zone' ? 'w-32' : 'w-[5.5rem]'}
            buttonClassName={`${partClass} px-2 tracking-normal`}
            value={value} validationMessage={partValidation(t, segment, value)}
            onChange={(nextValue) => {
              setPart(index, nextValue);
              const next = nextIndex(index, 1);
              if (nextValue && next !== null) focusPart(next);
            }}>
            <option value="">—</option>
            {segment.options.map((option) => (
              <option key={option} value={option}>
                {segment.part === 'zone'
                  ? t(`cars.plate.zones.${FREE_ZONES.indexOf(option as (typeof FREE_ZONES)[number])}`)
                  : option === DISABLED_PLATE_LETTER ? `${option} ♿ ${t('cars.plate.disabledLetter')}` : option}
              </option>
            ))}
          </SearchableSelect>
        );
      case 'fixed':
        return (
          <span key={index} title={label} className="flex h-11 items-center px-1 text-lg font-semibold">{segment.text}</span>
        );
      case 'text':
        return (
          <Input key={index} ref={ref as (element: HTMLInputElement | null) => void} id={fieldId(index)} required
            maxLength={segment.maxLength} value={value} onChange={(event) => setPart(index, event.target.value)} />
        );
    }
  };

  const composed = composePlate(plateType, parts);
  const complete = isPlateComplete(plateType, parts);

  let plate: ReactNode;
  if (layout[0].kind === 'text') {
    plate = renderPart(layout[0], 0);
  } else if (hasProvinceBox(plateType)) {
    const last = layout.length - 1;
    plate = (
      <div dir="ltr" className="inline-flex max-w-full flex-wrap items-stretch gap-2 rounded-xl border-2 border-gray-400 p-2 dark:border-gray-500">
        <div className="flex items-center gap-2">{layout.slice(0, last).map((segment, index) => renderPart(segment, index))}</div>
        <div className="flex items-center gap-2 border-s-2 border-gray-400 ps-2 dark:border-gray-500">
          {plateType === 0 || plateType === 3 ? <span className="text-xs text-gray-500 dark:text-gray-400">{t('cars.plate.iran')}</span> : null}
          {renderPart(layout[last], last)}
        </div>
      </div>
    );
  } else if (plateType === 2) {
    plate = (
      <div dir="ltr" className="inline-flex flex-col items-center gap-2 rounded-xl border-2 border-gray-400 p-2 dark:border-gray-500">
        {layout.map((segment, index) => renderPart(segment, index))}
      </div>
    );
  } else {
    // Free zone, historic, protocol: the word printed on the plate, then its parts.
    const word = plateType === 5 ? t('cars.plate.historic') : plateType === 7 ? t('cars.plate.protocol') : null;
    plate = (
      <div dir="ltr" className="inline-flex max-w-full flex-wrap items-center gap-2 rounded-xl border-2 border-gray-400 p-2 dark:border-gray-500">
        {word && <span className="px-1 text-sm font-semibold text-gray-600 dark:text-gray-300">{word}</span>}
        {layout.map((segment, index) => renderPart(segment, index))}
      </div>
    );
  }

  return (
    <div className="min-w-0">
      {plate}
      <p className="mt-1.5 text-xs text-gray-500 dark:text-gray-400">
        {layout[0].kind === 'text'
          ? t('cars.plate.freeFormatHint')
          : complete
            ? <>{t('cars.plate.savedAs')} <bdi dir="ltr" className="font-semibold">{plateDisplayText(composed)}</bdi></>
            : t(`cars.plate.hints.${plateType}`)}
      </p>
    </div>
  );
}
