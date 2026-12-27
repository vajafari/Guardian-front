// Live check of the board designer: it connects a lock and a wiegand to a door it has just added. The server gives a new door its
// own id and answers the save with device results, so the page reads the id back; without it the ports would be refused.
// Test data: access-world.mjs (made and deleted through the API).
// Needs GUARDIAN_UI_USER / GUARDIAN_UI_PASSWORD (admin), GUARDIAN_API_URL and GUARDIAN_UI_URL.
// node tools/ui-check/board-designer-door-id.mjs
import { BASE_URL, openSession } from './session.mjs';
import { createResults, createWorld, locales } from './access-world.mjs';
import { chooseOption } from './searchable-select.mjs';

const { check, section, finish } = createResults();
const world = await createWorld('Designer');
const { api, prefix } = world;
const t = locales.fa;

try {
  const { page, shot, close } = await openSession();
  page.setDefaultTimeout(8000);
  const pageErrors = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));

  await section('board designer', async () => {
    const d = t.boardDesigner;
    await page.goto(`${BASE_URL}/devices/board-designer/${world.boardId}`, { waitUntil: 'commit' });
    const palette = page.getByLabel(d.equipment, { exact: true });
    const settings = page.getByLabel(d.settings, { exact: true });
    const saveButton = page.getByRole('button', { name: t.guardianDoors.save, exact: true });
    await palette.locator('[data-kind=door]').click();
    await settings.getByLabel(t.deviceDoors.fields.title, { exact: true }).fill(`${prefix} درب طراح`);
    check('designer: the new door gets the first free number', (await settings.getByLabel(t.guardianDoors.fields.doorNumber, { exact: true }).locator('span').first().innerText()).trim() === `${d.kinds.door} 3`);
    await chooseOption(settings, settings.getByLabel(t.guardianDoors.fields.readerDevice, { exact: true }), { label: world.readerTitle });
    await palette.getByRole('button', { name: d.kinds.lock, exact: true }).click();
    await settings.getByLabel(t.deviceDoors.fields.title, { exact: true }).fill(`${prefix} قفل`);
    await chooseOption(settings, settings.getByLabel(new RegExp(`^${d.kinds.door}`)), { label: `${prefix} درب طراح` });
    await chooseOption(settings, settings.getByLabel(d.terminal, { exact: true }), { value: '1' });
    await shot('board-designer-new-door');
    await saveButton.click();
    await page.getByText(d.saved).waitFor();
    const door = (await world.boardDoors()).find(({ doorNumber }) => doorNumber === 3);
    const relays = await api(`/api/core/GuardianControllerRelay/GetAll/${world.boardId}`);
    check('designer: the lock is connected to the door added with it', door?.title === `${prefix} درب طراح` && relays.length === 1 && relays[0].doorId === door.id,
      JSON.stringify(relays));

    // The same page goes on with the id the server gave: the next save is an edit of that door.
    await palette.locator('[data-kind=wiegand]').click();
    await settings.getByLabel(t.deviceDoors.fields.title, { exact: true }).fill(`${prefix} ویگند`);
    await chooseOption(settings, settings.getByLabel(new RegExp(`^${d.kinds.door}`)), { label: `${prefix} درب طراح` });
    await chooseOption(settings, settings.getByLabel(d.terminal, { exact: true }), { value: '1' });
    const saved = page.waitForResponse((response) => response.url().includes('/GuardianControllerWiegand/Save/'));
    await saveButton.click();
    check('designer: a second save in the same page uses the id of the door', (await saved).status() === 200
      && (await api(`/api/core/GuardianControllerWiegand/GetAll/${world.boardId}`))[0]?.doorId === door.id);
  });
  check('no page error', pageErrors.length === 0, pageErrors.join(' | '));
  await close();
} finally {
  await world.cleanup();
}
finish();
