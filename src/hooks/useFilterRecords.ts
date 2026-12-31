import { useEffect, useState } from 'react';

/**
 * The records that a list filter of a grid offers, for example the buildings or the doors. They are read when the page opens, and again when
 * `revision` changes, so a page that adds or deletes such records raises it after each change. `read` must stay the same function from one
 * render to the next, such as a function of a service. When the records cannot be read, the filter keeps the choices it had: the grid itself
 * tells the user when the server does not answer.
 */
export function useFilterRecords<T>(read: () => Promise<readonly T[]>, revision = 0): readonly T[] {
  const [records, setRecords] = useState<readonly T[]>([]);

  useEffect(() => {
    let active = true;
    read().then((all) => {
      if (active) setRecords(all);
    }).catch(() => {});
    return () => { active = false; };
  }, [read, revision]);

  return records;
}
