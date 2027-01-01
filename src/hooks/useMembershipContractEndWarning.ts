import { useState } from 'react';
import { getMembershipContractEndWarning } from '../api/membershipService';
import type { MembershipContractEndWarning, MembershipSavePayload } from '../types/membership';

/** What the warning depends on; another description does not ask again. */
const keyOf = ({ buildingSpaceId, membershipPlanId, personId, buildingUnitId, startDate }: MembershipSavePayload) =>
  [buildingSpaceId, membershipPlanId, personId, buildingUnitId, startDate].join('|');

/**
 * The warning of a membership that outlives the contract of the member. The first save of such a membership only shows `warning`; saving the
 * same membership again accepts it. `payload` is what the form would send now, so a changed form takes the warning away and is asked again.
 */
export function useMembershipContractEndWarning(payload: MembershipSavePayload, isResident: boolean) {
  const [answer, setAnswer] = useState<{ key: string; warning: MembershipContractEndWarning } | null>(null);
  const key = keyOf(payload);
  const warning = answer?.key === key ? answer.warning : null;

  /** True when the membership may be saved: it has no warning, or the user has seen it. A refusal of the server is thrown. */
  const confirmSave = async (): Promise<boolean> => {
    if (warning) return true;
    const result = await getMembershipContractEndWarning(payload, isResident);
    if (!result.hasWarning) return true;
    setAnswer({ key, warning: result });
    return false;
  };

  return { warning, confirmSave };
}
