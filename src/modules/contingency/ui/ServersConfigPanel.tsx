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
import { CloudOnlyDialog } from "./CloudOnlyDialog";
import { LocalOnlyDialog } from "./LocalOnlyDialog";
import { ServerTransferAlert } from "./ServerTransferAlert";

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

type WorkMode = "both" | "local-only" | "cloud-only";

function resolveWorkMode(
  cloud: CloudConnection | null,
  connectedToCloud: boolean,
): WorkMode | null {
  if (cloud?.mode === "CLOUD_ONLY") return "cloud-only";
  if (cloud?.canStartCloudOnly) return null;
  if (connectedToCloud || cloud?.mode === "LOCAL_AND_CLOUD") return "both";
  return cloud?.mode === "LOCAL_ONLY" ? "local-only" : null;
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
  const { servers, cloud, error, applyCloud, loadCloud } = data;
  const [dialog, setDialog] = useState<WorkMode | null>(null);
  const [sendError, setSendError] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);

  const isCloudOn = cloud?.mode === "LOCAL_AND_CLOUD";
  const isCloudOnly = cloud?.mode === "CLOUD_ONLY";
  const canEditCloud = Boolean(cloud?.editable);
  const connectedToCloud = servers?.activeKind === "cloud";
  const canStartCloudOnly = Boolean(cloud?.canStartCloudOnly);
  // Sin nada en curso, el local bloqueado puede traer los datos y volver a vender.
  const canReturnToLocal = isCloudOnly && !connectedToCloud && !cloud.transfer;
  // Conectado a la nube, sólo se conoce lo que recuerda esta computadora.
  const cloudUrl = connectedToCloud
    ? servers.cloudUrl
    : isCloudOn || isCloudOnly
      ? cloud.url
      : null;
  const progress = describeFullSend(cloud?.fullSend ?? null);

  const handleSaved = (connection: CloudConnection) => {
    setDialog(null);
    void applyCloud(connection).then(onChanged);
  };

  /** El local ya no vende: se ofrece cambiar este equipo a la nube, sin hacerlo por su cuenta. */
  const handleCloudOnly = (connection: CloudConnection) => {
    setDialog(null);
    void applyCloud(connection).then(() => {
      onChanged();
      if (!connectedToCloud && !connection.transfer) onSwitch("cloud");
    });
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
        value={resolveWorkMode(cloud, connectedToCloud)}
        onChange={(_event, value: WorkMode | null) => {
          if (value) setDialog(value);
        }}
        sx={{ mb: 2, flexWrap: "wrap" }}
      >
        <ToggleButton value="both" disabled={!canEditCloud && !canReturnToLocal}>
          <CloudSyncIcon fontSize="small" sx={{ mr: 1 }} />
          Local y nube · Recomendado
        </ToggleButton>
        <ToggleButton value="local-only" disabled={!canEditCloud}>
          <StorefrontIcon fontSize="small" sx={{ mr: 1 }} />
          Solo local
        </ToggleButton>
        <ToggleButton
          value="cloud-only"
          disabled={!canStartCloudOnly && !(canEditCloud && isCloudOn)}
        >
          <CloudIcon fontSize="small" sx={{ mr: 1 }} />
          Solo nube
        </ToggleButton>
      </ToggleButtonGroup>

      <ServerTransferAlert
        transfer={cloud?.transfer}
        onChanged={handleSaved}
        onFailed={() => void loadCloud()}
      />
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
            [
              "Función",
              isCloudOnly
                ? "No vende mientras el negocio use solo la nube"
                : "Vende y guarda todos los datos",
            ],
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
            ...(isCloudOnly
              ? [["Función", "Vende y guarda todos los datos"] as [string, string]]
              : []),
            [
              "Clave de conexión",
              connectedToCloud
                ? "Se administra desde el servidor local"
                : (isCloudOn || isCloudOnly) && cloud.keyConfigured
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
                  onClick={() => setDialog("both")}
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
      {canEditCloud && !isCloudOn && (
        <Typography
          variant="caption"
          color="text.secondary"
          display="block"
          sx={{ mt: 1.5 }}
        >
          Para usar «Solo nube», primero agrega la nube y espera a que reciba
          todos los datos.
        </Typography>
      )}
      {cloud && !canEditCloud && !cloud.transfer && (
        <Typography
          variant="caption"
          color="text.secondary"
          display="block"
          sx={{ mt: 1.5 }}
        >
          {connectedToCloud
            ? canStartCloudOnly
              ? "Esta nube no tiene un servidor local. Elige «Solo nube» para empezar a vender en ella, o agrégala desde un servidor local."
              : isCloudOnly
                ? "Para volver a vender en el local, conecta este equipo a ese servidor y elige «Local y nube»."
                : "Para cambiar la nube, conecta este equipo al servidor local."
            : isCloudOnly
              ? "Para volver a vender aquí elige «Local y nube»: primero se traerán todos los datos de la nube."
              : "La nube podrá cambiarse cuando el servidor local vuelva a operar con normalidad."}
        </Typography>
      )}

      <CloudConnectionDialog
        open={dialog === "both"}
        connection={cloud}
        canTestFromTerminal={Boolean(servers?.editable)}
        onClose={() => setDialog(null)}
        onSaved={handleSaved}
      />
      <CloudOnlyDialog
        open={dialog === "cloud-only"}
        standalone={connectedToCloud}
        onClose={() => setDialog(null)}
        onSaved={handleCloudOnly}
      />
      <LocalOnlyDialog
        open={dialog === "local-only"}
        onClose={() => setDialog(null)}
        onSaved={handleSaved}
      />
    </Paper>
  );
}
