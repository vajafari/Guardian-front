import { getEventFile, getEventPersonPhoto, listEventFiles } from './eventDetailsService';
import { PLATE_CAMERA_SOURCE, type Traffic } from '../types/trafficMonitoring';
import { monitoringTrafficKind } from '../utils/eventDetails';

const MAX_KEPT_PHOTOS = 200;
/** A plate camera's picture is written after its traffic is announced, so that the car does not wait for it: a missing one is asked for again. */
const LATE_PICTURE_DELAYS_MS = [1_500, 4_000];
const LATE_PICTURE_PERIOD_MS = 5 * 60_000;

/** Reads the photos of the traffics while the monitoring page is open. The photo of a person is read once, however often they pass. */
export class TrafficPhotos {
  private readonly personPhotos = new Map<string, Promise<Blob | null>>();

  /** What the plate camera saw, otherwise the photo of the person; null when there is neither. */
  async load(traffic: Traffic): Promise<Blob | null> {
    const picture = traffic.source === PLATE_CAMERA_SOURCE ? await this.loadCameraPicture(traffic) : null;
    return picture ?? (traffic.personId ? this.loadPersonPhoto(traffic) : null);
  }

  private async loadCameraPicture(traffic: Traffic): Promise<Blob | null> {
    const kind = monitoringTrafficKind(traffic);
    const isJustNow = Math.abs(Date.now() - Date.parse(traffic.dateTime)) < LATE_PICTURE_PERIOD_MS;
    for (const delay of isJustNow ? [0, ...LATE_PICTURE_DELAYS_MS] : [0]) {
      if (delay) await new Promise((resolve) => { setTimeout(resolve, delay); });
      const main = (await listEventFiles(kind, traffic.id)).find(({ isMain }) => isMain);
      if (main) return getEventFile(kind, traffic.id, main.fileName);
    }
    return null;
  }

  private loadPersonPhoto(traffic: Traffic): Promise<Blob | null> {
    const { id, personId } = traffic;
    const kept = this.personPhotos.get(personId);
    if (kept) return kept;
    const photo = getEventPersonPhoto({ kind: monitoringTrafficKind(traffic), id, personId });
    this.personPhotos.set(personId, photo);
    // A failed one is asked for again at the next passage.
    photo.catch(() => this.personPhotos.delete(personId));
    if (this.personPhotos.size > MAX_KEPT_PHOTOS) this.personPhotos.delete([...this.personPhotos.keys()][0]);
    return photo;
  }
}
