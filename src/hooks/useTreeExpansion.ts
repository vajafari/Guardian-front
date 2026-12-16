import { useState } from 'react';

/** Which nodes of a tree are open: the last "expand all" / "collapse all", then the nodes toggled by hand after it. */
export interface TreeExpansionState {
  /** `undefined`: no such button was pressed, a node follows the tree's own default. */
  all?: boolean;
  byId: ReadonlyMap<string, boolean>;
}

const EMPTY: TreeExpansionState = { byId: new Map() };

/** Whether a value kept as the router state of a tree page is a `TreeExpansionState` (to start from the state a page left). */
export function isTreeExpansionState(value: unknown): value is TreeExpansionState {
  return typeof value === 'object' && value !== null && (value as TreeExpansionState).byId instanceof Map;
}

/**
 * Open/closed state of a tree that has a search box (buildings, locations).
 * Without a search it is the tree as the user left it. A search has its own state, started afresh with every change of the
 * searched text: a node with a match below it is open on its own, and expand all / collapse all / the arrows then act on the
 * found tree only — so closing everything in the browsed tree never hides a match from the next search, and clearing the
 * search brings the browsed tree back as it was.
 * @param searchKey the words searched for, '' when not searching
 */
export function useTreeExpansion(searchKey: string, initial?: TreeExpansionState) {
  const [browse, setBrowse] = useState<TreeExpansionState>(initial ?? EMPTY);
  const [search, setSearch] = useState<{ key: string; state: TreeExpansionState }>({ key: '', state: EMPTY });
  const searching = searchKey !== '';
  // A new text starts a new search: drop what was opened or closed in the previous one (adjusting state while rendering).
  if (search.key !== searchKey) setSearch({ key: searchKey, state: EMPTY });
  const active = searching ? (search.key === searchKey ? search.state : EMPTY) : browse;

  const change = (update: (current: TreeExpansionState) => TreeExpansionState) => {
    if (searching) setSearch((current) => ({ key: searchKey, state: update(current.key === searchKey ? current.state : EMPTY) }));
    else setBrowse(update);
  };

  return {
    /** The state to keep when leaving the page (what the user sees without a search). */
    browse,
    /**
     * @param matchBelow the node has a match below it (opens it while searching)
     * @param defaultOpen whether the node is open before anything was pressed, when not searching
     */
    isOpen: (id: string, matchBelow = false, defaultOpen = false) => active.byId.get(id) ?? active.all ?? (searching ? matchBelow : defaultOpen),
    set: (id: string, open: boolean) => change((current) => ({ ...current, byId: new Map(current.byId).set(id, open) })),
    setAll: (open: boolean) => change(() => ({ all: open, byId: new Map() })),
  };
}
