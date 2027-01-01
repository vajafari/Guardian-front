// Live check of the guest settings (stage 1 of the visitor module): the guests tab of the unit and space forms (guest access level and guest
// elevator floors, apart from those of the residents; none for a parking or a storage room), both grids and view dialogs, the approval tick of
// a building, the page «تنظیمات مراجعین», an installation without the visitor module, en dark / ar / 390 px, and a view-only user.
// Test data: access-world.mjs (made and deleted through the API); the settings are put back as they were.
// Needs GUARDIAN_UI_USER / GUARDIAN_UI_PASSWORD (admin), GUARDIAN_API_URL and GUARDIAN_UI_URL. With GUARDIAN_UI_TEST_PASSWORD and the users of
// `setup-permission-users.mjs 3100` the permission part runs too. The parts run at the same time, each in a browser of its own.
// node tools/ui-check/visitor-settings.mjs
import { BASE_URL, browserPart } from './session.mjs';
import { createResults, createWorld, filterGrid, fitsSideways, formReady, gridRow, locales, openTab, sameIds } from './access-world.mjs';
import { chooseOption, selectedLabel, selectedValue } from './searchable-select.mjs';

const results = createResults();
const { check, finish } = results;
const world = await createWorld('Guest');
const { api, prefix } = world;
const SETTINGS = '/api/core/VisitorSetting';
const before = await api(`${SETTINGS}/Get`);
const guestLevel = await world.addLevel('میهمان', [world.lobby]);
const lift = await world.addElevator('آسانسور', [0, 1, 2]);
const floors = [...lift.elevatorFloors].sort((a, b) => a.actualFloorNumber - b.actualFloorNumber);
const unit101 = await world.unitOf(101);
const unitById = (id) => api(`/api/core/BuildingUnit/GetById/${id}`);
const spaceById = (id) => api(`/api/core/BuildingSpace/GetById/${id}`);
const ids = (rows) => rows.map((row) => row.elevatorFloorId);
// The residents of unit 101 have the floors 1 and 2; nothing of the guest tab may touch them.
const saved101 = await unitById(unit101.id);
await api('/api/core/BuildingUnit/Update', { ...saved101, title: Number(saved101.title), buildingUnitElevatorFloors: [floors[1], floors[2]].map(({ id }) => ({ elevatorFloorId: id })) });

const box = (dialog, tree, id) => dialog.locator(`#${tree} li[data-tree-node="${id}"] input[type=checkbox]`).first();
const same = (a, b) => String(a).toLowerCase() === String(b).toLowerCase();
/** Presses save and returns the request and the status of the answer. */
async function save(page, button, urlPart) {
  const answered = page.waitForResponse((response) => response.url().includes(urlPart) && response.request().method() === 'POST');
  await button.click();
  const response = await answered;
  return { status: response.status(), body: response.request().postDataJSON() };
}
const open = (page, path) => page.goto(`${BASE_URL}${path}`, { waitUntil: 'commit' });
const tabs = (dialog) => dialog.getByRole('tab').allInnerTexts();

const parts = [];
const part = (name, run, options) => parts.push(() => browserPart(results, name, run, options));

part('unit', async ({ page, shot }) => {
  const t = locales.fa;
  await open(page, '/building-units');
  await filterGrid(page, t, t.buildingUnits.fields.building, world.buildingTitle, 'BuildingUnit/GridView');
  const row = gridRow(page, '101');
  check('units grid: the guest level column is there and empty', await page.getByRole('columnheader', { name: t.buildingUnits.fields.visitorAccessLevel }).count() > 0
    && (await row.innerText()).includes('—'), await row.innerText());
  const edit = async () => {
    await row.getByRole('button', { name: t.buildingUnits.editTitle }).click();
    const dialog = page.getByRole('dialog').last();
    await formReady(dialog);
    return dialog;
  };
  let dialog = await edit();
  check('unit form: «میهمان» comes after the elevator floors', (await tabs(dialog)).join('|').includes(`${t.buildingUnits.formSections.elevatorFloors}|${t.buildingUnits.formSections.visitors}`), (await tabs(dialog)).join('|'));
  await openTab(dialog, t.buildingUnits.formSections.visitors);
  check('unit form: the hint says that an empty level means no invitation', await dialog.getByText(t.buildingUnits.visitorAccessLevelHint).isVisible());
  check('unit form: no guest level and no guest floor at first', !(await selectedValue(dialog, '#unitVisitorAccessLevel')) && await dialog.locator('#unitVisitorElevatorFloors input:checked').count() === 0);
  await chooseOption(dialog, '#unitVisitorAccessLevel', { label: guestLevel.title });
  const lifts = dialog.locator('#unitVisitorElevatorFloors');
  await lifts.getByRole('button', { name: t.checkTree.expandAll, exact: true }).click().catch(() => {});
  await box(dialog, 'unitVisitorElevatorFloors', floors[0].id).check();
  await box(dialog, 'unitVisitorElevatorFloors', floors[1].id).check();
  await shot('visitor-unit-tab');
  let sent = await save(page, dialog.getByRole('button', { name: t.buildingUnits.save, exact: true }), 'BuildingUnit/Update');
  check('unit form: the save sends the guest level and floors beside the residents own', sent.status === 200 && same(sent.body.visitorAccessLevelId, guestLevel.id)
    && sameIds(ids(sent.body.buildingUnitVisitorElevatorFloors), [floors[0].id, floors[1].id]) && sameIds(ids(sent.body.buildingUnitElevatorFloors), [floors[1].id, floors[2].id])
    && same(sent.body.accessLevelId, world.residents.id), JSON.stringify(sent));
  const stored = await unitById(unit101.id);
  check('unit: the server has both lists apart', same(stored.visitorAccessLevelId, guestLevel.id) && sameIds(ids(stored.buildingUnitVisitorElevatorFloors), [floors[0].id, floors[1].id])
    && sameIds(ids(stored.buildingUnitElevatorFloors), [floors[1].id, floors[2].id]));
  await dialog.waitFor({ state: 'detached' });
  await row.locator('td', { hasText: guestLevel.title }).waitFor();
  check('units grid: the row shows the guest level', true);
  dialog = await edit();
  await openTab(dialog, t.buildingUnits.formSections.visitors);
  check('unit form: opens again with the saved level and floors', await selectedLabel(dialog, '#unitVisitorAccessLevel') === guestLevel.title
    && await box(dialog, 'unitVisitorElevatorFloors', floors[0].id).isChecked() && await box(dialog, 'unitVisitorElevatorFloors', floors[1].id).isChecked()
    && !await box(dialog, 'unitVisitorElevatorFloors', floors[2].id).isChecked());
  await box(dialog, 'unitVisitorElevatorFloors', floors[0].id).uncheck();
  await chooseOption(dialog, '#unitVisitorAccessLevel', { value: '' });
  sent = await save(page, dialog.getByRole('button', { name: t.buildingUnits.save, exact: true }), 'BuildingUnit/Update');
  check('unit form: the level can be taken off and a floor unticked', sent.status === 200 && sent.body.visitorAccessLevelId === null && sameIds(ids(sent.body.buildingUnitVisitorElevatorFloors), [floors[1].id]), JSON.stringify(sent.body));
  await dialog.waitFor({ state: 'detached' });
  await row.getByRole('button', { name: t.buildingUnits.viewTitle }).click();
  const view = page.getByRole('dialog').last();
  const field = (label) => view.locator('div:has(> dt)').filter({ has: page.locator('dt', { hasText: new RegExp(`^${label}$`) }) }).locator('dd');
  await field(t.buildingUnits.fields.visitorElevatorFloors).getByText(floors[1].title).waitFor();
  check('unit view: guest level «none» and the guest floor', (await field(t.buildingUnits.fields.visitorAccessLevel).innerText()).trim() === t.accessLevels.picker.none
    && !(await field(t.buildingUnits.fields.visitorElevatorFloors).innerText()).includes(floors[0].title));
});

part('space', async ({ page, shot }) => {
  const t = locales.fa;
  await open(page, '/building-spaces');
  await filterGrid(page, t, t.buildingSpaces.fields.building, world.buildingTitle, 'BuildingSpace/GridView');
  const edit = async (title) => {
    await gridRow(page, `${prefix} ${title}`).getByRole('button', { name: t.buildingSpaces.editTitle }).click();
    const dialog = page.getByRole('dialog').last();
    await formReady(dialog);
    return dialog;
  };
  const guests = t.buildingSpaces.formSections.visitors;
  let dialog = await edit('انباری');
  check('space form: a storage room has no guests tab', !(await tabs(dialog)).includes(guests), (await tabs(dialog)).join('|'));
  await dialog.getByRole('button', { name: t.common.cancel, exact: true }).click();
  await dialog.waitFor({ state: 'detached' });
  dialog = await edit('باشگاه');
  await openTab(dialog, guests);
  await chooseOption(dialog, '#spaceVisitorAccessLevel', { label: guestLevel.title });
  await dialog.locator('#spaceVisitorElevatorFloors').getByRole('button', { name: t.checkTree.expandAll, exact: true }).click().catch(() => {});
  await box(dialog, 'spaceVisitorElevatorFloors', floors[2].id).check();
  await shot('visitor-space-tab');
  let sent = await save(page, dialog.getByRole('button', { name: t.buildingSpaces.save, exact: true }), 'BuildingSpace/Update');
  const gym = await world.spaceOf('G1');
  let stored = await spaceById(gym.id);
  check('space form: the guest level and floor are saved, the space keeps no level of its own', sent.status === 200 && same(stored.visitorAccessLevelId, guestLevel.id)
    && sameIds(ids(stored.buildingSpaceVisitorElevatorFloors), [floors[2].id]) && stored.accessLevelId === null && stored.buildingSpaceElevatorFloors.length === 0, JSON.stringify(sent));
  await dialog.waitFor({ state: 'detached' });
  await gridRow(page, `${prefix} باشگاه`).locator('td', { hasText: guestLevel.title }).waitFor();
  await gridRow(page, `${prefix} باشگاه`).getByRole('button', { name: t.buildingSpaces.viewTitle }).click();
  let view = page.getByRole('dialog').last();
  await view.getByText(floors[2].title).waitFor();
  check('space view: the guest level and the guest floor', (await view.innerText()).includes(t.buildingSpaces.fields.visitorAccessLevel) && (await view.innerText()).includes(guestLevel.title));
  await page.keyboard.press('Escape');
  await view.waitFor({ state: 'detached' });
  dialog = await edit('باشگاه');
  await openTab(dialog, guests);
  check('space form: opens again with the saved values', await selectedLabel(dialog, '#spaceVisitorAccessLevel') === guestLevel.title && await box(dialog, 'spaceVisitorElevatorFloors', floors[2].id).isChecked());
  await openTab(dialog, t.buildingSpaces.formSections.details);
  await chooseOption(dialog, '#spaceType', { value: '1' });
  check('space form: as a parking the tab goes away', !(await tabs(dialog)).includes(guests));
  await chooseOption(dialog, '#spaceType', { value: '9' });
  await openTab(dialog, guests);
  check('space form: as a hall it comes back with what was chosen', await selectedLabel(dialog, '#spaceVisitorAccessLevel') === guestLevel.title);
  await openTab(dialog, t.buildingSpaces.formSections.details);
  await chooseOption(dialog, '#spaceType', { value: '1' });
  sent = await save(page, dialog.getByRole('button', { name: t.buildingSpaces.save, exact: true }), 'BuildingSpace/Update');
  stored = await spaceById(gym.id);
  check('space form: a space saved as a parking has no guest level and floors', sent.status === 200 && stored.visitorAccessLevelId === null && stored.buildingSpaceVisitorElevatorFloors.length === 0, JSON.stringify(sent));
  await dialog.waitFor({ state: 'detached' });
  await gridRow(page, `${prefix} باشگاه`).getByRole('button', { name: t.buildingSpaces.viewTitle }).click();
  view = page.getByRole('dialog').last();
  await view.getByText(t.buildingSpaces.fields.elevatorFloors, { exact: true }).waitFor();
  check('space view: a parking says nothing about guests', !(await view.innerText()).includes(t.buildingSpaces.fields.visitorAccessLevel));
});

part('building', async ({ page, shot }) => {
  const t = locales.fa;
  await open(page, '/buildings');
  const openForm = async () => {
    await page.getByRole('button', { name: t.buildings.addButton, exact: true }).waitFor();
    const building = page.locator('li', { hasText: world.buildingTitle }).first();
    await building.getByRole('button', { name: t.buildings.editTitle }).first().click();
    const dialog = page.getByRole('dialog').last();
    await dialog.locator('#buildingTitle').waitFor();
    return dialog;
  };
  let dialog = await openForm();
  const tick = (d) => d.getByRole('checkbox', { name: t.buildings.fields.isVisitorApprovalRequired });
  check('building form: the approval tick is off and explained', !(await tick(dialog).isChecked()) && await dialog.getByText(t.buildings.visitorApprovalHint).isVisible());
  await tick(dialog).check();
  await shot('visitor-building-form');
  const sent = await save(page, dialog.getByRole('button', { name: t.buildings.save, exact: true }), 'Building/Update');
  check('building form: the tick is saved', sent.status === 200 && sent.body.isVisitorApprovalRequired === true && (await api(`/api/core/Building/GetById/${world.buildingId}`)).isVisitorApprovalRequired === true, JSON.stringify(sent));
  await dialog.waitFor({ state: 'detached' });
  dialog = await openForm();
  check('building form: it opens ticked', await tick(dialog).isChecked());
});

// One part changes the settings; the others only read the page, with answers of their own.
part('settings', async ({ page, shot }) => {
  const t = locales.fa.visitorSettings;
  await api(`${SETTINGS}/Save`, { identificationTypes: [1], isEndDateTimeRequired: false, defaultDurationInHours: 24, maxDurationInDays: 7, recurringMaxDurationInDays: 90 });
  await page.locator('.menu-collapse, li', { hasText: locales.fa.menu.visitorGroup }).first().click();
  await page.locator('.menu-item:visible', { hasText: locales.fa.menu.visitorSettings }).first().click();
  await page.waitForURL('**/visitor-settings');
  const tile = (type) => page.getByRole('checkbox', { name: t.identificationTypes[type], exact: true });
  await tile(1).waitFor();
  check('settings page: opens from the side menu with the saved values', await tile(1).isChecked() && !(await tile(2).isChecked()) && await page.inputValue('#defaultDurationInHours') === '24'
    && await page.inputValue('#maxDurationInDays') === '7' && await page.inputValue('#recurringMaxDurationInDays') === '90');
  await shot('visitor-settings');
  const button = page.getByRole('button', { name: t.save, exact: true });
  await tile(2).check();
  await tile(3).check();
  await tile(1).uncheck();
  await page.getByRole('checkbox', { name: t.fields.isEndDateTimeRequired }).check();
  await page.fill('#maxDurationInDays', '3');
  await page.fill('#defaultDurationInHours', '72');
  let sent = await save(page, button, `${SETTINGS}/Save`);
  await page.getByText(t.saved).waitFor();
  const now = await api(`${SETTINGS}/Get`);
  check('settings page: the changes are saved', sent.status === 200 && JSON.stringify(now) === JSON.stringify({ identificationTypes: [2, 3], isEndDateTimeRequired: true, defaultDurationInHours: 72, maxDurationInDays: 3, recurringMaxDurationInDays: 90 }), JSON.stringify(now));
  await page.fill('#defaultDurationInHours', '73');
  check('settings page: «saved» goes away with the next change', await page.getByText(t.saved).count() === 0);
  sent = await save(page, button, `${SETTINGS}/Save`);
  check('settings page: a default longer than the maximum is refused with its text', sent.status === 500 && await page.getByText(t.errors['default-longer-than-max']).isVisible());
  let requests = 0;
  page.on('request', (request) => { if (request.url().includes(`${SETTINGS}/Save`)) requests += 1; });
  await tile(2).uncheck();
  await tile(3).uncheck();
  await button.click();
  check('settings page: without a method nothing is sent', await page.getByText(t.errors['identification-required']).isVisible() && requests === 0);
  await tile(4).check();
  for (const [field, value] of [['defaultDurationInHours', '0'], ['maxDurationInDays', '366'], ['recurringMaxDurationInDays', '']]) {
    const good = await page.inputValue(`#${field}`);
    await page.fill(`#${field}`, value);
    await button.click();
    check(`settings page: ${field} = «${value}» stops at the field`, !(await page.locator(`#${field}`).evaluate((input) => input.checkValidity())) && requests === 0);
    await page.fill(`#${field}`, good);
  }
  await page.fill('#defaultDurationInHours', '5');
  await page.reload({ waitUntil: 'commit' });
  await tile(2).waitFor();
  check('settings page: a reload shows the last save', await tile(2).isChecked() && !(await tile(4).isChecked()) && await page.inputValue('#defaultDurationInHours') === '72');
});

part('settings that cannot be read', async ({ page }) => {
  const t = locales.fa.visitorSettings;
  await page.route(`**${SETTINGS}/Get`, (route) => route.abort());
  await open(page, '/visitor-settings');
  await page.getByText(t.errors['network-error']).waitFor();
  check('settings page: a failed read has no form to save', await page.locator('#maxDurationInDays').count() === 0);
  await page.unroute(`**${SETTINGS}/Get`);
  await page.getByRole('button', { name: t.retry, exact: true }).click();
  await page.locator('#maxDurationInDays').waitFor();
  check('settings page: «try again» reads it', await page.getByText(t.errors['network-error']).count() === 0);
});

part('without the visitor module', async ({ page }) => {
  const t = locales.fa;
  await page.route('**/GeneralInfo/GetApplicationInfo', async (route) => {
    const response = await route.fetch();
    const info = await response.json();
    await route.fulfill({ response, json: { ...info, modules: info.modules & ~8 } });
  });
  await open(page, '/building-units');
  await filterGrid(page, t, t.buildingUnits.fields.building, world.buildingTitle, 'BuildingUnit/GridView');
  check('without the module: no menu and no column', await page.getByText(t.menu.visitorGroup, { exact: true }).count() === 0
    && await page.getByRole('columnheader', { name: t.buildingUnits.fields.visitorAccessLevel }).count() === 0);
  await gridRow(page, '102').getByRole('button', { name: t.buildingUnits.editTitle }).click();
  const dialog = page.getByRole('dialog').last();
  await dialog.locator('#unitTitle').waitFor();
  check('without the module: the unit form has no guests tab', !(await tabs(dialog)).includes(t.buildingUnits.formSections.visitors));
  await open(page, '/buildings');
  await page.getByRole('button', { name: t.buildings.addButton, exact: true }).click();
  await page.locator('#buildingTitle').waitFor();
  check('without the module: the building form has no approval tick', await page.getByRole('checkbox', { name: t.buildings.fields.isVisitorApprovalRequired }).count() === 0);
});

for (const [name, language, options] of [['en dark', 'en', { colorScheme: 'dark' }], ['ar', 'ar', {}], ['390 px', 'fa', { width: 390 }]]) {
  part(name, async ({ page, shot }) => {
    const t = locales[language];
    await open(page, '/visitor-settings');
    await page.locator('#maxDurationInDays').waitFor();
    const text = await page.locator('main').innerText();
    check(`${name}: the settings page is translated and fits`, text.includes(t.visitorSettings.title) && text.includes(t.visitorSettings.sections.maximum) && !text.includes('visitorSettings.') && await fitsSideways(page.locator('main')), text.slice(0, 200));
    await shot(`visitor-settings-${name.replace(' ', '-')}`);
    await open(page, '/building-units');
    await page.getByRole('button', { name: t.buildingUnits.addButton, exact: true }).click();
    const dialog = page.getByRole('dialog').last();
    await openTab(dialog, t.buildingUnits.formSections.visitors);
    await dialog.getByText(t.buildingUnits.visitorAccessLevelHint).waitFor();
    check(`${name}: the guests tab of a new unit is translated`, !(await dialog.innerText()).includes('buildingUnits.'));
    const [tab, frame] = await Promise.all([dialog.getByRole('tab', { selected: true }).boundingBox(), dialog.boundingBox()]);
    check(`${name}: the open tab is inside the dialog`, tab.x >= frame.x && tab.x + tab.width <= frame.x + frame.width, JSON.stringify({ tab, frame }));
    await shot(`visitor-unit-${name.replace(' ', '-')}`);
  }, { language, ...options });
}

if (process.env.GUARDIAN_UI_TEST_PASSWORD) {
  const password = process.env.GUARDIAN_UI_TEST_PASSWORD;
  part('view only', async ({ page }) => {
    const t = locales.fa.visitorSettings;
    await open(page, '/visitor-settings');
    await page.locator('#maxDurationInDays').waitFor();
    check('view only: the fields are read-only and there is no save', await page.locator('#maxDurationInDays').isDisabled() && await page.getByRole('checkbox', { name: t.identificationTypes[1], exact: true }).isDisabled()
      && await page.getByRole('button', { name: t.save, exact: true }).count() === 0);
  }, { user: 'pw_view_3100', password });
  part('edit only this menu', async ({ page }) => {
    await open(page, '/visitor-settings');
    await page.locator('#maxDurationInDays').waitFor();
    check('edit: the save button is there', await page.getByRole('button', { name: locales.fa.visitorSettings.save, exact: true }).isVisible());
  }, { user: 'pw_edit_3100', password });
  part('another menu', async ({ page }) => {
    await open(page, '/visitor-settings');
    await page.waitForTimeout(1500);
    check('without the menu: the page does not open', await page.locator('#maxDurationInDays').count() === 0);
  }, { user: 'pw_none', password });
} else {
  console.log('SKIP  permission checks (GUARDIAN_UI_TEST_PASSWORD not set)');
}

// Four browsers at a time.
await Promise.all(Array.from({ length: 4 }, async () => {
  while (parts.length) await parts.shift()();
}));
await api(`${SETTINGS}/Save`, before);
await world.cleanup();
finish();
