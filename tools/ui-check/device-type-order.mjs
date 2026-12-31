// The "نوع دستگاه" drop-down on /devices: the form of a board offers only the Guardian boards, the form of a reader every other
// licensed type, both ordered by producer (then SDK version, then title). Nothing is saved.
// node tools/ui-check/device-type-order.mjs
import { readFileSync } from 'node:fs';
import { BASE_URL, openSession } from './session.mjs';
import { optionEntries, waitForOptions } from './searchable-select.mjs';

const fa = JSON.parse(readFileSync(new URL('../../src/i18n/locales/fa.json', import.meta.url), 'utf8'));
const PRODUCER_GUARDIAN = 16;
const { page, shot, close } = await openSession();
let failed = false;
try {
  const selector = '#deviceType';
  for (const [kind, isBoard] of [['board', true], ['reader', false]]) {
    const licenceResponse = page.waitForResponse((response) => response.url().includes('/GeneralInfo/GetApplicationInfo'));
    await page.goto(`${BASE_URL}/devices`, { waitUntil: 'commit' });
    const licence = await (await licenceResponse).json();
    const typesResponse = page.waitForResponse((response) => response.url().includes('DeviceType/GetAllDeviceTypes'));
    await page.getByRole('button', { name: fa.devices[kind].addTitle, exact: true }).click();
    const types = await (await typesResponse).json();
    const expected = types.filter(({ producerNumber, sdkVersion }) => (producerNumber === PRODUCER_GUARDIAN) === isBoard
      && [1, 2, 4, 8, 16, 32].includes(producerNumber)
      && (licence.activeProducers & producerNumber) === producerNumber
      && (producerNumber !== 2 || licence.supremaProducerVersions?.includes(sdkVersion)));
    if (expected.length) await waitForOptions(page, selector, expected.length);
    else await page.locator(`${selector}:not([aria-busy="true"])`).waitFor();

    const options = expected.length ? await optionEntries(page, selector) : [];
    const byId = new Map(types.map((type) => [type.id, type]));
    const shown = options.map((option) => byId.get(option.value));
    const expectedIds = new Set(expected.map((type) => type.id));
    console.log(`${kind} (producer/sdk/title):`);
    for (const type of shown) console.log(' ', type.producerNumber, type.sdkVersion, type.title);

    const sorted = shown.every((type, index) => index === 0
      || shown[index - 1].producerNumber < type.producerNumber
      || (shown[index - 1].producerNumber === type.producerNumber && (shown[index - 1].sdkVersion < type.sdkVersion
        || (shown[index - 1].sdkVersion === type.sdkVersion && shown[index - 1].title.localeCompare(type.title) <= 0))));
    const ok = sorted && options.length === expected.length && shown.every((type) => expectedIds.has(type.id));
    console.log(`${ok ? 'PASS' : 'FAIL'}  ${kind}: ${options.length} of ${types.length} types, producers ${[...new Set(shown.map((type) => type.producerNumber))].join(',')}, ordered: ${sorted}`);
    if (!ok) failed = true;
    await shot(`device-type-order-${kind}`);
    await page.keyboard.press('Escape');
  }
} finally {
  await close();
}
if (failed) process.exitCode = 1;
