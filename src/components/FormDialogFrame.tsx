import { useId, type FormEvent, type ReactNode } from 'react';
import { Alert, Button, Dialog, FormContainer } from './ui';

interface FormDialogFrameProps {
  isOpen: boolean;
  onClose: () => void;
  /** Width of the dialog in px; a narrower screen gets the whole width. */
  width: number;
  title: string;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
  /** Translated message of the last failed save (a text, or a message with a detail line); it stays in view above the sections. */
  error?: ReactNode;
  /** Another message that stays in view above the sections, drawn by the form itself (a warning that the user can accept). */
  notice?: ReactNode;
  /** Translated label of the save button (it says «saving…» while `isSubmitting`). */
  submitLabel: string;
  isSubmitting?: boolean;
  /** Keeps the save button from being used, e.g. until a preview has been made. */
  submitDisabled?: boolean;
  /** A dialog that belongs to the form (a picker), shown after the form inside the same dialog. */
  nested?: ReactNode;
  /**
   * `true` (default): the whole body scrolls between the pinned title and save button. `false`: the body does not scroll —
   * one part of it (a table of rows) scrolls on its own, by being `min-h-0 flex-1 overflow-auto` inside a `flex flex-col` child,
   * while the other fields, its «add» button and the save button stay in place.
   */
  bodyScrolls?: boolean;
  /** The form's `FormSection`s (or `FormSectionColumns`). */
  children: ReactNode;
}

/**
 * The frame of a form dialog made of titled sections (the finance forms): the title and the save button stay in view
 * while the sections between them scroll, so a form taller than a laptop screen can still be reached and saved.
 */
export function FormDialogFrame({ isOpen, onClose, width, title, onSubmit, error, notice, submitLabel, isSubmitting = false, submitDisabled, nested, bodyScrolls = true, children }: FormDialogFrameProps) {
  const titleId = useId();
  return (
    <Dialog isOpen={isOpen} onClose={onClose} onRequestClose={onClose} width={width}
      aria={{ labelledby: titleId }}
      contentClassName="my-3 flex max-h-[calc(100dvh-1.5rem)] flex-col p-4 sm:px-6">
      <h4 id={titleId} className="mb-2 shrink-0 pe-9">{title}</h4>

      <form onSubmit={onSubmit} className="flex min-h-0 flex-1 flex-col">
        {error && (
          <Alert type="danger" className="mb-3 shrink-0">
            {error}
          </Alert>
        )}
        {notice && <div className="mb-3 shrink-0">{notice}</div>}
        <FormContainer className={bodyScrolls ? '@container min-h-0 flex-1 space-y-4 overflow-y-auto pe-1' : '@container flex min-h-0 flex-1 flex-col gap-4'}>
          {children}
        </FormContainer>
        <div className="shrink-0 pt-3">
          <Button variant="solid" block type="submit" loading={isSubmitting} disabled={submitDisabled}>
            {submitLabel}
          </Button>
        </div>
      </form>

      {nested}
    </Dialog>
  );
}
