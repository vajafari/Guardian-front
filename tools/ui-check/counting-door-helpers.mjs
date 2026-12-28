// Helpers for the counting fields (components/CountingDoorFields: «درب‌های شمارش», «نوع تردد») of the temporary access and the
// space form. `field` is the selector of the doors drop-down, whose list opens inside the form.

/** A door by its board and title, as the views name it. */
export const doorName = (door, boardTitle) => `${boardTitle} — ${door.title}`;
/** A door as the drop-down lists it: with its direction (`countingDoors` texts of the language). */
export const optionName = (door, boardTitle, countingTexts) => `${doorName(door, boardTitle)} (${countingTexts.ioTypes[door.ioType]})`;
/** The text of the field: the chosen doors, or why there is nothing to choose. */
export const doorsText = async (dialog, field) => (await dialog.locator(field).innerText()).replace(/\s+/g, ' ').trim();
/** Waits until the doors of the level are read and can be chosen. */
export const waitForDoors = (dialog, field) => dialog.locator(`${field}:not([disabled])`).waitFor();
export const chosenDoorCount = async (dialog, field) => Number(await dialog.locator(field).getAttribute('data-selected-count'));
/** Waits until this many doors are chosen. */
export const waitForDoorCount = (dialog, field, count) => dialog.locator(`${field}[data-selected-count="${count}"]`).waitFor();

/** Opens the list, runs `act` with its options and closes it again. */
async function withDoors(dialog, field, act) {
  await dialog.locator(`${field}:not([disabled])`).click();
  const list = dialog.locator(`div:has(> ${field}) [role=listbox]`);
  await list.waitFor();
  const result = await act(list.locator('label:has(input[type=checkbox])'));
  await dialog.page().keyboard.press('Escape');
  await list.waitFor({ state: 'detached' });
  return result;
}
/** The texts of the doors that can be chosen. */
export const doorOptions = (dialog, field) => withDoors(dialog, field, async (options) => (await options.allInnerTexts()).map((text) => text.trim()));
/** Ticks exactly these doors (`doorName`; their direction may be left out). */
export const chooseDoors = (dialog, field, names) => withDoors(dialog, field, async (options) => {
  for (const option of await options.all()) {
    const text = (await option.innerText()).trim();
    await option.locator('input').setChecked(names.some((name) => text === name || text.startsWith(`${name} (`)));
  }
});

/** Whether a button of the UI is off: a disabled one only fades (it keeps the focus), so its class is read too. */
export const isOff = (button) => button.evaluate((element) => element.className.includes('cursor-not-allowed') || element.disabled);
