// The device form's "نوع دستگاه" drop-down lists device types ordered by producer (then SDK version, then title).
// node tools/ui-check/device-type-order.mjs
import { BASE_URL, openSession } from './session.mjs';
import { optionEntries, waitForOptions } from './searchable-select.mjs';

const { page, shot, close } = await openSession();
let failed = false;
try {
  const gridResponse = page.waitForResponse((response) => response.url().includes('/Device/GridView'));
  const licenceResponse = page.waitForResponse((response) => response.url().includes('/GeneralInfo/GetApplicationInfo'));
  await page.goto(`${BASE_URL}/devices`, { waitUntil: 'commit' });
  await gridResponse;
  const licence = await (await licenceResponse).json();
  await page.waitForTimeout(500);

  const typesResponse = page.waitForResponse((response) => response.url().includes('DeviceType/GetAllDeviceTypes'));
  await page.locator('button:has(svg)').filter({ hasText: /./ }).first().waitFor();
  // The add button is the primary button of the page header (HiOutlinePlus).
  await page.locator('main button.bg-primary, main button[class*="primary"]').first().click();
  const types = await (await typesResponse).json();
  const expected = types.filter(({ producerNumber, sdkVersion }) => [1, 2, 4, 8, 16].includes(producerNumber)
    && (licence.activeProducers & producerNumber) === producerNumber
    && (producerNumber !== 2 || licence.supremaProducerVersions?.includes(sdkVersion)));
  if (expected.length) await waitForOptions(page, '#deviceType', expected.length);
  else await page.locator('#deviceType:not([aria-busy="true"]):disabled').waitFor();

  const options = expected.length ? await optionEntries(page, '#deviceType') : [];
  const byId = new Map(types.map((type) => [type.id, type]));
  const shown = options.map((option) => byId.get(option.value));
  const expectedIds = new Set(expected.map((type) => type.id));
  console.log('Options (producer/sdk/title):');
  for (const type of shown) console.log(' ', type.producerNumber, type.sdkVersion, type.title);

  const sorted = shown.every((type, index) => index === 0
    || shown[index - 1].producerNumber < type.producerNumber
    || (shown[index - 1].producerNumber === type.producerNumber && (shown[index - 1].sdkVersion < type.sdkVersion
      || (shown[index - 1].sdkVersion === type.sdkVersion && shown[index - 1].title.localeCompare(type.title) <= 0))));
  const producers = new Set(shown.map((type) => type.producerNumber));
  console.log('count', options.length, 'of', types.length, '| producers', [...producers].join(','), '| ordered:', sorted);
  if (!sorted || options.length !== expected.length || shown.some((type) => !expectedIds.has(type.id))) failed = true;
  await shot('device-type-order');
} finally {
  await close();
}
if (failed) process.exitCode = 1;
