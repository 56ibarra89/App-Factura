import { apiClient } from "../../../shared/api";
import { deviceGateway, type PrinterConfig } from "../../devices";
import type {
  ActivateHerokuPayload,
  CloudConnection,
  CloudConnectionForm,
  CloudConnectionTest,
  ContingencyReadinessReport,
  CutoverVerificationReport,
  LocalPrinterVerificationItem,
  PullFromHerokuResult,
  ReconciliationItem,
  ReconciliationListResponse,
  ReconciliationResolutionAction,
  SyncPeerStatus,
  SyncStatus,
  UncertainEntity,
  WriteAuthoritySnapshot,
} from "../model/contingency.types";

function validateAuthoritySnapshot(raw: unknown): WriteAuthoritySnapshot {
  if (
    !raw ||
    typeof raw !== "object" ||
    typeof (raw as WriteAuthoritySnapshot).operationalMode !== "string" ||
    typeof (raw as WriteAuthoritySnapshot).generation !== "number"
  ) {
    throw new Error("Respuesta inválida de estado de autoridad del servidor.");
  }
  return raw as WriteAuthoritySnapshot;
}

function validateReconciliationList(raw: unknown): ReconciliationListResponse {
  if (
    !raw ||
    typeof raw !== "object" ||
    !Array.isArray((raw as ReconciliationListResponse).items)
  ) {
    throw new Error("Respuesta inválida de la bandeja de conciliación.");
  }
  return raw as ReconciliationListResponse;
}

function validateCutoverReport(raw: unknown): CutoverVerificationReport {
  if (
    !raw ||
    typeof raw !== "object" ||
    typeof (raw as CutoverVerificationReport).readyToReopenLocal !==
      "boolean" ||
    !Array.isArray((raw as CutoverVerificationReport).blockingReasons)
  ) {
    throw new Error("Respuesta inválida de verificación de corte.");
  }
  return raw as CutoverVerificationReport;
}

function validateReadinessReport(raw: unknown): ContingencyReadinessReport {
  const report = raw as ContingencyReadinessReport | null;
  if (
    !report ||
    !Array.isArray(report.blockingIssues) ||
    !Array.isArray(report.billingAndConfig?.safeContingencyCorrelativos)
  ) {
    throw new Error("Respuesta inválida de preparación de la nube.");
  }
  return report;
}

function validateSyncStatus(raw: unknown): SyncStatus {
  const status = raw as SyncStatus | null;
  if (
    !status ||
    typeof status.outbox?.pendingCount !== "number" ||
    typeof status.outbox.failedCount !== "number" ||
    !Array.isArray(status.checkpoints)
  ) {
    throw new Error("Respuesta inválida del estado de sincronización.");
  }
  return status;
}

function validateSyncPeer(raw: unknown): SyncPeerStatus {
  const peer = raw as SyncPeerStatus | null;
  if (
    !peer ||
    typeof peer.configured !== "boolean" ||
    typeof peer.reachable !== "boolean"
  ) {
    throw new Error("Respuesta inválida del estado de la nube.");
  }
  return peer;
}

const CLOUD_MODES = [
  "LOCAL_AND_CLOUD",
  "LOCAL_ONLY",
  "CLOUD_ONLY",
  "NOT_CONFIGURED",
  "UNREADABLE",
];

function validateCloudConnection(raw: unknown): CloudConnection {
  const connection = raw as CloudConnection | null;
  if (
    !connection ||
    !CLOUD_MODES.includes(connection.mode) ||
    typeof connection.editable !== "boolean"
  ) {
    throw new Error("Respuesta inválida de la configuración de la nube.");
  }
  return connection;
}

function validateCloudTest(raw: unknown): CloudConnectionTest {
  const result = raw as CloudConnectionTest | null;
  if (
    !result ||
    typeof result.url !== "string" ||
    !["CONTINUE", "FULL_SEND", "BRING_FROM_CLOUD"].includes(result.plan) ||
    !Array.isArray(result.warnings)
  ) {
    throw new Error("Respuesta inválida de la prueba de la nube.");
  }
  return result;
}

/** El servidor consulta la nube anterior y la nueva, y espera a que termine el envío en curso. */
const CLOUD_CHANGE_TIMEOUT_MS = 110_000;

export const contingencyGateway = {
  getCloudConnection(): Promise<CloudConnection> {
    return apiClient("/sync/cloud", {
      trackUserActivity: false,
      validateResponse: validateCloudConnection,
    });
  },

  getCloudAddress(): Promise<{
    mode: "LOCAL_AND_CLOUD" | "LOCAL_ONLY" | "CLOUD_ONLY" | null;
    url: string | null;
  }> {
    return apiClient("/sync/cloud/address", { trackUserActivity: false });
  },

  testCloudConnection(form: CloudConnectionForm): Promise<CloudConnectionTest> {
    return apiClient("/sync/cloud/test", {
      method: "POST",
      timeoutMs: 35_000,
      trackUserActivity: true,
      body: JSON.stringify(form),
      validateResponse: validateCloudTest,
    });
  },

  saveCloudConnection(
    form: CloudConnectionForm & { confirmPreviousCloudIdle?: boolean },
  ): Promise<CloudConnection> {
    return apiClient("/sync/cloud", {
      method: "PUT",
      timeoutMs: CLOUD_CHANGE_TIMEOUT_MS,
      trackUserActivity: true,
      body: JSON.stringify(form),
      validateResponse: validateCloudConnection,
    });
  },

  disconnectCloud(options: {
    confirmPreviousCloudIdle?: boolean;
    acceptUnsentChanges?: boolean;
  }): Promise<CloudConnection> {
    return apiClient("/sync/cloud/disconnect", {
      method: "POST",
      timeoutMs: CLOUD_CHANGE_TIMEOUT_MS,
      trackUserActivity: true,
      body: JSON.stringify(options),
      validateResponse: validateCloudConnection,
    });
  },

  restartFullSend(): Promise<CloudConnection> {
    return apiClient("/sync/cloud/full-send", {
      method: "POST",
      trackUserActivity: true,
      body: JSON.stringify({}),
      validateResponse: validateCloudConnection,
    });
  },

  /** Entrega la venta a la nube. En una nube sin servidor local, empieza a vender. */
  switchToCloudOnly(): Promise<CloudConnection> {
    return apiClient("/sync/cloud/cloud-only", {
      method: "POST",
      timeoutMs: CLOUD_CHANGE_TIMEOUT_MS,
      trackUserActivity: true,
      body: JSON.stringify({}),
      validateResponse: validateCloudConnection,
    });
  },

  cancelCloudOnly(options: {
    confirmPreviousCloudIdle?: boolean;
  }): Promise<CloudConnection> {
    return apiClient("/sync/cloud/cloud-only/cancel", {
      method: "POST",
      timeoutMs: CLOUD_CHANGE_TIMEOUT_MS,
      trackUserActivity: true,
      body: JSON.stringify(options),
      validateResponse: validateCloudConnection,
    });
  },

  bringFromCloud(form: CloudConnectionForm): Promise<CloudConnection> {
    return apiClient("/sync/cloud/return-to-local", {
      method: "POST",
      timeoutMs: CLOUD_CHANGE_TIMEOUT_MS,
      trackUserActivity: true,
      body: JSON.stringify(form),
      validateResponse: validateCloudConnection,
    });
  },

  finishReturnToLocal(): Promise<CloudConnection> {
    return apiClient("/sync/cloud/return-to-local/finish", {
      method: "POST",
      timeoutMs: CLOUD_CHANGE_TIMEOUT_MS,
      trackUserActivity: true,
      body: JSON.stringify({}),
      validateResponse: validateCloudConnection,
    });
  },

  getSyncStatus(): Promise<SyncStatus> {
    return apiClient("/sync/status", {
      trackUserActivity: false,
      validateResponse: validateSyncStatus,
    });
  },

  /** La nube puede tardar en despertar; el servidor local espera hasta 20 s. */
  getSyncPeer(): Promise<SyncPeerStatus> {
    return apiClient("/sync/peer", {
      timeoutMs: 25_000,
      trackUserActivity: false,
      validateResponse: validateSyncPeer,
    });
  },

  /** Vuelve a encolar los cambios con error y los envía a la nube. */
  retrySync(): Promise<{ requeued: number; confirmedCount: number }> {
    return apiClient("/sync/retry-failed", {
      method: "POST",
      trackUserActivity: true,
      body: JSON.stringify({}),
    });
  },

  getAuthorityStatus(): Promise<WriteAuthoritySnapshot> {
    return apiClient("/contingency/status", {
      trackUserActivity: false,
      validateResponse: validateAuthoritySnapshot,
    });
  },

  getReadiness(): Promise<ContingencyReadinessReport> {
    return apiClient("/contingency/readiness", {
      trackUserActivity: false,
      validateResponse: validateReadinessReport,
    });
  },

  activateHeroku(
    payload: ActivateHerokuPayload,
  ): Promise<WriteAuthoritySnapshot> {
    return apiClient("/contingency/activate-heroku", {
      method: "POST",
      trackUserActivity: true,
      body: JSON.stringify(payload),
      validateResponse: validateAuthoritySnapshot,
    });
  },

  confirmLocalAuthority(reason: string): Promise<WriteAuthoritySnapshot> {
    return apiClient("/contingency/confirm-local-authority", {
      method: "POST",
      trackUserActivity: true,
      body: JSON.stringify({ reason, attestedHerokuNotInContingency: true }),
      validateResponse: validateAuthoritySnapshot,
    });
  },

  clearUncertainEntity(
    entity: Pick<UncertainEntity, "type" | "id">,
    reviewNotes: string,
  ): Promise<WriteAuthoritySnapshot> {
    return apiClient("/contingency/clear-uncertain-entity", {
      method: "POST",
      trackUserActivity: true,
      body: JSON.stringify({
        entityType: entity.type,
        entityId: entity.id,
        reviewNotes,
      }),
      validateResponse: validateAuthoritySnapshot,
    });
  },

  pullFromHeroku(maxBatches = 25): Promise<PullFromHerokuResult> {
    return apiClient("/contingency/pull-from-heroku", {
      method: "POST",
      trackUserActivity: true,
      body: JSON.stringify({ maxBatches }),
    });
  },

  listReconciliation(status?: string): Promise<ReconciliationListResponse> {
    const query = status ? `?status=${encodeURIComponent(status)}` : "";
    return apiClient(`/contingency/reconciliation${query}`, {
      trackUserActivity: false,
      validateResponse: validateReconciliationList,
    });
  },

  resolveReconciliation(
    id: string,
    action: ReconciliationResolutionAction,
    notes: string,
  ): Promise<ReconciliationItem> {
    return apiClient(
      `/contingency/reconciliation/${encodeURIComponent(id)}/resolve`,
      {
        method: "POST",
        trackUserActivity: true,
        body: JSON.stringify({ action, notes }),
      },
    );
  },

  getCutoverVerification(
    skipRemoteProbe = false,
  ): Promise<CutoverVerificationReport> {
    const query = skipRemoteProbe ? "?skipRemoteProbe=true" : "";
    return apiClient(`/contingency/cutover-verification${query}`, {
      trackUserActivity: false,
      validateResponse: validateCutoverReport,
    });
  },

  reopenLocal(
    reason: string,
    skipRemoteProbe = false,
  ): Promise<{
    snapshot: WriteAuthoritySnapshot;
    verification: CutoverVerificationReport;
    requeuedLocalEventsCount: number;
    adjustedCorrelativosCount: number;
  }> {
    return apiClient("/contingency/reopen-local", {
      method: "POST",
      trackUserActivity: true,
      body: JSON.stringify({ reason, skipRemoteProbe }),
    });
  },

  fenceLocal(reason: string): Promise<{
    snapshot: WriteAuthoritySnapshot;
    drainedCleanly: boolean;
    finalCommittedSequence: number | null;
    pendingOutboxCount: number;
  }> {
    return apiClient("/contingency/fence-local", {
      method: "POST",
      trackUserActivity: true,
      body: JSON.stringify({ reason }),
    });
  },

  returnHerokuToQuery(reason: string): Promise<{
    snapshot: WriteAuthoritySnapshot;
    drainedCleanly: boolean;
    finalContingencySequence: number | null;
  }> {
    return apiClient("/contingency/return-heroku-to-query", {
      method: "POST",
      trackUserActivity: true,
      body: JSON.stringify({ reason }),
    });
  },

  /**
   * Comprueba las impresoras térmicas locales (LAN IPv4:9100 y USB Windows) directamente
   * desde el proceso Electron de la terminal, incluso cuando la API activa está en Heroku.
   */
  async verifyLocalPrinters(): Promise<LocalPrinterVerificationItem[]> {
    const printApi = typeof window !== "undefined" ? window.printAPI : undefined;
    const printers: PrinterConfig[] = await deviceGateway
      .getPrinters()
      .catch(() => []);
    const activePrinters = printers.filter((p) => p.isActive);

    if (!printApi) {
      return activePrinters.map((printer) => ({
        printerId: printer.id,
        name: printer.name,
        role: printer.role,
        connectionType: printer.connectionType,
        targetLabel:
          printer.connectionType === "network"
            ? `${printer.ipAddress ?? "sin-ip"}:${printer.port ?? 9100}`
            : (printer.windowsDeviceName ?? "impresora-sistema"),
        reachable: false,
        detail:
          "La prueba directa LAN/USB requiere ejecutar App-Factura en Electron de escritorio.",
      }));
    }

    const systemPrinters = await printApi.getSystemPrinters().catch(() => []);
    const results: LocalPrinterVerificationItem[] = [];

    for (const printer of activePrinters) {
      if (printer.connectionType === "network") {
        const host = printer.ipAddress?.trim() ?? "";
        const port = printer.port ?? 9100;
        if (!host) {
          results.push({
            printerId: printer.id,
            name: printer.name,
            role: printer.role,
            connectionType: "network",
            targetLabel: "Sin IP configurada",
            reachable: false,
            detail: "Configura una IP privada en Periféricos.",
          });
          continue;
        }
        const ping = await printApi
          .testNetworkPrinter({ host, port, timeoutMs: 3000 })
          .catch((err: unknown) => ({
            success: false,
            latencyMs: undefined,
            error: err instanceof Error ? err.message : "Error de red local",
          }));

        results.push({
          printerId: printer.id,
          name: printer.name,
          role: printer.role,
          connectionType: "network",
          targetLabel: `${host}:${port}`,
          reachable: ping.success,
          latencyMs: "latencyMs" in ping ? ping.latencyMs : undefined,
          detail: ping.success
            ? `Accesible en LAN (${
                "latencyMs" in ping && ping.latencyMs !== undefined
                  ? `${ping.latencyMs} ms`
                  : "OK"
              })`
            : (ping.error ?? "Sin respuesta en la red local"),
        });
      } else {
        const deviceName = printer.windowsDeviceName?.trim() ?? "";
        const installed = deviceName
          ? systemPrinters.some((sp) => sp.name === deviceName)
          : systemPrinters.length > 0;
        results.push({
          printerId: printer.id,
          name: printer.name,
          role: printer.role,
          connectionType: "usb",
          targetLabel: deviceName || "Predeterminada de Windows",
          reachable: installed,
          detail: installed
            ? "Reconocida por Windows en esta terminal"
            : "No encontrada en las impresoras instaladas de Windows",
        });
      }
    }

    return results;
  },
};
