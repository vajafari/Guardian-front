import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { useTrafficOptions } from '../hooks/useTrafficFields';
import type { TrafficFilters } from '../types/trafficMonitoring';
import { trafficDevices, type TrafficPlaces } from '../utils/trafficMonitoring';
import { Alert, Button, FormItem } from './ui';
import { MultiSelectDropdown } from './MultiSelectDropdown';

interface TrafficFilterBarProps {
  filters: TrafficFilters;
  /** null = the lists could not be read. */
  places: TrafficPlaces | null;
  onChange: (filters: TrafficFilters) => void;
  onRetry: () => void;
}

/** What the page shows: the place, the device, the kind and the source of a traffic. The doors and devices follow the chosen buildings. */
export function TrafficFilterBar({ filters, places, onChange, onRetry }: TrafficFilterBarProps) {
  const { t } = useTranslation();
  const options = useTrafficOptions();
  const buildings = places?.buildings ?? [];
  const doors = useMemo(() => places?.doors ?? [], [places]);
  const devices = useMemo(() => trafficDevices(doors), [doors]);

  const isInBuildings = (buildingIds: readonly string[], ownBuildingIds: readonly string[]) =>
    buildingIds.length === 0 || ownBuildingIds.some((id) => buildingIds.includes(id));

  const changeBuildings = (buildingIds: string[]) => onChange({
    ...filters,
    buildingIds,
    // A door or device of another building would hide everything.
    doorIds: filters.doorIds.filter((id) => doors.some((door) => door.id === id && isInBuildings(buildingIds, [door.buildingId]))),
    deviceIds: filters.deviceIds.filter((id) => devices.some((device) => device.id === id && isInBuildings(buildingIds, device.buildingIds))),
  });

  const field = (id: string, label: string, choices: { value: string; label: string }[], selected: readonly (string | number)[], change: (values: string[]) => void) => (
    <FormItem label={label} htmlFor={id} className="mb-0">
      <MultiSelectDropdown id={id} emptyText={t('gridView.allValues')} options={choices} selectedValues={selected.map(String)} onChange={change} />
    </FormItem>
  );
  const numbers = (values: string[]) => values.map(Number);

  return (
    <div className="space-y-3">
      <div className="grid items-start gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {field('trafficFilterBuildings', t('attendanceReports.fields.building'),
          buildings.map(({ id, title }) => ({ value: id, label: title })), filters.buildingIds, changeBuildings)}
        {field('trafficFilterDoors', t('attendanceReports.fields.door'),
          doors.filter((door) => isInBuildings(filters.buildingIds, [door.buildingId]))
            .map((door) => ({ value: door.id, label: `${door.title} — ${door.buildingTitle}` })),
          filters.doorIds, (doorIds) => onChange({ ...filters, doorIds }))}
        {field('trafficFilterDevices', t('attendanceReports.fields.device'),
          devices.filter((device) => isInBuildings(filters.buildingIds, device.buildingIds))
            .map(({ id, title, doorTitle }) => ({ value: id, label: doorTitle ? `${title} — ${doorTitle}` : title })),
          filters.deviceIds, (deviceIds) => onChange({ ...filters, deviceIds }))}
        {field('trafficFilterUsages', t('buildingDoors.fields.usage'), options.usages, filters.usages, (usages) => onChange({ ...filters, usages: numbers(usages) }))}
        {field('trafficFilterSources', t('attendanceReports.fields.source'), options.sources, filters.sources,
          (sources) => onChange({ ...filters, sources: numbers(sources) }))}
        {field('trafficFilterIoTypes', t('attendanceReports.fields.ioType'), options.ioTypes, filters.ioTypes,
          (ioTypes) => onChange({ ...filters, ioTypes: numbers(ioTypes) }))}
        {field('trafficFilterResults', t('trafficMonitoring.fields.result'), options.results, filters.results,
          (results) => onChange({ ...filters, results: numbers(results) }))}
      </div>
      {!places && (
        <Alert type="warning">
          <span className="flex flex-wrap items-center justify-between gap-2">
            {t('trafficMonitoring.placesLoadError')}
            <Button type="button" size="xs" onClick={onRetry}>{t('trafficMonitoring.retry')}</Button>
          </span>
        </Alert>
      )}
    </div>
  );
}
