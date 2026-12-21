import { Box, Button, Card, Stack, TextField, Typography } from "@mui/material";
import type { AccountData } from "../../model/account.types";

interface AccountSettingsFormProps {
  data: AccountData;
  canEditEmail: boolean;
  disabled: boolean;
  saving: boolean;
  onChange: (field: keyof AccountData, value: string) => void;
  onSave: () => void;
}

export function AccountSettingsForm({
  data, canEditEmail, disabled, saving, onChange, onSave,
}: AccountSettingsFormProps) {
  function field(name: keyof AccountData, label: string, maxLength: number) {
    return (
      <Box flex={1}>
        <Typography component="label" htmlFor={name} display="block" mb={0.75}>
          {label}
        </Typography>
        <TextField
          fullWidth
          id={name}
          name={name}
          type={name === "email" ? "email" : "text"}
          value={data[name]}
          disabled={saving}
          slotProps={{ htmlInput: { maxLength } }}
          onChange={(event) => onChange(name, event.target.value)}
          sx={{ "& input": { py: 1.5, fontSize: 17 } }}
        />
      </Box>
    );
  }

  return (
    <Card
      component="form"
      onSubmit={(event) => { event.preventDefault(); onSave(); }}
      sx={{ px: { xs: 2, sm: 3, lg: 4 }, py: { xs: 2, sm: 3 } }}
    >
      <Stack spacing={{ xs: 2, sm: 3 }}>
        <Typography component="h2" variant="h5" fontWeight={800}>Información personal</Typography>
        <Stack direction={{ xs: "column", sm: "row" }} spacing={{ xs: 2, sm: 3 }}>
          {field("nombreCompleto", "Nombre completo", 161)}
          {field("nombreUsuario", "Nombre de usuario", 64)}
        </Stack>
        {canEditEmail && field("email", "Correo electrónico", 254)}
        <Button
          type="submit" variant="contained" disabled={disabled} size="large"
          sx={{ alignSelf: { sm: "flex-end" }, fontSize: 16, fontWeight: 600, px: 4, minHeight: 46 }}
        >
          {saving ? "Guardando…" : "Guardar cambios"}
        </Button>
      </Stack>
    </Card>
  );
}
