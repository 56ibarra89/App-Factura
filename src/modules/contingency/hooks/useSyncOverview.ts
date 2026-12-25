import { useCallback, useEffect, useRef, useState } from "react";
import { contingencyGateway } from "../api/contingencyGateway";
import type {
  SyncPeerStatus,
  SyncStatus,
  WriteAuthoritySnapshot,
} from "../model/contingency.types";
import { buildSyncOverview } from "../model/syncOverviewDomain";

const QUEUE_REFRESH_MS = 15_000;

/**
 * La cola se consulta cada 15 s en el servidor conectado. La nube se consulta sólo al
 * abrir o actualizar la pantalla y cuando el envío pierde o recupera la conexión, para no
 * mantenerla despierta sin necesidad.
 */
export function useSyncOverview(
  authority: WriteAuthoritySnapshot | null,
  localOnly = false,
  cloudOnly = false,
) {
  const [status, setStatus] = useState<SyncStatus | null>(null);
  const [peer, setPeer] = useState<SyncPeerStatus | null>(null);
  const [peerFailed, setPeerFailed] = useState(false);
  const [statusError, setStatusError] = useState<string | null>(null);
  const [retrying, setRetrying] = useState(false);
  const peerRequest = useRef(0);

  const loadStatus = useCallback(async () => {
    try {
      setStatus(await contingencyGateway.getSyncStatus());
      setStatusError(null);
    } catch (err) {
      setStatus(null);
      setStatusError(
        err instanceof Error
          ? err.message
          : "No se pudo consultar la copia de datos.",
      );
    }
  }, []);

  const loadPeer = useCallback(async () => {
    const request = ++peerRequest.current;
    setPeer(null);
    setPeerFailed(false);
    try {
      const result = await contingencyGateway.getSyncPeer();
      if (request === peerRequest.current) setPeer(result);
    } catch {
      if (request === peerRequest.current) setPeerFailed(true);
    }
  }, []);

  const refresh = useCallback(() => {
    void loadStatus();
    void loadPeer();
  }, [loadPeer, loadStatus]);

  const retry = useCallback(async () => {
    setRetrying(true);
    try {
      await contingencyGateway.retrySync();
      await loadStatus();
    } catch (err) {
      setStatusError(
        err instanceof Error ? err.message : "No se pudo reintentar el envío.",
      );
    } finally {
      setRetrying(false);
    }
  }, [loadStatus]);

  const connectionLost = status?.outbox.senderHealth === "RETRYING_TRANSIENT";

  useEffect(() => {
    void loadStatus();
    const timer = window.setInterval(() => void loadStatus(), QUEUE_REFRESH_MS);
    return () => window.clearInterval(timer);
  }, [loadStatus]);

  useEffect(() => {
    void loadPeer();
  }, [connectionLost, loadPeer]);

  return {
    overview: buildSyncOverview({
      authority,
      status,
      peer,
      peerFailed,
      localOnly,
      cloudOnly,
    }),
    peerCheckedAt: peer?.checkedAt ?? null,
    statusError,
    retrying,
    refresh,
    retry,
  };
}
