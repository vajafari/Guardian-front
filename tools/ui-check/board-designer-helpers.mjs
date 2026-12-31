// Shared by the board-designer*.mjs checks: the parts of the board designer page (/devices/board-designer) and its usual steps.
import { BASE_URL, browserPart } from './session.mjs';
import { locales } from './access-world.mjs';
import { chooseRecords } from './equipment-picker-helpers.mjs';

/** The name of a terminal or a door on the board, for example «رله ۲». */
export const channelName = (kind, number, language = 'fa') =>
  `${locales[language].boardDesigner.kinds[kind]} ${new Intl.NumberFormat(language).format(number)}`;

export function designerParts(page, texts = locales.fa) {
  const d = texts.boardDesigner;
  const settings = page.getByLabel(d.settings, { exact: true });
  const canvas = page.getByRole('region', { name: d.canvas });
  const node = (title) => page.locator(`button.guardian-node-title[title="${title}"]`);
  const field = (label) => settings.getByLabel(label, { exact: true });
  const palette = page.getByLabel(d.equipment, { exact: true });
  const element = (label) => palette.getByRole('button', { name: label, exact: true });
  /** The whole item with its edges; `node` is only its title. */
  const item = (title) => node(title).locator('xpath=..');
  return {
    settings,
    canvas,
    node,
    item,
    field,
    palette,
    /** An element of the equipment box. */
    element,
    /** Adds an element of the box with a click. */
    add: (label) => element(label).click(),
    saveButton: page.getByRole('button', { name: texts.buildingDoors.save, exact: true }),
    /** The answer of the page to a save or a connection. */
    status: page.locator('.guardian-designer-status'),
    /** What the save leaves out or deletes. */
    notes: page.locator('.guardian-designer-notes'),
    /** The same field for the helpers that look inside `settings` themselves. */
    inSettings: (label) => page.getByLabel(label, { exact: true }),
    /** Chooses records in a picker field of the settings; `label` may end with the « *» of a required field. */
    choose: (label, ...names) => chooseRecords(field(label), texts, label.replace(' *', ''), ...names),
    /** A terminal of the board, for example `terminal('relay', 2)`. */
    terminal: (kind, number) => canvas.locator(`.guardian-terminal[data-end="${kind}:${number}"]`),
    /** A place where a line can start: `owner` is an item or a terminal, `side` is top, right, bottom or left (a terminal has only right and left). */
    point: (owner, side) => owner.locator(`.guardian-point[data-side=${side}]`),
    /** The lines of a kind: wiegand, relay, gpio, reader or camera. */
    lines: (kind) => canvas.locator(`button.guardian-wire[data-kind="${kind}"]`),
    /** One end of a line: `id` is its terminal (`relay:2`) or its element (`reader:<id>`), `end` is item or door. */
    lineEnd: (id, end) => canvas.locator(`.guardian-wire-end[data-wire="${id}"][data-wire-end=${end}]`),
    /** The arrow of an IO port without a door. */
    arrows: canvas.locator('.guardian-arrow'),
    /** The place of an item on the canvas. */
    placeOf: (title) => item(title).evaluate(({ style }) => `${style.left} ${style.top}`),
  };
}

/** A part of a check in a browser of its own (`browserPart`), with the parts of the designer page at hand. */
export const designerPart = (results, name, run, options = {}) => browserPart(results, name, (session) =>
  run({ ...session, ...designerParts(session.page, locales[options.language ?? 'fa']) }), options);

export async function openDesigner(page, boardId, doorTitle) {
  await page.goto(`${BASE_URL}/devices/board-designer/${boardId}`, { waitUntil: 'commit' });
  await designerParts(page).node(doorTitle).waitFor();
}

/**
 * Where the middle of an element is on the screen. With `{ of, x, y }` instead of an element it is another place of `of`, in parts of its width and
 * height: `x: 0, y: 0.5` is the middle of its left edge.
 */
async function screenPoint(target) {
  const { of = target, x = 0.5, y = 0.5 } = target.boundingBox ? {} : target;
  const box = await of.boundingBox();
  return { x: box.x + box.width * x, y: box.y + box.height * y };
}

/**
 * Drags with the mouse from an element, for example a terminal, a point or the end of a line, to another one or to a place of it (`screenPoint`). The
 * page is scrolled first, because a scroll between pressing and moving the mouse would lose the element. With `release: false` the caller lets go.
 */
export async function dragTo(page, from, to, { release = true } = {}) {
  await (to.of ?? to).scrollIntoViewIfNeeded();
  await from.scrollIntoViewIfNeeded();
  const [start, end] = [await screenPoint(from), await screenPoint(to)];
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  await page.mouse.move(end.x, end.y, { steps: 8 });
  if (release) await page.mouse.up();
}

/** Presses the mouse on an item and moves it; the caller releases it. */
export async function drag(page, item, dx, dy) {
  await item.scrollIntoViewIfNeeded();
  const box = await item.boundingBox();
  await page.mouse.move(box.x + 60, box.y + 20);
  await page.mouse.down();
  await page.mouse.move(box.x + 60 + dx, box.y + 20 + dy, { steps: 5 });
}

/** The server may need long to delete a door, because it looks for its traffics first. */
const SAVE_TIMEOUT = { timeout: 30000 };

/** Saves and waits for the answer of the page. */
export async function saveDesign(page, texts = locales.fa) {
  const { saveButton, status } = designerParts(page, texts);
  await saveButton.click();
  await status.getByText(texts.boardDesigner.saved).waitFor(SAVE_TIMEOUT);
}

/** Saves while something is deleted: the page asks first. Until its question has faded out, the keys do nothing on the canvas. */
export async function confirmSave(page, answer) {
  const { saveButton, status } = designerParts(page);
  const question = page.getByRole('dialog').last();
  await saveButton.click();
  await question.getByRole('button', { name: locales.fa.buildingDoors.save }).click();
  await question.waitFor({ state: 'detached' });
  await status.getByText(answer ?? locales.fa.boardDesigner.saved).waitFor(SAVE_TIMEOUT);
}

/** Saves something that is refused and waits for the reason. */
export async function saveRefused(page, reason, texts = locales.fa) {
  const { saveButton, status } = designerParts(page, texts);
  await saveButton.click();
  await status.getByText(reason, { exact: true }).waitFor();
}

/**
 * Where a line ends on the screen, for example `right 50`: the side of its item and how far along that side, in percent from the left or the upper
 * end. `owner` is the item or the terminal at that end.
 */
export async function endPlace(end, owner) {
  const [dot, box] = [await end.boundingBox(), await owner.boundingBox()];
  const [x, y] = [dot.x + dot.width / 2 - box.x, dot.y + dot.height / 2 - box.y];
  const edges = { left: x, right: box.width - x, top: y, bottom: box.height - y };
  const side = Object.keys(edges).find((name) => Math.abs(edges[name]) <= 2) ?? 'nowhere';
  return `${side} ${Math.round(100 * (side === 'top' || side === 'bottom' ? x / box.width : y / box.height))}`;
}
