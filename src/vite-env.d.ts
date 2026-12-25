/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_API_BASE_URL: string;
  /** IANA zone of the backend server's local time (zone-less date-times from the API). Default Asia/Tehran. */
  readonly VITE_SERVER_TIME_ZONE?: string;
  /** "true" once the backend takes UTC instants (`Z`); otherwise instants are sent as the server's wall time. */
  readonly VITE_API_ACCEPTS_UTC?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
