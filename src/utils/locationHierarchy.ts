import type { Location } from '../types/location';

export interface LocationBranch {
  location: Location;
  children: LocationBranch[];
}

function indexChildren(locations: Location[]) {
  const childrenByParent = new Map<string, Location[]>();
  for (const location of locations) {
    if (!location.parentLocationId) continue;
    const siblings = childrenByParent.get(location.parentLocationId) ?? [];
    siblings.push(location);
    childrenByParent.set(location.parentLocationId, siblings);
  }
  return childrenByParent;
}

export function buildLocationTree(locations: Location[]): LocationBranch[] {
  const ids = new Set(locations.map((location) => location.id));
  const childrenByParent = indexChildren(locations);
  const visited = new Set<string>();

  const buildBranch = (location: Location): LocationBranch | undefined => {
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
