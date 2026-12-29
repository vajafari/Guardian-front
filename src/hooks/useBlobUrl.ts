import { useEffect, useState } from 'react';

type BlobLoader = () => Promise<Blob | null>;

export interface BlobUrl {
  /** `none`: there is nothing to load, or the server has no such file. */
  status: 'loading' | 'ready' | 'none' | 'failed';
  url: string | null;
}

/**
 * The object URL of a file that is read with the user's token (an `<img src>` cannot carry it), freed when the component goes away or
 * another file is asked for. `load` must stay the same function while the same file is wanted (`useMemo`); null reads nothing.
 */
export function useBlobUrl(load: BlobLoader | null): BlobUrl {
  // Kept with the loader it came from, so another file never shows the previous one.
  const [loaded, setLoaded] = useState<(BlobUrl & { load: BlobLoader }) | null>(null);

  useEffect(() => {
    if (!load) return;
    let isCurrent = true;
    let url: string | null = null;
    load().then((blob) => {
      if (!isCurrent) return;
      url = blob && URL.createObjectURL(blob);
      setLoaded({ load, status: url ? 'ready' : 'none', url });
    }).catch(() => {
      if (isCurrent) setLoaded({ load, status: 'failed', url: null });
    });
    return () => {
      isCurrent = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [load]);

  if (!load) return { status: 'none', url: null };
  return loaded?.load === load ? loaded : { status: 'loading', url: null };
}
