import { useCallback, useEffect, useState } from "react";
import { contingencyGateway } from "../api/contingencyGateway";
import { terminalServersGateway } from "../api/terminalServersGateway";
import type {
  CloudConnection,
  TerminalServers,
} from "../model/contingency.types";

const FULL_SEND_REFRESH_MS = 3_000;

const isSending = (connection: CloudConnection | null) =>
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
      await terminalServersGateway
        .remember(
          "cloud",
          connection.mode === "LOCAL_AND_CLOUD" ? connection.url : null,
        )
        .catch(() => undefined);
      await loadServers();
    },
    [loadServers],
  );

  useEffect(refresh, [refresh]);

  const sending = isSending(cloud);
  useEffect(() => {
    if (!sending) return;
    const timer = window.setInterval(
      () => void loadCloud(),
      FULL_SEND_REFRESH_MS,
    );
    return () => window.clearInterval(timer);
  }, [loadCloud, sending]);

  return { servers, cloud, error, refresh, loadServers, applyCloud };
}
