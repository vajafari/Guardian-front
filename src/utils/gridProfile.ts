export interface GridColumnLayout {
  order: string[];
  hidden: string[];
}

export type GridProfile = Record<string, unknown>;

function isRecord(value: unknown): value is GridProfile {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function fieldKey(record: GridProfile, key: string): string {
  const pascalCase = key[0].toUpperCase() + key.slice(1);
  return Object.hasOwn(record, key) || !Object.hasOwn(record, pascalCase) ? key : pascalCase;
}

function field(record: GridProfile, key: string): unknown {
  return record[fieldKey(record, key)];
}

function withFields(record: GridProfile, fields: GridProfile): GridProfile {
  return { ...record, ...Object.fromEntries(Object.entries(fields).map(([key, value]) => [fieldKey(record, key), value])) };
}

function getSettings(profile: GridProfile): GridProfile {
  const settings = field(profile, 'gridViewSettings');
  return isRecord(settings) ? settings : {};
}

export function parseGridProfile(value: string): GridProfile {
  const profile: unknown = JSON.parse(value);
  if (!isRecord(profile)) throw new Error('Invalid grid profile');
  const settings = field(profile, 'gridViewSettings');
  if (settings !== undefined && !isRecord(settings)) throw new Error('Invalid grid settings');
  return profile;
}

function readColumns(grid: unknown): GridProfile[] | undefined {
  if (!isRecord(grid)) return;
  const columns = field(grid, 'columns');
  return Array.isArray(columns) ? columns.filter(isRecord) : undefined;
}

export function readGridColumnLayout(profile: GridProfile, stateKey: string, columnNames: readonly string[]): GridColumnLayout | undefined {
  const columns = readColumns(getSettings(profile)[stateKey]);
  if (!columns) return;
  const configured = new Map<string, { rank: number; visible: boolean }>();
  for (const [index, column] of columns.entries()) {
    const name = field(column, 'columnPropNames');
    const rank = field(column, 'sortNumber');
    if (typeof name === 'string' && columnNames.includes(name)) {
      configured.set(name, { rank: typeof rank === 'number' && Number.isFinite(rank) ? rank : index, visible: field(column, 'isVisible') !== false });
    }
  }
  return {
    order: [...configured].sort((left, right) => left[1].rank - right[1].rank).map(([name]) => name),
    hidden: columnNames.filter((name) => !configured.get(name)?.visible),
  };
}

export function writeGridColumnLayout(
  profile: GridProfile, stateKey: string, columnNames: readonly string[], layout: GridColumnLayout,
): GridProfile {
  const settings = getSettings(profile);
  const current = settings[stateKey];
  const grid = isRecord(current) ? current : { itemsPerPage: 15, latestSelectedPage: 1 };
  const existing = new Map((readColumns(grid) ?? []).map((column) => [field(column, 'columnPropNames'), column]));
  const order = [...new Set([...layout.order, ...columnNames])].filter((name) => columnNames.includes(name));
  const columns = order.map((name, index) => {
    const original = existing.get(name) ?? {};
    return withFields(original, {
      columnPropNames: name,
      isVisible: !layout.hidden.includes(name),
      sortNumber: index,
      sortNumberPrimitive: columnNames.indexOf(name),
    });
  });
  const nextGrid = withFields(grid, { columns });
  return withFields(profile, { gridViewSettings: { ...settings, [stateKey]: nextGrid } });
}
