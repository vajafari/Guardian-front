import { useState, type FormEvent } from 'react';

export interface FormTabsState<T extends string> {
  tabs: readonly T[];
  activeTab: T;
  setActiveTab: (tab: T) => void;
  tabId: (tab: T) => string;
  panelId: (tab: T) => string;
  /** The form's onInvalid: when the first invalid field is on a hidden tab, opens that tab and shows the field's message. */
  revealInvalidField: (event: FormEvent<HTMLFormElement>) => void;
}

/** State and element ids of the tabs of a form dialog; render them with FormTabList and FormTabPanel. */
export function useFormTabs<T extends string>(baseId: string, tabs: readonly T[]): FormTabsState<T> {
  const [chosenTab, setActiveTab] = useState<T>(tabs[0]);
  // A tab that the form no longer has gives way to the first one, so a panel is always open.
  const activeTab = tabs.includes(chosenTab) ? chosenTab : tabs[0];
  const tabId = (tab: T) => `${baseId}-tab-${tab}`;
  const panelId = (tab: T) => `${baseId}-panel-${tab}`;

  const revealInvalidField = (event: FormEvent<HTMLFormElement>) => {
    if (!(event.target instanceof HTMLElement)) return;
    const panel = event.target.closest('[role="tabpanel"]');
    const tab = tabs.find((candidate) => panelId(candidate) === panel?.id);
    if (!tab || tab === activeTab) return;
    // A field on a hidden tab cannot show its message; open its tab first.
    event.preventDefault();
    const firstInvalid = event.currentTarget.querySelector<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>(
      'input:invalid, select:invalid, textarea:invalid',
    );
    if (firstInvalid !== event.target) return;
    setActiveTab(tab);
    requestAnimationFrame(() => firstInvalid.reportValidity());
  };

  return { tabs, activeTab, setActiveTab, tabId, panelId, revealInvalidField };
}
