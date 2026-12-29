import { isAxiosError } from 'axios';
import {
  HttpTransportType,
  HubConnectionBuilder,
  HubConnectionState,
  LogLevel,
  type HubConnection,
  type IHttpConnectionOptions,
} from '@microsoft/signalr';
import { httpClient, renewSession } from './httpClient';
import { API_BASE_URL, LIVE_EVENTS_HUB, PING_ENDPOINTS, REQUEST_TIMEOUT_MS } from './config';
import { getToken } from './tokenStorage';
import type { LiveTrafficStatus, TrafficMessage } from '../types/trafficMonitoring';

/** The hub's message for a traffic that was let in or refused. */
const TRAFFIC_MESSAGE = 'transferIoEvent';
/** A short pause at first (the server restarts, the network blinks), a longer one when it stays away. */
const RETRY_DELAY_MS = 3_000;
const LONG_RETRY_DELAY_MS = 10_000;
const SHORT_RETRIES = 10;
/** A connection that is lost sooner than this is a failed try too, so a server that closes every new one is not asked without a pause. */
const SETTLED_CONNECTION_MS = 10_000;
/** How often an open connection is looked after (`lookAfter`): soon after it was made and after a failure, otherwise now and then. */
const UPKEEP_SOON_MS = 30_000;
const UPKEEP_INTERVAL_MS = 10 * 60_000;
/** Without a WebSocket: how often the server is asked whether it is still there (`checkServer`), and how long it has for the answer. */
const HEARTBEAT_INTERVAL_MS = 20_000;
const HEARTBEAT_TIMEOUT_MS = 10_000;
const KEEP_AWAKE_LOCK = 'guardian-live-traffic';

/**
 * The ways to the hub, tried in this order. A WebSocket is signed in by the session cookie, because a browser cannot put the token header
 * on it. The browser sends that cookie only when the page and the API are on the same site; otherwise polling, which carries the header,
 * brings the same messages.
 */
const TRANSPORTS: readonly IHttpConnectionOptions[] = [
  { transport: HttpTransportType.WebSockets, timeout: REQUEST_TIMEOUT_MS },
  { transport: HttpTransportType.LongPolling, timeout: REQUEST_TIMEOUT_MS, accessTokenFactory: () => getToken() ?? '' },
];

interface LiveTrafficHandlers {
  onTraffic: (message: TrafficMessage) => void;
  onStatusChange: (status: LiveTrafficStatus) => void;
}

/**
 * Listens to the traffics of the buildings that the user may see, until the returned function is called. The page may stay open for weeks:
 * the connection never ends with the user's sign-in (`lookAfter`), and a lost one (the server restarts, the network is away) is made again
 * by itself, forever. A heartbeat finds a dead one: SignalR's own on a WebSocket, within 30 seconds, otherwise `checkServer`, within a minute.
 * What happened while it was away is not sent later: read the last traffics again whenever the status becomes `live`.
 */
export function startLiveTraffic({ onTraffic, onStatusChange }: LiveTrafficHandlers): () => void {
  let isStopped = false;
  let connection: HubConnection | null = null;
  let upkeepTimer: ReturnType<typeof setTimeout> | undefined;
  let heartbeatTimer: ReturnType<typeof setInterval> | undefined;
  let endPause = () => {};
  let letSleep = () => {};

  const pause = (delay: number) => new Promise<void>((resolve) => {
    const timer = setTimeout(resolve, delay);
    endPause = () => {
      clearTimeout(timer);
      resolve();
    };
  });

  /** Connects one way; the answer is another promise, which ends when that connection is lost. */
  const connect = async (options: IHttpConnectionOptions) => {
    const hub = new HubConnectionBuilder().withUrl(`${API_BASE_URL}${LIVE_EVENTS_HUB}`, options).configureLogging(LogLevel.None).build();
    hub.on(TRAFFIC_MESSAGE, onTraffic);
    const closed = new Promise<void>((resolve) => {
      hub.onclose(() => {
        clearTimeout(upkeepTimer);
        clearInterval(heartbeatTimer);
        resolve();
      });
    });
    connection = hub;
    await hub.start();
    upkeepTimer = setTimeout(() => { void lookAfter(hub); }, UPKEEP_SOON_MS);
    if (options.transport === HttpTransportType.LongPolling) heartbeatTimer = setInterval(() => { void checkServer(hub); }, HEARTBEAT_INTERVAL_MS);
    return { closed };
  };

  /** Without a WebSocket SignalR has no heartbeat: on a dead network it would wait for ever, and the page would still say that it is live. */
  const checkServer = async (hub: HubConnection) => {
    const isThere = await httpClient.get(PING_ENDPOINTS.keepMeOnline, { timeout: HEARTBEAT_TIMEOUT_MS })
      .then(() => true, (error: unknown) => isAxiosError(error) && error.response !== undefined);
    if (!isThere) await hub.stop();
  };

  /**
   * The server closes a connection when the sign-in it was made with ends. So the session is renewed long before that, and the open
   * connection takes the new sign-in over without a break. The server also forgets a user who has not been heard of for some days.
   */
  const lookAfter = async (hub: HubConnection) => {
    let delay = UPKEEP_SOON_MS;
    try {
      await renewSession();
      const secondsLeft = await hub.refreshAuthentication().catch(() => null);
      await httpClient.get(PING_ENDPOINTS.keepMeOnline);
      // The server answers, but not for this connection: someone else has signed in, or the user may not listen any more. A new one is made.
      if (secondsLeft === null) await hub.stop();
      else delay = Math.min(UPKEEP_INTERVAL_MS, (secondsLeft ?? Infinity) * 500);
    } catch {
      // The server does not answer now. The connection goes on, and this is tried again soon.
    }
    if (hub.state === HubConnectionState.Connected) upkeepTimer = setTimeout(() => { void lookAfter(hub); }, delay);
  };

  const connectAnyWay = async () => {
    for (const options of TRANSPORTS) {
      if (isStopped) return null;
      try {
        return await connect(options);
      } catch {
        // The next way.
      }
    }
    return null;
  };

  const run = async () => {
    let failures = 0;
    onStatusChange('connecting');
    while (!isStopped) {
      // A new sign-in for every connection: it lives as long as possible, and the cookie is surely the one of this user.
      const live = await renewSession().then(connectAnyWay).catch(() => null);
      if (isStopped) {
        // Stopped while it was connecting: the connection that has just been made is closed too.
        void connection?.stop();
        return;
      }
      if (live) {
        const openedAt = performance.now();
        onStatusChange('live');
        await live.closed;
        if (isStopped) return;
        onStatusChange('connecting');
        if (performance.now() - openedAt > SETTLED_CONNECTION_MS) {
          failures = 0;
          continue;
        }
      } else {
        onStatusChange('offline');
      }
      failures += 1;
      await pause(failures <= SHORT_RETRIES ? RETRY_DELAY_MS : LONG_RETRY_DELAY_MS);
    }
  };
  void run();

  // The network is back, or someone looks at the page again: the next try is made at once.
  const tryNow = () => endPause();
  window.addEventListener('online', tryNow);
  document.addEventListener('visibilitychange', tryNow);

  // A browser puts a tab in the background to sleep, which cuts the connection, but not one that holds a lock. Locks exist only on https.
  const isListening = new Promise<void>((resolve) => { letSleep = resolve; });
  void navigator.locks?.request(KEEP_AWAKE_LOCK, { mode: 'shared' }, () => isListening);

  return () => {
    isStopped = true;
    window.removeEventListener('online', tryNow);
    document.removeEventListener('visibilitychange', tryNow);
    letSleep();
    endPause();
    void connection?.stop();
  };
}
