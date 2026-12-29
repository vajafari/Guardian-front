import { useMemo, useState } from 'react';
import { HiOutlineTruck, HiOutlineUser } from 'react-icons/hi';
import type { TrafficPhotos } from '../api/trafficPhotos';
import { useBlobUrl } from '../hooks/useBlobUrl';
import { PLATE_CAMERA_SOURCE, type Traffic } from '../types/trafficMonitoring';

/** The face of the person, or what the plate camera saw; an icon while there is none. The name stands beside it, so it has no text of its own. */
export function TrafficPhoto({ traffic, photos, className }: { traffic: Traffic; photos: TrafficPhotos; className: string }) {
  const { status, url } = useBlobUrl(useMemo(() => () => photos.load(traffic), [photos, traffic]));
  const [brokenUrl, setBrokenUrl] = useState<string | null>(null);
  const Icon = traffic.source === PLATE_CAMERA_SOURCE ? HiOutlineTruck : HiOutlineUser;

  return url && url !== brokenUrl ? (
    <img src={url} alt="" data-testid="traffic-photo" className={`shrink-0 rounded-lg object-cover ${className}`} onError={() => setBrokenUrl(url)} />
  ) : (
    <span aria-hidden="true" data-testid="traffic-photo-icon"
      className={`flex shrink-0 items-center justify-center rounded-lg bg-gray-100 text-2xl text-gray-400 dark:bg-gray-700 ${status === 'loading' ? 'motion-safe:animate-pulse' : ''} ${className}`}>
      <Icon />
    </span>
  );
}
