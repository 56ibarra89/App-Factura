import type { CashExpense } from "./cash-expense.types";

export interface ShiftSales {
  cash: number;
  card: number;
  app: number;
  total: number;
}

export interface Shift {
  id: string;
  cashierName: string;
  startTime: Date;
  endTime?: Date;
  openingAmount: number;
  closingAmount?: number;
  totalSales: ShiftSales;
  totalExpenses?: number;
  totalExpensesSnapshot?: number;
  expectedCash?: number;
  cashDifference?: number;
  declaredCardAmount?: number;
  cardDifference?: number;
  declaredAppAmount?: number;
  appDifference?: number;
  totalDeclaredAmount?: number;
  totalDifference?: number;
  discrepancyReason?: string;
  authorizedById?: string;
  authorizedByName?: string;
  authorizedByRole?: string;
  denominationBreakdown?: CashDenominationCount[];
  usdDenominationBreakdown?: CashDenominationCount[];
  cashByCurrency?: ShiftCashByCurrency;
  paymentBreakdown?: ShiftPaymentBreakdown[];
  totalPaymentCommission?: number;
  netSales?: number;
  expenses?: CashExpense[];
  status: "open" | "closed";
  closeType?: "HANDOVER" | "END_OF_DAY";
  notes?: string;
  cashRegisterName?: string;
}

export interface ShiftPaymentBreakdown {
  methodId: string;
  name: string;
  type: string;
  currency: string;
  transactionCount: number;
  grossAmount: number;
  commissionAmount: number;
  netAmount: number;
}

export interface OpenShiftData {
  cashierName: string;
  openingAmount: number;
  cashRegisterName?: string;
}

export interface CloseShiftData {
  closingAmount: number;
  countedUsd?: number;
  declaredCardAmount?: number;
  declaredAppAmount?: number;
  notes?: string;
  discrepancyReason?: string;
  authorizationPin?: string;
  denominationBreakdown?: CashDenominationCount[];
  usdDenominationBreakdown?: CashDenominationCount[];
  closeType?: "HANDOVER" | "END_OF_DAY";
}

export interface CashDenominationCount {
  denomination: number;
  quantity: number;
}

export interface ShiftCashByCurrency {
  expectedNio: number;
  countedNio: number;
  expectedUsd: number;
  countedUsd: number;
  countedUsdEquivalentNio: number;
}

export interface ShiftCloseCount {
  cash?: number;
  usd?: number;
  card?: number;
  app?: number;
}

export interface ShiftCloseBlockingOrder {
  id: string;
  invoiceNumber?: string;
  status: string;
  tables: string[];
}

export interface ShiftCloseBlockingTable {
  id: string;
  label: string;
  orderIds: string[];
}

export interface ShiftClosePreview {
  shiftId: string;
  discrepancyThreshold: number;
  blockingOrders: ShiftCloseBlockingOrder[];
  blockingTables: ShiftCloseBlockingTable[];
  canClose: boolean;
  requiresAuthorization?: boolean;
  requiresUsdCount?: boolean;
  incompleteUsdHistory?: boolean;
  closeType?: "HANDOVER" | "END_OF_DAY";
}
