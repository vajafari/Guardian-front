import { HttpTransportType, HubConnectionBuilder, LogLevel, type HubConnection, type IHttpConnectionOptions } from '@microsoft/signalr';
import { httpClient } from './httpClient';
import { API_BASE_URL, LIVE_EVENTS_HUB, PING_ENDPOINTS } from './config';
import { getToken } from './tokenStorage';
import type { LiveTrafficStatus, TrafficMessage } from '../types/trafficMonitoring';

/** The hub's message for a traffic that was let in or refused. */
const TRAFFIC_MESSAGE = 'transferIoEvent';
const KEEP_ONLINE_INTERVAL_MS = 10 * 60_000;
/** A short pause at first (the server restarts, the network blinks), a longer one when it stays away. */
const RETRY_DELAY_MS = 3_000;
const LONG_RETRY_DELAY_MS = 10_000;
const SHORT_RETRIES = 10;

/**
 * The ways to the hub, tried in this order. A WebSocket is signed in by the session cookie, because a browser cannot put the token header
 * on it. The browser sends that cookie only when the page and the API are on the same site; otherwise polling, which carries the header,
 * brings the same messages.
 */
const TRANSPORTS: readonly IHttpConnectionOptions[] = [
  { transport: HttpTransportType.WebSockets, skipNegotiation: true },
  { transport: HttpTransportType.LongPolling, accessTokenFactory: () => getToken() ?? '' },
];

/** Marks the user as online; with an expired token it also renews the token and the session cookie (`httpClient`). */
async function keepMeOnline(): Promise<void> {
  await httpClient.get(PING_ENDPOINTS.keepMeOnline);
}

interface LiveTrafficHandlers {
  onTraffic: (message: TrafficMessage) => void;
  onStatusChange: (status: LiveTrafficStatus) => void;
}

/**
 * Listens to the traffics of the buildings that the user may see, until the returned function is called. A lost connection is made again
 * by itself, forever. What happened while it was away is not sent later: read the last traffics again whenever the status becomes `live`.
 */
export function startLiveTraffic({ onTraffic, onStatusChange }: LiveTrafficHandlers): () => void {
  let isStopped = false;
  let connection: HubConnection | null = null;
  let endPause = () => {};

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
    const closed = new Promise<void>((resolve) => { hub.onclose(() => resolve()); });
    connection = hub;
    await hub.start();
    return { closed };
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
      const live = await keepMeOnline().then(connectAnyWay).catch(() => null);
      if (isStopped) {
        // Stopped while it was connecting: the connection that has just been made is closed too.
        void connection?.stop();
        return;
      }
      if (live) {
        failures = 0;
        onStatusChange('live');
        await live.closed;
        if (isStopped) return;
      } else {
        failures += 1;
      }
      onStatusChange('offline');
      await pause(failures <= SHORT_RETRIES ? RETRY_DELAY_MS : LONG_RETRY_DELAY_MS);
    }
  };
  void run();

  const keepOnlineTimer = setInterval(() => { keepMeOnline().catch(() => undefined); }, KEEP_ONLINE_INTERVAL_MS);

  return () => {
    isStopped = true;
    clearInterval(keepOnlineTimer);
    endPause();
    void connection?.stop();
  };
}
