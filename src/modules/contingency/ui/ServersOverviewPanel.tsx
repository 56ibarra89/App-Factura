import {
  Alert,
  Box,
  Button,
  Chip,
  Paper,
  Stack,
  Typography,
} from "@mui/material";
import CloudIcon from "@mui/icons-material/Cloud";
import CloudSyncIcon from "@mui/icons-material/CloudSync";
import StorefrontIcon from "@mui/icons-material/Storefront";
import type { ReactNode } from "react";
import { formatBusinessDateTime } from "../../../shared/format";
import type { useSyncOverview } from "../hooks/useSyncOverview";
import type { OverviewState } from "../model/syncOverviewDomain";

function OverviewCard({
  icon,
  title,
  state,
  footer,
  action,
}: {
  icon: ReactNode;
  title: string;
  state: OverviewState;
  footer?: string;
  action?: ReactNode;
}) {
  return (
    <Paper variant="outlined" sx={{ p: 2, flex: 1, borderRadius: 1.5 }}>
      <Stack direction="row" spacing={1} alignItems="center" sx={{ mb: 1 }}>
        {icon}
        <Typography variant="subtitle1" fontWeight={700}>
          {title}
        </Typography>
      </Stack>
      <Chip size="small" color={state.color} label={state.label} />
      <Typography variant="body2" sx={{ mt: 1 }}>
        {state.detail}
      </Typography>
      {footer && (
        <Typography variant="caption" color="text.secondary" display="block">
          {footer}
        </Typography>
      )}
      {action && <Box sx={{ mt: 1.5 }}>{action}</Box>}
    </Paper>
  );
}

const dateLabel = (value: string | null) =>
  value ? formatBusinessDateTime(new Date(value)) : null;

export function ServersOverviewPanel({
  data,
  localOnly,
  cloudOnly,
}: {
  data: ReturnType<typeof useSyncOverview>;
  localOnly: boolean;
  cloudOnly: boolean;
}) {
  const { overview, peerCheckedAt, statusError, retrying, retry } = data;
  const lastSync = dateLabel(overview.lastSyncAt);
  const checked = dateLabel(peerCheckedAt);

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
        Estado de los servidores
      </Typography>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
        {localOnly
          ? "Todo se guarda en el servidor local."
          : cloudOnly
            ? "Todo se guarda en la nube."
            : "Los cambios que haces en el servidor local se copian solos a la nube; no necesitas hacerlos dos veces."}
      </Typography>
      {statusError && (
        <Alert severity="error" sx={{ mb: 2 }}>
          {statusError}
        </Alert>
      )}
      <Stack direction={{ xs: "column", md: "row" }} spacing={2}>
        <OverviewCard
          icon={<StorefrontIcon color="action" />}
          title="Servidor local"
          state={overview.local}
        />
        <OverviewCard
          icon={<CloudSyncIcon color="action" />}
          title="Copia de datos"
          state={overview.sync}
          footer={lastSync ? `Último cambio copiado: ${lastSync}` : undefined}
          action={
            overview.canRetry && (
              <Button
                size="small"
                variant="outlined"
                onClick={() => void retry()}
                disabled={retrying}
              >
                Reintentar envío
              </Button>
            )
          }
        />
        <OverviewCard
          icon={<CloudIcon color="action" />}
          title="Nube"
          state={overview.cloud}
          footer={checked && !localOnly ? `Comprobado: ${checked}` : undefined}
        />
      </Stack>
    </Paper>
  );
}
