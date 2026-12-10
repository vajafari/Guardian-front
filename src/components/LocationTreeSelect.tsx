import { useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { HiChevronDown, HiChevronRight } from 'react-icons/hi';
import { buildLocationTree, type LocationBranch, type LocationTreeNode } from '../utils/locationHierarchy';
import { Input } from './ui';

interface SelectBranch extends LocationBranch<LocationTreeNode> {
  children: SelectBranch[];
  descendantIds: string[];
}

function withDescendants(branch: LocationBranch<LocationTreeNode>): SelectBranch {
  const children = branch.children.map(withDescendants);
  return {
    location: branch.location,
    children,
    descendantIds: children.flatMap(({ location, descendantIds }) => [location.id, ...descendantIds]),
  };
}

function filterBranches(branches: SelectBranch[], query: string): SelectBranch[] {
  return branches.flatMap((branch) => {
    if (branch.location.title.toLocaleLowerCase().includes(query)) return [branch];
    const children = filterBranches(branch.children, query);
    return children.length ? [{ ...branch, children }] : [];
  });
}

interface LocationTreeSelectProps {
  locations: readonly LocationTreeNode[];
  selectedIds: readonly string[];
  onChange: (selected: string[]) => void;
}

interface ParentSelection {
  id: string;
  checked: boolean;
}

export function LocationTreeSelect({ locations, selectedIds, onChange }: LocationTreeSelectProps) {
  const { t } = useTranslation();
  const [query, setQuery] = useState('');
  const [expanded, setExpanded] = useState<ReadonlyMap<string, boolean>>(() => new Map());
  const firstClickSelection = useRef<ParentSelection | null>(null);
  const branches = useMemo(() => buildLocationTree(locations).map(withDescendants), [locations]);
  const search = query.trim().toLocaleLowerCase();
  const visibleBranches = search ? filterBranches(branches, search) : branches;
  const selected = new Set(selectedIds);
  const label = t('userGroups.fields.locations');

  const setSelected = (ids: readonly string[], checked: boolean, parent?: ParentSelection) => {
    const next = new Set(selected);
    for (const id of ids) {
      if (checked) next.add(id);
      else next.delete(id);
    }
    if (parent) {
      if (parent.checked) next.add(parent.id);
      else next.delete(parent.id);
    }
    onChange([...next]);
  };

  const renderBranches = (nodes: SelectBranch[], nested = false) => (
    <ul className={nested ? 'ms-3 border-s border-gray-200 ps-2 dark:border-gray-700 sm:ms-5' : 'space-y-1'}>
      {nodes.map(({ location: { id, title }, children, descendantIds }) => {
        const hasDescendants = descendantIds.length > 0;
        const allDescendantsSelected = descendantIds.every((childId) => selected.has(childId));
        const isExpanded = Boolean(search) || (expanded.get(id) ?? (!nested || descendantIds.some((childId) => selected.has(childId))));
        const hint = hasDescendants ? t('userGroups.locationTree.toggleDescendants') : undefined;
        const toggleDescendants = (parent?: ParentSelection) => setSelected(descendantIds, !allDescendantsSelected, parent);

        return (
          <li key={id}>
            <div className="flex items-center rounded px-1 py-1 select-none hover:bg-gray-50 dark:hover:bg-gray-700"
              title={hint}
              onMouseDown={hasDescendants ? (event) => {
                if (event.button === 0 && event.detail === 1) {
                  firstClickSelection.current = { id, checked: selected.has(id) };
                }
              } : undefined}
              onDoubleClick={hasDescendants ? () => {
                // A label or checkbox can change the parent before the double-click reaches the row.
                const parent = firstClickSelection.current;
                firstClickSelection.current = null;
                toggleDescendants(parent?.id === id ? parent : undefined);
              } : undefined}>
              <div className="flex min-w-0 flex-1 items-center gap-2">
                {children.length > 0 && !search ? (
                  <button type="button" className="grid size-7 shrink-0 place-items-center rounded text-gray-500 focus-visible:outline-2 focus-visible:outline-primary dark:text-gray-400"
                    aria-label={t(isExpanded ? 'locations.collapseBranch' : 'locations.expandBranch', { title })}
                    aria-expanded={isExpanded} onClick={() => setExpanded((current) => new Map(current).set(id, !isExpanded))}
                    onDoubleClick={(event) => event.stopPropagation()}>
                    {isExpanded ? <HiChevronDown aria-hidden="true" /> : <HiChevronRight className="rtl:rotate-180" aria-hidden="true" />}
                  </button>
                ) : <span aria-hidden="true" className="w-7 shrink-0" />}
                <label className="flex min-w-0 cursor-pointer items-start gap-2 py-1 text-sm">
                  <input type="checkbox" className="mt-0.5 shrink-0 accent-primary" checked={selected.has(id)}
                    aria-description={hint} aria-keyshortcuts={hasDescendants ? 'Shift+Enter' : undefined}
                    onChange={(event) => setSelected([id], event.target.checked)}
                    onKeyDown={(event) => {
                      if (hasDescendants && event.key === 'Enter' && event.shiftKey) {
                        event.preventDefault();
                        toggleDescendants();
                      }
                    }} />
                  <span className="min-w-0 [overflow-wrap:anywhere]">{title}</span>
                </label>
              </div>
            </div>
            {isExpanded && children.length > 0 && renderBranches(children, true)}
          </li>
        );
      })}
    </ul>
  );

  return (
    <fieldset id="userGroupLocations" className="min-w-0 rounded-lg border border-gray-200 px-3 pb-3 dark:border-gray-700 sm:col-span-2">
      <legend className="px-1 text-sm font-semibold">{label}</legend>
      {locations.length > 6 && (
        <Input type="search" value={query} onChange={(event) => setQuery(event.target.value)}
          aria-label={t('gridView.filterColumn', { column: label })} placeholder={t('gridView.filterPlaceholder')} className="mb-2" />
      )}
      {visibleBranches.length > 0 ? renderBranches(visibleBranches)
        : <p className="py-2 text-sm text-gray-500">{t('userGroups.noAccessOptions')}</p>}
      {selected.size > 0 && <p className="mt-2 text-xs text-gray-600 dark:text-gray-300">{t('common.selectedCount', { count: selected.size })}</p>}
    </fieldset>
  );
}
