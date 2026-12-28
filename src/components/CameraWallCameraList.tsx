import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { HiOutlineLocationMarker, HiOutlineSearch } from 'react-icons/hi';
import { Input } from './ui';
import { formatDigits } from '../utils/dateTime';
import { installPlaceTitle } from '../utils/installPlace';
import { matchesSearchTokens, toSearchTokens } from '../utils/searchText';
import type { MonitoringCamera } from '../types/cameraMonitoring';

/** What the list tells about a camera: on the wall with a picture, connecting, without a picture, or not on the wall. */
export type CameraListStatus = 'live' | 'connecting' | 'error' | 'no-address' | 'off-wall';

/** From this many cameras on, the list gets a search box. */
const SEARCH_MIN_CAMERAS = 6;

const STATUS_DOT: Record<CameraListStatus, string> = {
  live: 'bg-success',
  connecting: 'bg-warning animate-pulse',
  error: 'bg-error',
  'no-address': 'bg-gray-400',
  'off-wall': 'border border-gray-300 dark:border-gray-600',
};

interface CameraWallCameraListProps {
  cameras: MonitoringCamera[];
  /** The cameras the user picked; empty means every camera is on the wall. */
  selectedIds: ReadonlySet<string>;
  statusOf: (cameraId: string) => CameraListStatus;
  onToggle: (cameraId: string) => void;
  onShowAll: () => void;
}

/** The cameras the user may watch, to pick which ones are on the wall. */
export function CameraWallCameraList({ cameras, selectedIds, statusOf, onToggle, onShowAll }: CameraWallCameraListProps) {
  const { t, i18n } = useTranslation();
  const [query, setQuery] = useState('');
  const isAll = selectedIds.size === 0;

  const visible = useMemo(() => {
    const tokens = toSearchTokens(query);
    return tokens.length ? cameras.filter((camera) => matchesSearchTokens(`${camera.title} ${installPlaceTitle(camera)}`, tokens)) : cameras;
  }, [cameras, query]);

  return (
    <div className="flex min-h-0 flex-col gap-3" data-testid="camera-list">
      {cameras.length >= SEARCH_MIN_CAMERAS && (
        <Input size="sm" type="search" value={query} placeholder={t('cameraMonitoring.list.search')} aria-label={t('cameraMonitoring.list.search')}
          prefix={<HiOutlineSearch className="text-lg" aria-hidden="true" />} onChange={(event) => setQuery(event.target.value)} />
      )}

      <button type="button" onClick={onShowAll} aria-pressed={isAll} data-testid="camera-list-all"
        className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-start text-sm font-semibold transition ${
          isAll
            ? 'border-primary bg-primary-subtle text-primary'
            : 'border-gray-200 text-gray-700 hover:bg-gray-50 dark:border-gray-700 dark:text-gray-200 dark:hover:bg-gray-700/60'
        }`}>
        <span>{t('cameraMonitoring.list.all')}</span>
        <span className="rounded-full bg-gray-100 px-2 py-0.5 text-xs font-semibold text-gray-600 tabular-nums dark:bg-gray-700 dark:text-gray-200">
          {formatDigits(cameras.length, i18n.resolvedLanguage)}
        </span>
      </button>

      {visible.length === 0 ? (
        <p className="px-1 py-4 text-center text-sm text-gray-500 dark:text-gray-400">{t('cameraMonitoring.list.noMatch')}</p>
      ) : (
        <ul className="-mx-1 min-h-0 space-y-1 overflow-y-auto px-1 lg:max-h-[60vh]">
          {visible.map((camera) => {
            const isSelected = selectedIds.has(camera.id);
            const status = statusOf(camera.id);
            return (
              <li key={camera.id}>
                <button type="button" role="checkbox" aria-checked={isSelected} onClick={() => onToggle(camera.id)}
                  data-testid="camera-list-item" data-camera-id={camera.id} data-status={status}
                  className={`flex w-full items-center gap-3 rounded-xl px-2.5 py-2 text-start transition ${
                    isSelected ? 'bg-primary-subtle' : 'hover:bg-gray-100 dark:hover:bg-gray-700/60'
                  }`}>
                  <span className={`flex size-4.5 shrink-0 items-center justify-center rounded-md border text-[11px] font-bold ${
                    isSelected ? 'border-primary bg-primary text-white' : 'border-gray-300 dark:border-gray-600'
                  }`} aria-hidden="true">
                    {isSelected ? '✓' : ''}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold text-gray-800 dark:text-gray-100"><bdi>{camera.title}</bdi></span>
                    <span className="mt-0.5 flex items-center gap-1 text-xs text-gray-500 dark:text-gray-400">
                      <HiOutlineLocationMarker className="shrink-0" aria-hidden="true" />
                      <span className="truncate"><bdi>{installPlaceTitle(camera)}</bdi></span>
                    </span>
                  </span>
                  <span className={`size-2.5 shrink-0 rounded-full ${STATUS_DOT[status]}`} title={t(`cameraMonitoring.status.${status}`)}
                    aria-label={t(`cameraMonitoring.status.${status}`)} role="img" />
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
