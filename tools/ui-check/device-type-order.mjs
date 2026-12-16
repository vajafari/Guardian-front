// The device form's "نوع دستگاه" drop-down lists device types ordered by producer (then SDK version, then title).
// node tools/ui-check/device-type-order.mjs
import { BASE_URL, openSession } from './session.mjs';

const { page, shot, close } = await openSession();
let failed = false;
try {
  const gridResponse = page.waitForResponse((response) => response.url().includes('/Device/GridView'));
  await page.goto(`${BASE_URL}/devices`, { waitUntil: 'commit' });
  await gridResponse;
  await page.waitForTimeout(500);

  const typesResponse = page.waitForResponse((response) => response.url().includes('DeviceType/GetAllDeviceTypes'));
  await page.locator('button:has(svg)').filter({ hasText: /./ }).first().waitFor();
  // The add button is the primary button of the page header (HiOutlinePlus).
  await page.locator('main button.bg-primary, main button[class*="primary"]').first().click();
  const types = await (await typesResponse).json();
  await page.waitForSelector('select#deviceType option:nth-child(2)', { state: 'attached' });

  const options = await page.locator('select#deviceType option').evaluateAll((nodes) =>
    nodes.filter((node) => node.value).map((node) => ({ id: node.value, text: node.textContent })));
  const byId = new Map(types.map((type) => [type.id, type]));
  const shown = options.map((option) => byId.get(option.id));
  console.log('Options (producer/sdk/title):');
  for (const type of shown) console.log(' ', type.producerNumber, type.sdkVersion, type.title);

  const sorted = shown.every((type, index) => index === 0
    || shown[index - 1].producerNumber < type.producerNumber
    || (shown[index - 1].producerNumber === type.producerNumber && (shown[index - 1].sdkVersion < type.sdkVersion
      || (shown[index - 1].sdkVersion === type.sdkVersion && shown[index - 1].title.localeCompare(type.title) <= 0))));
  const producers = new Set(shown.map((type) => type.producerNumber));
  console.log('count', options.length, 'of', types.length, '| producers', [...producers].join(','), '| ordered:', sorted);
  if (!sorted || options.length !== types.length) failed = true;
  await shot('device-type-order');
} finally {
  await close();
}
if (failed) process.exitCode = 1;
