// Helpers for the grid pickers of readers, plate cameras, elevators and doors (components/EquipmentPicker, which uses PickerField and
// PickerDialog) in UI checks. `button` is the locator of the field's open button: it has the id of the field and is described by the choice.
import { fill, gridRow } from './access-world.mjs';
import { pickerDialog } from './person-picker-helpers.mjs';

/** What the field shows: the title and the second line of the choice, a count, or the text of an empty field. */
export async function pickerText(button) {
  const summary = button.page().locator(`[id="${await button.getAttribute('aria-describedby')}"]`);
  return (await summary.innerText()).replace(/\s+/gu, ' ').trim();
}

/** The message of a required field that is empty; an empty text when the browser would let it through. */
export const pickerMessage = (button) => button.evaluate((element) =>
  element.closest('.relative').querySelector('input[aria-hidden="true"]')?.validationMessage ?? '');

/** The × beside the choice of a field that may stay empty. */
export const clearButton = (button, t, name) => button.locator('xpath=ancestor::div[contains(@class, "relative")][1]')
  .getByRole('button', { name: fill(t.picker.clear, { name }), exact: true });

/** The dialog `opener` opens, named `title`, with its rows read. */
export async function openPicker(opener, title) {
  await opener.click();
  const picker = pickerDialog(opener.page(), title);
  await picker.locator('tr.grid-view-row').first().waitFor();
  return picker;
}

/** The tick «only the ones that can be chosen». It is on when the picker opens, and it is there only when some rows cannot be chosen. */
export const selectableOnly = (picker, t) => picker.locator('label', { hasText: t.equipmentPicker.selectableOnly.split(' (')[0] }).locator('input');

/** The message in the footer that says why the clicked row cannot be chosen. */
export const refusal = (picker) => picker.locator('.alert');

/** Narrows the picker to one title and returns the row. The rows are in the browser, so there is no request to wait for. */
export async function findRecord(picker, t, name) {
  const box = picker.getByLabel(fill(t.gridView.filterColumn, { column: t.devices.fields.title }), { exact: true });
  await box.fill(name);
  await box.press('Enter');
  const row = gridRow(picker, name);
  await row.waitFor();
  return row;
}

export async function confirmPicker(picker, t) {
  await picker.getByRole('button', { name: t.common.confirmTitle, exact: true }).click();
  await picker.waitFor({ state: 'detached' });
}

/** Opens the field, ticks these records besides the ones that are chosen (in single mode the last one stays) and confirms. */
export async function chooseRecords(button, t, title, ...names) {
  const picker = await openPicker(button, title);
  for (const name of names) await (await findRecord(picker, t, name)).locator('input.grid-view-checkbox').check();
  await confirmPicker(picker, t);
}
