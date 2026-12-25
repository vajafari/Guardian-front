import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, Button, Dialog, Spinner } from './ui';

export interface PickerDialogProps {
  title: string;
  /** One line under the title: how to choose (single: «a double click chooses and confirms»). */
  hint?: string;
  /** What is chosen so far, at the start of the footer («N selected» / «chosen: name»). */
  summary?: string | null;
  /** The rows are still being read: a spinner above the grid; confirm waits. */
  loading?: boolean;
  /** The rows could not be read: the message with a retry button above the grid; confirm stays off. */
  loadError?: string | null;
  onRetry?: () => void;
  confirmDisabled?: boolean;
  onClose: () => void;
  /** Without it the dialog only shows the rows (a read-only list): the footer has «close» alone. */
  onConfirm?: () => void;
  /** The grid. */
  children: ReactNode;
}

/**
 * The one frame of every dialog that chooses records on a grid (PersonPickerDialog, the unit / space picker, the park place
 * group picker, …): the same width, title and hint, the grid, and a footer with what is chosen at its start and «cancel» /
 * «confirm» at its end. The dialog is a portal, but React events still bubble to the form and dialog it was opened from:
 * Escape and submit stop here.
 */
export function PickerDialog({
  title, hint, summary, loading = false, loadError, onRetry, confirmDisabled = false, onClose, onConfirm, children,
}: PickerDialogProps) {
  const { t } = useTranslation();
  return (
    <div className="contents" onKeyDown={(event) => event.stopPropagation()} onSubmit={(event) => event.stopPropagation()}>
      <Dialog isOpen onClose={onClose} onRequestClose={onClose} width={1280} overlayClassName="overflow-y-auto"
        className="max-w-[calc(100vw-1rem)]" contentLabel={title}>
        <h4 className="mb-1 pe-10">{title}</h4>
        {hint ? <p className="mb-4 text-sm text-gray-500 dark:text-gray-400">{hint}</p> : <div className="mb-3" />}
        {loading && <div className="flex justify-center py-4" aria-busy="true"><Spinner size={24} /></div>}
        {loadError && (
          <Alert type="danger" className="mb-3">
            <div className="flex items-center justify-between gap-3" role="alert">
              {loadError}
              {onRetry && <Button type="button" size="xs" onClick={onRetry}>{t('persons.retry')}</Button>}
            </div>
          </Alert>
        )}
        {children}
        <div className="mt-4 flex flex-wrap items-center justify-end gap-2">
          {summary && (
            <p className="me-auto min-w-0 truncate text-sm text-gray-600 dark:text-gray-300" aria-live="polite">{summary}</p>
          )}
          <Button type="button" onClick={onClose}>{t(onConfirm ? 'common.cancel' : 'picker.close')}</Button>
          {onConfirm && (
            <Button type="button" variant="solid" disabled={confirmDisabled || loading || Boolean(loadError)}
              onClick={() => {
                if (!confirmDisabled && !loading && !loadError) onConfirm();
              }}>
              {t('common.confirmTitle')}
            </Button>
          )}
        </div>
      </Dialog>
    </div>
  );
}

/** «Selected only» in a picker grid's toolbar: the grid then lists only the chosen rows. */
export function PickerSelectedOnly({ checked, onChange }: { checked: boolean; onChange: (checked: boolean) => void }) {
  const { t } = useTranslation();
  return (
    <label className="grid-view-control">
      <input type="checkbox" className="grid-view-checkbox" checked={checked} onChange={(event) => onChange(event.target.checked)} />
      {t('picker.selectedOnly')}
    </label>
  );
}
