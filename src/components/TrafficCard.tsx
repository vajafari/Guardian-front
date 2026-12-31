import { memo } from 'react';
import { useTranslation } from 'react-i18next';
import { HiOutlineLockOpen } from 'react-icons/hi';
import type { TrafficPhotos } from '../api/trafficPhotos';
import type { GridViewColumn, GridViewRow } from '../types/gridView';
import type { Traffic, TrafficCardSize } from '../types/trafficMonitoring';
import { trafficToneClass } from '../utils/trafficMonitoring';
import { Button } from './ui';
import { TrafficPhoto } from './TrafficPhoto';

const PHOTO_CLASSES: Record<TrafficCardSize, string> = { small: 'h-14 w-12', medium: 'h-24 w-20', large: 'h-40 w-32' };
const TEXT_CLASSES: Record<TrafficCardSize, { name: string; field: string }> = {
  small: { name: 'text-sm', field: 'text-xs' },
  medium: { name: 'text-base', field: 'text-sm' },
  large: { name: 'text-xl', field: 'text-base' },
};
/** These say what they are by themselves; every other field stands with its name. The badges share one line. */
const NAME_FIELD = 'fullName';
const PLAIN_FIELDS: readonly string[] = [NAME_FIELD, 'position', 'dateTime'];
const BADGE_FIELDS: readonly string[] = ['result', 'ioType'];

interface TrafficCardProps {
  traffic: Traffic;
  /** The fields to show, in the user's order. One without a value is left out. */
  fields: readonly GridViewColumn<Traffic>[];
  size: TrafficCardSize;
  photos: TrafficPhotos;
  /** It has just come live: it glows for a moment. */
  isFresh: boolean;
  onOpen: (traffic: Traffic) => void;
  /** Only for a user who may open doors. */
  onOpenDoor?: (doorId: string) => void;
}

/** One traffic. A click anywhere, the photo too, opens its details. */
export const TrafficCard = memo(function TrafficCard({ traffic, fields, size, photos, isFresh, onOpen, onOpenDoor }: TrafficCardProps) {
  const { t } = useTranslation();
  const name = traffic.fullName || t('trafficMonitoring.unknownPerson');
  const shown = fields.filter(({ propertyName }) => propertyName !== 'photo'
    // A badge stands without its name, so a traffic without a direction has no badge for it.
    && (propertyName !== 'ioType' || traffic.ioType)
    && (propertyName === NAME_FIELD || ((traffic as unknown as GridViewRow)[propertyName] ?? '') !== ''));

  return (
    <article data-testid="traffic-card" data-traffic-id={traffic.id} data-result={traffic.result} data-fresh={isFresh}
      className={`traffic-card ${trafficToneClass(traffic)} ${isFresh ? 'traffic-fresh' : ''} relative flex min-w-0 gap-3 rounded-xl bg-white p-3 shadow-sm transition hover:shadow-md focus-within:ring-2 focus-within:ring-primary dark:bg-gray-800`}>
      {fields.some(({ propertyName }) => propertyName === 'photo') && (
        <TrafficPhoto traffic={traffic} photos={photos} className={PHOTO_CLASSES[size]} />
      )}
      <dl className={`flex min-w-0 flex-1 flex-wrap content-start gap-x-2 gap-y-1 ${TEXT_CLASSES[size].field}`}>
        {shown.map(({ propertyName, header, render }) => {
          const isBadge = BADGE_FIELDS.includes(propertyName);
          const isPlain = isBadge || PLAIN_FIELDS.includes(propertyName);
          return (
            <div key={propertyName} data-field={propertyName} className={isBadge ? 'max-w-full' : 'min-w-0 basis-full [overflow-wrap:anywhere]'}>
              <dt className={isPlain ? 'sr-only' : 'inline text-gray-500 dark:text-gray-400'}>{header}{!isPlain && ': '}</dt>
              <dd className={propertyName === NAME_FIELD ? `font-semibold text-gray-900 dark:text-gray-100 ${TEXT_CLASSES[size].name}` : 'inline'}>
                {render ? render(traffic) : String((traffic as unknown as GridViewRow)[propertyName])}
              </dd>
            </div>
          );
        })}
      </dl>
      {/* The whole card is one button; the door button stands above it. */}
      <button type="button" className="absolute inset-0 cursor-pointer rounded-xl outline-none" data-testid="traffic-open"
        aria-label={t('trafficMonitoring.openDetails', { name })} onClick={() => onOpen(traffic)} />
      {onOpenDoor && traffic.doorId && (
        <Button type="button" size="xs" variant="plain" className="relative shrink-0 self-end" icon={<HiOutlineLockOpen aria-hidden="true" />}
          data-testid="traffic-open-door" title={t('trafficMonitoring.openDoor.title')} aria-label={t('trafficMonitoring.openDoor.ofDoor', { door: traffic.door })}
          onClick={() => onOpenDoor(traffic.doorId)} />
      )}
    </article>
  );
});
