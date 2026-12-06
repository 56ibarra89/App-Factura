import { randomUUID } from "node:crypto";
import fs from "node:fs";
import { validateSetupApiBaseUrl } from "./ipcSecurity";

export async function testServerConnection(value: unknown) {
  const apiBaseUrl = validateSetupApiBaseUrl(value);
  if (!apiBaseUrl) {
    return { success: false, error: "Ingresa una dirección local válida o una URL HTTPS." } as const;
  }

  try {
    const response = await fetch(`${apiBaseUrl}/health/ready`, {
      redirect: "error",
      signal: AbortSignal.timeout(5000),
      headers: { Accept: "application/json" },
    });
    if (!response.ok) {
      return { success: false, error: "El servidor respondió, pero la API todavía no está lista." } as const;
    }

    const body = await response.json();
    if (body?.status === "ok" && body?.database === "up") {
      return { success: true, apiBaseUrl } as const;
    }
  } catch {
    return { success: false, error: "No se pudo comprobar la conexión. Revisa la dirección y la red." } as const;
  }

  return { success: false, error: "La dirección no devolvió el estado esperado de App-Factura." } as const;
}

export function writeServerConfig(filePath: string, apiBaseUrl: string): void {
  let existing: unknown;
  try {
    existing = JSON.parse(fs.readFileSync(filePath, "utf8"));
  } catch (error) {
    if (!(error instanceof SyntaxError) && (error as NodeJS.ErrnoException).code !== "ENOENT") {
      throw error;
    }
  }
  const fields = existing && typeof existing === "object" && !Array.isArray(existing)
    ? existing
    : {};
  const tempPath = `${filePath}.${randomUUID()}.tmp`;
  try {
    fs.writeFileSync(tempPath, JSON.stringify({ ...fields, apiBaseUrl }, null, 2), "utf8");
    fs.renameSync(tempPath, filePath);
  } finally {
    fs.rmSync(tempPath, { force: true });
  }
}
