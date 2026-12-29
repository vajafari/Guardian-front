// Live check of what a camera has for the photos and movies of an event, in its form on the page «دوربین‌ها» (/cameras):
// - the video recorder (NVR) and the channel number of the camera (CameraRecorderFields), and their columns on the page;
// - the tab «عملیات روی رویدادها» of a saved camera (CameraActionsTab, CameraActionFormDialog): the rules «this event of this door →
//   take a photo or record a movie», with the three kinds of events, their hints, the seconds of a movie, edit, filters and delete;
// - a camera and a door that have a rule are not deleted.
// The photos and movies themselves are in event-details.mjs. Test data: access-world.mjs, made and deleted through the API.
// Needs GUARDIAN_UI_USER / GUARDIAN_UI_PASSWORD (admin), GUARDIAN_API_URL and GUARDIAN_UI_URL. node tools/ui-check/camera-actions.mjs
import { BASE_URL, openSession } from './session.mjs';
import { createResults, createWorld, fill, filterGrid, fitsSideways, gridRow, locales, openTab, sameIds, selectedTab } from './access-world.mjs';
import { filterOptionTexts, setFilterValues } from './multiselect-filter-helpers.mjs';
import { chooseOption, isValid, openSelect, optionTexts, selectedLabel, selectedValue, waitForOptions } from './searchable-select.mjs';

const { check, section, finish } = createResults();
const world = await createWorld('Camera Actions');
const { api, prefix, lobby, yard } = world;
const CAMERAS = 'Camera/GridView';
const RULES = 'CameraAction/GridView';
const RULE_SAVE = '/api/core/CameraAction/Save/';
const t = locales.fa;
const c = t.cameras;
const v = t.cameraActions;
const watcher = `${prefix} دوربین لابی`;
const lonely = `${prefix} دوربین بی ضبط`;
const inactive = (title) => fill(t.accessLevels.picker.inactive, { title });
const cameraRow = async (title) => (await api('/api/core/Camera/GridViewData?C=&S=&P=1&I=100000')).rows.find((row) => row.Title === title);
const rules = async (cameraTitle = watcher) => (await api('/api/core/CameraAction/GridViewData?C=&S=&P=1&I=100000')).rows.filter((row) => row.CameraTitle === cameraTitle);
const ruleOf = async (title) => (await rules()).find((row) => row.Title === title);

async function openPage(page, texts = t) {
  const loaded = page.waitForResponse((response) => response.url().includes(CAMERAS));
  await page.goto(`${BASE_URL}/cameras`, { waitUntil: 'commit' });
  await loaded;
  await filterGrid(page, texts, texts.cameras.fields.title, prefix, CAMERAS);
}
/** The edit form of a camera, on one of its tabs. */
async function openCamera(page, title, tab, texts = t) {
  const edit = gridRow(page, title).getByRole('button', { name: texts.cameras.editTitle, exact: true });
  await edit.waitFor();
  const rulesLoaded = page.waitForResponse((response) => response.url().includes(RULES)); // read when the form opens, whatever its tab is
  await edit.click();
  const dialog = page.getByRole('dialog', { name: `${texts.cameras.editTitle} - ${title}`, exact: true });
  await rulesLoaded;
  if (tab) await openTab(dialog, texts.cameras.formSections[tab]);
  return dialog;
}
async function save(page, dialog, url) {
  const answered = page.waitForResponse((response) => response.url().includes(url));
  await dialog.locator('button[type=submit]').click();
  const response = await answered;
  if (response.status() === 200) await dialog.waitFor({ state: 'detached' });
  return { status: response.status(), body: response.request().postDataJSON() };
}
const saveCamera = (page, dialog) => save(page, dialog, '/api/core/Camera/Save/');
const saveRule = (page, form) => save(page, form, RULE_SAVE);
async function newRule(page, dialog) {
  await dialog.getByRole('button', { name: v.addButton, exact: true }).click();
  const form = page.getByRole('dialog', { name: v.addTitle, exact: true });
  await waitForOptions(form, '#cameraActionDoor', 2);
  return form;
}
const ruleRow = (dialog, title) => dialog.locator('tr.grid-view-row').filter({ has: dialog.page().getByText(title, { exact: true }) });
const cellsOf = async (row) => (await row.locator('td').allInnerTexts()).map((text) => text.trim());

try {
  const recorder = await world.addRecorder('ضبط یک');
  const second = await world.addRecorder('ضبط دو', { isActive: false });
  const gone = await world.addRecorder('ضبط رفتنی');
  await world.addCamera('دوربین لابی', { cameraTask: 1 });
  await world.addCamera('دوربین بی ضبط', { cameraTask: 1 });
  const closed = await world.addDoor(3, 'درب بسته', { isActive: false });

  const { page, shot, close } = await openSession();
  page.setDefaultTimeout(8000);
  const pageErrors = [];
  page.on('pageerror', (problem) => pageErrors.push(problem.message));
  let cameraSaves = 0;
  page.on('request', (request) => { if (request.url().includes('/api/core/Camera/Save/')) cameraSaves += 1; });

  await section('the recorder and the channel of a camera', async () => {
    await openPage(page);
    let dialog = await openCamera(page, watcher, 'connection');
    await waitForOptions(dialog, '#cameraRecorder', 3);
    check('a camera without a recorder says so and has no channel', await selectedLabel(dialog, '#cameraRecorder') === c.recorder.none && await dialog.locator('#cameraChannelNumber').isDisabled());
    const titles = await optionTexts(dialog, '#cameraRecorder');
    check('the recorders by name, one that is off is marked', titles.includes(recorder.title) && titles.includes(inactive(second.title)), titles.join(' | '));
    await chooseOption(dialog, '#cameraRecorder', { value: recorder.id });
    await openTab(dialog, c.formSections.identity);
    const before = cameraSaves;
    await dialog.locator('button[type=submit]').click();
    await dialog.locator('#cameraChannelNumber').waitFor();
    check('a recorder needs a channel: its tab opens and nothing is sent', cameraSaves === before && await selectedTab(dialog) === c.formSections.connection);
    await dialog.locator('#cameraChannelNumber').fill('0');
    check('the channels start at 1', await dialog.locator('#cameraChannelNumber').evaluate((input) => !input.validity.valid));
    await dialog.locator('#cameraChannelNumber').fill('7');
    await chooseOption(dialog, '#cameraRecorder', { value: second.id });
    check('another recorder takes the channel away', await dialog.locator('#cameraChannelNumber').inputValue() === '');
    await chooseOption(dialog, '#cameraRecorder', { value: recorder.id });
    await dialog.locator('#cameraChannelNumber').fill('12');
    await shot('camera-form-recorder');
    await saveCamera(page, dialog);
    const row = await cameraRow(watcher);
    check('both are saved', sameIds([row.NetworkVideoRecorderId], [recorder.id]) && row.ChannelNumber === 12, JSON.stringify(row));
    const cells = await cellsOf(gridRow(page, watcher));
    check('the page shows them', cells.includes(recorder.title) && cells.includes('12') && (await cellsOf(gridRow(page, lonely))).filter((text) => text === '—').length >= 2, cells.join(' | '));
    await filterGrid(page, t, c.fields.networkVideoRecorder, recorder.title, CAMERAS);
    check('the recorder filters the rows', await page.locator('tr.grid-view-row').count() === 1 && await gridRow(page, watcher).count() === 1);
    await filterGrid(page, t, c.fields.networkVideoRecorder, '', CAMERAS);

    dialog = await openCamera(page, watcher, 'connection');
    check('the form opens with them', await selectedLabel(dialog, '#cameraRecorder') === recorder.title && await dialog.locator('#cameraChannelNumber').inputValue() === '12');
    await waitForOptions(dialog, '#cameraRecorder', 3);
    await chooseOption(dialog, '#cameraRecorder', { value: '' });
    check('without a recorder the channel goes too', await dialog.locator('#cameraChannelNumber').inputValue() === '' && await dialog.locator('#cameraChannelNumber').isDisabled());
    const { body } = await saveCamera(page, dialog);
    const cleared = await cameraRow(watcher);
    check('the camera is taken off its recorder', body.networkVideoRecorderId === null && body.channelNumber === null && cleared.NetworkVideoRecorderId === '' && cleared.ChannelNumber === '', JSON.stringify(body));

    dialog = await openCamera(page, watcher, 'connection');
    await waitForOptions(dialog, '#cameraRecorder', 3);
    await chooseOption(dialog, '#cameraRecorder', { value: gone.id });
    await dialog.locator('#cameraChannelNumber').fill('3');
    await api(`/api/core/NetworkVideoRecorder/Delete/${gone.id}`, {});
    await openTab(dialog, c.formSections.authentication);
    const refused = await saveCamera(page, dialog);
    await dialog.getByText(c.errors['recorder-not-found']).waitFor();
    check('a recorder that has gone meanwhile is refused with its reason', refused.status === 500 && await selectedTab(dialog) === c.formSections.connection);
    await waitForOptions(dialog, '#cameraRecorder', 2);
    await chooseOption(dialog, '#cameraRecorder', { value: recorder.id });
    await dialog.locator('#cameraChannelNumber').fill('12');
    await saveCamera(page, dialog);
  });

  await section('the list of recorders cannot be read', async () => {
    const list = '**/api/core/NetworkVideoRecorder/GetAll';
    await page.route(list, (request) => request.fulfill({ status: 500, body: '{}' }));
    const dialog = await openCamera(page, watcher, 'connection');
    await dialog.getByText(c.recorder.loadError).waitFor();
    check('the field says so and keeps the saved recorder', await selectedLabel(dialog, '#cameraRecorder') === recorder.title && await dialog.locator('#cameraChannelNumber').inputValue() === '12');
    await shot('camera-form-recorder-failed');
    await page.unroute(list);
    await dialog.getByRole('button', { name: t.devices.retry, exact: true }).click();
    await waitForOptions(dialog, '#cameraRecorder', 2);
    check('another try reads it', await dialog.getByText(c.recorder.loadError).count() === 0);
    await dialog.getByRole('button', { name: t.common.cancel, exact: true }).click();
    await dialog.waitFor({ state: 'detached' });
  });

  await section('the tab', async () => {
    await page.getByRole('button', { name: c.addButton, exact: true }).click();
    const added = page.getByRole('dialog', { name: c.addTitle, exact: true });
    check('a new camera has no rules yet', await added.getByRole('tab').count() === 3 && await added.getByRole('tab', { name: c.formSections.actions }).count() === 0);
    await page.keyboard.press('Escape');
    await added.waitFor({ state: 'detached' });

    const dialog = await openCamera(page, watcher, 'actions');
    await dialog.getByText(v.empty).waitFor();
    check('a saved camera has an empty list and its explanation', await dialog.getByText(v.intro).count() === 1 && await dialog.locator('button[type=submit]:visible').count() === 0
      && await dialog.getByRole('button', { name: c.close, exact: true }).count() === 1);
    await shot('camera-actions-empty');
    await dialog.getByRole('button', { name: c.close, exact: true }).click();
    await dialog.waitFor({ state: 'detached' });
  });

  await section('a photo of a passage', async () => {
    const dialog = await openCamera(page, watcher, 'actions');
    const form = await newRule(page, dialog);
    const doorList = await openSelect(form, '#cameraActionDoor');
    const lobbyOption = await doorList.locator(`[role=option][data-value="${lobby.id}"]`).innerText();
    const closedOption = await doorList.locator(`[role=option][data-value="${closed.id}"]`).innerText();
    check('a door names its board and its place, one that is off is marked', lobbyOption.includes(lobby.title) && lobbyOption.includes(world.boardTitle) && lobbyOption.includes(world.buildingTitle)
      && closedOption.includes(inactive(closed.title)), `${lobbyOption} || ${closedOption}`);
    await page.keyboard.press('Escape');
    check('a photo has no seconds, and no event to choose for a passage', await form.locator('#cameraActionBefore, #cameraActionAfter, #cameraActionEvent').count() === 0 && await form.getByText(v.noRecorder).count() === 0);
    let sent = 0;
    const watch = (request) => { if (request.url().includes(RULE_SAVE)) sent += 1; };
    page.on('request', watch);
    await form.locator('button[type=submit]').click();
    check('the title is required', await form.locator('#cameraActionTitle').evaluate((input) => !input.validity.valid));
    await form.locator('#cameraActionTitle').fill(`${prefix} عکس ورود`);
    await form.locator('button[type=submit]').click();
    check('the door is required', !await isValid(form, '#cameraActionDoor'));
    page.off('request', watch);
    check('nothing was sent before', sent === 0, String(sent));
    await chooseOption(form, '#cameraActionDoor', { search: 'لابی', label: lobby.title }).catch(() => chooseOption(form, '#cameraActionDoor', { value: lobby.id }));
    const cameraSavesBefore = cameraSaves;
    const { body } = await saveRule(page, form);
    await ruleRow(dialog, `${prefix} عکس ورود`).waitFor();
    const row = await ruleOf(`${prefix} عکس ورود`);
    check('the rule is saved', row.EventType === 39 && row.CameraActionType === 1 && sameIds([row.DoorId], [lobby.id]) && row.DurationBeforeInSecond === '' && row.DurationAfterInSecond === '', JSON.stringify({ row, body }));
    check('the camera itself is not saved again, and its window stays', cameraSaves === cameraSavesBefore && await selectedTab(dialog) === c.formSections.actions);
    const cells = await cellsOf(ruleRow(dialog, `${prefix} عکس ورود`));
    check('the list shows it', [lobby.title, t.deviceEvents['39'], v.actionTypes['1'], '—', world.buildingTitle].every((text) => cells.includes(text)), cells.join(' | '));
  });

  await section('a movie of a refused passage', async () => {
    const dialog = page.getByRole('dialog', { name: `${c.editTitle} - ${watcher}`, exact: true });
    const form = await newRule(page, dialog);
    check('the next new form is empty', await form.locator('#cameraActionTitle').inputValue() === '' && await selectedValue(form, '#cameraActionDoor') === '' && await form.locator('#cameraActionType').inputValue() === '1');
    await form.locator('#cameraActionTitle').fill(`${prefix} فیلم رد`);
    await chooseOption(form, '#cameraActionDoor', { value: yard.id });
    await form.locator('#cameraActionEventKind').selectOption('invalidAttendance');
    await form.locator('#cameraActionType').selectOption('2');
    check('a movie has its seconds, five and five', await form.locator('#cameraActionBefore').inputValue() === '5' && await form.locator('#cameraActionAfter').inputValue() === '5');
    await form.locator('#cameraActionBefore').fill('61');
    check('sixty seconds at most', await form.locator('#cameraActionBefore').evaluate((input) => !input.validity.valid));
    await form.locator('#cameraActionBefore').fill('');
    check('and never empty', await form.locator('#cameraActionBefore').evaluate((input) => !input.validity.valid));
    await form.locator('#cameraActionBefore').fill('0');
    await form.locator('#cameraActionAfter').fill('60');
    await shot('camera-action-form-movie');
    const { status } = await saveRule(page, form);
    await ruleRow(dialog, `${prefix} فیلم رد`).waitFor();
    const row = await ruleOf(`${prefix} فیلم رد`);
    check('the rule is saved with 0 and 60 seconds', status === 200 && row.EventType === 77 && row.CameraActionType === 2 && row.DurationBeforeInSecond === 0 && row.DurationAfterInSecond === 60, JSON.stringify(row));
    const cells = await cellsOf(ruleRow(dialog, `${prefix} فیلم رد`));
    check('the list shows the seconds, zero too', cells.includes('0') && cells.includes('60') && cells.includes(t.deviceEvents['77']), cells.join(' | '));
  });

  await section('an event of the door or of its reader', async () => {
    const dialog = page.getByRole('dialog', { name: `${c.editTitle} - ${watcher}`, exact: true });
    const form = await newRule(page, dialog);
    await form.locator('#cameraActionTitle').fill(`${prefix} باز شدن به زور`);
    await chooseOption(form, '#cameraActionDoor', { value: closed.id });
    await form.locator('#cameraActionEventKind').selectOption('deviceEvent');
    check('the hint says who reports which events', await form.getByText(v.eventHint).count() === 1);
    await form.locator('button[type=submit]').click();
    check('the event is required', !await isValid(form, '#cameraActionEvent'));
    const list = await openSelect(form, '#cameraActionEvent');
    const entries = await list.locator('[role=option]:not([data-value=""])').evaluateAll((items) => items.map((item) => ({ value: Number(item.dataset.value), text: item.textContent.trim() })));
    const doorEvents = entries.slice(0, 7);
    check('one list: the seven events of the door first, then those of the reader', entries.length === 47 && doorEvents.map(({ value }) => value).sort((a, b) => a - b).join() === '4,5,7,8,42,1001,1002'
      && doorEvents.every(({ text }) => text.endsWith(v.eventSources.door)) && entries.slice(7).every(({ text }) => text.endsWith(v.eventSources.reader)), JSON.stringify(entries.slice(0, 9)));
    check('the two passages are not in it, and every event has a name', !entries.some(({ value }) => value === 39 || value === 77) && entries.every(({ text }) => !text.includes('deviceEvents.')));
    await shot('camera-action-form-events');
    await page.keyboard.press('Escape');
    await chooseOption(form, '#cameraActionEvent', { value: '8' });
    await saveRule(page, form);
    await ruleRow(dialog, `${prefix} باز شدن به زور`).waitFor();
    const row = await ruleOf(`${prefix} باز شدن به زور`);
    check('the rule is saved', row.EventType === 8 && sameIds([row.DoorId], [closed.id]), JSON.stringify(row));
    check('an event is named in the list', (await cellsOf(ruleRow(dialog, `${prefix} باز شدن به زور`))).includes(t.deviceEvents['8']));
    await shot('camera-actions');
  });

  await section('filters', async () => {
    const dialog = page.getByRole('dialog', { name: `${c.editTitle} - ${watcher}`, exact: true });
    const shown = async () => (await dialog.locator('tr.grid-view-row').count());
    const list = async (header, values) => {
      const loaded = page.waitForResponse((response) => response.url().includes(RULES));
      await setFilterValues(dialog, fill(t.gridView.filterColumn, { column: header }), values);
      await loaded;
      await page.waitForTimeout(250);
    };
    const type = async (header, text) => {
      const box = dialog.getByLabel(fill(t.gridView.filterColumn, { column: header }), { exact: true });
      const loaded = page.waitForResponse((response) => response.url().includes(RULES));
      await box.fill(text);
      await box.press('Enter');
      await loaded;
      await page.waitForTimeout(250);
    };
    await list(v.fields.eventKind, [8, 77]);
    check('by event', await shown() === 2 && await ruleRow(dialog, `${prefix} عکس ورود`).count() === 0);
    await list(v.fields.eventKind, []);
    await list(v.fields.actionType, [2]);
    check('by what the camera does', await shown() === 1 && await ruleRow(dialog, `${prefix} فیلم رد`).count() === 1);
    await list(v.fields.actionType, []);
    await type(v.fields.door, yard.title);
    check('by door', await shown() === 1);
    await type(v.fields.door, '');
    await type(v.fields.title, 'زور');
    check('by title', await shown() === 1);
    await type(v.fields.title, '');
    await type(v.fields.building, world.buildingTitle);
    check('by building', await shown() === 3);
    await type(v.fields.building, '');
    const events = await filterOptionTexts(dialog, fill(t.gridView.filterColumn, { column: v.fields.eventKind }));
    check('49 events to filter by', events.length === 49 && events[0] === t.deviceEvents['39'], String(events.length));
  });

  await section('edit', async () => {
    const dialog = page.getByRole('dialog', { name: `${c.editTitle} - ${watcher}`, exact: true });
    const edit = async (title) => {
      await ruleRow(dialog, title).getByRole('button', { name: v.editTitle, exact: true }).click();
      const form = page.getByRole('dialog', { name: `${v.editTitle} - ${title}`, exact: true });
      await waitForOptions(form, '#cameraActionDoor', 2);
      return form;
    };
    const movie = await edit(`${prefix} فیلم رد`);
    check('the saved values are shown', await selectedValue(movie, '#cameraActionDoor') === yard.id && await movie.locator('#cameraActionEventKind').inputValue() === 'invalidAttendance'
      && await movie.locator('#cameraActionType').inputValue() === '2' && await movie.locator('#cameraActionBefore').inputValue() === '0' && await movie.locator('#cameraActionAfter').inputValue() === '60');
    await movie.locator('#cameraActionType').selectOption('1');
    await movie.locator('#cameraActionEventKind').selectOption('deviceEvent');
    await chooseOption(movie, '#cameraActionEvent', { value: '3' });
    const { body } = await saveRule(page, movie);
    const changed = await ruleOf(`${prefix} فیلم رد`);
    check('a movie becomes a photo without seconds', body.durationBeforeInSecond === null && changed.CameraActionType === 1 && changed.EventType === 3 && changed.DurationBeforeInSecond === '', JSON.stringify(changed));
    const event = await edit(`${prefix} باز شدن به زور`);
    check('the event is the chosen one', await event.locator('#cameraActionEventKind').inputValue() === 'deviceEvent' && await selectedValue(event, '#cameraActionEvent') === '8' && await selectedLabel(event, '#cameraActionDoor') === inactive(closed.title));
    await page.keyboard.press('Escape');
    await event.waitFor({ state: 'detached' });
    check('Escape closes only the rule', await dialog.isVisible());
  });

  await section('what the server refuses', async () => {
    const dialog = page.getByRole('dialog', { name: `${c.editTitle} - ${watcher}`, exact: true });
    const passing = await world.addDoor(4, 'درب رفتنی');
    const form = await newRule(page, dialog);
    await form.locator('#cameraActionTitle').fill(`${prefix} درب رفتنی`);
    await chooseOption(form, '#cameraActionDoor', { value: passing.id });
    await api(`/api/core/BuildingDoor/Delete/${passing.id}`, {});
    const refused = await saveRule(page, form);
    await form.getByText(v.errors['door-not-found']).waitFor();
    check('a door that has gone meanwhile', refused.status === 500 && await ruleOf(`${prefix} درب رفتنی`) === undefined);
    await page.route(`**${RULE_SAVE}*`, (request) => request.abort());
    await form.locator('button[type=submit]').click();
    await form.getByText(v.errors['network-error']).waitFor();
    check('a server that does not answer: the form keeps what was typed', await form.locator('#cameraActionTitle').inputValue() === `${prefix} درب رفتنی` && await form.getByText(v.errors['door-not-found']).count() === 0);
    await page.unroute(`**${RULE_SAVE}*`);
    await page.keyboard.press('Escape');
    await form.waitFor({ state: 'detached' });

    const doors = '**/api/core/BuildingDoor/SearchFullInfo';
    await page.route(doors, (request) => request.fulfill({ status: 500, body: '{}' }));
    await dialog.getByRole('button', { name: v.addButton, exact: true }).click();
    const failed = page.getByRole('dialog', { name: v.addTitle, exact: true });
    await failed.getByText(v.doorsLoadError).waitFor();
    await page.unroute(doors);
    await failed.getByRole('button', { name: t.devices.retry, exact: true }).click();
    await waitForOptions(failed, '#cameraActionDoor', 2);
    check('the doors can be read again after a failure', await failed.getByText(v.doorsLoadError).count() === 0);
    await failed.locator('#cameraActionTitle').click();
    await page.keyboard.press('Escape');
    await failed.waitFor({ state: 'detached' });
  });

  await section('a rule keeps its camera and its door', async () => {
    await page.getByRole('dialog', { name: `${c.editTitle} - ${watcher}`, exact: true }).getByRole('button', { name: c.close, exact: true }).click();
    await gridRow(page, watcher).getByRole('button', { name: t.common.delete, exact: true }).click();
    let confirm = page.getByRole('dialog').last();
    await confirm.getByRole('button', { name: t.common.delete, exact: true }).click();
    await confirm.getByText(c.errors['in-use']).waitFor();
    check('the camera is not deleted and the window says why', Boolean(await cameraRow(watcher)));
    await confirm.getByRole('button', { name: t.common.cancel, exact: true }).click();
    await confirm.waitFor({ state: 'detached' });

    const loaded = page.waitForResponse((response) => response.url().includes('BuildingDoor/GridView'));
    await page.goto(`${BASE_URL}/doors`, { waitUntil: 'commit' });
    await loaded;
    await filterGrid(page, t, t.buildingDoors.fields.title, closed.title, 'BuildingDoor/GridView');
    await gridRow(page, closed.title).getByRole('button', { name: t.common.delete, exact: true }).click();
    confirm = page.getByRole('dialog').last();
    await confirm.getByRole('button', { name: t.common.delete, exact: true }).click();
    await confirm.getByText(t.buildingDoors.errors['in-use']).waitFor();
    check('the door is not deleted and the window says why', (await world.boardDoors()).some((door) => door.id === closed.id));
  });

  await section('delete', async () => {
    await openPage(page);
    const dialog = await openCamera(page, watcher, 'actions');
    for (const title of [`${prefix} عکس ورود`, `${prefix} فیلم رد`, `${prefix} باز شدن به زور`]) {
      await ruleRow(dialog, title).getByRole('button', { name: t.common.delete, exact: true }).click();
      const confirm = page.getByRole('dialog').last();
      await confirm.getByText(fill(v.deleteConfirm, { title })).waitFor();
      await confirm.getByRole('button', { name: t.common.delete, exact: true }).click();
      await ruleRow(dialog, title).waitFor({ state: 'detached' });
    }
    check('the rules are gone', (await rules()).length === 0 && await dialog.getByText(v.empty).count() === 1);
    await dialog.getByRole('button', { name: c.close, exact: true }).click();
    await dialog.waitFor({ state: 'detached' });
    await gridRow(page, watcher).getByRole('button', { name: t.common.delete, exact: true }).click();
    await page.getByRole('dialog').last().getByRole('button', { name: t.common.delete, exact: true }).click();
    await gridRow(page, watcher).waitFor({ state: 'detached' });
    check('and then the camera goes', !await cameraRow(watcher));
  });

  await section('a camera without a recorder', async () => {
    const dialog = await openCamera(page, lonely, 'actions');
    const form = await newRule(page, dialog);
    check('the form says that it has none', await form.getByText(v.noRecorder).count() === 1 && await form.getByText(v.recorderForPast).count() === 0);
    await form.locator('#cameraActionType').selectOption('2');
    check('and what a movie needs it for', (await form.getByText(v.noRecorder).innerText()).includes(v.recorderForPast));
    await shot('camera-action-form-no-recorder');
    await form.locator('#cameraActionTitle').fill(`${prefix} بی ضبط`);
    await chooseOption(form, '#cameraActionDoor', { value: lobby.id });
    check('a hint only: the rule is saved', (await saveRule(page, form)).status === 200 && (await rules(lonely)).length === 1);
  });
  check('no page error', pageErrors.length === 0, pageErrors.join(' | '));
  await close();

  await Promise.all([['en', 'en-US', 'dark', 1440], ['ar', 'ar-SA', 'light', 390]].map(([language, locale, colorScheme, width]) =>
    section(`${language} ${width}`, async () => {
      const texts = locales[language];
      const session = await openSession({ locale, colorScheme });
      try {
        session.page.setDefaultTimeout(15000);
        await session.page.evaluate((code) => localStorage.setItem('guardian.language', code), language);
        await session.page.setViewportSize({ width, height: 900 });
        await openPage(session.page, texts);
        const dialog = await openCamera(session.page, lonely, 'actions', texts);
        await ruleRow(dialog, `${prefix} بی ضبط`).waitFor();
        check(`${language} ${width}: the tab fits and is translated`, await fitsSideways(dialog) && !/cameraActions\.|deviceEvents\.|cameras\./.test(await dialog.innerText()) && (await dialog.innerText()).includes(texts.cameraActions.intro));
        await session.shot(`camera-actions-${language}-${colorScheme}-${width}`);
        await ruleRow(dialog, `${prefix} بی ضبط`).getByRole('button', { name: texts.cameraActions.editTitle, exact: true }).click();
        const form = session.page.getByRole('dialog', { name: `${texts.cameraActions.editTitle} - ${prefix} بی ضبط`, exact: true });
        await waitForOptions(form, '#cameraActionDoor', 2);
        await form.locator('#cameraActionEventKind').selectOption('deviceEvent');
        check(`${language} ${width}: the form fits and is translated`, await fitsSideways(form) && !/cameraActions\.|deviceEvents\./.test(await form.innerText()) && (await form.innerText()).includes(texts.cameraActions.eventHint));
        await session.shot(`camera-action-form-${language}-${colorScheme}-${width}`);
      } finally {
        await session.close();
      }
    })));
} finally {
  await world.cleanup();
}
finish();
