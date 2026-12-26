import type {
  ServerAllowedOperations,
  ServerIdentityInfo,
  ServerOperationalMode,
} from "../../../shared/api";

export interface WriteAuthoritySnapshot {
  nodeOriginId: string;
  nodeRole: string;
  operationalMode: ServerOperationalMode;
  writeEnabled: boolean;
  isDraining: boolean;
  inFlightWrites: number;
  activeOriginId: string | null;
  generation: number;
  priorOriginId: string | null;
  priorGeneration: number | null;
  priorContiguousSequence: number | null;
  isolationConfirmed: boolean;
  isolationMethod: string | null;
  authorizedBy: string | null;
  authorizedAt: string | null;
  incidentNotes: string | null;
  contingencyFeatureEnabled: boolean;
  allowedOperations: ServerAllowedOperations;
  contingencyCorrelativoId: string | null;
  uncertainTableIds: string[];
  uncertainShiftIds: string[];
  fenceToken: string | null;
  fencedAt: string | null;
  diskFenceActive: boolean;
}

export type SyncSenderHealth =
  | "DISABLED"
  | "IDLE_UP_TO_DATE"
  | "SENDING_BACKLOG"
  | "RETRYING_TRANSIENT"
  | "BLOCKED_BY_FAILED_EVENT";

/** Cola de envío y recepción del servidor conectado (`GET /sync/status`). */
export interface SyncStatus {
  role: "sender" | "receiver" | "bidirectional";
  outbox: {
    remoteConfigured: boolean;
    pendingCount: number;
    failedCount: number;
    oldestPendingAt: string | null;
    lastConfirmedAt: string | null;
    senderHealth: SyncSenderHealth;
  };
  checkpoints: Array<{
    lastBatchReceivedAt: string | null;
    lastError: string | null;
  }>;
}

/** Estado de la nube consultado por el servidor local (`GET /sync/peer`). */
export interface SyncPeerStatus {
  configured: boolean;
  reachable: boolean;
  operationalMode: ServerOperationalMode | null;
  writeEnabled: boolean | null;
  checkedAt: string;
}

export type ServerKind = "local" | "cloud";

/** Direcciones guardadas en esta computadora. `editable` es falso en el navegador. */
export interface TerminalServers {
  editable: boolean;
  activeUrl: string;
  activeKind: ServerKind;
  localUrl: string | null;
  cloudUrl: string | null;
}

export type CloudConnectionWarning =
  | "PIN_NOT_SHARED"
  | "CLOUD_HAS_PREVIOUS_DATA"
  | "PHOTOS_NOT_INCLUDED";

export interface CloudConnectionTest {
  url: string;
  /** `BRING_FROM_CLOUD`: la nube es la que vende y sus datos se traen al servidor local. */
  plan: "CONTINUE" | "FULL_SEND" | "BRING_FROM_CLOUD";
  warnings: CloudConnectionWarning[];
}

export interface CloudFullSend {
  phase: "PREPARING" | "SENDING" | "NEEDS_ATTENTION" | "DONE";
  startedAt: string;
  pendingCount: number;
  failedCount: number;
}

/** Cambio en curso de cuál servidor vende. */
export interface CloudTransfer {
  direction: "TO_CLOUD" | "TO_LOCAL";
  phase:
    | "CONFIRMING"
    | "CANCELLING"
    | "COPYING"
    | "NEEDS_ATTENTION"
    | "READY"
    | "FINISHING";
  pendingCount: number;
  rejectedCount: number;
}

/** Nube con la que se sincroniza el servidor local. La clave nunca se recibe. */
export interface CloudConnection {
  mode:
    | "LOCAL_AND_CLOUD"
    | "LOCAL_ONLY"
    | "CLOUD_ONLY"
    | "NOT_CONFIGURED"
    | "UNREADABLE";
  editable: boolean;
  url: string | null;
  keyConfigured: boolean;
  fullSend: CloudFullSend | null;
  /** Ausentes en un servidor anterior a «Solo nube». */
  transfer?: CloudTransfer | null;
  canStartCloudOnly?: boolean;
}

export interface CloudConnectionForm {
  url: string;
  token?: string;
}

export type LocalIsolationMethod =
  | "API_FENCED_VERIFIED"
  | "PHYSICAL_POWER_OFF_ATTESTED";

export interface CloudActivationForm {
  reason: string;
  isolationMethod: LocalIsolationMethod;
  localPoweredOff: boolean;
  fenceToken: string;
  allowBilling: boolean;
  allowCancellations: boolean;
  correlativoId: string;
}

export interface UncertainEntity {
  type: "MESA" | "SHIFT";
  id: string;
  label: string;
}

export interface ActivateHerokuPayload {
  incidentReason: string;
  isolationMethod: LocalIsolationMethod;
  localFenceToken?: string;
  attestedLocalPoweredOffOrServiceDisabled?: boolean;
  allowedOperations: ServerAllowedOperations;
  contingencyCorrelativoId?: string;
}

export interface ContingencyReadinessReport {
  readyForContingencyOrders: boolean;
  readyForContingencyInvoicing: boolean;
  billingAndConfig: {
    safeContingencyCorrelativos: Array<{
      id: string;
      resolutionNumber: string;
      prefix: string;
      startNumber: number;
      endNumber: number;
      currentNumber: number;
    }>;
  };
  blockingIssues: string[];
  warnings: string[];
}

export type ReconciliationResolutionAction =
  | "KEEP_CLOUD"
  | "REQUEUE_LOCAL"
  | "MANUAL_ADJUSTMENT";

export interface ReconciliationItem {
  id: string;
  outboxEventId: string | null;
  originId: string;
  generation: number;
  sequenceNumber: number;
  entityType: string;
  entityId: string;
  operation: string;
  conflictCode: string;
  severity: string;
  status: string;
  businessDate: string;
  tableIds: string[];
  shiftId: string | null;
  invoiceNumber: string | null;
  paymentReferences: string[];
  summary: string;
  localPayload: Record<string, unknown>;
  cloudSnapshot: Record<string, unknown> | null;
  resolutionAction: string | null;
  resolutionNotes: string | null;
  resolvedBy: string | null;
  resolvedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ReconciliationListResponse {
  pendingReviewCount: number;
  resolvedCount: number;
  totalCount: number;
  items: ReconciliationItem[];
}

export interface CutoverCurrencySummary {
  currency: string;
  originalAmount: number;
  baseAmountNio: number;
  transactionCount: number;
}

export interface CutoverVerificationReport {
  businessDate: string;
  localOperationalMode: string;
  localGeneration: number;
  pendingReconciliationCount: number;
  duplicateActiveTables: Array<{ tableId: string; orderIds: string[] }>;
  duplicateInvoiceNumbers: Array<{ invoiceNumber: string; orderIds: string[] }>;
  correlativoWatermarkAdjustments: Array<{
    correlativoId: string;
    prefix: string;
    storedCurrentNumber: number;
    requiredNextNumber: number;
  }>;
  commercialSummary: {
    openOrdersCount: number;
    occupiedTablesCount: number;
    openShiftsCount: number;
    todayPaidOrdersCount: number;
    todayCancelledOrdersCount: number;
    todayTotalBilledNio: number;
    todayPaymentsByCurrency: CutoverCurrencySummary[];
  };
  remoteVerification: {
    checked: boolean;
    reachable: boolean;
    remoteOriginId: string | null;
    remoteOperationalMode: string | null;
    remoteWriteEnabled: boolean | null;
    remoteGeneration: number | null;
    remoteHighestSequence: number | null;
    localAppliedRemoteSequence: number;
    allContingencyEventsApplied: boolean;
    error: string | null;
  };
  readyToReopenLocal: boolean;
  blockingReasons: string[];
  suggestedNextLocalGeneration: number;
  verifiedAt: string;
}

export interface PullFromHerokuResult {
  batchesPulled: number;
  eventsApplied: number;
  eventsAlreadyConfirmed: number;
  eventsSuperseded: number;
  quarantinedLocalEventsCount: number;
  pendingReconciliationCount: number;
  remoteOriginId: string;
  remoteOperationalMode: string;
  remoteWriteEnabled: boolean;
  remoteHighestSequence: number;
  localAppliedRemoteSequence: number;
}

export interface LocalPrinterVerificationItem {
  printerId: string;
  name: string;
  role: string;
  connectionType: "usb" | "network";
  targetLabel: string;
  reachable: boolean;
  latencyMs?: number;
  detail: string;
}

export interface TargetServerEvaluation {
  normalizedTargetUrl: string;
  isSameServer: boolean;
  requiresSessionReset: boolean;
  canOperateCashier: boolean;
  recommendedUseLabel: string;
  warnings: string[];
  targetIdentity: ServerIdentityInfo | null;
}
