import { hasNetworkAddress, type DeviceErrorCode, type DevicePayload, type Producer } from '../types/device';

export const MAX_DEVICE_INTEGER = 2_147_483_647;
export const MAX_DEVICE_TCP_PORT = 65_534;
export const DEVICE_TEXT_LIMITS = { title: 1000, serialNumber: 200, devicePassword: 200, deviceDescription: 4000 } as const;

const IPV4_OCTET = /^(?:25[0-5]|2[0-4][0-9]|1[0-9][0-9]|[1-9]?[0-9])$/;

/** The first field that is not right. `producer` is the producer of the chosen type, if it is known. */
export function validateDevicePayload(payload: DevicePayload, producer: Producer | undefined): DeviceErrorCode | null {
  if (!payload.deviceTypeId || !payload.buildingId) return 'missing-fields';
  if (!Number.isInteger(payload.deviceNumber) || payload.deviceNumber < 1 || payload.deviceNumber > MAX_DEVICE_INTEGER) return 'number-invalid';
  if (!payload.title.trim() || payload.title.length > DEVICE_TEXT_LIMITS.title) return 'title-invalid';
  if ((payload.serialNumber?.length ?? 0) > DEVICE_TEXT_LIMITS.serialNumber) return 'serial-number-too-long';
  if (payload.connectionMode !== 1 && payload.connectionMode !== 2) return 'connection-mode-invalid';
  if (hasNetworkAddress(producer)) {
    const octets = payload.deviceIp?.split('.') ?? [];
    if (octets.length !== 4 || !octets.every((octet) => octet === octet.trim() && IPV4_OCTET.test(octet))) return 'ip-invalid';
    if (!Number.isInteger(payload.tcpPort) || payload.tcpPort < 1 || payload.tcpPort > MAX_DEVICE_TCP_PORT) return 'tcp-port-invalid';
  }
  if (!Number.isInteger(payload.connectTimeout) || payload.connectTimeout < 0 || payload.connectTimeout > MAX_DEVICE_INTEGER) return 'connect-timeout-invalid';
  if ((payload.devicePassword?.length ?? 0) > DEVICE_TEXT_LIMITS.devicePassword) return 'device-password-too-long';
  if ((payload.deviceDescription?.length ?? 0) > DEVICE_TEXT_LIMITS.deviceDescription) return 'description-too-long';
  return null;
}
