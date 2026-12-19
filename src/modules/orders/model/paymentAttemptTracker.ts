import { ApiClientError, getApiBaseUrl } from "../../../shared/api";
import { localStore, type IKeyValueStorage } from "../../../shared/storage";

export type PaymentAttemptOperationKind =
  | "FINALIZE"
  | "SPLIT_CHECKOUT"
  | "CREATE_PAID";

export interface PaymentAttemptIntentInput {
  operation: PaymentAttemptOperationKind;
  targetOrderId: string;
  payments?: ReadonlyArray<{
    method?: string;
    amount?: number;
    currency?: string;
    methodConfigId?: string;
    reference?: string;
  }>;
  mode?: string;
  accountName?: string;
  subAccountAmount?: number;
  itemsCount?: number;
}

interface StoredPaymentAttemptRecord {
  attemptId: string;
  intentSignature: string;
  createdAtMs: number;
}

const ATTEMPT_TTL_MS = 12 * 60 * 60 * 1000;

function generateAttemptId(): string {
  const randomUuid = globalThis.crypto?.randomUUID?.();
  if (randomUuid) {
    return `PAY-${randomUuid}`;
  }
  const fallback = `${Date.now().toString(16)}-${Math.random().toString(16).slice(2, 14)}`;
  return `PAY-${fallback}`;
}

export function buildPaymentAttemptStorageKey(
  serverBaseUrl: string,
  operation: PaymentAttemptOperationKind,
  targetOrderId: string,
): string {
  const cleanServer = (serverBaseUrl || "default").trim().toLowerCase();
  return `paymentAttempt:v1:${cleanServer}:${operation}:${targetOrderId}`;
}

export function buildPaymentIntentSignature(
  input: PaymentAttemptIntentInput,
): string {
  const normalizedPayments = (input.payments ?? []).map((p) => ({
    method: String(p.method ?? "").trim().toUpperCase(),
    amount: Number(Number(p.amount ?? 0).toFixed(2)),
    currency: String(p.currency ?? "NIO").trim().toUpperCase(),
    methodConfigId: p.methodConfigId ?? "",
    reference: typeof p.reference === "string" ? p.reference.trim() : "",
  }));

  return JSON.stringify({
    op: input.operation,
    target: input.targetOrderId,
    mode: input.mode ?? null,
    account: input.accountName?.trim() ?? null,
    subAmt:
      typeof input.subAccountAmount === "number"
        ? Number(input.subAccountAmount.toFixed(2))
        : null,
    itemsCount: input.itemsCount ?? null,
    payments: normalizedPayments,
  });
}

export function acquirePersistentPaymentAttemptId(
  input: PaymentAttemptIntentInput,
  options?: {
    storage?: Pick<IKeyValueStorage, "getItem" | "setItem">;
    serverBaseUrl?: string;
    nowMs?: number;
  },
): string {
  const storage = options?.storage ?? localStore;
  const serverBaseUrl = options?.serverBaseUrl ?? getApiBaseUrl();
  const nowMs = options?.nowMs ?? Date.now();
  const key = buildPaymentAttemptStorageKey(
    serverBaseUrl,
    input.operation,
    input.targetOrderId,
  );
  const intentSignature = buildPaymentIntentSignature(input);

  try {
    const raw = storage.getItem(key);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<StoredPaymentAttemptRecord>;
      const isFresh =
        typeof parsed.createdAtMs === "number" &&
        nowMs - parsed.createdAtMs <= ATTEMPT_TTL_MS;
      if (
        isFresh &&
        typeof parsed.attemptId === "string" &&
        parsed.attemptId.startsWith("PAY-") &&
        parsed.intentSignature === intentSignature
      ) {
        return parsed.attemptId;
      }
    }
  } catch {
    // Ignorar registro previo corrupto y emitir nuevo ID
  }

  const attemptId = generateAttemptId();
  const record: StoredPaymentAttemptRecord = {
    attemptId,
    intentSignature,
    createdAtMs: nowMs,
  };
  try {
    storage.setItem(key, JSON.stringify(record));
  } catch {
    // Continuar con el ID generado en memoria si el almacenamiento está lleno
  }
  return attemptId;
}

export function clearPersistentPaymentAttemptId(
  operation: PaymentAttemptOperationKind,
  targetOrderId: string,
  expectedAttemptId?: string,
  options?: {
    storage?: Pick<IKeyValueStorage, "getItem" | "removeItem">;
    serverBaseUrl?: string;
  },
): void {
  const storage = options?.storage ?? localStore;
  const serverBaseUrl = options?.serverBaseUrl ?? getApiBaseUrl();
  const key = buildPaymentAttemptStorageKey(
    serverBaseUrl,
    operation,
    targetOrderId,
  );

  try {
    if (expectedAttemptId) {
      const raw = storage.getItem(key);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<StoredPaymentAttemptRecord>;
        if (parsed.attemptId && parsed.attemptId !== expectedAttemptId) {
          return;
        }
      }
    }
    storage.removeItem(key);
  } catch {
    storage.removeItem(key);
  }
}

export function shouldRetainPaymentAttemptOnError(error: unknown): boolean {
  if (error instanceof ApiClientError) {
    // Conservar ID sólo ante caída/timeout o indisponibilidad transitoria donde la respuesta pudo perderse
    if (
      error.status === 408 ||
      error.status === 502 ||
      error.status === 503 ||
      error.status === 504 ||
      error.status === 0
    ) {
      return true;
    }
    return false;
  }
  // Errores de red de fetch (TypeError: Failed to fetch / AbortError) conservan el attemptId para recuperar el cobro
  return true;
}

export async function runWithPersistentPaymentAttempt<T>(
  input: PaymentAttemptIntentInput,
  execute: (paymentAttemptId: string) => Promise<T>,
  options?: {
    storage?: Pick<IKeyValueStorage, "getItem" | "setItem" | "removeItem">;
    serverBaseUrl?: string;
  },
): Promise<T> {
  const attemptId = acquirePersistentPaymentAttemptId(input, options);
  try {
    const result = await execute(attemptId);
    clearPersistentPaymentAttemptId(
      input.operation,
      input.targetOrderId,
      attemptId,
      options,
    );
    return result;
  } catch (error) {
    if (!shouldRetainPaymentAttemptOnError(error)) {
      clearPersistentPaymentAttemptId(
        input.operation,
        input.targetOrderId,
        attemptId,
        options,
      );
    }
    throw error;
  }
}
