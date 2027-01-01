import type { ReactNode } from 'react';

/**
 * A titled group of form fields: a bordered fieldset whose fields sit in two columns, one in a narrow container.
 * A field that should span the row takes `@sm:col-span-2`. `disabled` makes every control inside read-only.
 */
export function FormSection({ title, disabled, children }: { title: string; disabled?: boolean; children: ReactNode }) {
  return (
    <div className="@container min-w-0">
      <fieldset disabled={disabled} className="min-w-0 rounded-xl border border-gray-200 px-4 pb-4 disabled:opacity-60 dark:border-gray-700">
        <legend className="px-2 text-sm font-semibold text-gray-900 dark:text-gray-100">{title}</legend>
        <div className="grid min-w-0 gap-x-5 gap-y-4 pt-3 @sm:grid-cols-2 [&>.form-item]:mb-0 [&>.form-item]:min-w-0">
          {children}
        </div>
      </fieldset>
    </div>
  );
}

/**
 * Sections side by side in a wide form dialog (one column in a narrow one). Each child is a `FormSectionColumn`.
 * It sizes itself by the container of `FormDialogFrame`, so use it inside that frame.
 */
export function FormSectionColumns({ children }: { children: ReactNode }) {
  return <div className="grid gap-4 @3xl:grid-cols-2">{children}</div>;
}

/** One column of `FormSectionColumns`: its sections one under the other. */
export function FormSectionColumn({ children }: { children: ReactNode }) {
  return <div className="grid min-w-0 content-start gap-4">{children}</div>;
}

/**
 * A yes/no setting as a bordered checkbox tile as high as a field, to sit in a `FormSection` beside other fields
 * (aligned with the bottom of its row, where the neighbour's label is above it). `className` is for the grid cell, e.g. `@sm:col-span-2`.
 */
export function CheckTile({ checked, onChange, className, children }: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div className={`flex items-end ${className ?? ''}`}>
      <label className="flex min-h-10 w-full cursor-pointer select-none items-center gap-2 rounded-lg border border-gray-200 px-3 py-1 text-sm text-gray-700 dark:border-gray-700 dark:text-gray-200">
        <input type="checkbox" checked={checked} onChange={(event) => onChange(event.target.checked)} className="accent-primary" />
        {children}
      </label>
    </div>
  );
}
