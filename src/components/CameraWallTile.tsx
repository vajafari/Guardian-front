import { useTranslation } from 'react-i18next';
import {
  HiOutlineArrowsExpand,
  HiOutlineExclamation,
  HiOutlineLocationMarker,
  HiOutlineRefresh,
  HiOutlineVideoCamera,
  HiOutlineViewGrid,
} from 'react-icons/hi';
import { Spinner } from './ui';
import type { CameraLiveErrorCode, CameraLiveView, CameraPlaybackError, MonitoringCamera } from '../types/cameraMonitoring';
import { installPlaceTitle } from '../utils/installPlace';

/** What a tile of the camera wall shows. */
export type CameraTileState =
  /** The backend is asked for the address of the live picture. */
  | { kind: 'loading' }
  /** The address is known: the video element is on the page (connecting or playing). */
  | { kind: 'live'; liveView: CameraLiveView }
  /** The camera has no RTSP address. */
  | { kind: 'no-address' }
  /** The backend refused the address. */
  | { kind: 'request-failed'; code: CameraLiveErrorCode }
  /** The browser could not play the picture. */
  | { kind: 'playback-failed'; error: CameraPlaybackError };

const REQUEST_ERROR_KEYS: Record<CameraLiveErrorCode, string> = {
  'camera-unreachable': 'cameraMonitoring.errors.cameraUnreachable',
  'live-server-error': 'cameraMonitoring.errors.liveServerError',
  'not-found': 'cameraMonitoring.errors.notFound',
  'network-error': 'cameraMonitoring.errors.networkError',
  unknown: 'cameraMonitoring.errors.unknown',
};

const PLAYBACK_ERROR_KEYS: Record<CameraPlaybackError['code'], string> = {
  'stream-unavailable': 'cameraMonitoring.errors.streamUnavailable',
  'server-unreachable': 'cameraMonitoring.errors.serverUnreachable',
  forbidden: 'cameraMonitoring.errors.forbidden',
  playback: 'cameraMonitoring.errors.playback',
  receive: 'cameraMonitoring.errors.receive',
};

const CAMERA_TASK_PLATE_RECOGNITION = 2;

interface CameraWallTileProps {
  camera: MonitoringCamera;
  videoElementId: string;
  state: CameraTileState;
  /** A new address is being asked for; the tile keeps what it shows until the answer comes. */
  isRefreshing: boolean;
  /** The picture is playing. */
  isPlaying: boolean;
  isFocused: boolean;
  onReload: () => void;
  onToggleFocus: () => void;
  /** The picture started to play, or stopped because its source went away. */
  onPlayingChange: (isPlaying: boolean) => void;
}

const CONTROL_CLASS = 'flex size-9 items-center justify-center rounded-full bg-black/55 text-lg text-white backdrop-blur-sm transition '
  + 'hover:bg-black/80 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white disabled:cursor-not-allowed disabled:opacity-50';

/**
 * One camera of the wall: a dark 16:9 surface with the live picture, the camera's name and place over it, and what is going on
 * (connecting, live, or why there is no picture).
 */
export function CameraWallTile({
  camera, videoElementId, state, isRefreshing, isPlaying, isFocused, onReload, onToggleFocus, onPlayingChange,
}: CameraWallTileProps) {
  const { t } = useTranslation();
  const isConnecting = state.kind === 'loading' || isRefreshing || (state.kind === 'live' && !isPlaying);

  // Why there is no picture: a short title, and one line that says what to check.
  const errorKey = state.kind === 'no-address'
    ? 'cameraMonitoring.errors.noAddress'
    : state.kind === 'request-failed'
      ? REQUEST_ERROR_KEYS[state.code]
      : state.kind === 'playback-failed'
        ? PLAYBACK_ERROR_KEYS[state.error.code]
        : null;
  const httpStatus = state.kind === 'playback-failed' ? state.error.httpStatus : undefined;
  const errorTitle = errorKey ? t(`${errorKey}.title`) : '';
  const errorHint = errorKey ? `${t(`${errorKey}.hint`)}${httpStatus ? ` (HTTP ${httpStatus})` : ''}` : '';

  const status = isConnecting ? 'connecting' : state.kind === 'live' ? 'live' : state.kind === 'no-address' ? 'no-address' : 'error';

  return (
    <article
      data-testid="camera-tile"
      data-camera-id={camera.id}
      data-status={status}
      aria-label={camera.title}
      className={`group relative overflow-hidden rounded-2xl bg-gray-950 shadow-sm ring-1 ring-gray-900/10 dark:ring-white/10 ${isFocused ? 'col-span-full' : ''}`}
      style={isFocused ? { order: -1 } : undefined}
    >
      {/* A container, so a small tile (many columns) shows less text and never cuts its button. */}
      <div className={`@container relative ${isFocused ? 'aspect-video max-h-[78vh] w-full' : 'aspect-video'}`}>
        {state.kind === 'live' && (
          <video
            id={videoElementId}
            data-camera-video
            className="absolute inset-0 size-full bg-black object-contain"
            muted
            playsInline
            // Started by play(), not by the autoplay attribute: the browser pauses an autoplaying muted video that is scrolled out of view,
            // and a wall of cameras must go on while the user looks at another part of it.
            onCanPlay={(event) => { void event.currentTarget.play().catch(() => undefined); }}
            onPlaying={() => onPlayingChange(true)}
            // Not on `waiting`: the browser fires it for a pause too short to see, and the tile would flicker. A picture that really stops ends
            // in an error of the player, which empties the element.
            onPause={() => onPlayingChange(false)}
            onEmptied={() => onPlayingChange(false)}
            onDoubleClick={onToggleFocus}
          />
        )}

        {status === 'connecting' && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-gray-950/70 px-4 pt-10 text-center text-white @md:gap-3" role="status">
            <Spinner size={28} />
            <p className="hidden text-xs text-white/85 @3xs:block @md:text-sm">{t('cameraMonitoring.tile.connecting')}</p>
          </div>
        )}

        {errorKey && !isRefreshing && (
          <div className="absolute inset-0 flex flex-col items-center justify-end gap-1.5 px-3 pb-2.5 pt-12 text-center text-white @3xs:justify-center @md:gap-2.5 @md:px-6"
            role="alert" title={`${errorTitle}. ${errorHint}`}>
            <span className={`hidden size-12 shrink-0 items-center justify-center rounded-full text-2xl @md:flex ${state.kind === 'no-address' ? 'bg-white/10 text-white/70' : 'bg-red-500/15 text-red-400'}`}
              aria-hidden="true">
              {state.kind === 'no-address' ? <HiOutlineVideoCamera /> : <HiOutlineExclamation />}
            </span>
            <p className="line-clamp-1 text-xs font-semibold text-white @3xs:line-clamp-2 @md:text-base" data-testid="camera-tile-error">{errorTitle}</p>
            <p className="hidden max-w-md text-[11px] leading-4 text-white/70 @3xs:line-clamp-2 @md:text-sm @md:leading-6" data-testid="camera-tile-error-hint">{errorHint}</p>
            {state.kind !== 'no-address' && (
              <button type="button" onClick={onReload} aria-label={t('cameraMonitoring.tile.reloadOf', { title: camera.title })}
                className="mt-0.5 inline-flex h-7 shrink-0 items-center gap-1.5 rounded-lg bg-white/15 px-2.5 text-xs font-semibold text-white transition hover:bg-white/25 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white @md:h-9 @md:rounded-xl @md:px-3 @md:text-sm">
                <HiOutlineRefresh className="text-base @md:text-lg" aria-hidden="true" />
                <span data-testid="camera-tile-reload-text">{t('cameraMonitoring.tile.reload')}</span>
              </button>
            )}
          </div>
        )}

        <div className="pointer-events-none absolute inset-x-0 top-0 flex items-start justify-between gap-3 bg-gradient-to-b from-black/75 via-black/35 to-transparent p-3 pb-8 text-white">
          <div className="min-w-0">
            <h3 className="truncate text-sm font-semibold text-white"><bdi data-testid="camera-tile-title">{camera.title}</bdi></h3>
            <p className="mt-0.5 flex items-center gap-1 text-xs text-white/75">
              <HiOutlineLocationMarker className="shrink-0" aria-hidden="true" />
              <span className="truncate"><bdi>{installPlaceTitle(camera)}</bdi></span>
              {camera.cameraTask === CAMERA_TASK_PLATE_RECOGNITION && (
                <span className="ms-1 shrink-0 rounded-md bg-white/15 px-1.5 py-0.5 text-[10px] font-semibold">{t('cameraMonitoring.tile.plate')}</span>
              )}
            </p>
          </div>
          {status === 'live' ? (
            <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-red-600 px-2 py-0.5 text-[11px] font-bold tracking-wide text-white" data-testid="camera-tile-live">
              <span className="size-1.5 animate-pulse rounded-full bg-white" aria-hidden="true" />
              {t('cameraMonitoring.tile.live')}
            </span>
          ) : status === 'connecting' ? (
            <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-white/15 px-2 py-0.5 text-[11px] font-semibold text-white">
              <span className="size-1.5 animate-pulse rounded-full bg-warning" aria-hidden="true" />
              {t('cameraMonitoring.tile.connectingShort')}
            </span>
          ) : (
            <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-white/15 px-2 py-0.5 text-[11px] font-semibold text-white">
              <span className={`size-1.5 rounded-full ${status === 'error' ? 'bg-error' : 'bg-gray-400'}`} aria-hidden="true" />
              {t(status === 'error' ? 'cameraMonitoring.tile.offline' : 'cameraMonitoring.tile.noPicture')}
            </span>
          )}
        </div>

        <div className="absolute bottom-2 end-2 flex gap-1.5 opacity-100 transition-opacity md:opacity-0 md:group-focus-within:opacity-100 md:group-hover:opacity-100">
          {/* A tile without a picture has its own reload button in the middle. */}
          {state.kind === 'live' && (
            <button type="button" className={CONTROL_CLASS} onClick={onReload} disabled={isRefreshing}
              title={t('cameraMonitoring.tile.reload')} aria-label={t('cameraMonitoring.tile.reloadOf', { title: camera.title })}>
              <HiOutlineRefresh aria-hidden="true" />
            </button>
          )}
          <button type="button" className={CONTROL_CLASS} onClick={onToggleFocus} aria-pressed={isFocused}
            title={t(isFocused ? 'cameraMonitoring.tile.unfocus' : 'cameraMonitoring.tile.focus')}
            aria-label={t(isFocused ? 'cameraMonitoring.tile.unfocusOf' : 'cameraMonitoring.tile.focusOf', { title: camera.title })}>
            {isFocused ? <HiOutlineViewGrid aria-hidden="true" /> : <HiOutlineArrowsExpand aria-hidden="true" />}
          </button>
        </div>
      </div>
    </article>
  );
}
