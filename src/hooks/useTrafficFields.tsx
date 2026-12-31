import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { TrafficPhoto } from '../components/TrafficPhoto';
import type { TrafficPhotos } from '../api/trafficPhotos';
import type { GridViewColumn, GridViewColumnFilter, GridViewFilterOption } from '../types/gridView';
import { DOOR_IO_TYPE_OPTIONS, DOOR_USAGE_OPTIONS } from '../types/buildingDoor';
import { EXIT_DIRECTION, REFUSED_TRAFFIC, TRAFFIC_RESULTS, TRAFFIC_SOURCES, type Traffic } from '../types/trafficMonitoring';
import { plateDisplayText } from '../utils/carPlate';
import { dateToLocalIsoDate, formatIsoDate, formatTimeWithSeconds, isolateLtr } from '../utils/dateTime';
import { refusalReasonText } from '../utils/eventDetails';
import type { GridColumnLayout } from '../utils/gridProfile';
import { recordFilter } from '../utils/gridViewFilters';

/** VerificationStyle values of `attendanceReports.verificationStyles`, 0 (unknown) left out. */
const VERIFICATION_STYLES = Array.from({ length: 23 }, (_, index) => index + 1);

/** Fields that are off until the user turns them on. */
const HIDDEN_FIELDS: readonly string[] = ['personNumber', 'usage', 'source', 'verificationStyle', 'cardNumber', 'device', 'camera', 'car', 'carTag'];

const BADGE_CLASS = 'inline-block rounded-md px-2 py-0.5 text-xs font-semibold';
const RESULT_CLASSES = { allowed: 'bg-success-subtle text-success', refused: 'bg-error-subtle text-error' };
const DIRECTION_CLASSES = { exit: 'bg-info-subtle text-info', other: 'bg-gray-100 text-gray-600 dark:bg-gray-700 dark:text-gray-200' };

/** The lists that both the filters above the page and the column filters of the table choose from. */
export function useTrafficOptions() {
  const { t } = useTranslation();
  return useMemo(() => {
    const options = (values: readonly number[], key: string): GridViewFilterOption[] =>
      values.map((value) => ({ value: String(value), label: t(`${key}.${value}`) }));
    return {
      results: options(TRAFFIC_RESULTS, 'trafficMonitoring.results'),
      ioTypes: options(DOOR_IO_TYPE_OPTIONS, 'attendanceReports.ioTypes'),
      usages: options(DOOR_USAGE_OPTIONS, 'buildingDoors.usages'),
      sources: options(TRAFFIC_SOURCES, 'attendanceReports.sources'),
      verificationStyles: options(VERIFICATION_STYLES, 'attendanceReports.verificationStyles'),
    };
  }, [t]);
}

/** The fields of a traffic, in the page's own order: the columns of the table and the lines of a card. */
export function useTrafficFields(photos: TrafficPhotos): GridViewColumn<Traffic>[] {
  const { t, i18n } = useTranslation();
  const language = i18n.resolvedLanguage;
  const options = useTrafficOptions();

  return useMemo(() => {
    const text = (propertyName: keyof Traffic, header: string, render?: GridViewColumn<Traffic>['render']): GridViewColumn<Traffic> =>
      ({ propertyName, header, sortable: true, filter: { type: 'text' }, filterOperator: 'like', render });
    const choice = (propertyName: keyof Traffic, header: string, choices: GridViewFilterOption[], render?: GridViewColumn<Traffic>['render']): GridViewColumn<Traffic> =>
      ({
        propertyName, header, sortable: true, filter: { type: 'multiSelect', options: choices },
        render: render ?? ((row) => choices.find(({ value }) => value === String(row[propertyName]))?.label ?? ''),
      });
    const field = (name: string) => t(`attendanceReports.fields.${name}`);

    return [
      {
        propertyName: 'photo', header: t('trafficMonitoring.fields.photo'), screenOnly: true,
        render: (row) => <TrafficPhoto traffic={row} photos={photos} className="size-10" />,
      },
      text('fullName', t('trafficMonitoring.fields.fullName'), (row) => row.fullName || t('trafficMonitoring.unknownPerson')),
      text('position', field('position')),
      choice('result', t('trafficMonitoring.fields.result'), options.results, (row) => (
        <span className={`${BADGE_CLASS} ${row.result === REFUSED_TRAFFIC ? RESULT_CLASSES.refused : RESULT_CLASSES.allowed}`}>
          {row.refusalReason === '' ? t(`trafficMonitoring.results.${row.result}`) : refusalReasonText(t, row.refusalReason)}
        </span>
      )),
      choice('ioType', field('ioType'), options.ioTypes, (row) => (row.ioType === '' ? '' : (
        <span className={`${BADGE_CLASS} ${row.ioType === EXIT_DIRECTION ? DIRECTION_CLASSES.exit : DIRECTION_CLASSES.other}`}>
          {t(`attendanceReports.ioTypes.${row.ioType}`)}
        </span>
      ))),
      text('door', field('door')),
      text('building', field('building')),
      {
        propertyName: 'dateTime', header: field('dateTime'), sortable: true, dataType: 'dateTime', filter: { type: 'dateTimeRange' },
        render: (row) => {
          const moment = new Date(row.dateTime);
          return isolateLtr(`${formatIsoDate(dateToLocalIsoDate(moment), language)} ${formatTimeWithSeconds(moment, language)}`);
        },
      },
      text('plate', field('plate'), (row) => row.plate && <bdi dir="ltr">{plateDisplayText(row.plate)}</bdi>),
      { propertyName: 'personNumber', header: field('personNumberOnDevice'), sortable: true, filter: { type: 'number' } },
      choice('usage', t('buildingDoors.fields.usage'), options.usages),
      choice('source', field('source'), options.sources),
      choice('verificationStyle', field('verificationStyle'), options.verificationStyles),
      text('cardNumber', field('cardNumber')),
      text('device', field('device')),
      text('camera', field('camera')),
      text('car', field('car')),
      text('carTag', t('trafficMonitoring.fields.carTag')),
    ];
  }, [t, language, options, photos]);
}

/**
 * The fields as the columns of the table: a door, a building, a device and a camera are filtered by a list of those that the shown traffics have.
 * They are not in `useTrafficFields`, because the fields would then change with every traffic and all the cards would be drawn again.
 */
export function trafficTableColumns(fields: readonly GridViewColumn<Traffic>[], traffics: readonly Traffic[]): GridViewColumn<Traffic>[] {
  const lists: Partial<Record<string, GridViewColumnFilter>> = {
    door: recordFilter(traffics, 'doorId', ['door', 'building'], (row) => [row.door, row.building].filter(Boolean).join(' — ')),
    building: recordFilter(traffics, 'buildingId', ['building'], (row) => row.building),
    device: recordFilter(traffics, 'deviceId', ['device', 'building'], (row) => [row.device, row.building].filter(Boolean).join(' — ')),
    camera: recordFilter(traffics, 'cameraId', ['camera', 'building'], (row) => [row.camera, row.building].filter(Boolean).join(' — ')),
  };
  return fields.map((field) => ({ ...field, filter: lists[field.propertyName] ?? field.filter }));
}

/** The user's fields in the user's order; a field that the saved view does not know (or no saved view at all) is as the page has it. */
export function trafficFieldLayout(fields: readonly GridViewColumn<Traffic>[], saved: GridColumnLayout): GridColumnLayout {
  const names = fields.map(({ propertyName }) => propertyName);
  const known = saved.order.filter((name) => names.includes(name));
  return {
    order: [...known, ...names.filter((name) => !known.includes(name))],
    hidden: names.filter((name) => (known.includes(name) ? saved.hidden : HIDDEN_FIELDS).includes(name)),
  };
}
