import type {
  CloudConnection,
  CloudConnectionTest,
  CloudFullSend,
  CloudTransfer,
} from "./contingency.types";

export interface ConnectionMessage {
  severity: "success" | "info" | "warning" | "error";
  text: string;
}

const count = (value: number, one: string, many: string) =>
  value === 1 ? `1 ${one}` : `${value} ${many}`;

const PLAN_TEXTS: Record<CloudConnectionTest["plan"], string> = {
  CONTINUE:
    "Es la nube que ya tiene tu copia. Seguirá recibiendo los cambios, sin enviar todo otra vez.",
  FULL_SEND:
    "La nube respondió y aceptó la clave. Al guardar se le enviarán todos los datos; puedes seguir vendiendo mientras tanto.",
  BRING_FROM_CLOUD:
    "Tu negocio vende en esta nube. Se traerán todos sus datos a este servidor y se podrá seguir vendiendo en ella mientras tanto. Tú decides cuándo terminar el cambio.",
};

export function describeCloudTest(
  result: CloudConnectionTest,
): ConnectionMessage[] {
  const messages: ConnectionMessage[] = [
    { severity: "success", text: PLAN_TEXTS[result.plan] },
  ];
  if (result.warnings.includes("PHOTOS_NOT_INCLUDED")) {
    messages.push({
      severity: "warning",
      text: "Las fotos de los productos no vienen en la copia. Se seguirán viendo con internet, pero no se podrán respaldar desde este servidor.",
    });
  }
  if (result.warnings.includes("CLOUD_HAS_PREVIOUS_DATA")) {
    messages.push({
      severity: "warning",
      text: "Esa nube ya tenía una copia anterior. Se actualizará, pero algo eliminado hace más de dos semanas podría seguir apareciendo en ella.",
    });
  }
  if (result.warnings.includes("PIN_NOT_SHARED")) {
    messages.push({
      severity: "warning",
      text: "En esa nube se podrá entrar con contraseña, pero no con PIN: su servidor usa otra protección (PIN_PEPPER).",
    });
  }
  return messages;
}

export function describeFullSend(
  fullSend: CloudFullSend | null,
): (ConnectionMessage & { inProgress: boolean }) | null {
  switch (fullSend?.phase) {
    case "PREPARING":
      return {
        severity: "info",
        inProgress: true,
        text: "Preparando todos los datos para la nube. Puedes seguir vendiendo.",
      };
    case "SENDING":
      return {
        severity: "info",
        inProgress: true,
        text: `Enviando todo a la nube: ${count(fullSend.pendingCount, "dato pendiente", "datos pendientes")}. Puedes seguir vendiendo.`,
      };
    case "NEEDS_ATTENTION":
      return {
        severity: "error",
        inProgress: false,
        text: `La nube no aceptó ${count(fullSend.failedCount, "dato", "datos")} del envío completo. Usa «Reintentar envío».`,
      };
    default:
      return null;
  }
}

export type TransferAction = "cancel" | "finish";

export function describeTransfer(transfer: CloudTransfer | null | undefined):
  | (ConnectionMessage & {
      inProgress: boolean;
      action: TransferAction | null;
    })
  | null {
  switch (transfer?.phase) {
    case "CONFIRMING":
      return {
        severity: "warning",
        inProgress: true,
        action: "cancel",
        text: "La nube todavía no confirma que tomó la venta. El local está bloqueado para que no haya dos cajas a la vez; se sigue intentando solo.",
      };
    case "CANCELLING":
      return {
        severity: "info",
        inProgress: true,
        action: null,
        text: "El local ya puede vender. Falta avisarle a la nube; se hará solo al recuperar la conexión. No vendas en la nube.",
      };
    case "COPYING":
      return {
        severity: "info",
        inProgress: true,
        action: null,
        text: `Trayendo todos los datos de la nube${transfer.pendingCount > 0 ? `: ${count(transfer.pendingCount, "dato pendiente", "datos pendientes")}` : ""}. Se puede seguir vendiendo en la nube.`,
      };
    case "NEEDS_ATTENTION":
      return {
        severity: "warning",
        inProgress: true,
        action: null,
        text: `${count(transfer.rejectedCount, "dato no se pudo", "datos no se pudieron")} guardar en este servidor. Se vuelve a intentar cada minuto; la nube sigue vendiendo.`,
      };
    case "READY":
      return {
        severity: "success",
        inProgress: false,
        action: "finish",
        text: "Este servidor ya tiene todos los datos. Cierra la caja y termina los pedidos en la nube; después presiona «Terminar y vender en local».",
      };
    case "FINISHING":
      return {
        severity: "warning",
        inProgress: true,
        action: null,
        text: "Terminando el cambio al local. Nadie puede vender hasta que se traiga lo último de la nube; se sigue intentando solo.",
      };
    default:
      return null;
  }
}

/** Confirmaciones que el servidor pide cuando no puede comprobar algo por sí solo. */
export type CloudConfirmation = "previous-cloud" | "unsent-changes";

export function resolveCloudConfirmation(
  code: string | undefined,
): CloudConfirmation | null {
  if (code === "PREVIOUS_CLOUD_UNREACHABLE") return "previous-cloud";
  if (code === "CLOUD_HAS_UNSENT_CHANGES") return "unsent-changes";
  return null;
}

/** La clave guardada sólo sirve para el mismo servidor; con otro enlace hay que escribir la suya. */
export function canReuseSavedKey(
  connection: Pick<CloudConnection, "url" | "keyConfigured"> | null,
  address: string,
): boolean {
  if (!connection?.keyConfigured || !connection.url) return false;
  const value = address.trim();
  try {
    return (
      new URL(connection.url).origin ===
      new URL(value.includes("://") ? value : `https://${value}`).origin
    );
  } catch {
    return false;
  }
}
