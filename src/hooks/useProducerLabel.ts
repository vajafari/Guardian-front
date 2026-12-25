import { useTranslation } from 'react-i18next';
import { enrollScheme } from '../types/personDeviceEnroll';

/** The text of a device producer, with its SDK version when the producer has more than one (Suprema). */
export function useProducerLabel() {
  const { t } = useTranslation();
  return (producer: number, sdkVersion: number) => {
    const name = t(`applicationInfo.producers.${producer}`);
    return enrollScheme(producer, sdkVersion)?.startsWith('suprema') ? t('persons.device.withSdk', { name, version: sdkVersion }) : name;
  };
}
