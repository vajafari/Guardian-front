// Helpers for the grid's multi-select column filter (GridViewMultiSelectFilter): a trigger in the filter row that says how many
// values are chosen, and a floating list of checkboxes (value = the option's value) that is a `dialog` named like the trigger. The
// ticks filter the grid only with Enter or «اعمال»; Escape drops them. Playwright's `selectOption` only works on a native select, so
// checks that filter a list column use these.
//   scope: the page, or a locator that holds the filter row (a dialog, a tab panel); label: the filter's accessible name
//   («فیلتر <ستون>», `gridView.filterColumn` filled with the column header).

const pageOf = (scope) => (typeof scope.page === 'function' ? scope.page() : scope);

/** The field that opens the list; named `label` while nothing is chosen and `label: N مورد` otherwise. */
export const filterTrigger = (scope, label) =>
  scope.locator(`button.grid-view-filter-trigger[aria-label="${label}"], button.grid-view-filter-trigger[aria-label^="${label}: "]`);

/** The whole field: the trigger and, while something is chosen, the X that clears it. */
export const filterField = (scope, label) => filterTrigger(scope, label).locator('xpath=..');

/** Clears the filter at once with the X of its field. */
export const clearFilter = (scope, label) => filterField(scope, label).locator('.grid-view-filter-clear').click();

/** The open list (it is portalled to the page or to the dialog the grid is in). */
export const filterPanel = (scope, label) => pageOf(scope).getByRole('dialog', { name: label, exact: true });

/**
 * Opens the list with the keyboard, because on a narrow screen the fixed column of the row buttons can lie over the field. The focus is in the
 * list when it returns, so the next key goes there.
 */
export async function openFilter(scope, label) {
  const panel = filterPanel(scope, label);
  if (!await panel.isVisible()) {
    await filterTrigger(scope, label).press('Enter');
    await panel.waitFor();
    await panel.evaluate((element) => new Promise((resolve) => {
      const look = () => (element.contains(document.activeElement) ? resolve() : requestAnimationFrame(look));
      look();
    }));
  }
  return panel;
}

/** Closes the list with Escape: ticks that were not applied are dropped. */
export async function closeFilter(scope, label) {
  const panel = filterPanel(scope, label);
  if (await panel.isVisible()) {
    await pageOf(scope).keyboard.press('Escape');
    await panel.waitFor({ state: 'hidden' });
  }
}

/** The options of the open list: { value, text, checked }. */
const optionsOf = (panel) => panel.locator('label:has(input[type=checkbox])').evaluateAll((labels) => labels.map((label) => {
  const box = label.querySelector('input');
  return { value: box.value, text: label.innerText.replace(/\s+/gu, ' ').trim(), checked: box.checked };
}));

/** Ticks exactly the options that `isWanted` accepts (others are unticked) in the open list; the grid is not filtered yet. */
export async function tickOptions(panel, isWanted) {
  for (const option of await optionsOf(panel)) {
    if (isWanted(option) !== option.checked) await panel.locator(`input[type=checkbox][value="${option.value}"]`).setChecked(!option.checked);
  }
}

/** Applies the ticks of the open list with Enter, which closes it. */
export async function applyFilter(scope, label) {
  const panel = filterPanel(scope, label);
  await panel.press('Enter');
  await panel.waitFor({ state: 'hidden' });
}

/** Ticks exactly the options whose value is in `values` (others are unticked) and applies them with Enter. */
export async function setFilterValues(scope, label, values) {
  const panel = await openFilter(scope, label);
  const wanted = new Set(values.map(String));
  await tickOptions(panel, ({ value }) => wanted.has(value));
  await applyFilter(scope, label);
}

/** Filters by every option whose text holds `text`, once the list has one («» = no filter): what a text filter finds by typing it. */
export async function setFilterText(scope, label, text) {
  const panel = await openFilter(scope, label);
  if (text) await panel.locator('label:has(input[type=checkbox])', { hasText: text }).first().waitFor();
  await tickOptions(panel, (option) => text !== '' && option.text.includes(text));
  await applyFilter(scope, label);
}

/** The options of the list (opens and closes it): their values and texts in order. */
export async function filterOptions(scope, label) {
  const options = await optionsOf(await openFilter(scope, label));
  await closeFilter(scope, label);
  return options;
}

/** The texts of the list's options (opens and closes it). */
export const filterOptionTexts = async (scope, label) => (await filterOptions(scope, label)).map(({ text }) => text);

/** What the field shows: how many values are chosen («۲ مورد»), or the «همه» placeholder when nothing is chosen. */
export const filterSummary = async (scope, label) => (await filterTrigger(scope, label).innerText()).replace(/\s+/gu, ' ').trim();

/** How many values are chosen (the field's data attribute). */
export const filterCount = async (scope, label) => Number(await filterTrigger(scope, label).getAttribute('data-selected-count'));
