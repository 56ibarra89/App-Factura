import type { Order, OrderHistoryPage, OrderStatus } from "../../orders";
import type { SalesReportData } from "../../reports";

export type PosOperationalMode =
  | "local"
  | "read_only_query"
  | "contingency"
  | "cloud_primary"
  | "recovery"
  | "fenced_isolated"
  | "uncertain_blocked";

export type OwnerFreshnessStatus = "UP_TO_DATE" | "DELAYED" | "UNKNOWN";
export type PostgresCapacityAlertLevel = "OK" | "WARNING_70" | "CRITICAL_85";

export type OwnerDatePreset =
  | "today"
  | "week"
  | "month"
  | "twelve_months"
  | "custom";

export type OwnerPortalTab = "summary" | "orders" | "invoices";

export interface OwnerCurrencyTotal {
  currency: string;
  originalAmount: number | null;
  baseAmountNio: number;
  transactionCount: number;
}

export interface OwnerOrderStatusCounts {
  pending: number;
  preparing: number;
  ready: number;
  delivered: number;
  paid: number;
  cancelled: number;
  total: number;
}

export interface OwnerFreshnessSummary {
  operationalMode: PosOperationalMode;
  targetVisibilitySeconds: number;
  staleThresholdSeconds: number;
  unknownThresholdSeconds: number;
  lastConfirmedBatchAt: string | null;
  lastReplicatedEventAt: string | null;
  ageSinceLastBatchSeconds: number | null;
  freshnessStatus: OwnerFreshnessStatus;
  meetsSixtySecondTarget: boolean;
  hasPendingGaps: boolean;
  hasActiveSyncError: boolean;
  lastSyncError: string | null;
  serverTimestamp: string;
  notice: string;
}

export interface OwnerOverviewData {
  salesReport: SalesReportData;
  currencyTotals: OwnerCurrencyTotal[];
  orderStatusCounts: OwnerOrderStatusCounts;
  freshness: OwnerFreshnessSummary;
}

export interface OwnerCapacitySummary {
  measuredAt: string;
  planMaxMb: number;
  usedMb: number;
  usagePercent: number;
  warningThresholdPercent: number;
  criticalThresholdPercent: number;
  alertLevel: PostgresCapacityAlertLevel;
  recommendation: string;
}

export interface OwnerOrdersQuery {
  startDate: Date;
  endDate: Date;
  page: number;
  pageSize: number;
  search?: string;
  paymentMethodId?: string;
  view: "all" | "invoices";
  statuses?: OrderStatus[];
}

export type OwnerOrdersPage = OrderHistoryPage;
export type OwnerOrderRecord = Order;
