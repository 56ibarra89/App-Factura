import type {
  CloudConnection,
  CloudConnectionTest,
  CloudFullSend,
} from "./contingency.types";

export interface ConnectionMessage {
  severity: "success" | "info" | "warning" | "error";
  text: string;
}

const count = (value: number, one: string, many: string) =>
  value === 1 ? `1 ${one}` : `${value} ${many}`;

export function describeCloudTest(
  result: CloudConnectionTest,
): ConnectionMessage[] {
  const messages: ConnectionMessage[] = [
    result.plan === "CONTINUE"
      ? {
          severity: "success",
          text: "Es la nube que ya tiene tu copia. Seguirá recibiendo los cambios, sin enviar todo otra vez.",
        }
      : {
          severity: "success",
          text: "La nube respondió y aceptó la clave. Al guardar se le enviarán todos los datos; puedes seguir vendiendo mientras tanto.",
        },
  ];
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
