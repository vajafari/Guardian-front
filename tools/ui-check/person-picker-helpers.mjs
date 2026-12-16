// Helpers for the person picker (PersonPickerField → PersonPickerDialog) in UI checks.

/** The picker dialog with the given title. */
export const pickerDialog = (page, title) => page.getByRole('dialog', { name: title, exact: true });

/** The grid row of a person ({ first, last }) in the picker; cells are matched separately (the row text has no spaces). */
export const personRowIn = (picker, person) => picker.locator('tr.grid-view-row')
  .filter({ has: picker.page().locator('td', { hasText: person.first }) })
  .filter({ has: picker.page().locator('td', { hasText: person.last }) });

/** Searches the picker for a person by last name and waits for the row. */
export async function findPerson(picker, t, person) {
  const search = picker.getByLabel(t.persons.searchPlaceholder, { exact: true });
  await search.fill(person.last);
  await search.press('Enter'); // the search box is searched on Enter
  const row = personRowIn(picker, person);
  await row.first().waitFor({ timeout: 15000 });
  return row.first();
}

/**
 * Opens the picker with `opener`, ticks each person ({ first, last }) and confirms (unless confirm is false: the picker is
 * returned open).
 */
export async function choosePeople(page, t, opener, title, people, { confirm = true } = {}) {
  await opener.click();
  const picker = pickerDialog(page, title);
  await picker.waitFor();
  for (const person of people) {
    const row = await findPerson(picker, t, person);
    await row.locator('input.grid-view-checkbox').check();
  }
  if (!confirm) return picker;
  await picker.getByRole('button', { name: t.common.confirmTitle, exact: true }).click();
  await picker.waitFor({ state: 'detached' });
  return null;
}
