// Shared by the board-designer*.mjs checks: the parts of the board designer page (/devices/board-designer) and its usual steps.
import { BASE_URL, browserPart } from './session.mjs';
import { fill, locales } from './access-world.mjs';
import { chooseRecords } from './equipment-picker-helpers.mjs';

export function designerParts(page, texts = locales.fa) {
  const d = texts.boardDesigner;
  const settings = page.getByLabel(d.settings, { exact: true });
  const node = (title) => page.locator(`button.guardian-node-title[title="${title}"]`);
  const field = (label) => settings.getByLabel(label, { exact: true });
  const palette = page.getByLabel(d.equipment, { exact: true });
  const boxButton = (label) => palette.getByRole('button', { name: label, exact: true });
  const closedGroups = async () => {
    await palette.waitFor();
    return (await palette.locator('button[aria-expanded=false]').allInnerTexts()).map((text) => boxButton(text.trim()));
  };
  /** An element of the equipment box by its name. The elements of a closed group are not on the page, so its group is found and opened first. */
  const element = async (label) => {
    const button = boxButton(label);
    for (const group of await closedGroups()) {
      if (await button.count()) break;
      await group.click();
      if (!await button.count()) await group.click();
    }
    return button;
  };
  return {
    settings,
    node,
    field,
    palette,
    /** A group of the box or an element of an open group. */
    boxButton,
    openGroups: async () => { for (const group of await closedGroups()) await group.click(); },
    element,
    /** Adds an element of the box with a click. */
    add: async (label) => (await element(label)).click(),
    canvas: page.getByRole('region', { name: d.canvas }),
    saveButton: page.getByRole('button', { name: texts.buildingDoors.save, exact: true }),
    /** The answer of the page to a save or a connection. */
    status: page.locator('.guardian-designer-status'),
    /** What the save leaves out or deletes. */
    notes: page.locator('.guardian-designer-notes'),
    /** The same field for the helpers that look inside `settings` themselves. */
    inSettings: (label) => page.getByLabel(label, { exact: true }),
    /** Chooses records in a picker field of the settings; `label` may end with the « *» of a required field. */
    choose: (label, ...names) => chooseRecords(field(label), texts, label.replace(' *', ''), ...names),
    /** One of the four connection points of an item: `kind` is a key of `boardDesigner.kinds`, `side` is top, right, bottom or left. */
    socket: (kind, title, side) => page.getByRole('button', { name: fill(d.socket, { kind: d.kinds[kind], title, side: d.sides[side] }), exact: true }),
    /**
     * Draws a line with the mouse from a point to an item or another point. The page is scrolled first: a scroll between pressing and moving
     * the mouse would lose the point.
     */
    drawLine: async (point, target) => {
      await target.scrollIntoViewIfNeeded();
      await point.dragTo(target);
    },
    /** The lines to the readers, cameras, elevators … of the page. */
    wires: (kind) => page.locator(`button.guardian-wire[data-kind="${kind}"]`),
    /** The place of an item on the page. */
    placeOf: (title) => node(title).locator('xpath=..').evaluate(({ style }) => `${style.left} ${style.top}`),
  };
}

/** A part of a check in a browser of its own (`browserPart`), with the parts of the designer page at hand. */
export const designerPart = (results, name, run, options = {}) => browserPart(results, name, (session) =>
  run({ ...session, ...designerParts(session.page, locales[options.language ?? 'fa']) }), options);

export async function openDesigner(page, boardId, doorTitle) {
  await page.goto(`${BASE_URL}/devices/board-designer/${boardId}`, { waitUntil: 'commit' });
  await designerParts(page).node(doorTitle).waitFor();
}

/** Presses the mouse on an item and moves it; the caller releases it. */
export async function drag(page, item, dx, dy) {
  await item.scrollIntoViewIfNeeded();
  const box = await item.boundingBox();
  await page.mouse.move(box.x + 60, box.y + 20);
  await page.mouse.down();
  await page.mouse.move(box.x + 60 + dx, box.y + 20 + dy, { steps: 5 });
}

/** Saves and waits for the answer of the page. */
export async function saveDesign(page, texts = locales.fa) {
  const { saveButton, status } = designerParts(page, texts);
  await saveButton.click();
  await status.getByText(texts.boardDesigner.saved).waitFor();
}

/** Saves something that is refused and waits for the reason. */
export async function saveRefused(page, reason, texts = locales.fa) {
  const { saveButton, status } = designerParts(page, texts);
  await saveButton.click();
  await status.getByText(reason, { exact: true }).waitFor();
}
