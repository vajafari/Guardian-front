export interface FinAccountingEntity {
  id: string;
  title: string;
}

export interface FinFiscalYear {
  id: string;
  title: string;
  accountingEntityId: string;
}

/** FiscalPeriodStatusEnumeration. */
export type FinFiscalPeriodStatus = number;

export interface FinFiscalPeriod {
  id: string;
  fiscalYearId: string;
  periodNumber: number;
  title: string;
  startDate: string;
  endDate: string;
  status: FinFiscalPeriodStatus;
}

export interface FinFund {
  id: string;
  code: number;
  title: string;
  isActive: boolean;
}

export interface FinCostCategory {
  id: string;
  parentCostCategoryId: string | null;
  title: string;
  isActive: boolean;
}

export interface FinAccountingEntityBuilding {
  accountingEntityId: string;
  buildingId: string;
  buildingTitle: string;
}

/** FinAccountTypeEnumeration. */
export type FinAccountType = 1 | 2 | 3 | 4 | 5; // 1 Asset, 2 Liability, 3 FundBalance, 4 Income, 5 Expense

/** DtoAccount — ChartOfAccount is a flat list, no parent/child hierarchy. */
export interface FinAccount {
  id: string;
  code: number;
  title: string;
  accountType: FinAccountType;
  isActive: boolean;
}
