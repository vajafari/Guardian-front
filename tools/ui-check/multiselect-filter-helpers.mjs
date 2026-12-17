// Helpers for the grid's multi-select column filter (GridViewMultiSelectFilter): a trigger in the filter row that names
// the chosen values, and a floating list of checkboxes (value = the option's value) that is a `dialog` named like the
// trigger. Playwright's `selectOption` only works on a native select, so checks that filter a list column use these.
//   scope: the page, or a locator that holds the filter row (a dialog, a tab panel); label: the filter's accessible name
//   («فیلتر <ستون>», `gridView.filterColumn` filled with the column header).

const pageOf = (scope) => (typeof scope.page === 'function' ? scope.page() : scope);

/** The field that opens the list; named `label` while nothing is chosen and `label: chosen values` otherwise. */
export const filterTrigger = (scope, label) =>
  scope.locator(`button.grid-view-filter-trigger[aria-label="${label}"], button.grid-view-filter-trigger[aria-label^="${label}: "]`);

/** The open list (it is portalled to the page or to the dialog the grid is in). */
export const filterPanel = (scope, label) => pageOf(scope).getByRole('dialog', { name: label, exact: true });

export async function openFilter(scope, label) {
  const panel = filterPanel(scope, label);
  if (!await panel.isVisible()) {
    await filterTrigger(scope, label).click();
    await panel.waitFor();
  }
  return panel;
}

export async function closeFilter(scope, label) {
  const panel = filterPanel(scope, label);
  if (await panel.isVisible()) {
    await pageOf(scope).keyboard.press('Escape');
    await panel.waitFor({ state: 'hidden' });
  }
}

/** Ticks exactly the options whose value is in `values` (others are unticked), then closes the list. */
export async function setFilterValues(scope, label, values) {
  const panel = await openFilter(scope, label);
  const wanted = new Set(values.map(String));
  for (const box of await panel.locator('input[type=checkbox]').all()) {
    const value = await box.getAttribute('value');
    if (wanted.has(value) !== await box.isChecked()) await box.setChecked(wanted.has(value));
  }
  await closeFilter(scope, label);
}

/** The texts of the list's options (opens and closes it). */
export async function filterOptionTexts(scope, label) {
  const panel = await openFilter(scope, label);
  const texts = (await panel.locator('label:has(input[type=checkbox])').allInnerTexts()).map((text) => text.replace(/\s+/gu, ' ').trim());
  await closeFilter(scope, label);
  return texts;
}

/** What the field shows: the chosen labels, or the «همه» placeholder when nothing is chosen. */
export const filterSummary = async (scope, label) => (await filterTrigger(scope, label).innerText()).replace(/\s+/gu, ' ').trim();

/** How many values are chosen (the field's data attribute). */
export const filterCount = async (scope, label) => Number(await filterTrigger(scope, label).getAttribute('data-selected-count'));
