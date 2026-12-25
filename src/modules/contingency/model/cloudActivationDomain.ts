import type {
  ActivateHerokuPayload,
  CloudActivationForm,
  UncertainEntity,
  WriteAuthoritySnapshot,
} from "./contingency.types";

export const EMPTY_CLOUD_ACTIVATION_FORM: CloudActivationForm = {
  reason: "",
  isolationMethod: "PHYSICAL_POWER_OFF_ATTESTED",
  localPoweredOff: false,
  fenceToken: "",
  allowBilling: false,
  allowCancellations: false,
  correlativoId: "",
};

/** Acción que falta en la pantalla según el servidor conectado. */
export function resolvePendingAuthorityAction(
  authority: Pick<
    WriteAuthoritySnapshot,
    "nodeRole" | "operationalMode"
  > | null,
): "confirm_local" | "activate_heroku" | null {
  if (!authority) return null;
  const isCloud = authority.nodeRole === "receiver";
  if (isCloud && authority.operationalMode === "read_only_query") {
    return "activate_heroku";
  }
  if (!isCloud && authority.operationalMode === "uncertain_blocked") {
    return "confirm_local";
  }
  return null;
}

/** Turnos y mesas que la nube bloquea hasta que el responsable los revise. */
export function listUncertainEntities(
  authority: Pick<
    WriteAuthoritySnapshot,
    "operationalMode" | "uncertainTableIds" | "uncertainShiftIds"
  >,
): UncertainEntity[] {
  if (authority.operationalMode !== "contingency") return [];
  return [
    ...authority.uncertainShiftIds.map((id) => ({
      type: "SHIFT" as const,
      id,
      label: "Turno de caja abierto",
    })),
    ...authority.uncertainTableIds.map((id) => ({
      type: "MESA" as const,
      id,
      label: id.replace(/^F(\d+)-M(\d+)$/, "Piso $1 · Mesa $2"),
    })),
  ];
}

/** Devuelve null mientras falte algún dato que el servidor exige para activar la nube. */
export function buildActivateHerokuPayload(
  form: CloudActivationForm,
): ActivateHerokuPayload | null {
  const incidentReason = form.reason.trim();
  const localFenceToken = form.fenceToken.trim();
  const isPoweredOff = form.isolationMethod === "PHYSICAL_POWER_OFF_ATTESTED";

  if (!incidentReason) return null;
  if (isPoweredOff ? !form.localPoweredOff : localFenceToken.length < 8) {
    return null;
  }
  if (form.allowBilling && !form.correlativoId) return null;

  return {
    incidentReason,
    isolationMethod: form.isolationMethod,
    ...(isPoweredOff
      ? { attestedLocalPoweredOffOrServiceDisabled: true }
      : { localFenceToken }),
    allowedOperations: {
      orders: true,
      kitchen: true,
      cash: true,
      payments: form.allowBilling,
      invoicing: form.allowBilling,
      cancellations: form.allowCancellations,
    },
    ...(form.allowBilling
      ? { contingencyCorrelativoId: form.correlativoId }
      : {}),
  };
}
