import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { BASE_URL, openSession } from './session.mjs';

const { notifications: labels, settings, common, noAccess } = JSON.parse(
  readFileSync(new URL('../../src/i18n/locales/en.json', import.meta.url), 'utf8'),
);
const api = new URL(process.env.GUARDIAN_UI_API_URL ?? 'https://localhost:44318');
const origin = new URL(BASE_URL).origin;
const event = {
  eventCode: 1001, title: 'Test charge issued', groupTitle: 'Finance', scope: 1,
  hasTiming: false, timingTargetTitle: null, hasEventRecipients: true, eventRecipientsTitle: 'Payers',
  templateFields: [{ name: 'Amount', title: 'Amount' }],
};
const row = { Id: 'opt-out-1', EventCode: event.eventCode, PersonNumberOnDevice: 101, FirstName: 'Test', LastName: 'Resident' };
const { page, close } = await openSession({ login: false, locale: 'en-US' });
page.setDefaultTimeout(20000);

try {
  await page.addInitScript(() => {
    localStorage.setItem('guardian.language', 'en');
    localStorage.setItem('guardian.token', 'notification-ui-check');
    localStorage.setItem('guardian.user', JSON.stringify({ userId: 'test', entityTitle: 'Test user' }));
  });
  const headers = {
    'access-control-allow-origin': origin,
    'access-control-allow-headers': 'authorization,content-type',
    'access-control-allow-methods': 'GET,POST,OPTIONS',
    'access-control-allow-credentials': 'true',
  };
  let grant = 2;
  let enabled = true;
  let available = true;
  let optOuts = [row];
  const rules = [];
  const settingsWrites = [];
  const optOutDeletes = [];
  await page.route((url) => url.origin === api.origin && url.pathname.startsWith('/api/'), async (route) => {
    const request = route.request();
    if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers });
    const [, , , service, action] = new URL(request.url()).pathname.split('/');
    let json = [];
    if (service === 'Account' && action === 'GetCurrentUser') {
      json = { user: { isSystemAdmin: false }, userGroup: { accessType: 3, userGroupMenus: grant ? [{ menuCode: 99, accessType: grant }] : [] } };
    }
    if (service === 'Notification' && action === 'GetMySettings') {
      json = available ? [{ eventCode: event.eventCode, title: event.title, groupTitle: event.groupTitle, channels: [1, 2], isEnabled: enabled }] : [];
    }
    if (service === 'Notification' && action === 'SaveMySettings') {
      const { settings } = request.postDataJSON();
      settingsWrites.push(settings);
      if (!available) return route.fulfill({ status: 400, headers, json: { errorCodes: [24018] } });
      enabled = settings[0].isEnabled;
    }
    if (service === 'EventNotificationRule' && action === 'GetEventDefinitions') json = [event];
    if (service === 'EventNotificationRule' && action === 'GetAll') json = rules;
    if (service === 'EventNotificationRule' && action === 'Save') {
      const rule = request.postDataJSON();
      if (rule.isActive && !rule.sendToEventRecipients && !rule.eventNotificationRulePersons.length) {
        return route.fulfill({ status: 400, headers, json: { errorCodes: [24013] } });
      }
      json = { ...rule, id: 'rule-1' };
      rules.push(json);
    }
    if (service === 'EventNotificationOptOut' && action === 'GridViewData') {
      json = { rows: optOuts, totalRows: optOuts.length, currentPage: 1 };
    }
    if (service === 'EventNotificationOptOut' && action === 'Delete') {
      const { ids } = request.postDataJSON();
      optOutDeletes.push(ids);
      optOuts = optOuts.filter(({ Id }) => !ids.includes(Id));
    }
    return route.fulfill({ headers, json });
  });

  await page.goto(`${BASE_URL}/my-notification-settings`, { waitUntil: 'commit' });
  const toggle = page.getByRole('switch', { name: event.title });
  const save = page.getByRole('button', { name: labels.save, exact: true });
  await toggle.waitFor();
  await save.click();
  await toggle.uncheck();
  await page.getByRole('button', { name: common.cancel, exact: true }).click();
  assert.equal(await toggle.isChecked(), true);
  assert.equal(settingsWrites.length, 0);
  await toggle.uncheck();
  await save.click();
  await page.getByText(labels.saved, { exact: true }).waitFor();
  assert.deepEqual(settingsWrites[0], [{ eventCode: 1001, isEnabled: false }]);
  await page.reload({ waitUntil: 'commit' });
  await toggle.waitFor();
  assert.equal(await toggle.isChecked(), false);
  await toggle.check();
  available = false;
  await save.click();
  await page.getByText(labels.errors['24018'], { exact: true }).waitFor();
  await page.getByText(labels.mineEmpty, { exact: true }).waitFor();

  await page.goto(`${BASE_URL}/settings?tab=rules`, { waitUntil: 'commit' });
  const addRule = page.getByRole('button', { name: labels.addForEvent.replace('{{event}}', event.title) });
  await addRule.click();
  const form = page.getByRole('dialog', { name: labels.addRule, exact: true });
  await form.getByLabel(labels.fields.active, { exact: true }).check();
  await form.getByRole('tab', { name: labels.tabs.message }).click();
  const title = form.locator('input[id$="-title"]');
  await title.fill('Charge ');
  await form.getByRole('button', { name: labels.insertToken.replace('{{field}}', 'Amount').replace('{{target}}', labels.fields.titleTemplate) }).click();
  assert.equal(await title.inputValue(), 'Charge {{Amount}}');
  await form.locator('textarea[id$="-body"]').fill('New charge: {{Amount}}');
  await form.getByRole('button', { name: labels.save, exact: true }).click();
  await form.getByText(labels.errors['24013'], { exact: true }).waitFor();
  assert.equal(await form.getByRole('tab', { name: labels.tabs.recipients }).getAttribute('aria-selected'), 'true');
  await form.getByRole('checkbox', { name: event.eventRecipientsTitle }).check();
  await form.getByRole('button', { name: labels.save, exact: true }).click();
  await page.getByText('Charge {{Amount}}', { exact: true }).waitFor();
  assert.equal(rules[0].sendToEventRecipients, true);

  await page.getByRole('tab', { name: settings.tabs.optOut }).click();
  await page.getByRole('row').filter({ hasText: 'Resident' }).getByRole('checkbox').check();
  await page.getByRole('button', { name: labels.optOutRemove, exact: true }).click();
  await page.getByRole('dialog').getByRole('button', { name: labels.optOutRemove, exact: true }).click();
  await page.getByText(labels.optOutEmpty, { exact: true }).waitFor();
  assert.deepEqual(optOutDeletes, [['opt-out-1']]);

  grant = 1;
  await page.goto(`${BASE_URL}/settings?tab=rules`, { waitUntil: 'commit' });
  await page.getByText('Charge {{Amount}}', { exact: true }).waitFor();
  assert.equal(await addRule.count(), 0);
  assert.equal(await page.getByRole('button', { name: labels.editRule, exact: true }).count(), 0);
  await page.getByRole('tab', { name: settings.tabs.optOut }).click();
  assert.equal(await page.getByRole('button', { name: labels.optOutAdd, exact: true }).count(), 0);
  grant = 0;
  await page.reload({ waitUntil: 'commit' });
  await page.getByRole('heading', { name: noAccess.title }).waitFor();
  await page.goto(`${BASE_URL}/my-notification-settings`, { waitUntil: 'commit' });
  await page.getByText(labels.mineEmpty, { exact: true }).waitFor();
  console.log('Notification settings, stale events, rule validation, opt-out removal and permissions passed.');
} finally {
  await close();
}
