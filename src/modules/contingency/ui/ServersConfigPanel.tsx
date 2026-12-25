import { useState, type ReactNode } from "react";
import {
  Alert,
  Box,
  Button,
  Chip,
  LinearProgress,
  Paper,
  Stack,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
} from "@mui/material";
import CloudIcon from "@mui/icons-material/Cloud";
import CloudSyncIcon from "@mui/icons-material/CloudSync";
import StorefrontIcon from "@mui/icons-material/Storefront";
import { contingencyGateway } from "../api/contingencyGateway";
import type { useServersConfig } from "../hooks/useServersConfig";
import { describeFullSend } from "../model/cloudConnectionDomain";
import type { CloudConnection, ServerKind } from "../model/contingency.types";
import { CloudConnectionDialog } from "./CloudConnectionDialog";
import { LocalOnlyDialog } from "./LocalOnlyDialog";

function ServerCard({
  icon,
  title,
  inUse,
  rows,
  actions,
}: {
  icon: ReactNode;
  title: string;
  inUse: boolean;
  rows: Array<[label: string, value: string]>;
  actions: ReactNode;
}) {
  return (
    <Paper
      variant="outlined"
      sx={{ p: 2, flex: 1, minWidth: 0, borderRadius: 1.5 }}
    >
      <Stack direction="row" spacing={1} alignItems="center" sx={{ mb: 1 }}>
        {icon}
        <Typography variant="subtitle1" fontWeight={700} sx={{ flex: 1 }}>
          {title}
        </Typography>
        {inUse && (
          <Chip size="small" color="success" label="En uso en este equipo" />
        )}
      </Stack>
      {rows.map(([label, value]) => (
        <Box key={label} sx={{ mb: 0.75 }}>
          <Typography variant="caption" color="text.secondary" display="block">
            {label}
          </Typography>
          <Typography variant="body2" sx={{ overflowWrap: "anywhere" }}>
            {value}
          </Typography>
        </Box>
      ))}
      <Stack
        direction="row"
        spacing={1}
        flexWrap="wrap"
        useFlexGap
        sx={{ mt: 1.5 }}
      >
        {actions}
      </Stack>
    </Paper>
  );
}

interface ServersConfigPanelProps {
  data: ReturnType<typeof useServersConfig>;
  onSwitch: (target: ServerKind) => void;
  onEditLocal: () => void;
  onChanged: () => void;
}

export function ServersConfigPanel({
  data,
  onSwitch,
  onEditLocal,
  onChanged,
}: ServersConfigPanelProps) {
  const { servers, cloud, error, applyCloud } = data;
  const [dialog, setDialog] = useState<"cloud" | "local-only" | null>(null);
  const [sendError, setSendError] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);

  const isCloudOn = cloud?.mode === "LOCAL_AND_CLOUD";
  const canEditCloud = Boolean(cloud?.editable);
  const connectedToCloud = servers?.activeKind === "cloud";
  // Conectado a la nube, sólo se conoce lo que recuerda esta computadora.
  const cloudUrl = isCloudOn ? cloud.url : connectedToCloud ? servers.cloudUrl : null;
  const progress = describeFullSend(cloud?.fullSend ?? null);

  const handleSaved = (connection: CloudConnection) => {
    setDialog(null);
    void applyCloud(connection).then(onChanged);
  };

  const handleFullSend = async () => {
    setStarting(true);
    setSendError(null);
    try {
      await applyCloud(await contingencyGateway.restartFullSend());
    } catch (err) {
      setSendError(
        err instanceof Error ? err.message : "No se pudo iniciar el envío.",
      );
    } finally {
      setStarting(false);
    }
  };

  return (
    <Paper
      elevation={0}
      sx={{
        p: 3,
        borderRadius: 2,
        border: "1px solid",
        borderColor: "divider",
      }}
    >
      <Typography variant="h6" fontWeight={800}>
        Configurar servidores
      </Typography>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
        Elige cómo trabaja tu negocio y configura cada servidor.
      </Typography>

      {(error || sendError) && (
        <Alert severity="error" sx={{ mb: 2 }}>
          {sendError ?? error}
        </Alert>
      )}
      {cloud?.mode === "UNREADABLE" && (
        <Alert severity="error" sx={{ mb: 2 }}>
          No se pudo leer la nube guardada en este servidor. Vuelve a escribir
          el enlace y la clave.
        </Alert>
      )}

      <ToggleButtonGroup
        exclusive
        size="small"
        color="primary"
        aria-label="Forma de trabajo"
        value={
          connectedToCloud || isCloudOn
            ? "both"
            : cloud?.mode === "LOCAL_ONLY"
              ? "local-only"
              : null
        }
        disabled={!canEditCloud}
        onChange={(_event, value: "both" | "local-only" | null) => {
          if (value) setDialog(value === "both" ? "cloud" : "local-only");
        }}
        sx={{ mb: 2, flexWrap: "wrap" }}
      >
        <ToggleButton value="both">
          <CloudSyncIcon fontSize="small" sx={{ mr: 1 }} />
          Local y nube · Recomendado
        </ToggleButton>
        <ToggleButton value="local-only">
          <StorefrontIcon fontSize="small" sx={{ mr: 1 }} />
          Solo local
        </ToggleButton>
      </ToggleButtonGroup>

      {progress && (
        <Alert severity={progress.severity} sx={{ mb: 2 }}>
          {progress.text}
          {progress.inProgress && <LinearProgress sx={{ mt: 1 }} />}
        </Alert>
      )}

      <Stack direction={{ xs: "column", md: "row" }} spacing={2}>
        <ServerCard
          icon={<StorefrontIcon color="action" />}
          title="Servidor local"
          inUse={servers?.activeKind === "local"}
          rows={[
            [
              "Dirección en este equipo",
              servers?.localUrl ?? "Sin configurar",
            ],
            ["Función", "Vende y guarda todos los datos"],
          ]}
          actions={
            servers?.editable && (
              <>
                {servers.activeKind !== "local" && servers.localUrl && (
                  <Button
                    size="small"
                    variant="contained"
                    onClick={() => onSwitch("local")}
                  >
                    Usar local
                  </Button>
                )}
                <Button size="small" variant="outlined" onClick={onEditLocal}>
                  {servers.localUrl ? "Cambiar dirección" : "Agregar dirección"}
                </Button>
              </>
            )
          }
        />
        <ServerCard
          icon={<CloudIcon color="action" />}
          title="Nube"
          inUse={connectedToCloud}
          rows={[
            ["Enlace", cloudUrl ?? "Sin configurar"],
            [
              "Clave de conexión",
              connectedToCloud
                ? "Se administra desde el servidor local"
                : isCloudOn && cloud.keyConfigured
                  ? "Guardada"
                  : "Sin configurar",
            ],
          ]}
          actions={
            <>
              {servers?.editable &&
                servers.cloudUrl &&
                !connectedToCloud && (
                  <Button
                    size="small"
                    variant="outlined"
                    onClick={() => onSwitch("cloud")}
                  >
                    Usar nube
                  </Button>
                )}
              {canEditCloud && (
                <Button
                  size="small"
                  variant="outlined"
                  onClick={() => setDialog("cloud")}
                >
                  {isCloudOn ? "Cambiar enlace o clave" : "Agregar nube"}
                </Button>
              )}
              {canEditCloud && isCloudOn && (
                <Button
                  size="small"
                  onClick={() => void handleFullSend()}
                  disabled={starting || Boolean(progress?.inProgress)}
                >
                  Enviar todo
                </Button>
              )}
            </>
          }
        />
      </Stack>
      {cloud && !canEditCloud && (
        <Typography
          variant="caption"
          color="text.secondary"
          display="block"
          sx={{ mt: 1.5 }}
        >
          {connectedToCloud
            ? "Para cambiar la nube, conecta este equipo al servidor local."
            : "La nube podrá cambiarse cuando el servidor local vuelva a operar con normalidad."}
        </Typography>
      )}

      <CloudConnectionDialog
        open={dialog === "cloud"}
        connection={cloud}
        canTestFromTerminal={Boolean(servers?.editable)}
        onClose={() => setDialog(null)}
        onSaved={handleSaved}
      />
      <LocalOnlyDialog
        open={dialog === "local-only"}
        onClose={() => setDialog(null)}
        onSaved={handleSaved}
      />
    </Paper>
  );
}
