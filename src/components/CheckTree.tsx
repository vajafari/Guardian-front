import { useId, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { HiChevronDown, HiChevronRight } from 'react-icons/hi';
import { matchesSearchTokens, toSearchTokens } from '../utils/searchText';
import { LocationTreeExpandButtons } from './LocationTreeExpandButtons';
import { TreeSearchBox } from './TreeSearchBox';
import { Alert, Spinner } from './ui';

/** A node of a checkbox tree. */
export interface CheckTreeNode {
  id: string;
  label: string;
  /** A second, smaller text after the label (a floor number, a building). It is searched too. */
  detail?: string;
  /**
   * false: a heading of its children only (an elevator above its floors). Its checkbox shows whether all / some of the
   * children are chosen and chooses or clears them all; the node itself is never in the choice. Default true.
   */
  selectable?: boolean;
  children: readonly CheckTreeNode[];
}

interface CheckTreeProps {
  /** Id of the fieldset (forms and checks find the tree by it). */
  id: string;
  label: string;
  nodes: readonly CheckTreeNode[];
  selectedIds: readonly string[];
  onChange: (selected: string[]) => void;
  /** Shows the choice without changing it; the tree can still be searched and opened. */
  readOnly?: boolean;
  isLoading?: boolean;
  /** Shown when there is nothing to choose from. */
  emptyText: string;
  /** A warning above the tree, e.g. when a list could not be loaded. */
  notice?: string | null;
  /** Name and placeholder of the search box, naming what is searched (default «جست‌وجو در فهرست»). */
  searchLabel?: string;
}

interface Branch {
  node: CheckTreeNode;
  children: Branch[];
  /** Selectable ids below this node. */
  descendantIds: string[];
}

function toBranch(node: CheckTreeNode): Branch {
  const children = node.children.map(toBranch);
  return {
    node,
    children,
    descendantIds: children.flatMap((child) => [...(child.node.selectable === false ? [] : [child.node.id]), ...child.descendantIds]),
  };
}

/** A branch stays whole when it matches; otherwise only its children that match (or lead to a match) stay. */
function filterBranches(branches: readonly Branch[], tokens: readonly string[]): Branch[] {
  return branches.flatMap((branch) => {
    if (matchesSearchTokens(`${branch.node.label} ${branch.node.detail ?? ''}`, tokens)) return [branch];
    const children = filterBranches(branch.children, tokens);
    return children.length ? [{ ...branch, children }] : [];
  });
}

const branchIds = (branches: readonly Branch[]): string[] =>
  branches.flatMap((branch) => (branch.children.length ? [branch.node.id, ...branchIds(branch.children)] : []));

/**
 * The one checkbox tree of the app (locations, elevator floors): a titled frame, one toolbar row — the search box at the
 * start (always there, Persian/Arabic-tolerant via `utils/searchText`), «expand all» / «collapse all» at the end —, the tree,
 * and «N selected» under it. A top branch opens on its own, a deeper one when something below it is chosen; a search opens
 * every branch that leads to a match. A selectable parent with children is chosen alone; a double click (or Shift+Enter on
 * its checkbox) chooses or clears it with everything below it.
 */
export function CheckTree({ id, label, nodes, selectedIds, onChange, readOnly = false, isLoading = false, emptyText, notice, searchLabel }: CheckTreeProps) {
  const { t } = useTranslation();
  const labelPrefix = useId();
  const [query, setQuery] = useState('');
  const [expanded, setExpanded] = useState<ReadonlyMap<string, boolean>>(() => new Map());
  const branches = useMemo(() => nodes.map(toBranch), [nodes]);
  const expandableIds = useMemo(() => branchIds(branches), [branches]);
  const tokens = toSearchTokens(query);
  const searching = tokens.length > 0;
  const visibleBranches = searching ? filterBranches(branches, tokens) : branches;
  const selected = new Set(selectedIds);

  /** `path`: the branches above the changed node. They stay open when its last chosen node is cleared. */
  const setSelected = (ids: readonly string[], checked: boolean, path: readonly string[]) => {
    if (readOnly) return;
    setExpanded((current) => new Map([...path.map((branchId) => [branchId, true] as const), ...current]));
    const next = new Set(selected);
    for (const nodeId of ids) {
      if (checked) next.add(nodeId);
      else next.delete(nodeId);
    }
    onChange([...next]);
  };

  const renderBranches = (list: readonly Branch[], path: readonly string[] = []) => (
    <ul className={path.length ? 'ms-3 border-s border-gray-200 ps-2 dark:border-gray-700 sm:ms-5' : 'space-y-1'}>
      {list.map(({ node, children, descendantIds }) => {
        const selectable = node.selectable !== false;
        const hasDescendants = descendantIds.length > 0;
        const chosenBelow = descendantIds.filter((childId) => selected.has(childId)).length;
        const isExpanded = searching || (expanded.get(node.id) ?? (!path.length || chosenBelow > 0));
        // A heading node shows all / some / none of its children; a selectable one shows itself.
        const checked = selectable ? selected.has(node.id) : hasDescendants && chosenBelow === descendantIds.length;
        const indeterminate = !selectable && chosenBelow > 0 && chosenBelow < descendantIds.length;
        const branchIdsToToggle = selectable ? [node.id, ...descendantIds] : descendantIds;
        const allBranchChosen = branchIdsToToggle.every((nodeId) => selected.has(nodeId));
        const toggleBranch = () => setSelected(branchIdsToToggle, !allBranchChosen, [...path, node.id]);
        const hint = selectable && hasDescendants && !readOnly ? t('checkTree.toggleBranch') : undefined;
        const labelId = `${labelPrefix}-${node.id}`;

        return (
          <li key={node.id} data-tree-node={node.id} role={children.length ? 'group' : undefined} aria-labelledby={children.length ? labelId : undefined}>
            <div className="flex items-center rounded px-1 py-0.5 select-none hover:bg-gray-50 dark:hover:bg-gray-700/50" title={hint}
              onDoubleClick={hint ? toggleBranch : undefined}>
              {children.length > 0 && !searching ? (
                <button type="button" className="grid size-7 shrink-0 place-items-center rounded text-gray-500 focus-visible:outline-2 focus-visible:outline-primary dark:text-gray-400"
                  aria-label={t(isExpanded ? 'locations.collapseBranch' : 'locations.expandBranch', { title: node.label })}
                  aria-expanded={isExpanded} onClick={() => setExpanded((current) => new Map(current).set(node.id, !isExpanded))}
                  onDoubleClick={(event) => event.stopPropagation()}>
                  {isExpanded ? <HiChevronDown aria-hidden="true" /> : <HiChevronRight className="rtl:rotate-180" aria-hidden="true" />}
                </button>
              ) : <span aria-hidden="true" className="w-7 shrink-0" />}
              <label className={`flex min-w-0 items-start gap-2 py-1 text-sm ${readOnly ? '' : 'cursor-pointer'}`}>
                <input type="checkbox" className="mt-0.5 shrink-0 accent-primary" checked={checked} disabled={readOnly || (!selectable && !hasDescendants)}
                  ref={(input) => {
                    if (input) input.indeterminate = indeterminate;
                  }}
                  aria-description={hint} aria-keyshortcuts={hint ? 'Shift+Enter' : undefined}
                  onChange={(event) => (selectable ? setSelected([node.id], event.target.checked, path) : toggleBranch())}
                  onKeyDown={(event) => {
                    if (hint && event.key === 'Enter' && event.shiftKey) {
                      event.preventDefault();
                      toggleBranch();
                    }
                  }} />
                <span id={labelId} className={`min-w-0 [overflow-wrap:anywhere] ${selectable ? '' : 'font-semibold text-gray-900 dark:text-gray-100'}`}>
                  <bdi>{node.label}</bdi>
                  {node.detail && ' '}
                  {node.detail && <span className="ms-1 text-xs font-normal text-gray-500 tabular-nums dark:text-gray-400"><bdi>{node.detail}</bdi></span>}
                </span>
              </label>
            </div>
            {isExpanded && children.length > 0 && renderBranches(children, [...path, node.id])}
          </li>
        );
      })}
    </ul>
  );

  return (
    <fieldset id={id} aria-busy={isLoading || undefined} className="min-w-0 rounded-lg border border-gray-200 px-3 pb-3 dark:border-gray-700">
      <legend className="px-1 text-sm font-semibold">{label}</legend>
      {notice && <Alert type="warning" showIcon className="mb-3 mt-1">{notice}</Alert>}
      {/* One row: the search box at the start, expand all / collapse all at the end (hidden while searching). */}
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <TreeSearchBox value={query} label={searchLabel ?? t('checkTree.search')} clearLabel={t('checkTree.clearSearch')} className="w-full sm:w-64"
          onChange={setQuery} />
        {!searching && expandableIds.length > 0 && (
          <LocationTreeExpandButtons className=""
            onExpandAll={() => setExpanded(new Map(expandableIds.map((branchId) => [branchId, true])))}
            onCollapseAll={() => setExpanded(new Map(expandableIds.map((branchId) => [branchId, false])))} />
        )}
      </div>
      {isLoading ? (
        <div className="flex justify-center py-6"><Spinner size={24} /></div>
      ) : nodes.length === 0 ? (
        <p className="py-3 text-center text-sm text-gray-500 dark:text-gray-400">{emptyText}</p>
      ) : visibleBranches.length === 0 ? (
        <p className="py-3 text-center text-sm text-gray-500 dark:text-gray-400" role="status">{t('checkTree.noMatch')}</p>
      ) : renderBranches(visibleBranches)}
      {selected.size > 0 && <p className="mt-2 text-xs text-gray-600 dark:text-gray-300">{t('common.selectedCount', { count: selected.size })}</p>}
    </fieldset>
  );
}
