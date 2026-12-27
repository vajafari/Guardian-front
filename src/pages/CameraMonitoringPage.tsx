import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { HiOutlineRefresh, HiOutlineVideoCamera, HiOutlineViewList } from 'react-icons/hi';
import { MdFullscreen, MdFullscreenExit } from 'react-icons/md';
import {
  DEFAULT_CAMERA_WALL_SETTINGS,
  getCameraLiveView,
  getCameraWallSettings,
  getMonitoringCameras,
  pingLiveServer,
  saveCameraWallSettings,
} from '../api/cameraMonitoringService';
import { CameraWallCameraList, type CameraListStatus } from '../components/CameraWallCameraList';
import { CameraWallTile, type CameraTileState } from '../components/CameraWallTile';
import { Alert, Button, Card, Spinner } from '../components/ui';
import {
  CameraLiveError,
  type CameraLiveView,
  type CameraPlaybackError,
  type CameraWallColumns,
  type CameraWallSettings,
  type MonitoringCamera,
} from '../types/cameraMonitoring';
import { dateToLocalIsoDate, formatDigits, formatIsoDate, isolateLtr } from '../utils/dateTime';
import { HlsLivePlayer } from '../utils/hlsLivePlayer';

const VIDEO_ELEMENT_PREFIX = 'camera-video-';
const LIVE_SERVER_CHECK_INTERVAL_MS = 60_000;
const SETTINGS_SAVE_DELAY_MS = 500;
const HTTP_NOT_FOUND = 404;

const COLUMN_OPTIONS: readonly CameraWallColumns[] = ['auto', 1, 2, 3, 4];

const GRID_CLASSES: Record<1 | 2 | 3 | 4, string> = {
  1: 'grid-cols-1',
  2: 'grid-cols-1 md:grid-cols-2',
  3: 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3',
  4: 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-4',
};

function autoColumns(count: number): 1 | 2 | 3 | 4 {
  if (count <= 1) return 1;
  if (count <= 4) return 2;
  if (count <= 9) return 3;
  return 4;
}

function withId(ids: ReadonlySet<string>, id: string): ReadonlySet<string> {
  return ids.has(id) ? ids : new Set(ids).add(id);
}

function withoutId(ids: ReadonlySet<string>, id: string): ReadonlySet<string> {
  if (!ids.has(id)) return ids;
  const next = new Set(ids);
  next.delete(id);
  return next;
}

/** The time and day of the browser, for a wall that stays open. Its own component, so a tick does not render the wall again. */
function WallClock() {
  const { i18n } = useTranslation();
  const language = i18n.resolvedLanguage;
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  const time = [now.getHours(), now.getMinutes(), now.getSeconds()].map((part) => formatDigits(part, language, 2)).join(':');
  return (
    <div className="flex flex-col items-end leading-tight" data-testid="wall-clock">
      <span className="text-lg font-bold tabular-nums">{isolateLtr(time)}</span>
      <span className="text-xs text-gray-500 dark:text-gray-400">{formatIsoDate(dateToLocalIsoDate(now), language)}</span>
    </div>
  );
}

/**
 * «مانیتورینگ دوربین»: the live picture of the cameras the signed-in user may watch, as a wall of tiles.
 * The user picks which cameras are on the wall and how many are in a row; that view is kept in their profile.
 * The picture comes from the live server (MediaMTX) as HLS; the backend only gives the address of each camera.
 */
export function CameraMonitoringPage() {
  const { t, i18n } = useTranslation();
  const language = i18n.resolvedLanguage;

  const [cameras, setCameras] = useState<MonitoringCamera[] | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [settings, setSettings] = useState<CameraWallSettings | null>(null);
  const [tiles, setTiles] = useState<Record<string, CameraTileState>>({});
  const [refreshingIds, setRefreshingIds] = useState<ReadonlySet<string>>(new Set());
  const [playingIds, setPlayingIds] = useState<ReadonlySet<string>>(new Set());
  const [focusedId, setFocusedId] = useState<string | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [liveServer, setLiveServer] = useState<'checking' | 'up' | 'down'>('checking');
  const [liveServerAttempt, setLiveServerAttempt] = useState(0);

  const wallRef = useRef<HTMLDivElement>(null);
  const playerRef = useRef<HlsLivePlayer | null>(null);
  // The tiles as of the last render, for the player's callbacks, which come later.
  const tilesRef = useRef(tiles);
  // Cameras whose address was asked for since they came onto the wall, and the running request of each.
  const startedRef = useRef(new Set<string>());
  const requestsRef = useRef(new Map<string, AbortController>());
  // Cameras that showed a picture since their last address: only these are given a new address without the user asking.
  const wasLiveRef = useRef(new Set<string>());
  const savedSettingsRef = useRef<string | null>(null);

  // ---------------------------------------------------------------- cameras and the saved view

  useEffect(() => {
    const controller = new AbortController();
    Promise.all([
      getMonitoringCameras(controller.signal),
      // The wall works without the saved view: a failure here only means the default view.
      getCameraWallSettings(controller.signal).catch(() => DEFAULT_CAMERA_WALL_SETTINGS),
    ])
      .then(([list, saved]) => {
        if (controller.signal.aborted) return;
        setCameras(list.filter((camera) => camera.isActive));
        setSettings((current) => current ?? saved);
        setLoadFailed(false);
      })
      .catch(() => {
        if (!controller.signal.aborted) setLoadFailed(true);
      });
    return () => controller.abort();
  }, [loadAttempt]);

  useEffect(() => {
    if (!settings) return undefined;
    const serialized = JSON.stringify(settings);
    // The first value is the one that was read from the profile.
    if (savedSettingsRef.current === null) {
      savedSettingsRef.current = serialized;
      return undefined;
    }
    if (savedSettingsRef.current === serialized) return undefined;
    const timer = setTimeout(() => {
      // Best effort: the wall keeps working when the view cannot be saved.
      saveCameraWallSettings(settings, new AbortController().signal)
        .then(() => { savedSettingsRef.current = serialized; })
        .catch(() => undefined);
    }, SETTINGS_SAVE_DELAY_MS);
    return () => clearTimeout(timer);
  }, [settings]);

  const view = settings ?? DEFAULT_CAMERA_WALL_SETTINGS;
  const changeView = (patch: Partial<CameraWallSettings>) => setSettings((current) => ({ ...(current ?? DEFAULT_CAMERA_WALL_SETTINGS), ...patch }));

  // A camera that was picked and later deleted or made inactive is ignored; when none of the picked ones is left, every camera is shown.
  const selectedIds = useMemo(() => {
    const known = new Set((cameras ?? []).map(({ id }) => id));
    return new Set(view.selectedCameraIds.filter((id) => known.has(id)));
  }, [cameras, view.selectedCameraIds]);

  const displayed = useMemo(
    () => (selectedIds.size > 0 ? (cameras ?? []).filter(({ id }) => selectedIds.has(id)) : cameras ?? []),
    [cameras, selectedIds],
  );
  const displayedKey = displayed.map(({ id }) => id).join('|');

  // ---------------------------------------------------------------- the address of each camera on the wall

  const loadLiveView = useCallback((cameraId: string) => {
    requestsRef.current.get(cameraId)?.abort();
    const controller = new AbortController();
    requestsRef.current.set(cameraId, controller);
    setRefreshingIds((current) => withId(current, cameraId));
    getCameraLiveView(cameraId, controller.signal)
      .then((liveView): CameraTileState => (liveView ? { kind: 'live', liveView } : { kind: 'no-address' }))
      .catch((error: unknown): CameraTileState => ({ kind: 'request-failed', code: error instanceof CameraLiveError ? error.code : 'unknown' }))
      .then((tile) => {
        if (controller.signal.aborted) return;
        requestsRef.current.delete(cameraId);
        // A new address object makes the player connect again.
        setTiles((current) => ({ ...current, [cameraId]: tile }));
        setPlayingIds((current) => withoutId(current, cameraId));
        setRefreshingIds((current) => withoutId(current, cameraId));
      });
  }, []);

  useEffect(() => {
    const shown = new Set(displayedKey ? displayedKey.split('|') : []);
    for (const cameraId of shown) {
      if (startedRef.current.has(cameraId)) continue;
      startedRef.current.add(cameraId);
      loadLiveView(cameraId);
    }
    for (const cameraId of [...startedRef.current]) {
      if (shown.has(cameraId)) continue;
      // The camera left the wall: its picture stops with its video element, and it starts fresh when it comes back.
      startedRef.current.delete(cameraId);
      wasLiveRef.current.delete(cameraId);
      requestsRef.current.get(cameraId)?.abort();
      requestsRef.current.delete(cameraId);
      setTiles((current) => {
        if (!(cameraId in current)) return current;
        const next = { ...current };
        delete next[cameraId];
        return next;
      });
      setRefreshingIds((current) => withoutId(current, cameraId));
      setPlayingIds((current) => withoutId(current, cameraId));
    }
  }, [displayedKey, loadLiveView]);

  useEffect(() => {
    const started = startedRef.current;
    const requests = requestsRef.current;
    return () => {
      for (const controller of requests.values()) controller.abort();
      requests.clear();
      // So a remount (React StrictMode in development) asks for the addresses again.
      started.clear();
    };
  }, []);

  // ---------------------------------------------------------------- playing

  useEffect(() => {
    const player = new HlsLivePlayer();
    playerRef.current = player;
    return () => {
      player.destroyAll();
      playerRef.current = null;
    };
  }, []);

  useEffect(() => {
    tilesRef.current = tiles;
  }, [tiles]);

  const handlePlaybackFailed = useCallback((source: CameraLiveView, error: CameraPlaybackError) => {
    const isOfSource = (tile: CameraTileState | undefined) => tile?.kind === 'live' && tile.liveView === source;
    const cameraId = Object.keys(tilesRef.current).find((id) => isOfSource(tilesRef.current[id]));
    if (!cameraId) return;
    // The live server forgot a camera that was playing (it was restarted): a new address registers the camera again. Once only, so a
    // camera that then gives no picture is shown as failed.
    if (error.httpStatus === HTTP_NOT_FOUND && wasLiveRef.current.delete(cameraId)) {
      loadLiveView(cameraId);
      return;
    }
    setTiles((current) => (isOfSource(current[cameraId]) ? { ...current, [cameraId]: { kind: 'playback-failed', error } } : current));
    setPlayingIds((current) => withoutId(current, cameraId));
  }, [loadLiveView]);

  useEffect(() => {
    const player = playerRef.current;
    const wall = wallRef.current;
    if (!player || !wall) return;
    const videos = [...wall.querySelectorAll<HTMLVideoElement>('video[data-camera-video]')];
    player.syncMedia(videos, (videoElementId) => {
      const tile = tiles[videoElementId.slice(VIDEO_ELEMENT_PREFIX.length)];
      return tile?.kind === 'live' ? tile.liveView : null;
    }, handlePlaybackFailed);
  }, [tiles, displayedKey, handlePlaybackFailed]);

  // ---------------------------------------------------------------- the live server

  useEffect(() => {
    const controller = new AbortController();
    const check = () => {
      void pingLiveServer(controller.signal).then((isUp) => {
        if (!controller.signal.aborted) setLiveServer(isUp ? 'up' : 'down');
      });
    };
    check();
    const timer = setInterval(check, LIVE_SERVER_CHECK_INTERVAL_MS);
    return () => {
      controller.abort();
      clearInterval(timer);
    };
  }, [liveServerAttempt]);

  // ---------------------------------------------------------------- full screen

  useEffect(() => {
    const onChange = () => setIsFullscreen(document.fullscreenElement === wallRef.current && wallRef.current !== null);
    document.addEventListener('fullscreenchange', onChange);
    return () => document.removeEventListener('fullscreenchange', onChange);
  }, []);

  const toggleFullscreen = () => {
    if (document.fullscreenElement) void document.exitFullscreen();
    else void wallRef.current?.requestFullscreen().catch(() => undefined);
  };

  // ---------------------------------------------------------------- actions

  const toggleCamera = (cameraId: string) => {
    const next = selectedIds.has(cameraId) ? [...selectedIds].filter((id) => id !== cameraId) : [...selectedIds, cameraId];
    changeView({ selectedCameraIds: next });
    if (focusedId && next.length > 0 && !next.includes(focusedId)) setFocusedId(null);
  };

  const reloadAll = () => {
    setLiveServer('checking');
    setLiveServerAttempt((current) => current + 1);
    for (const { id } of displayed) {
      if (tiles[id]?.kind !== 'no-address') loadLiveView(id);
    }
  };

  const statusOf = (cameraId: string): CameraListStatus => {
    const tile = tiles[cameraId];
    if (!displayed.some(({ id }) => id === cameraId)) return 'off-wall';
    if (!tile || tile.kind === 'loading' || refreshingIds.has(cameraId)) return 'connecting';
    if (tile.kind === 'live') return playingIds.has(cameraId) ? 'live' : 'connecting';
    return tile.kind === 'no-address' ? 'no-address' : 'error';
  };

  const columns = view.columns === 'auto' ? autoColumns(displayed.length) : view.columns;
  const liveCount = displayed.filter(({ id }) => tiles[id]?.kind === 'live' && playingIds.has(id) && !refreshingIds.has(id)).length;
  const isListOpen = !view.hiddenDevicesList;

  // ---------------------------------------------------------------- render

  if (cameras === null) {
    return (
      <Card>
        <h1 className="mb-4">{t('cameraMonitoring.title')}</h1>
        {loadFailed ? (
          <div className="flex flex-col items-center gap-3 py-6 text-center">
            <p role="alert" className="text-red-600 dark:text-red-400">{t('cameraMonitoring.loadError')}</p>
            <Button type="button" size="sm" onClick={() => { setLoadFailed(false); setLoadAttempt((current) => current + 1); }}>
              {t('cameraMonitoring.retry')}
            </Button>
          </div>
        ) : <div className="flex justify-center py-10"><Spinner size={28} /></div>}
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      <Card>
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
          <div className="min-w-0">
            <h1 className="mb-1">{t('cameraMonitoring.title')}</h1>
            <p className="text-sm text-gray-600 dark:text-gray-300" data-testid="wall-summary">
              {cameras.length === 0
                ? t('cameraMonitoring.hint')
                : selectedIds.size > 0
                  ? t('cameraMonitoring.summarySome', {
                    shown: formatDigits(displayed.length, language), total: formatDigits(cameras.length, language), live: formatDigits(liveCount, language),
                  })
                  : t('cameraMonitoring.summaryAll', { total: formatDigits(cameras.length, language), live: formatDigits(liveCount, language) })}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
            <span data-testid="live-server-status" data-status={liveServer}
              className={`inline-flex items-center gap-2 rounded-full px-3 py-1 text-xs font-semibold ${
                liveServer === 'up' ? 'bg-success-subtle text-success'
                  : liveServer === 'down' ? 'bg-error-subtle text-error'
                    : 'bg-gray-100 text-gray-600 dark:bg-gray-700 dark:text-gray-200'
              }`}>
              <span className={`size-2 rounded-full ${liveServer === 'up' ? 'bg-success' : liveServer === 'down' ? 'bg-error' : 'animate-pulse bg-gray-400'}`}
                aria-hidden="true" />
              {t(`cameraMonitoring.liveServer.${liveServer}`)}
            </span>
            <WallClock />
          </div>
        </div>

        {cameras.length > 0 && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-gray-200 pt-4 dark:border-gray-700">
            <div className="flex flex-wrap items-center gap-2">
              <Button type="button" size="sm" active={isListOpen} icon={<HiOutlineViewList aria-hidden="true" />}
                aria-expanded={isListOpen} aria-controls="camera-wall-list" data-testid="toggle-camera-list"
                onClick={() => changeView({ hiddenDevicesList: isListOpen })}>
                {t('cameraMonitoring.toolbar.cameras')}
              </Button>
              <div className="inline-flex items-center gap-1 rounded-xl border border-gray-200 p-1 dark:border-gray-700" role="group"
                aria-label={t('cameraMonitoring.toolbar.columns')}>
                <span className="px-2 text-xs text-gray-500 dark:text-gray-400">{t('cameraMonitoring.toolbar.columns')}</span>
                {COLUMN_OPTIONS.map((option) => (
                  <button key={option} type="button" aria-pressed={view.columns === option} data-testid={`columns-${option}`}
                    onClick={() => changeView({ columns: option })}
                    className={`h-7 min-w-7 rounded-lg px-2 text-xs font-semibold tabular-nums transition ${
                      view.columns === option
                        ? 'bg-primary text-white'
                        : 'text-gray-600 hover:bg-gray-100 dark:text-gray-200 dark:hover:bg-gray-700'
                    }`}>
                    {option === 'auto' ? t('cameraMonitoring.toolbar.columnsAuto') : formatDigits(option, language)}
                  </button>
                ))}
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button type="button" size="sm" icon={<HiOutlineRefresh aria-hidden="true" />} data-testid="reload-all" onClick={reloadAll}>
                {t('cameraMonitoring.toolbar.reloadAll')}
              </Button>
              <Button type="button" size="sm" variant="solid" icon={<MdFullscreen aria-hidden="true" />} data-testid="enter-fullscreen" onClick={toggleFullscreen}>
                {t('cameraMonitoring.toolbar.fullscreen')}
              </Button>
            </div>
          </div>
        )}
      </Card>

      {!HlsLivePlayer.isSupported() && <Alert type="danger">{t('cameraMonitoring.unsupported')}</Alert>}

      {liveServer === 'down' && cameras.length > 0 && (
        <Alert type="danger">
          <span className="flex flex-wrap items-center justify-between gap-2" data-testid="live-server-down">
            <span>{t('cameraMonitoring.liveServer.downHint')}</span>
            <Button type="button" size="xs" onClick={reloadAll}>{t('cameraMonitoring.liveServer.retry')}</Button>
          </span>
        </Alert>
      )}

      {cameras.length === 0 ? (
        <Card>
          <div className="flex flex-col items-center gap-2 py-12 text-center" data-testid="wall-empty">
            <span className="flex size-14 items-center justify-center rounded-full bg-gray-100 text-3xl text-gray-400 dark:bg-gray-700" aria-hidden="true">
              <HiOutlineVideoCamera />
            </span>
            <p className="font-semibold">{t('cameraMonitoring.empty.title')}</p>
            <p className="text-sm text-gray-500 dark:text-gray-400">{t('cameraMonitoring.empty.hint')}</p>
          </div>
        </Card>
      ) : (
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start">
          {isListOpen && (
            <aside id="camera-wall-list" className="w-full shrink-0 lg:sticky lg:top-4 lg:w-72" aria-label={t('cameraMonitoring.list.title')}>
              <Card>
                <h2 className="mb-3 text-base font-semibold">{t('cameraMonitoring.list.title')}</h2>
                <CameraWallCameraList cameras={cameras} selectedIds={selectedIds} statusOf={statusOf} onToggle={toggleCamera}
                  onShowAll={() => changeView({ selectedCameraIds: [] })} />
              </Card>
            </aside>
          )}

          <div ref={wallRef} data-testid="camera-wall" data-columns={columns}
            className={`min-w-0 flex-1 ${isFullscreen ? 'overflow-y-auto bg-gray-950 p-3' : ''}`}>
            {isFullscreen && (
              <div className="mb-3 flex items-center justify-between gap-3 text-white">
                <span className="truncate text-sm font-semibold">{t('cameraMonitoring.title')}</span>
                <button type="button" onClick={toggleFullscreen} data-testid="exit-fullscreen"
                  className="inline-flex h-8 items-center gap-1.5 rounded-xl bg-white/15 px-3 text-xs font-semibold text-white transition hover:bg-white/25 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white">
                  <MdFullscreenExit className="text-lg" aria-hidden="true" />
                  {t('cameraMonitoring.toolbar.exitFullscreen')}
                </button>
              </div>
            )}
            <div className={`grid gap-3 ${GRID_CLASSES[columns]}`}>
              {displayed.map((camera) => (
                <CameraWallTile
                  key={camera.id}
                  camera={camera}
                  videoElementId={`${VIDEO_ELEMENT_PREFIX}${camera.id}`}
                  state={tiles[camera.id] ?? { kind: 'loading' }}
                  isRefreshing={refreshingIds.has(camera.id)}
                  isPlaying={playingIds.has(camera.id)}
                  isFocused={focusedId === camera.id}
                  onReload={() => loadLiveView(camera.id)}
                  onToggleFocus={() => setFocusedId((current) => (current === camera.id ? null : camera.id))}
                  onPlayingChange={(isPlaying) => {
                    if (isPlaying) wasLiveRef.current.add(camera.id);
                    setPlayingIds((current) => (isPlaying ? withId(current, camera.id) : withoutId(current, camera.id)));
                  }}
                />
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
