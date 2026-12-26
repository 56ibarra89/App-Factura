import {
  describeServerOperationalMode,
  normalizeApiBaseUrl,
  type ServerIdentityInfo,
} from "../../../shared/api";
import type { ServerKind, TargetServerEvaluation } from "./contingency.types";

/** Evita guardar la dirección de la nube como local, o al revés. */
export function findServerKindMismatch(
  kind: ServerKind,
  identity: Pick<ServerIdentityInfo, "nodeRole"> | null,
): string | null {
  if (kind === "local" && identity?.nodeRole === "receiver") {
    return "Esa dirección es de la nube. Elige «Nube» para usarla.";
  }
  if (kind === "cloud" && identity?.nodeRole === "sender") {
    return "Esa dirección es del servidor local. Elige «Servidor local» para usarla.";
  }
  return null;
}

export function evaluateTargetServerTransition(params: {
  currentBaseUrl: string;
  targetBaseUrl: string;
  targetIdentity: ServerIdentityInfo | null;
  hasOpenShift: boolean;
}): TargetServerEvaluation {
  const currentNorm = normalizeApiBaseUrl(params.currentBaseUrl);
  const targetNorm = normalizeApiBaseUrl(params.targetBaseUrl);
  const isSameServer =
    Boolean(currentNorm && targetNorm) &&
    currentNorm.toLowerCase() === targetNorm.toLowerCase();

  const warnings: string[] = [];
  const modePresentation = params.targetIdentity
    ? describeServerOperationalMode(
        params.targetIdentity.operationalMode,
        params.targetIdentity.writeEnabled,
      )
    : null;

  if (params.hasOpenShift && !isSameServer) {
    warnings.push(
      "Esta terminal tiene una sesión con turno activo en el servidor actual. Al cambiar de servidor se cerrará la sesión local de la terminal para autenticar contra el destino sin mezclar credenciales.",
    );
  }

  if (!params.targetIdentity) {
    warnings.push(
      "El servidor destino respondió /health/ready, pero no informó /health/server-info. Confirma con el administrador su modo operativo antes de abrir caja.",
    );
  } else {
    const mode = params.targetIdentity.operationalMode;
    if (mode === "read_only_query") {
      warnings.push(
        "El servidor destino está en Consulta Remota (solo lectura). Rechazará pedidos y cobros de caja mientras no se habilite formalmente la contingencia.",
      );
    } else if (mode === "recovery" || mode === "fenced_isolated") {
      warnings.push(
        "El servidor local destino está bloqueado en recuperación/aislamiento. Las terminales de caja deben permanecer en Heroku hasta finalizar la conciliación y el corte coordinado.",
      );
    } else if (mode === "uncertain_blocked") {
      warnings.push(
        "El servidor local destino reinició sin verificar internet y mantiene bloqueo preventivo hasta que un administrador confirme la autoridad.",
      );
    } else if (
      mode === "contingency" &&
      params.targetIdentity.allowedOperations &&
      !params.targetIdentity.allowedOperations.invoicing
    ) {
      warnings.push(
        "La contingencia está activa en el destino, pero la emisión de facturas está restringida (opera sólo con las capacidades habilitadas para este incidente).",
      );
    }
  }

  const canOperateCashier = modePresentation
    ? modePresentation.cashierWritesAllowed
    : true;

  const recommendedUseLabel = modePresentation
    ? modePresentation.badgeLabel
    : "Servidor disponible";

  return {
    normalizedTargetUrl: targetNorm,
    isSameServer,
    requiresSessionReset: true,
    canOperateCashier,
    recommendedUseLabel,
    warnings,
    targetIdentity: params.targetIdentity,
  };
}

export interface GuidedServerSessionResetDeps {
  clearAccessToken: () => void;
  clearElectronToken?: () => Promise<void>;
  clearAuthSession: () => void;
  clearSessionStorage: () => void;
  resetRealtimeConnection?: () => void;
  dispatchWindowEvent?: (eventName: string) => void;
}

/**
 * Ejecuta la transición limpia de sesión al cambiar manualmente de servidor:
 * invalida tokens en memoria y Electron, limpia almacenamiento de sesión,
 * reconecta Socket.IO al nuevo namespace y notifica a los proveedores React.
 * Nunca se invoca automáticamente ante errores de red.
 */
export async function executeGuidedServerSessionReset(
  deps: GuidedServerSessionResetDeps,
): Promise<void> {
  deps.clearAccessToken();
  if (deps.clearElectronToken) {
    await deps.clearElectronToken();
  }
  deps.clearSessionStorage();
  deps.clearAuthSession();
  deps.resetRealtimeConnection?.();
  deps.dispatchWindowEvent?.("appfactura:server-changed");
  deps.dispatchWindowEvent?.("appfactura:auth-session-changed");
}
