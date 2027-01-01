import { useId, type ReactNode } from 'react';

/** One subject of a settings page: an icon, a title, one line about it, and its fields in two columns (one in a narrow container). */
export function SettingCard({ title, description, icon, disabled, children }: {
  title: string;
  description?: string;
  icon: ReactNode;
  /** Makes every control inside read-only. */
  disabled?: boolean;
  children: ReactNode;
}) {
  const titleId = useId();
  return (
    <section aria-labelledby={titleId} className="@container min-w-0 rounded-xl border border-gray-200 p-4 dark:border-gray-700">
      <div className="mb-4 flex items-start gap-3">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-primary-subtle text-xl text-primary" aria-hidden="true">{icon}</span>
        <div className="min-w-0">
          <h2 id={titleId} className="text-base font-semibold">{title}</h2>
          {description && <p className="text-xs text-gray-500 dark:text-gray-400">{description}</p>}
        </div>
      </div>
      <fieldset disabled={disabled} aria-labelledby={titleId}
        className="grid min-w-0 gap-x-5 gap-y-4 disabled:opacity-60 @sm:grid-cols-2 [&>.form-item]:mb-0 [&>.form-item]:min-w-0">
        {children}
      </fieldset>
    </section>
  );
}
