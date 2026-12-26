import { contingencyGateway } from "./contingencyGateway";
import { terminalServersGateway } from "./terminalServersGateway";

/**
 * Guarda en esta computadora el enlace de la nube que usa el servidor local. Así puede conectarse
 * a ella si el local falla, sin que nadie lo escriba en cada equipo. No cambia el servidor en uso.
 */
export async function rememberCloudAddress(): Promise<void> {
  const { mode, url } = await contingencyGateway.getCloudAddress();
  // Sin modo, el servidor conectado es la nube o no tiene una configurada: se conserva lo guardado.
  if (mode) await terminalServersGateway.remember("cloud", url);
}
