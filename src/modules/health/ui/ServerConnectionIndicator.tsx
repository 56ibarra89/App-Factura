import { useEffect, useState } from "react";
import {
  Button,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Stack,
  Typography,
} from "@mui/material";
import {
  describeServerConnection,
  formatServerHostLabel,
  getApiBaseUrl,
  probeServerIdentity,
  type ServerIdentityInfo,
} from "../../../shared/api";
import { checkBackendHealthApi } from "../api/healthApi";

export function ServerConnectionIndicator() {
  const baseUrl = getApiBaseUrl();
  const [identity, setIdentity] = useState<ServerIdentityInfo | null>(null);
  const [reachable, setReachable] = useState<boolean | null>(null);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [check, setCheck] = useState(0);

  useEffect(() => {
    let active = true;
    let inFlight = false;
    const refresh = async () => {
      if (inFlight || document.hidden) return;
      inFlight = true;
      const [info, ready] = baseUrl
        ? await Promise.all([probeServerIdentity(baseUrl), checkBackendHealthApi()])
        : [null, false] as const;
      if (active) {
        setIdentity(info);
        setReachable(ready);
      }
      inFlight = false;
    };

    void refresh();
    const interval = window.setInterval(refresh, 30_000);
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      active = false;
      window.clearInterval(interval);
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [baseUrl, check]);

  const status = describeServerConnection(baseUrl, identity, reachable);

  return (
    <Stack direction="row" alignItems="center" spacing={1} flexWrap="wrap" useFlexGap>
      <span role="status">
        <Chip size="small" label={status.label} color={status.color} variant="outlined" />
      </span>
      <Button size="small" color="inherit" onClick={() => setDetailsOpen(true)}>
        Detalles de conexión
      </Button>
      <Dialog open={detailsOpen} onClose={() => setDetailsOpen(false)} aria-labelledby="server-connection-title">
        <DialogTitle id="server-connection-title">Detalles de conexión</DialogTitle>
        <DialogContent>
          <Typography>{status.label}</Typography>
          <Typography variant="body2" color="text.secondary">
            {formatServerHostLabel(baseUrl)}
          </Typography>
          {identity && (
            <Typography variant="body2" color="text.secondary">
              {identity.nodeOriginId} · Generación {identity.generation}
            </Typography>
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => { setReachable(null); setCheck((value) => value + 1); }}>
            Verificar conexión
          </Button>
          <Button onClick={() => setDetailsOpen(false)}>Cerrar</Button>
        </DialogActions>
      </Dialog>
    </Stack>
  );
}
