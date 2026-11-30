import { useTranslation } from 'react-i18next';
import type { ReservationSlot } from '../types/reservation';
import { Button } from './ui';

interface ReservationSlotPickerProps {
  slots: ReservationSlot[];
  selectedStart: string;
  onSelect: (startDateTime: string) => void;
}

function timeOf(dateTime: string): string {
  return dateTime.slice(11, 16);
}

/** A slot someone holds has a reservationId (manager view) or only a status (resident view). */
export function ReservationSlotPicker({ slots, selectedStart, onSelect }: ReservationSlotPickerProps) {
  const { t } = useTranslation();

  if (slots.length === 0) {
    return <p className="text-sm text-gray-500 dark:text-gray-400">{t('reservations.noSlots')}</p>;
  }

  return (
    <div className="flex flex-wrap gap-2">
      {slots.map((slot) => {
        const isTaken = slot.reservationId !== null || slot.reservationStatus !== null;
        return (
          <Button
            key={slot.startDateTime}
            type="button"
            size="sm"
            variant={slot.startDateTime === selectedStart ? 'solid' : 'default'}
            disabled={isTaken}
            onClick={() => onSelect(slot.startDateTime)}
            title={isTaken ? t('reservations.slotTaken') : undefined}
          >
            {timeOf(slot.startDateTime)}–{timeOf(slot.endDateTime)}
          </Button>
        );
      })}
    </div>
  );
}
