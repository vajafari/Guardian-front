import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { HiOutlinePhotograph, HiOutlineVideoCamera, HiPlay } from 'react-icons/hi';
import { getEventFile } from '../api/eventDetailsService';
import { useBlobUrl } from '../hooks/useBlobUrl';
import type { EventSourceKind } from '../types/eventDetails';
import { Spinner } from './ui';

const BOX_CLASS = 'flex h-[170px] w-[300px] max-w-full flex-col items-center justify-center gap-1 rounded-lg';
const PLACEHOLDER_CLASS = `${BOX_CLASS} bg-gray-100 text-sm text-gray-500 dark:bg-gray-700 dark:text-gray-300`;

/** One photo or movie of a traffic or an event. A photo is shown at once and opens in a new tab; a movie is read only when it is played. */
export function EventMediaFile({ kind, id, fileName }: { kind: EventSourceKind; id: string; fileName: string }) {
  return fileName.toLowerCase().endsWith('.mp4')
    ? <EventMovie kind={kind} id={id} fileName={fileName} />
    : <EventPhoto kind={kind} id={id} fileName={fileName} />;
}

function EventPhoto({ kind, id, fileName }: { kind: EventSourceKind; id: string; fileName: string }) {
  const { t } = useTranslation();
  const { status, url } = useBlobUrl(useMemo(() => () => getEventFile(kind, id, fileName), [kind, id, fileName]));
  const [isBroken, setIsBroken] = useState(false);

  if (status === 'loading') return <div className={PLACEHOLDER_CLASS}><Spinner size={24} /></div>;
  if (!url || isBroken) {
    return (
      <div className={PLACEHOLDER_CLASS}>
        <HiOutlinePhotograph className="text-4xl" aria-hidden />
        {t('attendanceReports.details.fileFailed')}
      </div>
    );
  }
  return (
    // `opener`: a tab without one may not read the page's own object URL.
    <a href={url} target="_blank" rel="opener" title={t('attendanceReports.details.openPhoto')}
      className="rounded-lg focus-visible:outline-2 focus-visible:outline-primary">
      <img src={url} alt={t('attendanceReports.details.photo')} className="max-h-[170px] max-w-[min(300px,100%)] rounded-lg object-contain"
        onError={() => setIsBroken(true)} />
    </a>
  );
}

/** The player takes the place of the button that had the focus; without the focus Escape would no longer close the window. */
const focusPlayer = (player: HTMLVideoElement | null) => player?.focus();

function EventMovie({ kind, id, fileName }: { kind: EventSourceKind; id: string; fileName: string }) {
  const { t } = useTranslation();
  // 0 until the user asks for the movie; another click after a failure asks again.
  const [attempt, setAttempt] = useState(0);
  const { status, url } = useBlobUrl(useMemo(() => (attempt > 0 ? () => getEventFile(kind, id, fileName) : null), [attempt, kind, id, fileName]));
  const [isBroken, setIsBroken] = useState(false);

  if (url && !isBroken) {
    return (
      <video ref={focusPlayer} src={url} controls autoPlay aria-label={t('attendanceReports.details.movie')} onError={() => setIsBroken(true)}
        className="h-[170px] w-[300px] max-w-full rounded-lg bg-black" />
    );
  }
  const isLoading = status === 'loading';
  const isFailed = status === 'failed' || isBroken;
  return (
    <button type="button" aria-label={t('attendanceReports.details.playMovie')} title={t('attendanceReports.details.playMovie')} aria-busy={isLoading}
      className={`${BOX_CLASS} cursor-pointer bg-gray-900 text-sm text-white hover:bg-gray-800 focus-visible:outline-2 focus-visible:outline-primary aria-busy:cursor-wait`}
      onClick={() => {
        if (isLoading) return;
        setIsBroken(false);
        setAttempt((current) => current + 1);
      }}>
      {isLoading ? <Spinner size={24} /> : <HiPlay className="text-5xl" aria-hidden />}
      <span className="flex items-center gap-1">
        <HiOutlineVideoCamera aria-hidden />
        {t(isFailed ? 'attendanceReports.details.fileFailed' : 'attendanceReports.details.movie')}
      </span>
    </button>
  );
}
