import { useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { HiOutlineTrash, HiOutlineUpload, HiOutlineUser } from 'react-icons/hi';
import { Button, Spinner } from './ui';

/** Image types the backend's Upload/Image accepts (png, jpg, jpeg, gif) and its size limit. */
export const PERSON_PHOTO_ACCEPT = 'image/png,image/jpeg,image/gif';
export const PERSON_PHOTO_MAX_BYTES = 2 * 1024 * 1024;

/**
 * The person's photo in the personal-info tab: the picture (or an empty placeholder) with choose / replace and remove buttons.
 * The form keeps the state and uploads the chosen file; this only shows it and reports the user's choice.
 */
export function PersonPhotoField({ src, alt, isBusy, readOnly, error, onSelect, onRemove }: {
  /** Object URL of the photo shown, or null for none. */
  src: string | null;
  alt: string;
  /** Loading the saved photo or uploading a new one. */
  isBusy: boolean;
  readOnly: boolean;
  /** Translated message of the last failure. */
  error: string | null;
  onSelect: (file: File) => void;
  onRemove: () => void;
}) {
  const { t } = useTranslation();
  const inputRef = useRef<HTMLInputElement>(null);

  return (
    <div className="flex min-w-0 flex-wrap items-center gap-4 @sm:col-span-2">
      <div className="flex size-28 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-gray-200 bg-gray-50 dark:border-gray-600 dark:bg-gray-700">
        {isBusy ? <Spinner size={24} />
          : src ? <img src={src} alt={alt} className="size-full object-cover" />
          : <HiOutlineUser className="text-5xl text-gray-300 dark:text-gray-500" aria-label={t('persons.photo.none')} role="img" />}
      </div>
      {!readOnly && (
        <div className="flex min-w-0 flex-col items-start gap-2">
          <input
            ref={inputRef}
            type="file"
            accept={PERSON_PHOTO_ACCEPT}
            hidden
            onChange={(event) => {
              const file = event.target.files?.[0];
              // Cleared so that choosing the same file again still reports it.
              event.target.value = '';
              if (file) onSelect(file);
            }}
          />
          <div className="flex flex-wrap gap-2">
            <Button type="button" size="sm" icon={<HiOutlineUpload />} disabled={isBusy}
              onClick={() => !isBusy && inputRef.current?.click()}>
              {t(src ? 'persons.photo.replace' : 'persons.photo.choose')}
            </Button>
            {src && (
              <Button type="button" size="sm" variant="plain" icon={<HiOutlineTrash />} disabled={isBusy}
                onClick={() => !isBusy && onRemove()}>
                {t('persons.photo.remove')}
              </Button>
            )}
          </div>
          <p className="text-xs text-gray-500 dark:text-gray-400">{t('persons.photo.hint')}</p>
          {error && <p role="alert" className="text-xs text-error">{error}</p>}
        </div>
      )}
    </div>
  );
}
