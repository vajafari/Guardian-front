import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { HiOutlineFilter, HiOutlineLockOpen, HiOutlineRefresh, HiOutlineStatusOnline } from 'react-icons/hi';
import { MdFullscreen, MdFullscreenExit } from 'react-icons/md';
import { searchAllBuildingDoors } from '../api/buildingDoorService';
import { searchBuildings } from '../api/buildingService';
import { startLiveTraffic } from '../api/liveTrafficClient';
import {
  DEFAULT_TRAFFIC_SETTINGS,
  getLatestTraffics,
  getTrafficMonitoringSettings,
  saveTrafficMonitoringSettings,
} from '../api/trafficMonitoringService';
import { TrafficPhotos } from '../api/trafficPhotos';
import { EventDetailsDialog } from '../components/EventDetailsDialog';
import { GridView } from '../components/GridView';
import { GridViewColumnSettings } from '../components/GridViewColumnSettings';
import { OpenDoorDialog } from '../components/OpenDoorDialog';
import { TrafficCard } from '../components/TrafficCard';
import { TrafficFilterBar } from '../components/TrafficFilterBar';
import { Alert, Button, Card, Spinner } from '../components/ui';
import { WallClock } from '../components/WallClock';
import { useMenuAccess } from '../context/useMenuAccess';
import { menuCodesForPath } from '../data/menuAccess';
import { useKeepScreenOn } from '../hooks/useKeepScreenOn';
import { useProfileSettings } from '../hooks/useProfileSettings';
import { trafficFieldLayout, trafficTableColumns, useTrafficFields } from '../hooks/useTrafficFields';
import {
  TRAFFIC_CARD_SIZES,
  TRAFFIC_COUNTS,
  TRAFFIC_VIEWS,
  type LiveTrafficStatus,
  type Traffic,
  type TrafficCardSize,
  type TrafficFilters,
  type TrafficMessage,
} from '../types/trafficMonitoring';
import { formatDigits } from '../utils/dateTime';
import { monitoringTrafficDetails } from '../utils/eventDetails';
import type { GridColumnLayout } from '../utils/gridProfile';
import {
  addTraffic,
  knownTrafficFilters,
  matchesTrafficFilters,
  NO_TRAFFIC_FILTERS,
  replaceTraffics,
  toTraffic,
  trafficToneClass,
  type TrafficPlaces,
} from '../utils/trafficMonitoring';

/** How long a traffic that has just come live glows (`traffic-fresh`). */
const GLOW_MS = 5_000;
/** The page may hang on a wall with nobody to press a button: traffics that could not be read are asked for again after this. */
const READ_AGAIN_MS = 15_000;

const CARD_GRID_CLASSES: Record<TrafficCardSize, string> = {
  small: 'grid-cols-[repeat(auto-fill,minmax(min(100%,14rem),1fr))]',
  medium: 'grid-cols-[repeat(auto-fill,minmax(min(100%,18rem),1fr))]',
  large: 'grid-cols-[repeat(auto-fill,minmax(min(100%,26rem),1fr))]',
};

const STATUS_CLASSES: Record<LiveTrafficStatus, { pill: string; dot: string }> = {
  connecting: { pill: 'bg-gray-100 text-gray-600 dark:bg-gray-700 dark:text-gray-200', dot: 'animate-pulse bg-gray-400' },
  live: { pill: 'bg-success-subtle text-success', dot: 'bg-success' },
  offline: { pill: 'bg-error-subtle text-error', dot: 'bg-error' },
};

/** A few choices side by side, one of them on. */
function Segments<TValue extends string>({ label, options, value, optionLabel, onChange }: {
  label: string;
  options: readonly TValue[];
  value: TValue;
  optionLabel: (option: TValue) => string;
  onChange: (option: TValue) => void;
}) {
  return (
    <div className="inline-flex h-10 gap-1 rounded-xl border border-gray-200 p-1 dark:border-gray-700" role="group" aria-label={label}>
      {options.map((option) => (
        <button key={option} type="button" aria-pressed={option === value} data-testid={`traffic-option-${option}`} onClick={() => onChange(option)}
          className={`rounded-lg px-2 text-xs font-semibold transition ${
            option === value ? 'bg-primary text-white' : 'text-gray-600 hover:bg-gray-100 dark:text-gray-200 dark:hover:bg-gray-700'
          }`}>
          {optionLabel(option)}
        </button>
      ))}
    </div>
  );
}

/**
 * «مانیتورینگ تردد»: the last traffics of the buildings that the signed-in user may see, and every new one at the moment it happens.
 * What is shown (filters, fields and their order, cards or a table) is each user's own choice and is kept in their profile.
 */
export function TrafficMonitoringPage() {
  const { t, i18n } = useTranslation();
  const language = i18n.resolvedLanguage;
  const canOpenDoors = useMenuAccess().canEdit(menuCodesForPath('/traffic-monitoring'));
  useKeepScreenOn();

  const [settings, changeSettings] = useProfileSettings(getTrafficMonitoringSettings, saveTrafficMonitoringSettings, DEFAULT_TRAFFIC_SETTINGS);
  // undefined while the lists are being read, null when they could not be.
  const [places, setPlaces] = useState<TrafficPlaces | null | undefined>(undefined);
  const [traffics, setTraffics] = useState<Traffic[] | null>(null);
  const [hasError, setHasError] = useState(false);
  // One more = the last traffics are read again.
  const [readings, setReadings] = useState(0);
  // The `readingKey` of the last request that is over.
  const [finishedReading, setFinishedReading] = useState('');
  const [liveStatus, setLiveStatus] = useState<LiveTrafficStatus>('connecting');
  const [freshIds, setFreshIds] = useState<ReadonlySet<string>>(new Set());
  const [photos, setPhotos] = useState(() => new TrafficPhotos());
  const [opened, setOpened] = useState<Traffic | null>(null);
  const [doorToOpen, setDoorToOpen] = useState<string | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);

  // What the page shows now, for the live traffics, which come at any moment.
  const criteriaRef = useRef<{ filters: TrafficFilters; count: number } | null>(null);
  // The live traffics since the running request started, because its answer may not have them; null while no request is running.
  const cameMeanwhileRef = useRef<Traffic[] | null>(null);

  // ---------------------------------------------------------------- filters

  const readPlaces = useCallback(() => {
    Promise.all([searchBuildings(), searchAllBuildingDoors()])
      .then(([buildings, doors]) => setPlaces({ buildings, doors }))
      .catch(() => setPlaces(null));
  }, []);

  useEffect(readPlaces, [readPlaces]);

  const savedFilters = settings?.filters;
  const filters = useMemo(() => knownTrafficFilters(savedFilters ?? NO_TRAFFIC_FILTERS, places), [savedFilters, places]);
  const filterCount = Object.values(filters).filter((chosen) => chosen.length > 0).length;
  const count = settings?.count ?? DEFAULT_TRAFFIC_SETTINGS.count;
  const criteriaKey = settings && places !== undefined ? JSON.stringify({ filters, count }) : '';
  const readingKey = `${readings} ${criteriaKey}`;
  const isReading = finishedReading !== readingKey;

  // ---------------------------------------------------------------- the last traffics

  useEffect(() => {
    if (!criteriaKey) return undefined;
    const criteria = JSON.parse(criteriaKey) as { filters: TrafficFilters; count: number };
    const controller = new AbortController();
    criteriaRef.current = criteria;
    cameMeanwhileRef.current = [];
    getLatestTraffics(criteria.filters, criteria.count, controller.signal)
      .then((latest) => {
        if (controller.signal.aborted) return;
        const cameMeanwhile = cameMeanwhileRef.current ?? [];
        setTraffics((current) => replaceTraffics(current, cameMeanwhile.reduce((list, traffic) => addTraffic(list, traffic, criteria.count), latest)));
        setHasError(false);
      })
      .catch(() => {
        if (!controller.signal.aborted) setHasError(true);
      })
      .finally(() => {
        if (controller.signal.aborted) return;
        cameMeanwhileRef.current = null;
        setFinishedReading(readingKey);
      });
    return () => controller.abort();
  }, [criteriaKey, readingKey]);

  // Without the connection they are read when it is back (below).
  useEffect(() => {
    if (!hasError || isReading || liveStatus !== 'live') return undefined;
    const timer = setTimeout(() => setReadings((current) => current + 1), READ_AGAIN_MS);
    return () => clearTimeout(timer);
  }, [hasError, isReading, liveStatus]);

  const refresh = () => {
    // A photo that was changed, or that could not be read, is read again too.
    setPhotos(new TrafficPhotos());
    setReadings((current) => current + 1);
  };

  // ---------------------------------------------------------------- live traffics

  const handleTraffic = useCallback((message: TrafficMessage) => {
    const traffic = toTraffic(message);
    const criteria = criteriaRef.current;
    if (!traffic || !criteria || !matchesTrafficFilters(traffic, criteria.filters)) return;
    cameMeanwhileRef.current?.push(traffic);
    setTraffics((current) => current && addTraffic(current, traffic, criteria.count));
    setFreshIds((current) => new Set(current).add(traffic.id));
    setTimeout(() => setFreshIds((current) => new Set([...current].filter((id) => id !== traffic.id))), GLOW_MS);
  }, []);

  useEffect(() => startLiveTraffic({
    onTraffic: handleTraffic,
    onStatusChange: (status) => {
      setLiveStatus(status);
      // What happened before the connection, or while it was lost, does not come by itself.
      if (status === 'live') setReadings((current) => current + 1);
    },
  }), [handleTraffic]);

  // ---------------------------------------------------------------- fields

  const fields = useTrafficFields(photos);
  const savedFields = settings?.fields;
  const layout = useMemo(() => trafficFieldLayout(fields, savedFields ?? DEFAULT_TRAFFIC_SETTINGS.fields), [fields, savedFields]);
  const orderedFields = useMemo(
    () => layout.order.flatMap((name) => fields.find(({ propertyName }) => propertyName === name) ?? []),
    [fields, layout],
  );
  const cardFields = useMemo(() => orderedFields.filter(({ propertyName }) => !layout.hidden.includes(propertyName)), [orderedFields, layout]);

  const changeFields = (next: GridColumnLayout) => changeSettings({ fields: { order: next.order, hidden: next.hidden } });
  const toggleField = (name: string) => changeFields({
    order: layout.order,
    hidden: layout.hidden.includes(name) ? layout.hidden.filter((other) => other !== name) : [...layout.hidden, name],
  });
  const moveField = (name: string, place: number) => {
    if (!layout.order.includes(name) || place < 0 || place >= layout.order.length) return;
    const order = layout.order.filter((other) => other !== name);
    order.splice(place, 0, name);
    changeFields({ order, hidden: layout.hidden });
  };

  // ---------------------------------------------------------------- full screen

  // The whole document, not only this page's box: the details window stands outside the box and must be seen too.
  useEffect(() => {
    const onChange = () => setIsFullscreen(document.fullscreenElement === document.documentElement);
    document.addEventListener('fullscreenchange', onChange);
    return () => {
      document.removeEventListener('fullscreenchange', onChange);
      if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined);
    };
  }, []);

  const toggleFullscreen = () => {
    if (document.fullscreenElement) void document.exitFullscreen();
    else void document.documentElement.requestFullscreen().catch(() => undefined);
  };

  // ---------------------------------------------------------------- render

  if (!settings || places === undefined) {
    return (
      <Card>
        <h1 className="mb-4">{t('trafficMonitoring.title')}</h1>
        <div className="flex justify-center py-10"><Spinner size={28} /></div>
      </Card>
    );
  }

  const emptyText = t(filterCount > 0 ? 'trafficMonitoring.emptyFiltered' : 'trafficMonitoring.empty');
  const openDoor = canOpenDoors ? setDoorToOpen : undefined;

  return (
    <div data-testid="traffic-monitoring" data-fullscreen={isFullscreen}
      className={`space-y-4 ${isFullscreen ? 'fixed inset-0 z-[35] overflow-y-auto bg-gray-100 p-4 dark:bg-gray-950' : ''}`}>
      <Card>
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
          <div className="min-w-0">
            <h1 className="mb-1">{t('trafficMonitoring.title')}</h1>
            <p className="text-sm text-gray-600 dark:text-gray-300" data-testid="traffic-summary">
              {t(filterCount > 0 ? 'trafficMonitoring.summaryFiltered' : 'trafficMonitoring.summary', { count: formatDigits(traffics?.length ?? 0, language) })}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
            <span data-testid="live-status" data-status={liveStatus} role="status"
              className={`inline-flex items-center gap-2 rounded-full px-3 py-1 text-xs font-semibold ${STATUS_CLASSES[liveStatus].pill}`}>
              <span className={`size-2 rounded-full ${STATUS_CLASSES[liveStatus].dot}`} aria-hidden="true" />
              {t(`trafficMonitoring.live.${liveStatus}`)}
            </span>
            <WallClock />
          </div>
        </div>

        <div className="grid-view-palette relative mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-gray-200 pt-4 dark:border-gray-700">
          <div className="flex flex-wrap items-center gap-2">
            <Button type="button" size="sm" active={settings.isFilterBarOpen} icon={<HiOutlineFilter aria-hidden="true" />} data-testid="toggle-filters"
              aria-expanded={settings.isFilterBarOpen} aria-controls="traffic-filters"
              onClick={() => changeSettings({ isFilterBarOpen: !settings.isFilterBarOpen })}>
              {t('trafficMonitoring.toolbar.filters')}
              {filterCount > 0 && (
                <span data-testid="filter-count" className="ms-2 rounded-md bg-primary px-1.5 text-xs font-semibold text-white">{formatDigits(filterCount, language)}</span>
              )}
            </Button>
            {filterCount > 0 && (
              <Button type="button" size="sm" variant="plain" data-testid="clear-filters" onClick={() => changeSettings({ filters: NO_TRAFFIC_FILTERS })}>
                {t('trafficMonitoring.toolbar.clearFilters')}
              </Button>
            )}
            <Segments label={t('trafficMonitoring.toolbar.view')} options={TRAFFIC_VIEWS} value={settings.view}
              optionLabel={(view) => t(`trafficMonitoring.toolbar.${view}`)} onChange={(view) => changeSettings({ view })} />
            {settings.view === 'cards' && (
              <Segments label={t('trafficMonitoring.toolbar.cardSize')} options={TRAFFIC_CARD_SIZES} value={settings.cardSize}
                optionLabel={(size) => t(`trafficMonitoring.toolbar.${size}`)} onChange={(cardSize) => changeSettings({ cardSize })} />
            )}
            <select className="grid-view-field grid-view-select" aria-label={t('trafficMonitoring.toolbar.count')} data-testid="traffic-count"
              value={settings.count} onChange={(event) => changeSettings({ count: Number(event.target.value) })}>
              {TRAFFIC_COUNTS.map((option) => (
                <option key={option} value={option}>{t('trafficMonitoring.toolbar.countOption', { count: formatDigits(option, language) })}</option>
              ))}
            </select>
            {/* The table has the same choice in its own toolbar. */}
            {settings.view === 'cards' && (
              <GridViewColumnSettings isWideOnPhone label={t('trafficMonitoring.toolbar.fields')} resetLabel={t('trafficMonitoring.toolbar.resetFields')}
                columns={orderedFields} hidden={layout.hidden}
                onVisibilityChange={toggleField} onMove={moveField} onReset={() => changeFields(DEFAULT_TRAFFIC_SETTINGS.fields)} />
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {openDoor && (
              <Button type="button" size="sm" icon={<HiOutlineLockOpen aria-hidden="true" />} data-testid="open-door" onClick={() => openDoor('')}>
                {t('trafficMonitoring.openDoor.title')}
              </Button>
            )}
            <Button type="button" size="sm" loading={isReading} icon={<HiOutlineRefresh aria-hidden="true" />} data-testid="refresh" onClick={refresh}>
              {t('trafficMonitoring.toolbar.refresh')}
            </Button>
            <Button type="button" size="sm" variant="solid" data-testid="toggle-fullscreen" onClick={toggleFullscreen}
              icon={isFullscreen ? <MdFullscreenExit aria-hidden="true" /> : <MdFullscreen aria-hidden="true" />}>
              {t(isFullscreen ? 'trafficMonitoring.toolbar.exitFullscreen' : 'trafficMonitoring.toolbar.fullscreen')}
            </Button>
          </div>
        </div>

        {settings.isFilterBarOpen && (
          <div id="traffic-filters" className="mt-4 border-t border-gray-200 pt-4 dark:border-gray-700" data-testid="traffic-filters">
            <TrafficFilterBar filters={filters} places={places} onChange={(next) => changeSettings({ filters: next })} onRetry={readPlaces} />
          </div>
        )}
      </Card>

      {liveStatus === 'offline' && (
        <Alert type="warning"><span role="alert" data-testid="live-offline">{t('trafficMonitoring.offlineHint')}</span></Alert>
      )}
      {hasError && (
        <Alert type="danger">
          <span className="flex flex-wrap items-center justify-between gap-2" role="alert">
            {t('trafficMonitoring.loadError')}
            <Button type="button" size="xs" onClick={refresh}>{t('trafficMonitoring.retry')}</Button>
          </span>
        </Alert>
      )}

      {traffics === null ? (
        !hasError && <Card><div className="flex justify-center py-10"><Spinner size={28} /></div></Card>
      ) : settings.view === 'table' ? (
        <Card>
          <GridView<Traffic>
            dataUrl="traffic-monitoring"
            localRows={traffics}
            onLocalRefresh={refresh}
            columns={trafficTableColumns(fields, traffics)}
            columnLayout={{ value: layout, onChange: changeFields }}
            rowKey={({ id }) => id}
            rowClassName={(row) => `${trafficToneClass(row)} ${freshIds.has(row.id) ? 'traffic-fresh' : ''}`}
            itemsPerPage={settings.count}
            onRowClick={setOpened}
            actions={openDoor && ((row) => row.doorId !== '' && (
              <Button type="button" size="xs" variant="plain" icon={<HiOutlineLockOpen aria-hidden="true" />} title={t('trafficMonitoring.openDoor.title')}
                aria-label={t('trafficMonitoring.openDoor.ofDoor', { door: row.door })} onClick={() => openDoor(row.doorId)} />
            ))}
            emptyText={emptyText}
          />
        </Card>
      ) : traffics.length === 0 ? (
        <Card>
          <div className="flex flex-col items-center gap-3 py-12 text-center" data-testid="traffic-empty">
            <span className="flex size-14 items-center justify-center rounded-full bg-gray-100 text-3xl text-gray-400 dark:bg-gray-700" aria-hidden="true">
              <HiOutlineStatusOnline />
            </span>
            <p className="font-semibold">{emptyText}</p>
          </div>
        </Card>
      ) : (
        <div className={`grid gap-3 ${CARD_GRID_CLASSES[settings.cardSize]}`} data-testid="traffic-cards" aria-busy={isReading}>
          {traffics.map((traffic) => (
            <TrafficCard key={traffic.id} traffic={traffic} fields={cardFields} size={settings.cardSize} photos={photos} isFresh={freshIds.has(traffic.id)}
              onOpen={setOpened} onOpenDoor={openDoor} />
          ))}
        </div>
      )}

      <EventDetailsDialog details={opened && monitoringTrafficDetails(opened)} onClose={() => setOpened(null)} />
      {doorToOpen !== null && <OpenDoorDialog doors={places?.doors ?? []} initialDoorId={doorToOpen} onClose={() => setDoorToOpen(null)} />}
    </div>
  );
}
