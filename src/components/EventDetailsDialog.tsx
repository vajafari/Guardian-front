import { useEffect, useId, useMemo, useState, type FormEvent, type KeyboardEvent, type MouseEvent, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { HiOutlineCheck } from 'react-icons/hi';
import { getEventPersonPhoto, listEventFiles, saveEventDescription } from '../api/eventDetailsService';
import { useBlobUrl } from '../hooks/useBlobUrl';
import { useDateFormat } from '../hooks/useDateFormat';
import { useProducerLabel } from '../hooks/useProducerLabel';
import { EventDetailsError, type EventDetails, type EventDetailsErrorCode, type EventFileInfo } from '../types/eventDetails';
import { plateDisplayText } from '../utils/carPlate';
import { refusalReasonText } from '../utils/eventDetails';
import { EventMediaFile } from './EventMediaFile';
import { Alert, Button, Dialog, FormItem, Input, Spinner } from './ui';

const DESCRIPTION_MAX_LENGTH = 4000;

interface EventDetailsDialogProps {
  /** The traffic or event to show; null = closed. */
  details: EventDetails | null;
  /** The user may write the description of a refused traffic or a device event; a traffic that was let in has none. */
  canEditDescription?: boolean;
  onClose: () => void;
  onDescriptionSaved?: () => void;
}

/**
 * One traffic or event of a report: its fields, the person's photo, and the photos and movies that the reader and the cameras of its door
 * took. All reports open this one dialog. The files are read when it opens.
 */
export function EventDetailsDialog({ details, canEditDescription = false, onClose, onDescriptionSaved }: EventDetailsDialogProps) {
  const { t } = useTranslation();
  const titleId = useId();
  if (!details) return null;

  return (
    <Dialog isOpen onClose={onClose} onRequestClose={onClose} width={800} aria={{ labelledby: titleId }}
      contentClassName="my-3 flex max-h-[calc(100dvh-1.5rem)] flex-col p-4 sm:px-6">
      <h4 id={titleId} className="mb-3 shrink-0 pe-9">
        {t(details.kind === 'deviceEvent' ? 'attendanceReports.details.eventTitle' : 'attendanceReports.details.attendanceTitle')}
      </h4>
      <div className="min-h-0 flex-1 overflow-y-auto pe-1">
        <EventFields details={details} canEditDescription={canEditDescription} />
        {canEditDescription && (details.kind === 'invalidAttendance' || details.kind === 'deviceEvent') && (
          <EventDescriptionForm key={details.id} kind={details.kind} id={details.id} description={details.description ?? ''} onSaved={onDescriptionSaved} />
        )}
        <EventMedia key={`${details.kind}-${details.id}`} details={details} />
      </div>
      <div className="mt-3 flex shrink-0 justify-end border-t border-gray-200 pt-3 dark:border-gray-700">
        <Button type="button" onClick={onClose}>{t('attendanceReports.details.close')}</Button>
      </div>
    </Dialog>
  );
}

/** The fields that this traffic or event has a value for. */
function EventFields({ details, canEditDescription }: { details: EventDetails; canEditDescription: boolean }) {
  const { t } = useTranslation();
  const { formatDateTime } = useDateFormat();
  const producerLabel = useProducerLabel();
  const field = (name: string) => t(`attendanceReports.fields.${name}`);

  const fields: Array<{ label: string; value: ReactNode; wide?: boolean }> = [
    { label: field('event'), value: details.eventType !== undefined && t(`deviceEvents.${details.eventType}`) },
    { label: field('person'), value: details.person },
    { label: field('position'), value: details.position },
    { label: field('personNumberOnDevice'), value: details.personNumberOnDevice },
    { label: field('nationalId'), value: details.nationalId },
    { label: field('cardNumber'), value: details.cardNumber },
    { label: field('building'), value: details.building },
    { label: field('parking'), value: details.parking },
    { label: field('door'), value: details.door },
    { label: field('device'), value: details.device },
    { label: field('deviceType'), value: details.deviceType },
    { label: field('producer'), value: details.producer && producerLabel(details.producer.number, details.producer.sdkVersion) },
    { label: field('camera'), value: details.camera },
    { label: field('car'), value: details.car },
    { label: field('plate'), value: details.plate && <bdi dir="ltr">{plateDisplayText(details.plate)}</bdi> },
    { label: field('parkPlaceGroup'), value: details.parkPlaceGroup },
    // 0 is a value of the direction (none), but not of the verification style (unknown).
    { label: field('ioType'), value: typeof details.ioType === 'number' && t(`attendanceReports.ioTypes.${details.ioType}`) },
    { label: field('verificationStyle'), value: details.verificationStyle && t(`attendanceReports.verificationStyles.${details.verificationStyle}`) },
    { label: field('source'), value: details.source && t(`attendanceReports.sources.${details.source}`) },
    { label: field('dateTime'), value: formatDateTime(details.dateTime) },
    {
      label: field('refusalReason'), wide: true,
      value: details.refusalReason !== undefined && <strong className="text-error">{refusalReasonText(t, details.refusalReason)}</strong>,
    },
    { label: field('description'), wide: true, value: !canEditDescription && details.description },
  ];

  return (
    <dl className="grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-3">
      {fields.filter(({ value }) => value).map(({ label, value, wide }) => (
        <div key={label} className={wide ? 'col-span-full min-w-0' : 'min-w-0'}>
          <dt className="text-xs text-gray-500 dark:text-gray-400">{label}</dt>
          <dd className="text-sm whitespace-pre-line [overflow-wrap:anywhere]"><bdi>{value}</bdi></dd>
        </div>
      ))}
    </dl>
  );
}

/** The users' own text on a refused traffic or a device event. Enter saves, Shift+Enter starts a new line. */
function EventDescriptionForm({ kind, id, description, onSaved }: {
  kind: 'invalidAttendance' | 'deviceEvent';
  id: string;
  description: string;
  onSaved?: () => void;
}) {
  const { t } = useTranslation();
  const [text, setText] = useState(description);
  const [isSaving, setIsSaving] = useState(false);
  const [isSaved, setIsSaved] = useState(false);
  const [error, setError] = useState<EventDetailsErrorCode | null>(null);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isSaving) return;
    setIsSaving(true);
    setIsSaved(false);
    setError(null);
    try {
      await saveEventDescription(kind, id, text.trim());
      setIsSaved(true);
      onSaved?.();
    } catch (err) {
      setError(err instanceof EventDetailsError ? err.code : 'unknown');
    } finally {
      setIsSaving(false);
    }
  };

  const saveOnEnter = (event: KeyboardEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    if (event.key !== 'Enter' || event.shiftKey || event.nativeEvent.isComposing) return;
    event.preventDefault();
    event.currentTarget.form?.requestSubmit();
  };

  return (
    <form onSubmit={handleSubmit} className="mt-4">
      <FormItem label={t('attendanceReports.fields.description')} htmlFor="eventDescription" className="mb-2">
        <Input id="eventDescription" textArea rows={2} className="min-h-16!" maxLength={DESCRIPTION_MAX_LENGTH} value={text} onKeyDown={saveOnEnter}
          onChange={(event) => {
            setText(event.target.value);
            setIsSaved(false);
          }} />
      </FormItem>
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" size="sm" icon={<HiOutlineCheck />} loading={isSaving}>
          {t(isSaving ? 'attendanceReports.details.savingDescription' : 'attendanceReports.details.saveDescription')}
        </Button>
        {isSaved && <span role="status" className="text-sm text-success">{t('attendanceReports.details.descriptionSaved')}</span>}
      </div>
      {error && <Alert type="danger" className="mt-2">{t(`attendanceReports.details.errors.${error}`)}</Alert>}
    </form>
  );
}

/** The person's photo on top, under it the photos and movies. */
function EventMedia({ details: { kind, id, personId } }: { details: EventDetails }) {
  const { t } = useTranslation();
  // A person whom the user may not see answers an error: then there is no personal photo, like for a person without one.
  const personPhoto = useBlobUrl(useMemo(() => (personId ? () => getEventPersonPhoto({ kind, id, personId }) : null), [kind, id, personId]));
  const [files, setFiles] = useState<EventFileInfo[]>([]);
  const [status, setStatus] = useState<'loading' | 'ready' | 'failed'>('loading');
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    listEventFiles(kind, id).then((result) => {
      if (!active) return;
      setFiles(result);
      setStatus('ready');
    }).catch(() => {
      if (active) setStatus('failed');
    });
    return () => { active = false; };
  }, [kind, id, attempt]);

  const retry = (event: MouseEvent<HTMLButtonElement>) => {
    // The button goes away; the window takes its focus, so that Escape still closes it.
    event.currentTarget.closest<HTMLElement>('[role=dialog]')?.focus();
    setStatus('loading');
    setAttempt((current) => current + 1);
  };
  const isLoading = status === 'loading' || personPhoto.status === 'loading';

  return (
    <div className="mt-4 flex flex-col items-center gap-4 border-t border-gray-200 pt-4 dark:border-gray-700">
      {personPhoto.url && (
        <figure className="text-center">
          <img src={personPhoto.url} alt={t('attendanceReports.details.personPhoto')} className="mx-auto max-h-[170px] max-w-[min(300px,100%)] rounded-lg object-contain" />
          <figcaption className="mt-1 text-xs text-gray-500 dark:text-gray-400">{t('attendanceReports.details.personPhoto')}</figcaption>
        </figure>
      )}
      {files.length > 0 && (
        <div className="flex w-full flex-wrap items-center justify-center gap-4">
          {files.map(({ fileName }) => <EventMediaFile key={fileName} kind={kind} id={id} fileName={fileName} />)}
        </div>
      )}
      {isLoading && <Spinner size={24} />}
      {status === 'failed' && (
        <div className="flex flex-wrap items-center gap-x-2 text-sm">
          <span>{t('attendanceReports.details.filesFailed')}</span>
          <button className="text-primary underline" type="button" onClick={retry}>{t('devices.retry')}</button>
        </div>
      )}
      {!isLoading && status === 'ready' && files.length === 0 && !personPhoto.url && (
        <Alert type="warning" showIcon className="w-full">{t('attendanceReports.details.noFiles')}</Alert>
      )}
    </div>
  );
}
