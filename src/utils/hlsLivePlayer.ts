import Hls, { type ErrorData } from 'hls.js';
import type { CameraLiveView, CameraPlaybackError } from '../types/cameraMonitoring';

// The browser opens only a few connections per server on HTTP/1.1, and the live server holds the first request of each camera until the
// camera is connected. If every camera of the page connected at once, the others would wait in the browser's queue and time out before an
// answer came. So only this many connect at the same time.
const MAX_CONCURRENT_CONNECTS = 3;
// The live server itself answers with an error when its camera start timeout (SourceOnDemandStartTimeout of the API settings, 20 s) ends, and
// the first piece of picture is ready only after that. This timeout is for a server that does not answer at all; it counts from the moment a
// connect slot is taken, not from the play request.
const MANIFEST_TIMEOUT_MS = 30000;
// The live server (MediaMTX) connects a camera only while someone watches, and each play request of a camera that is not connected makes it
// try the camera several times. With a wrong password every try is a failed login, and a few requests in a row lock the camera's account.
// So only a picture that has played once (its password is right) is connected again after it breaks, with these waits; after the last one it
// goes on with the same wait until the page is closed, so a camera that was off for a while comes back by itself.
// A picture that never played is tried again only when the user asks.
const RECONNECT_DELAYS_MS = [5000, 15000, 30000, 60000];

// With a wrong RTSP address or password the live server answers 404 or 500 after a few seconds, or nothing until the manifest timeout.
const STREAM_UNAVAILABLE: CameraPlaybackError = { code: 'stream-unavailable' };

type FailureHandler = (error: CameraPlaybackError) => void;

interface SyncedMedia {
  video: HTMLVideoElement;
  source: CameraLiveView;
  onFailed: (source: CameraLiveView, error: CameraPlaybackError) => void;
  /** The picture played once: the camera address and password are right, so connecting again does not lock the camera's account. */
  hasPlayed: boolean;
  reconnectAttempts: number;
  reconnectTimer: ReturnType<typeof setTimeout> | undefined;
}

class PlaybackFailure extends Error {
  playbackError: CameraPlaybackError;

  constructor(playbackError: CameraPlaybackError) {
    super(playbackError.code);
    this.playbackError = playbackError;
  }
}

function toPlaybackError(data: ErrorData): CameraPlaybackError {
  const httpStatus = data.response?.code;
  if (data.type !== Hls.ErrorTypes.NETWORK_ERROR) return { code: 'playback' };
  if (!httpStatus) return { code: 'server-unreachable' };
  if (httpStatus === 401 || httpStatus === 403) return { code: 'forbidden', httpStatus };
  if (httpStatus === 404 || httpStatus >= 500) return { code: 'stream-unavailable', httpStatus };
  return { code: 'receive', httpStatus };
}

/**
 * Plays live camera pictures (HLS from the live server) in `<video>` elements. One instance per page; `destroyAll` when the page goes.
 * The page only calls `syncMedia` after each render with the video elements on screen and the source of each one.
 */
export class HlsLivePlayer {
  private readonly hlsInstances = new Map<string, { hls: Hls; sourceUrl: string }>();
  private readonly connectPromises = new Map<string, Promise<void>>();
  // Ends a connect that is not ready yet: without an error it is a cancel, with one it is rejected with that error.
  private readonly connectSettlers = new Map<string, (error?: CameraPlaybackError) => void>();
  private readonly fatalErrorHandlers = new Map<string, FailureHandler>();
  // The video element and source `syncMedia` connected each element with.
  private readonly syncedMedia = new Map<string, SyncedMedia>();
  private readonly connectQueue: Array<() => void> = [];
  private activeConnects = 0;
  private isDestroyed = false;

  static isSupported(): boolean {
    return Hls.isSupported();
  }

  private destroyHls(hls: Hls, videoElementId: string): void {
    // The timer of a cancelled connect must not act later on a new connect of the same element.
    this.connectSettlers.get(videoElementId)?.();
    hls.stopLoad();
    hls.detachMedia();
    hls.destroy();
    const video = document.getElementById(videoElementId) as HTMLVideoElement | null;
    if (video) {
      video.removeAttribute('src');
      video.load();
      video.srcObject = null;
    }
    this.hlsInstances.delete(videoElementId);
    this.fatalErrorHandlers.delete(videoElementId);
  }

  private failMedia(hls: Hls, videoElementId: string, error: CameraPlaybackError): void {
    const fatalErrorHandler = this.fatalErrorHandlers.get(videoElementId);
    const settleConnect = this.connectSettlers.get(videoElementId);
    // An error before the picture is ready rejects attachMedia; one during play goes to the fatal error handler.
    settleConnect?.(error);
    this.destroyHls(hls, videoElementId);
    if (!settleConnect) fatalErrorHandler?.(error);
  }

  private handleHlsError(hls: Hls, videoElementId: string, data: ErrorData): void {
    if (!data.fatal) return;
    // A media error is recovered inside the browser and sends no request to the server. Only a picture whose codec this browser does not
    // have (for example an H.265 camera on a computer without that decoder) cannot be recovered: it is reported as a playback error.
    if (data.type === Hls.ErrorTypes.MEDIA_ERROR && data.details !== Hls.ErrorDetails.MANIFEST_INCOMPATIBLE_CODECS_ERROR) {
      hls.recoverMediaError();
      return;
    }
    // Trying again with startLoad is a new request that makes the server connect to the camera again; the caller decides about that.
    this.failMedia(hls, videoElementId, toPlaybackError(data));
  }

  /**
   * Puts a connect in the queue; `begin` is called when a slot is free. The returned function frees the taken slot or takes the connect out
   * of the queue; calling it again does nothing. The queue is started by `startQueuedConnects`, so the caller holds the returned function
   * before `begin` runs.
   */
  private enterConnectQueue(begin: () => void): () => void {
    let state: 'waiting' | 'running' | 'done' = 'waiting';
    const start = (): void => {
      if (state !== 'waiting') return;
      state = 'running';
      this.activeConnects += 1;
      begin();
    };
    this.connectQueue.push(start);
    return (): void => {
      if (state === 'running') {
        this.activeConnects -= 1;
      } else if (state === 'waiting') {
        const index = this.connectQueue.indexOf(start);
        if (index >= 0) this.connectQueue.splice(index, 1);
      }
      state = 'done';
      // The next connect starts after the current work ends: when several pictures stop together (leaving the page, changing the cameras),
      // one that is being cancelled right now must not start first. Every play request makes the live server connect to the camera.
      queueMicrotask(() => this.startQueuedConnects());
    };
  }

  private startQueuedConnects(): void {
    while (this.activeConnects < MAX_CONCURRENT_CONNECTS) {
      const start = this.connectQueue.shift();
      if (!start) return;
      start();
    }
  }

  private connectSyncedMedia(videoElementId: string, synced: SyncedMedia): void {
    this.attachMedia(videoElementId, synced.source, (error) => this.handleSyncedMediaFailure(videoElementId, synced, error))
      .then(() => {
        // A connect cancelled before it was ready has no picture.
        if (this.syncedMedia.get(videoElementId) !== synced || !this.hlsInstances.has(videoElementId)) return;
        synced.hasPlayed = true;
        synced.reconnectAttempts = 0;
      })
      .catch((error: unknown) => {
        this.handleSyncedMediaFailure(videoElementId, synced, error instanceof PlaybackFailure ? error.playbackError : { code: 'playback' });
      });
  }

  private handleSyncedMediaFailure(videoElementId: string, synced: SyncedMedia, error: CameraPlaybackError): void {
    // The element left the page or got a new source.
    if (this.isDestroyed || this.syncedMedia.get(videoElementId) !== synced) return;
    // 404 = the live server no longer knows this camera's path (it was restarted): asking for the same address again never works, so it
    // is reported and the page asks the backend for a new address, which registers the camera again.
    const isPathGone = error.httpStatus === 404;
    const delay = synced.hasPlayed && !isPathGone
      ? RECONNECT_DELAYS_MS[Math.min(synced.reconnectAttempts, RECONNECT_DELAYS_MS.length - 1)]
      : undefined;
    if (delay === undefined) {
      synced.onFailed(synced.source, error);
      return;
    }
    synced.reconnectAttempts += 1;
    synced.reconnectTimer = setTimeout(() => {
      synced.reconnectTimer = undefined;
      this.connectSyncedMedia(videoElementId, synced);
    }, delay);
  }

  /**
   * Connects the picture to the video element and does not connect again by itself: an error before the picture is ready rejects this
   * promise, one during play calls `onFatalError` and the picture stops.
   */
  private async attachMedia(videoElementId: string, source: CameraLiveView, onFatalError: FailureHandler): Promise<void> {
    if (this.isDestroyed) return;
    const existing = this.hlsInstances.get(videoElementId);
    if (existing) {
      if (existing.sourceUrl === source.hlsUrl) return;
      this.destroyHls(existing.hls, videoElementId);
    }
    const video = document.getElementById(videoElementId) as HTMLVideoElement | null;
    if (!video) return;
    const existingPromise = this.connectPromises.get(videoElementId);
    if (existingPromise) {
      await existingPromise;
      return;
    }
    video.removeAttribute('src');
    video.srcObject = null;
    video.load();
    const connectPromise = new Promise<void>((resolve, reject) => {
      let resolved = false;
      let hls: Hls | null = null;
      let manifestTimeout: ReturnType<typeof setTimeout> | undefined;
      let releaseConnectSlot = (): void => { /* not in the queue yet */ };
      const onManifestParsed = (): void => {
        if (resolved) return;
        resolved = true;
        cleanup();
        resolve();
      };
      const cleanup = (): void => {
        clearTimeout(manifestTimeout);
        this.connectSettlers.delete(videoElementId);
        this.connectPromises.delete(videoElementId);
        hls?.off(Hls.Events.MANIFEST_PARSED, onManifestParsed);
        releaseConnectSlot();
      };
      this.connectSettlers.set(videoElementId, (error?: CameraPlaybackError) => {
        if (resolved) return;
        resolved = true;
        cleanup();
        if (error) reject(new PlaybackFailure(error));
        else resolve();
      });

      const begin = (): void => {
        try {
          manifestTimeout = setTimeout(() => {
            if (hls) this.failMedia(hls, videoElementId, STREAM_UNAVAILABLE);
          }, MANIFEST_TIMEOUT_MS);
          const currentHls = new Hls({
            enableWorker: true,
            // No Low-Latency HLS: it keeps waiting requests open for every picture, and with several cameras that fills the browser's
            // connections to the live server. This mode also works with a low-latency server and ignores its small parts.
            lowLatencyMode: false,
            backBufferLength: 10,
            startPosition: -1,
            // Two segments behind the live edge so network jitter does not stop the picture; a longer lag is made up by faster play, and
            // beyond the limit by jumping to the live point.
            liveSyncDurationCount: 2,
            liveMaxLatencyDurationCount: 5,
            maxLiveSyncPlaybackRate: 1.5,
            maxBufferLength: 10,
            maxMaxBufferLength: 20,
            startFragPrefetch: true,
            // Every manifest request makes the live server connect to the camera again, so hls.js does not repeat it by itself. This
            // timeout is longer than the server's own, so the "no picture came" error always comes from one place.
            manifestLoadPolicy: {
              default: {
                maxTimeToFirstByteMs: Infinity,
                maxLoadTimeMs: MANIFEST_TIMEOUT_MS + 5000,
                timeoutRetry: null,
                errorRetry: null,
              },
            },
            xhrSetup: (xhr: XMLHttpRequest): void => {
              xhr.setRequestHeader('Authorization', `Basic ${source.authString}`);
            },
          });
          hls = currentHls;

          this.fatalErrorHandlers.set(videoElementId, onFatalError);
          currentHls.on(Hls.Events.MANIFEST_PARSED, onManifestParsed);
          currentHls.on(Hls.Events.ERROR, (_, data) => this.handleHlsError(currentHls, videoElementId, data));
          currentHls.attachMedia(video);
          currentHls.loadSource(source.hlsUrl);
          this.hlsInstances.set(videoElementId, { hls: currentHls, sourceUrl: source.hlsUrl });
        } catch {
          resolved = true;
          cleanup();
          reject(new PlaybackFailure({ code: 'playback' }));
        }
      };
      // It stays in the queue until a slot is free; a cancel in that time (connectSettlers) takes it out of the queue.
      releaseConnectSlot = this.enterConnectQueue(begin);
      this.startQueuedConnects();
    });
    this.connectPromises.set(videoElementId, connectPromise);
    try {
      await connectPromise;
    } finally {
      // This connect may have been cancelled and a new one started for the same element.
      if (this.connectPromises.get(videoElementId) === connectPromise) this.connectPromises.delete(videoElementId);
    }
  }

  private destroyMedia(videoElementId: string): void {
    const item = this.hlsInstances.get(videoElementId);
    if (item) {
      this.destroyHls(item.hls, videoElementId);
      return;
    }
    // A connect still waiting for a slot has no picture; cancelling takes it out of the queue so it does not start later for a gone element.
    this.connectSettlers.get(videoElementId)?.();
  }

  /**
   * Brings the pictures of the rendered video elements in line with the source of each: the picture of an element that left the page, or
   * whose source object changed, is stopped, and every rendered element without a picture is connected. So giving a new source object
   * connects again. The elements need an id and must be in the DOM; an element `getSource` has no source for is not played.
   * A picture that played once is connected again after it breaks, with growing waits (up to a minute), while its element is on the page;
   * one that never played is reported with `onFailed` and the same source object and is not repeated, so a wrong password never locks the
   * camera's account. A picture whose address the live server no longer knows (HTTP 404) is reported the same way.
   */
  syncMedia(
    videos: readonly HTMLVideoElement[],
    getSource: (videoElementId: string) => CameraLiveView | null | undefined,
    onFailed: (source: CameraLiveView, error: CameraPlaybackError) => void,
  ): void {
    if (this.isDestroyed) return;
    const renderedMedia = new Map<string, { video: HTMLVideoElement; source: CameraLiveView }>();
    for (const video of videos) {
      const source = getSource(video.id);
      if (source) renderedMedia.set(video.id, { video, source });
    }
    for (const [videoElementId, synced] of this.syncedMedia) {
      const rendered = renderedMedia.get(videoElementId);
      if (rendered?.video === synced.video && rendered.source === synced.source) continue;
      clearTimeout(synced.reconnectTimer);
      this.destroyMedia(videoElementId);
      this.syncedMedia.delete(videoElementId);
    }
    for (const [videoElementId, rendered] of renderedMedia) {
      if (this.syncedMedia.has(videoElementId)) continue;
      const synced: SyncedMedia = { ...rendered, onFailed, hasPlayed: false, reconnectAttempts: 0, reconnectTimer: undefined };
      this.syncedMedia.set(videoElementId, synced);
      this.connectSyncedMedia(videoElementId, synced);
    }
  }

  /** Stops every picture; the instance is not used after this. */
  destroyAll(): void {
    this.isDestroyed = true;
    for (const synced of this.syncedMedia.values()) clearTimeout(synced.reconnectTimer);
    this.syncedMedia.clear();
    for (const [videoElementId, { hls }] of [...this.hlsInstances]) this.destroyHls(hls, videoElementId);
    this.hlsInstances.clear();
    for (const settleConnect of [...this.connectSettlers.values()]) settleConnect();
  }
}
