import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { searchActiveParties } from '../api/partyService';
import type { PartyFullInfo } from '../types/party';
import { PartyPickerField } from './PartyPickerField';
import { Dialog } from './ui';

interface PayrollEmployeePickerDialogProps {
  isOpen: boolean;
  onClose: () => void;
  onAdded: (party: PartyFullInfo) => void;
}

export function PayrollEmployeePickerDialog({ isOpen, onClose, onAdded }: PayrollEmployeePickerDialogProps) {
  const { t } = useTranslation();
  const [isResolving, setIsResolving] = useState(false);

  const handleClose = () => {
    setIsResolving(false);
    onClose();
  };

  const handleResolved = async (partyId: string) => {
    if (!partyId) return;
    setIsResolving(true);
    try {
      const parties = await searchActiveParties();
      const party = parties.find((candidate) => candidate.id === partyId);
      if (party) {
        onAdded(party);
        handleClose();
      }
    } finally {
      setIsResolving(false);
    }
  };

  return (
    <Dialog isOpen={isOpen} onClose={handleClose} onRequestClose={handleClose} width={520}>
      <h4 className="mb-4">{t('payrolls.lines.onboardTitle')}</h4>
      <PartyPickerField isOpen={isOpen} onResolved={handleResolved} />
      {isResolving && <p className="text-sm text-gray-500 dark:text-gray-400">{t('payrolls.lines.onboarding')}</p>}
    </Dialog>
  );
}
