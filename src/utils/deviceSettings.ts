import {
  hasNetworkAddress, PRODUCER_GUARDIAN, PRODUCER_SUPREMA, PRODUCER_TIMY, PRODUCER_VIRDI, PRODUCER_ZK, type Producer,
} from '../types/device';

/** The yes/no settings of a device; labels in devices.settings.<key>. */
export type DeviceSettingKey =
  | 'dontSaveAttendance'
  | 'dontSaveInvalidAttendance'
  | 'dontSaveEvents'
  | 'isAutomaticDataCollectActive'
  | 'isHookActive'
  | 'isMasterDevice'
  | 'isSendProfileImageActive'
  | 'isOldVersion'
  | 'isZkOldName'
  | 'isUserId32Bit'
  | 'useHttps';

export type DeviceSettings = Record<DeviceSettingKey, boolean>;

interface DeviceSettingDefinition {
  key: DeviceSettingKey;
  /** Where the value is inside the settings JSON (backend DtoDeviceSettings). */
  path: readonly string[];
  /** The producers whose devices use it. When it is left out, every device that has settings uses it. */
  producers?: readonly Producer[];
}

const DEVICE_SETTINGS: readonly DeviceSettingDefinition[] = [
  { key: 'isAutomaticDataCollectActive', path: ['IsAutomaticDataCollectActive'] },
  { key: 'dontSaveAttendance', path: ['DontSaveAttendance'] },
  { key: 'dontSaveInvalidAttendance', path: ['DontSaveInvalidAttendance'] },
  { key: 'dontSaveEvents', path: ['DontSaveEvents'] },
  { key: 'isHookActive', path: ['IsHookActive'] },
  // People are enrolled on a reader, never on a board.
  { key: 'isMasterDevice', path: ['IsMasterDevice'], producers: [PRODUCER_ZK, PRODUCER_SUPREMA, PRODUCER_VIRDI, PRODUCER_TIMY] },
  { key: 'isSendProfileImageActive', path: ['IsSendProfileImageActive'], producers: [PRODUCER_ZK, PRODUCER_VIRDI] },
  { key: 'isOldVersion', path: ['ZkDeviceSettings', 'IsOldVersion'], producers: [PRODUCER_ZK] },
  { key: 'isZkOldName', path: ['ZkDeviceSettings', 'IsZkOldName'], producers: [PRODUCER_ZK] },
  { key: 'isUserId32Bit', path: ['TimyDeviceSettings', 'IsUserId32Bit'], producers: [PRODUCER_TIMY] },
  { key: 'useHttps', path: ['GuardianControllerDeviceSettings', 'UseHttps'], producers: [PRODUCER_GUARDIAN] },
];

type JsonObject = Record<string, unknown>;

function asObject(value: unknown): JsonObject | null {
  return value !== null && typeof value === 'object' && !Array.isArray(value) ? (value as JsonObject) : null;
}

function parse(json: string | null): JsonObject {
  try {
    return asObject(JSON.parse(json || '{}')) ?? {};
  } catch {
    return {};
  }
}

/** The key as it is stored: the backend reads the names without regard to letter case, so an existing key keeps its spelling. */
function storedKey(object: JsonObject, name: string): string {
  return Object.keys(object).find((key) => key.toLowerCase() === name.toLowerCase()) ?? name;
}

function readValue(root: JsonObject, path: readonly string[]): boolean {
  let value: unknown = root;
  for (const name of path) {
    const parent = asObject(value);
    value = parent?.[storedKey(parent, name)];
  }
  return value === true;
}

function writeValue(root: JsonObject, path: readonly string[], value: boolean): JsonObject {
  const [name, ...rest] = path;
  const key = storedKey(root, name);
  return { ...root, [key]: rest.length === 0 ? value : writeValue(asObject(root[key]) ?? {}, rest, value) };
}

/** The settings of a producer. A simple reader has none, because nothing connects to it. */
function settingsOf(producer: Producer): readonly DeviceSettingDefinition[] {
  return hasNetworkAddress(producer) ? DEVICE_SETTINGS.filter(({ producers }) => !producers || producers.includes(producer)) : [];
}

/** The settings that a device of this producer uses, in the order the forms list them. */
export function deviceSettingKeysOf(producer: Producer): DeviceSettingKey[] {
  return settingsOf(producer).map(({ key }) => key);
}

export function readDeviceSettings(json: string | null): DeviceSettings {
  const root = parse(json);
  return Object.fromEntries(DEVICE_SETTINGS.map(({ key, path }) => [key, readValue(root, path)])) as DeviceSettings;
}

/** The stored JSON with the changed settings of this producer written into it; everything else in it stays as it is. */
export function writeDeviceSettings(json: string | null, settings: DeviceSettings, producer: Producer): string {
  let root = parse(json);
  for (const { key, path } of settingsOf(producer)) {
    if (readValue(root, path) !== settings[key]) root = writeValue(root, path, settings[key]);
  }
  return JSON.stringify(root);
}
