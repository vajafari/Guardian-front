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
