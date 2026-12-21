import { Box, Button, Card, Stack, Typography } from "@mui/material";
import LockOutlined from "@mui/icons-material/LockOutlined";
import DragIndicator from "@mui/icons-material/DragIndicator";
import type { CredentialKind } from "../../model/account.types";

const credentials = [
  {
    kind: "password", icon: LockOutlined, title: "Contraseña", action: "Cambiar contraseña",
    description: "Cambia la contraseña que usas para iniciar sesión.",
  },
  {
    kind: "pin", icon: DragIndicator, title: "PIN de autorización", action: "Cambiar PIN",
    description: "Se usa para autorizar anulaciones de facturas.",
  },
] as const;

interface SecurityCardProps {
  disabled: boolean;
  onChange: (kind: CredentialKind) => void;
}

export function SecurityCard({ disabled, onChange }: SecurityCardProps) {
  return (
    <Card sx={{ p: { xs: 2, sm: 3, lg: 4 } }}>
      <Typography component="h2" variant="h5" fontWeight={800} mb={2.5}>Seguridad</Typography>
      <Stack spacing={2.5}>
        {credentials.map(({ kind, icon: Icon, title, action, description }) => (
          <Stack
            key={kind} direction={{ xs: "column", sm: "row" }}
            alignItems={{ sm: "center" }} spacing={2.5}
            sx={{ border: 1, borderColor: "divider", borderRadius: 1.5, px: 2.5, py: 2.5 }}
          >
            <Icon sx={{ display: { xs: "none", sm: "block" }, fontSize: 36, transform: kind === "pin" ? "rotate(90deg)" : undefined }} />
            <Box sx={{ flex: 1, pl: { sm: 2.5 }, borderLeft: { sm: 1 }, borderColor: { sm: "divider" } }}>
              <Typography fontSize={19} fontWeight={700}>{title}</Typography>
              <Typography mt={0.5} color="text.secondary">{description}</Typography>
            </Box>
            <Button
              variant="outlined" color="inherit" disabled={disabled}
              onClick={() => onChange(kind)}
              sx={{ minWidth: 185, minHeight: 44 }}
            >
              {action}
            </Button>
          </Stack>
        ))}
        <Typography color="text.secondary">Para hacer cambios, confirma tu contraseña actual.</Typography>
      </Stack>
    </Card>
  );
}
