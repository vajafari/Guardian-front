// Helpers for SearchableSelect (components/SearchableSelect.tsx) — the drop-down of lists read from the database. Its button
// carries the field id and the chosen value in data-value; the list opens in a portal under <body> as role=listbox with
// role=option items (data-value on each). Use these instead of Playwright's selectOption, which only works on a native select.

/** The open list of the field (any open SearchableSelect list on the page; only one is open at a time). */
export function openList(page) {
  return page.locator('[role=listbox]:has([role=option][data-value])').last();
}

/** Opens a field identified by a selector inside the scope or by its locator. */
export async function openSelect(scope, selector) {
  const page = scope.page ? scope.page() : scope;
  const button = typeof selector === 'string' ? scope.locator(selector) : selector;
  if (await button.getAttribute('aria-expanded') !== 'true') await button.click();
  const list = page.locator('[role=listbox]').last();
  await list.waitFor();
  return list;
}

/**
 * Chooses an option: `{ value }` (the option's value), `{ label }` (its exact text), `{ index }` (0 = the first real option,
 * the empty choice not counted) or `{ search, label }` (types `search` in the list's search box first).
 */
export async function chooseOption(scope, selector, { value, label, index, search }) {
  const page = scope.page ? scope.page() : scope;
  const list = await openSelect(scope, selector);
  if (search !== undefined) await page.getByRole('combobox').last().fill(search);
  let option;
  if (value !== undefined) option = list.locator(`[role=option][data-value="${value}"]`);
  else if (label !== undefined) option = list.getByRole('option', { name: label, exact: true });
  else option = list.locator('[role=option]:not([data-value=""])').nth(index ?? 0);
  await option.scrollIntoViewIfNeeded();
  await option.click();
  await list.waitFor({ state: 'detached' });
}

/** The chosen value of the field (data-value of its button). */
export function selectedValue(scope, selector) {
  return scope.locator(selector).getAttribute('data-value');
}

/** The texts of the field's real options (the empty choice not included); opens and closes the list. */
export async function optionTexts(scope, selector) {
  const page = scope.page ? scope.page() : scope;
  const list = await openSelect(scope, selector);
  const texts = await list.locator('[role=option]:not([data-value=""])').evaluateAll((items) =>
    items.map((item) => item.querySelector('span > span')?.textContent?.trim() ?? item.textContent.trim()));
  await page.keyboard.press('Escape');
  await list.waitFor({ state: 'detached' });
  return texts;
}

/** The values of the field's real options; opens and closes the list. */
export async function optionValues(scope, selector) {
  const page = scope.page ? scope.page() : scope;
  const list = await openSelect(scope, selector);
  const values = await list.locator('[role=option]:not([data-value=""])').evaluateAll((items) => items.map((item) => item.dataset.value));
  await page.keyboard.press('Escape');
  await list.waitFor({ state: 'detached' });
  return values;
}

/** Waits until the field lists at least `min` options (data-option-count on its button). */
export async function waitForOptions(scope, selector, min = 1, timeout = 15000) {
  const button = scope.locator(selector);
  await button.waitFor({ state: 'attached', timeout });
  await button.evaluate((element, [least, ms]) => new Promise((resolve, reject) => {
    const started = Date.now();
    const poll = () => {
      if (Number(element.dataset.optionCount) >= least) resolve();
      else if (Date.now() - started > ms) reject(new Error(`only ${element.dataset.optionCount} options`));
      else setTimeout(poll, 100);
    };
    poll();
  }), [min, timeout]);
}

/** Waits until the field offers an option with this exact text. */
export async function waitForOptionText(scope, selector, text, timeout = 15000) {
  const started = Date.now();
  for (;;) {
    if ((await optionTexts(scope, selector)).includes(text)) return;
    if (Date.now() - started > timeout) throw new Error(`no option «${text}» in ${selector}`);
    await new Promise((resolve) => setTimeout(resolve, 300));
  }
}

/** The text on the field's button: the chosen option's label, or the placeholder. */
export async function selectedLabel(scope, selector) {
  return (await scope.locator(selector).locator('span').first().innerText()).trim();
}

/** The hidden input that carries a required field's native validity (null when the field is not required). */
function requiredInput(scope, selector) {
  return scope.locator(selector).locator('xpath=following-sibling::input[@aria-hidden="true"][1]');
}
export async function isRequired(scope, selector) {
  return await requiredInput(scope, selector).count() === 1;
}
/** False when the field is required and empty (what the browser would refuse on submit). */
export async function isValid(scope, selector) {
  const input = requiredInput(scope, selector);
  return await input.count() === 0 || input.evaluate((element) => element.validity.valid);
}
export async function validationMessage(scope, selector) {
  const input = requiredInput(scope, selector);
  return await input.count() === 0 ? '' : input.evaluate((element) => element.validationMessage);
}

/** The field's real options as { value, text }; opens and closes the list. */
export async function optionEntries(scope, selector) {
  const page = scope.page ? scope.page() : scope;
  const list = await openSelect(scope, selector);
  const entries = await list.locator('[role=option]:not([data-value=""])').evaluateAll((items) =>
    items.map((item) => ({ value: item.dataset.value, text: (item.querySelector('span > span')?.textContent ?? item.textContent).trim() })));
  await page.keyboard.press('Escape');
  await list.waitFor({ state: 'detached' });
  return entries;
}
