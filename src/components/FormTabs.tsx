import type { KeyboardEvent, ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import type { FormTabsState } from '../hooks/useFormTabs';

/** The tab strip of a form dialog, labelled by the dialog title (`labelledBy`); arrow keys follow the reading direction. Tabs that do not fit scroll sideways. */
export function FormTabList<T extends string>({ state, labelledBy, label }: {
  state: FormTabsState<T>;
  labelledBy: string;
  label: (tab: T) => string;
}) {
  const { i18n } = useTranslation();
  const { tabs, activeTab, setActiveTab, tabId, panelId } = state;

  const navigate = (event: KeyboardEvent<HTMLButtonElement>, tab: T) => {
    const index = tabs.indexOf(tab);
    const forward = i18n.dir() === 'rtl' ? 'ArrowLeft' : 'ArrowRight';
    let target: T;
    switch (event.key) {
      case 'ArrowLeft':
      case 'ArrowRight':
        target = tabs[(index + (event.key === forward ? 1 : tabs.length - 1)) % tabs.length];
        break;
      case 'Home':
        target = tabs[0];
        break;
      case 'End':
        target = tabs[tabs.length - 1];
        break;
      default:
        return;
    }
    event.preventDefault();
    setActiveTab(target);
    document.getElementById(tabId(target))?.focus();
  };

  return (
    <div role="tablist" aria-labelledby={labelledBy} className="mb-4 flex shrink-0 gap-1 overflow-x-auto border-b border-gray-200 dark:border-gray-700">
      {tabs.map((tab) => (
        <button key={tab} type="button" role="tab" id={tabId(tab)} aria-controls={panelId(tab)}
          aria-selected={activeTab === tab} tabIndex={activeTab === tab ? 0 : -1}
          className="rounded-t-md border-b-2 border-transparent px-3 py-2 text-sm font-medium text-gray-600 hover:bg-gray-50 focus-visible:outline-2 focus-visible:outline-primary aria-selected:border-primary aria-selected:text-primary dark:text-gray-300 dark:hover:bg-gray-700"
          onClick={() => setActiveTab(tab)} onKeyDown={(event) => navigate(event, tab)}>
          {label(tab)}
        </button>
      ))}
    </div>
  );
}

/** Hidden tabs stay mounted. Set scroll to false when the panel has its own scroll region. */
export function FormTabPanel<T extends string>({ state, tab, busy, scroll = true, children }: {
  state: FormTabsState<T>;
  tab: T;
  busy?: boolean;
  scroll?: boolean;
  children: ReactNode;
}) {
  return (
    <div id={state.panelId(tab)} role="tabpanel" aria-labelledby={state.tabId(tab)} hidden={state.activeTab !== tab}
      aria-busy={busy || undefined} className={`min-h-0 flex-1 ${scroll ? 'overflow-y-auto pe-1' : 'overflow-clip'}`}>
      {children}
    </div>
  );
}
