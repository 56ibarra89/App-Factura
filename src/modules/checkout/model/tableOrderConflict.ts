import { ApiClientError } from "../../../shared/api";

export type TableOrderConflictKind = "table-occupied" | "version-outdated";

export interface TableOrderConflictState {
  kind: TableOrderConflictKind;
  tableId: string;
  message: string;
}

export function isConflictHttpError(error: unknown): boolean {
  if (error instanceof ApiClientError) {
    return error.status === 409;
  }
  return (
    typeof error === "object" &&
    error !== null &&
    "status" in error &&
    (error as { status?: unknown }).status === 409
  );
}

export function resolveTableOrderConflict(
  error: unknown,
  options: { tableId: string | null; hasBoundOrder: boolean },
): TableOrderConflictState | null {
  const { tableId, hasBoundOrder } = options;
  if (!tableId || !isConflictHttpError(error)) {
    return null;
  }

  const rawCode =
    error instanceof ApiClientError
      ? error.code
      : typeof error === "object" && error !== null && "code" in error
        ? String((error as { code?: unknown }).code ?? "")
        : "";
  const rawMessage =
    error instanceof Error && error.message.trim().length > 0
      ? error.message
      : "";

  const isTableOccupied =
    rawCode === "TABLE_ALREADY_HAS_ACTIVE_ORDER" ||
    !hasBoundOrder ||
    /ya tienen otra cuenta activa/i.test(rawMessage);

  if (isTableOccupied) {
    return {
      kind: "table-occupied",
      tableId,
      message:
        rawMessage ||
        "Otra terminal acaba de abrir una cuenta activa para esta mesa.",
    };
  }

  return {
    kind: "version-outdated",
    tableId,
    message:
      rawMessage ||
      "Otra terminal modificó esta cuenta y la vista actual quedó desactualizada. Recarga la cuenta antes de continuar.",
  };
}

export function getTableConflictActionLabel(
  kind: TableOrderConflictKind,
): string {
  return kind === "table-occupied"
    ? "Abrir cuenta existente"
    : "Recargar cuenta actualizada";
}
