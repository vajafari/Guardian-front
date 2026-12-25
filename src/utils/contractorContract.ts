import type { ContractorContract } from '../types/contractorContract';

/** «Title (number)» — how a contractor's contract is named in the contract choice and in the people grid. */
export function contractorContractLabel(contract: Pick<ContractorContract, 'title' | 'contractNumber'>): string {
  return `${contract.title} (${contract.contractNumber})`;
}
