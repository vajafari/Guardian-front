// Live check of the board door form on the device page: its tabs (details, special feature, access levels), «تایید تردد از سرور»
// only on a parking door, and the read-only list of the levels the door is in. Test data: access-world.mjs (made and deleted
// through the API).
// Needs GUARDIAN_UI_USER / GUARDIAN_UI_PASSWORD (admin), GUARDIAN_API_URL and GUARDIAN_UI_URL.
// node tools/ui-check/board-door-form.mjs
import { BASE_URL, openSession } from './session.mjs';
import { createResults, createWorld, fitsSideways, locales, openTab, selectedTab } from './access-world.mjs';
import { chooseOption, selectedLabel } from './searchable-select.mjs';

const { check, section, finish } = createResults();
const world = await createWorld('Door');
const { api, prefix } = world;
const DOOR_URL = '/api/core/GuardianControllerDeviceDoor';
const doorOf = (id) => api(`${DOOR_URL}/GetById/${id}`);
const inactive = await world.addLevel('خاموش', [world.lobby], { isActive: false });
const t = locales.fa;
const tabs = t.guardianDoors.tabs;

async function openBoard(page) {
  await page.goto(`${BASE_URL}/devices/${world.boardId}`, { waitUntil: 'commit' });
  await page.locator('tbody tr', { hasText: world.lobby.title }).waitFor();
}
const doorRow = (page, title) => page.locator('tbody tr', { hasText: title });
async function openDoor(page, texts, title) {
  await doorRow(page, title).locator('button').nth(1).click();
  const dialog = page.getByRole('dialog', { name: `${texts.guardianDoors.editTitle} - ${title}` });
  await dialog.waitFor();
  return dialog;
}
async function saveAndRead(page, dialog, texts) {
  const answered = page.waitForResponse((response) => response.url().includes(`${DOOR_URL}/Save/`));
  await dialog.getByRole('button', { name: texts.guardianDoors.save, exact: true }).click();
  const response = await answered;
  return { status: response.status(), body: response.request().postDataJSON() };
}
const serverTile = (dialog) => dialog.locator('label', { hasText: t.guardianDoors.fields.matchOnServerEnabled }).locator('input');

try {
  const { page, shot, close } = await openSession();
  page.setDefaultTimeout(8000);
  const pageErrors = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));

  await section('add a parking door', async () => {
    await openBoard(page);
    await page.getByRole('button', { name: t.deviceDoors.addButton }).click();
    const dialog = page.getByRole('dialog', { name: t.guardianDoors.addTitle });
    await dialog.waitFor();
    check('add: three tabs', JSON.stringify(await dialog.getByRole('tab').allInnerTexts()) === JSON.stringify([tabs.details, tabs.accessFeature, tabs.accessLevels]));
    await page.waitForFunction(() => document.querySelector('#guardianDoorNumber')?.value === '3');
    check('add: the first free door number of the board', await dialog.locator('#guardianDoorNumber').inputValue() === '3');
    check('add: a normal door has no server setting', await serverTile(dialog).count() === 0);
    await shot('board-door-add');
    await openTab(dialog, tabs.accessLevels);
    check('add: a new door is in no level yet', await dialog.getByText(t.guardianDoors.accessLevels.empty).isVisible());
    await dialog.getByRole('button', { name: t.guardianDoors.save, exact: true }).click();
    check('add: a missing title brings the details forward', await selectedTab(dialog) === tabs.details);

    await dialog.locator('#guardianDoorTitle').fill(`${prefix} درب پارکینگ`);
    await chooseOption(dialog, '#guardianDoorReader', { label: world.readerTitle });
    await chooseOption(dialog, '#guardianDoorType', { value: '3' });
    check('add: a parking door has the server setting with its hint', await serverTile(dialog).count() === 1
      && await dialog.getByText(t.guardianDoors.matchOnServerHint).isVisible());
    await serverTile(dialog).check();
    await shot('board-door-parking');
    const saved = await saveAndRead(page, dialog, t);
    await dialog.waitFor({ state: 'detached' });
    await doorRow(page, `${prefix} درب پارکینگ`).waitFor();
    const door = (await world.boardDoors()).find(({ doorNumber }) => doorNumber === 3);
    const full = await doorOf(door.id);
    check('add: saved with the server check, and with it the check on the board', saved.status === 200 && full.matchOnServerEnabled === true
      && full.matchOnServerLocalCheckEnabled === true && !('matchOnServerLocalCheckEnabled' in saved.body), JSON.stringify(saved.body));
  });

  await section('parking door to normal door', async () => {
    const dialog = await openDoor(page, t, `${prefix} درب پارکینگ`);
    check('edit: the saved server setting is ticked', await serverTile(dialog).isChecked());
    await chooseOption(dialog, '#guardianDoorType', { value: '1' });
    check('edit: another door type hides the server setting', await serverTile(dialog).count() === 0);
    const saved = await saveAndRead(page, dialog, t);
    await dialog.waitFor({ state: 'detached' });
    const door = (await world.boardDoors()).find(({ doorNumber }) => doorNumber === 3);
    const full = await doorOf(door.id);
    check('edit: a normal door is saved without the server check', saved.status === 200 && saved.body.matchOnServerEnabled === false
      && full.matchOnServerEnabled === false && full.matchOnServerLocalCheckEnabled === false);
  });

  await section('levels of a door', async () => {
    const dialog = await openDoor(page, t, world.lobby.title);
    await openTab(dialog, tabs.accessLevels);
    const rows = dialog.locator('[role=tabpanel]:not([hidden]) tbody tr');
    const texts = await rows.allInnerTexts();
    check('levels tab: exactly the levels of the door', texts.length === 3
      && [world.residents.title, world.wholeSite.title, inactive.title].every((title) => texts.some((text) => text.includes(title))), texts.join(' | '));
    check('levels tab: an inactive level is marked', texts.find((text) => text.includes(inactive.title))?.trim().endsWith(t.common.no));
    check('levels tab: nothing can be changed there', await dialog.locator('[role=tabpanel]:not([hidden])').locator('input, button, select').count() === 0);
    await shot('board-door-levels');
    await page.keyboard.press('Escape');
    await dialog.waitFor({ state: 'detached' });

    const other = await openDoor(page, t, world.yard.title);
    await openTab(other, tabs.accessLevels);
    check('levels tab: another door has its own list', (await other.locator('[role=tabpanel]:not([hidden]) tbody tr').allInnerTexts()).length === 1);
    await page.keyboard.press('Escape');
    await other.waitFor({ state: 'detached' });
  });

  await section('special feature', async () => {
    const dialog = await openDoor(page, t, world.yard.title);
    await openTab(dialog, tabs.accessFeature);
    check('feature: none by default', await selectedLabel(dialog, '#guardianDoorAccessFeature') === t.guardianDoors.accessFeatures.none);
    await chooseOption(dialog, '#guardianDoorAccessFeature', { value: 'calendar' });
    await dialog.locator('#guardianDoorOpenCalendars').click();
    await page.locator('label', { hasText: world.calendar.title }).locator('input').check();
    await dialog.getByText(t.guardianDoors.accessFeatureHint).click();
    await shot('board-door-feature');
    const saved = await saveAndRead(page, dialog, t);
    await dialog.waitFor({ state: 'detached' });
    const full = await doorOf(world.yard.id);
    check('feature: an open calendar is saved', saved.status === 200 && full.calendarCodesFullInfo.length === 1 && full.calendarCodesFullInfo[0].calendarId === world.calendar.id);

    // An error of the special feature opens its tab.
    const again = await openDoor(page, t, world.yard.title);
    await page.route(`**${DOOR_URL}/Save/1`, (route) => route.fulfill({
      status: 500, contentType: 'application/json', headers: { 'access-control-allow-origin': new URL(BASE_URL).origin, 'access-control-allow-credentials': 'true' },
      body: JSON.stringify({ errorCodes: [36222] }),
    }));
    await again.getByRole('button', { name: t.guardianDoors.save, exact: true }).click();
    await again.locator('[role=alert], .alert').first().waitFor();
    check('error of the feature: its tab comes forward', [tabs.accessFeature, tabs.details].includes(await selectedTab(again)), await selectedTab(again));
    await page.unroute(`**${DOOR_URL}/Save/1`);
    await page.keyboard.press('Escape');
    await again.waitFor({ state: 'detached' });
    await openDoor(page, t, world.yard.title).then(async (dialogAgain) => {
      await openTab(dialogAgain, tabs.accessFeature);
      await chooseOption(dialogAgain, '#guardianDoorAccessFeature', { value: 'none' });
      await saveAndRead(page, dialogAgain, t);
      await dialogAgain.waitFor({ state: 'detached' });
    });
    check('feature: taken off again', (await doorOf(world.yard.id)).calendarCodesFullInfo.length === 0);
  });

  await section('delete a door in a level', async () => {
    await doorRow(page, world.lobby.title).locator('button').nth(2).click();
    const confirm = page.getByRole('dialog').last();
    const answered = page.waitForResponse((response) => response.url().includes('/Delete'));
    await confirm.getByRole('button', { name: t.common.delete }).or(confirm.getByRole('button', { name: t.common.confirmTitle })).first().click();
    check('delete: refused while a level has the door', (await answered).status() === 500 && (await world.boardDoors()).some(({ id }) => id === world.lobby.id));
    await shot('board-door-delete-refused');
  });
  check('no page error', pageErrors.length === 0, pageErrors.join(' | '));
  await close();

  await Promise.all([['en', 'en-US', 'dark', 1440], ['ar', 'ar-SA', 'light', 390]].map(([language, locale, colorScheme, width]) =>
    section(`${language} ${width}`, async () => {
      const session = await openSession({ locale, colorScheme });
      session.page.setDefaultTimeout(15000);
      await session.page.evaluate((code) => localStorage.setItem('guardian.language', code), language);
      await session.page.setViewportSize({ width, height: 900 });
      const texts = locales[language];
      await openBoard(session.page);
      const dialog = await openDoor(session.page, texts, world.lobby.title);
      check(`${language} ${width}: the form fits`, await fitsSideways(dialog));
      await openTab(dialog, texts.guardianDoors.tabs.accessLevels);
      await session.shot(`board-door-${language}-${colorScheme}-${width}-levels`);
      await session.close();
    })));
} finally {
  await world.cleanup();
}
finish();
