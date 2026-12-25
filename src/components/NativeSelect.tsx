import type { SelectHTMLAttributes } from 'react';
import type { TypeAttributes } from './ui/@types/common';
import { useControlHeightClass } from './ui/hooks/useControlSize';
import classNames from './ui/utils/classNames';

type NativeSelectProps = Omit<SelectHTMLAttributes<HTMLSelectElement>, 'size'> & {
  /** Overrides the size the form (or the app) gives its controls. */
  size?: TypeAttributes.ControlSize;
};

/**
 * A native `<select>` for a short fixed list (an enum) with the look and the height of the text boxes of its form, like
 * `SearchableSelect` has for lists from the database. Give it `<option>` children.
 */
export function NativeSelect({ className, size, ...props }: NativeSelectProps) {
  return <select {...props} className={classNames('input', useControlHeightClass(size), className)} />;
}
