import type { Location } from '../types/location';

export type LocationTreeNode = Pick<Location, 'id' | 'title' | 'parentLocationId'>;

export interface LocationBranch<T extends LocationTreeNode = Location> {
  location: T;
  children: LocationBranch<T>[];
}

function indexChildren<T extends LocationTreeNode>(locations: readonly T[]) {
  const childrenByParent = new Map<string, T[]>();
  for (const location of locations) {
    if (!location.parentLocationId) continue;
    const siblings = childrenByParent.get(location.parentLocationId) ?? [];
    siblings.push(location);
    childrenByParent.set(location.parentLocationId, siblings);
  }
  return childrenByParent;
}

export function buildLocationTree<T extends LocationTreeNode>(locations: readonly T[]): LocationBranch<T>[] {
  const ids = new Set(locations.map((location) => location.id));
  const childrenByParent = indexChildren(locations);
  const visited = new Set<string>();

  const buildBranch = (location: T): LocationBranch<T> | undefined => {
    if (visited.has(location.id)) return;
    visited.add(location.id);
    return {
      location,
      children: (childrenByParent.get(location.id) ?? []).flatMap((child) => buildBranch(child) ?? []),
    };
  };

  // A restricted list may contain a location whose parent the user can't see.
  const roots = locations.filter((location) => !location.parentLocationId || !ids.has(location.parentLocationId));
  const tree = roots.flatMap((location) => buildBranch(location) ?? []);
  // Keep old rows visible even if their links contain a cycle.
  tree.push(...locations.flatMap((location) => buildBranch(location) ?? []));
  return tree;
}

export function getLocationSubtreeIds(locations: Location[], rootId: string): Set<string> {
  const childrenByParent = indexChildren(locations);
  const ids = new Set<string>();
  const pending = [rootId];
  while (pending.length) {
    const id = pending.pop()!;
    if (ids.has(id)) continue;
    ids.add(id);
    for (const child of childrenByParent.get(id) ?? []) pending.push(child.id);
  }
  return ids;
}
