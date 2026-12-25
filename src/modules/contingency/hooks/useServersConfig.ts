import { useCallback, useEffect, useState } from "react";
import { contingencyGateway } from "../api/contingencyGateway";
import { terminalServersGateway } from "../api/terminalServersGateway";
import type {
  CloudConnection,
  TerminalServers,
} from "../model/contingency.types";

const CHANGE_REFRESH_MS = 3_000;

const isChanging = (connection: CloudConnection | null) =>
  Boolean(connection?.transfer) ||
  connection?.fullSend?.phase === "PREPARING" ||
  connection?.fullSend?.phase === "SENDING";

/** Direcciones de esta computadora y nube con la que se sincroniza el servidor conectado. */
export function useServersConfig() {
  const [servers, setServers] = useState<TerminalServers | null>(null);
  const [cloud, setCloud] = useState<CloudConnection | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadCloud = useCallback(async () => {
    try {
      setCloud(await contingencyGateway.getCloudConnection());
      setError(null);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "No se pudo consultar la configuración de la nube.",
      );
    }
  }, []);

  const loadServers = useCallback(async () => {
    setServers(await terminalServersGateway.get().catch(() => null));
  }, []);

  const refresh = useCallback(() => {
    void loadServers();
    void loadCloud();
  }, [loadCloud, loadServers]);

  /** La computadora recuerda la nube recién configurada para poder usarla si el local falla. */
  const applyCloud = useCallback(
    async (connection: CloudConnection) => {
      setCloud(connection);
      // La propia nube no informa su enlace: se conserva el que recuerda esta computadora.
      if (connection.url || connection.mode === "LOCAL_ONLY") {
        await terminalServersGateway
          .remember("cloud", connection.url)
          .catch(() => undefined);
      }
      await loadServers();
    },
    [loadServers],
  );

  useEffect(refresh, [refresh]);

  const changing = isChanging(cloud);
  useEffect(() => {
    if (!changing) return;
    const timer = window.setInterval(
      () => void loadCloud(),
      CHANGE_REFRESH_MS,
    );
    return () => window.clearInterval(timer);
  }, [loadCloud, changing]);

  return { servers, cloud, error, refresh, loadServers, loadCloud, applyCloud };
}
