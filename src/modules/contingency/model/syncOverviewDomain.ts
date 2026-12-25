import type {
  SyncPeerStatus,
  SyncStatus,
  WriteAuthoritySnapshot,
} from "./contingency.types";

export interface OverviewState {
  label: string;
  color: "success" | "info" | "warning" | "error";
  detail: string;
}

export interface SyncOverview {
  sync: OverviewState;
  local: OverviewState;
  cloud: OverviewState;
  /** Último cambio confirmado por la nube o recibido por ella. */
  lastSyncAt: string | null;
  canRetry: boolean;
}

const CHECKING: OverviewState = {
  label: "Consultando…",
  color: "info",
  detail: "Esperando respuesta.",
};

const CLOUD_ONLY_SYNC: OverviewState = {
  label: "Sin copia en el local",
  color: "info",
  detail: "Los datos están en la nube. Se traen al volver a usar el local.",
};

const changes = (count: number) =>
  count === 1 ? "1 cambio" : `${count} cambios`;

function describeCloud(
  mode: string | null | undefined,
  writeEnabled: boolean | null | undefined,
): OverviewState {
  if (mode === "contingency" && writeEnabled) {
    return {
      label: "Operando por emergencia",
      color: "warning",
      detail: "La nube está recibiendo las ventas en lugar del local.",
    };
  }
  if (mode === "cloud_primary" && writeEnabled) {
    return {
      label: "Funcionando · Única que vende",
      color: "success",
      detail: "Aquí se vende y se configura todo.",
    };
  }
  if (mode === "read_only_query") {
    return {
      label: "Disponible · Solo consulta",
      color: "success",
      detail: "Guarda la copia de tus datos. No acepta cambios.",
    };
  }
  return {
    label: "Disponible · Revisar",
    color: "warning",
    detail: "La nube respondió, pero no está en modo de consulta.",
  };
}

function describeLocal(
  authority: Pick<WriteAuthoritySnapshot, "operationalMode" | "writeEnabled">,
): OverviewState {
  if (authority.operationalMode === "local" && authority.writeEnabled) {
    return {
      label: "Funcionando · Principal",
      color: "success",
      detail: "Aquí se vende y se configura todo.",
    };
  }
  return {
    label: "Conectado · Caja bloqueada",
    color: "warning",
    detail: "El servidor local responde, pero no acepta ventas ni cambios.",
  };
}

function describeSending(status: SyncStatus): OverviewState {
  const { outbox } = status;
  if (!outbox.remoteConfigured) {
    return {
      label: "Copia a la nube desactivada",
      color: "warning",
      detail: "Este servidor no está enviando sus cambios.",
    };
  }
  if (outbox.failedCount > 0) {
    return {
      label: "Copia detenida por un error",
      color: "error",
      detail: `La nube no aceptó ${changes(outbox.failedCount)}; ${changes(outbox.pendingCount)} en espera.`,
    };
  }
  if (outbox.senderHealth === "RETRYING_TRANSIENT") {
    return {
      label: "Sin comunicación con la nube",
      color: "warning",
      detail: `${changes(outbox.pendingCount)} en espera. El envío seguirá solo al recuperar la conexión.`,
    };
  }
  if (outbox.pendingCount > 0) {
    return {
      label: "Copiando a la nube",
      color: "info",
      detail: `${changes(outbox.pendingCount)} por enviar.`,
    };
  }
  return {
    label: "Todo copiado",
    color: "success",
    detail: "No hay cambios pendientes de enviar a la nube.",
  };
}

/** Resume local, nube y copia de datos desde el servidor al que está conectada la terminal. */
export function buildSyncOverview(params: {
  authority: WriteAuthoritySnapshot | null;
  status: SyncStatus | null;
  peer: SyncPeerStatus | null;
  peerFailed: boolean;
  /** El negocio eligió trabajar sin nube: no es un problema que haya que revisar. */
  localOnly?: boolean;
  /** Vende la nube: que el local esté bloqueado es lo esperado. */
  cloudOnly?: boolean;
}): SyncOverview {
  const {
    authority,
    status,
    peer,
    peerFailed,
    localOnly = false,
    cloudOnly = false,
  } = params;
  const base: SyncOverview = {
    sync: CHECKING,
    local: CHECKING,
    cloud: CHECKING,
    lastSyncAt: null,
    canRetry: false,
  };
  if (!authority) return base;

  if (authority.nodeRole === "receiver") {
    if (authority.operationalMode === "cloud_primary") {
      return {
        ...base,
        cloud: describeCloud(authority.operationalMode, authority.writeEnabled),
        local: {
          label: "No se usa",
          color: "info",
          detail: "El negocio trabaja solo con la nube.",
        },
        sync: CLOUD_ONLY_SYNC,
      };
    }
    const received = (status?.checkpoints ?? [])
      .map((item) => item.lastBatchReceivedAt)
      .filter((value): value is string => Boolean(value))
      .sort();
    const hasError = status?.checkpoints.some((item) => item.lastError);
    return {
      ...base,
      cloud: describeCloud(authority.operationalMode, authority.writeEnabled),
      local: {
        label: "No se puede comprobar desde aquí",
        color: "info",
        detail: "Conéctate al servidor local para ver su estado.",
      },
      sync: !status
        ? CHECKING
        : hasError
          ? {
              label: "El último envío tuvo un error",
              color: "error",
              detail: "Revísalo desde el servidor local.",
            }
          : {
              label: "Recibe los cambios del local",
              color: "info",
              detail: "Lo pendiente de enviar solo se ve desde el servidor local.",
            },
      lastSyncAt: received[received.length - 1] ?? null,
    };
  }

  if (localOnly) {
    return {
      ...base,
      local: describeLocal(authority),
      sync: {
        label: "Sin copia en la nube",
        color: "info",
        detail: "Al agregar una nube se le envían todos los datos.",
      },
      cloud: {
        label: "No se usa",
        color: "info",
        detail: "El negocio trabaja solo con el servidor local.",
      },
    };
  }

  const cloud: OverviewState = peerFailed
    ? {
        label: "No se pudo comprobar",
        color: "warning",
        detail: "El servidor local no pudo consultar el estado de la nube.",
      }
    : !peer
      ? CHECKING
      : !peer.configured
        ? {
            label: "Sin configurar",
            color: "warning",
            detail: "Este servidor no tiene una nube asignada.",
          }
        : !peer.reachable
          ? {
              label: "Sin conexión",
              color: "error",
              detail: "Revisa internet. El local puede seguir trabajando.",
            }
          : describeCloud(peer.operationalMode, peer.writeEnabled);

  if (cloudOnly) {
    return {
      ...base,
      sync: CLOUD_ONLY_SYNC,
      local: {
        label: "Conectado · No vende",
        color: "info",
        detail: "Está bloqueado porque el negocio vende en la nube.",
      },
      cloud,
    };
  }

  return {
    sync: status ? describeSending(status) : CHECKING,
    local: describeLocal(authority),
    cloud,
    lastSyncAt: status?.outbox.lastConfirmedAt ?? null,
    canRetry: Boolean(status && status.outbox.failedCount > 0),
  };
}

/** La verificación de regreso sólo aplica después de una emergencia. */
export function needsReturnToLocalCheck(
  authority: Pick<WriteAuthoritySnapshot, "nodeRole" | "operationalMode"> | null,
): boolean {
  return (
    authority?.nodeRole !== "receiver" &&
    (authority?.operationalMode === "recovery" ||
      authority?.operationalMode === "fenced_isolated")
  );
}
