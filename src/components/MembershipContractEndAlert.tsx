import { useTranslation } from 'react-i18next';
import type { MembershipContractEndWarning } from '../types/membership';
import { formatApiDate } from '../utils/dateTime';
import { Alert } from './ui';

interface MembershipContractEndAlertProps {
  warning: MembershipContractEndWarning;
  /** The plan costs something, so the alert also says that nothing is refunded. */
  isPaid: boolean;
}

/** Says that the membership goes on after the contract of the member, and what happens then. */
export function MembershipContractEndAlert({ warning, isPaid }: MembershipContractEndAlertProps) {
  const { t, i18n } = useTranslation();
  const language = i18n.resolvedLanguage;
  const contractEnd = formatApiDate(warning.contractEndDate, language);
  return (
    <Alert type="warning" className="mb-4">
      <p>
        {warning.membershipEndDate
          ? t('memberships.contractEndWarning.longer', { contractEnd, membershipEnd: formatApiDate(warning.membershipEndDate, language) })
          : t('memberships.contractEndWarning.withoutEnd', { contractEnd })}
      </p>
      <p className="mt-1">{t(`memberships.contractEndWarning.${isPaid ? 'closedWithoutRefund' : 'closed'}`)}</p>
    </Alert>
  );
}
