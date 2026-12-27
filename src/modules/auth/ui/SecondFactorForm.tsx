import { useState } from "react";
import { Box, Button, TextField, Typography } from "@mui/material";

interface SecondFactorFormProps {
  loading: boolean;
  onSubmit: (passcode: string) => void;
  onBack: () => void;
}

/** Segundo paso de la entrada en la nube, después de validar la contraseña. */
export function SecondFactorForm({ loading, onSubmit, onBack }: SecondFactorFormProps) {
  const [passcode, setPasscode] = useState("");
  const [recovery, setRecovery] = useState(false);
  const ready = recovery ? passcode.trim().length >= 10 : /^\d{6}$/.test(passcode);

  return (
    <Box
      component="form"
      onSubmit={(event) => {
        event.preventDefault();
        if (!ready || loading) return;
        onSubmit(passcode.trim());
        setPasscode("");
      }}
      sx={{
        flex: { xs: "none", md: 1.2 }, p: { xs: 3, sm: 4, md: 8 }, display: "flex",
        flexDirection: "column", justifyContent: "center", gap: 2, bgcolor: "background.paper",
      }}
    >
      <Typography variant="h4" fontWeight="800">Código del teléfono</Typography>
      <Typography color="text.secondary">
        {recovery
          ? "Escribe uno de los códigos que guardaste al activarlo. Cada uno sirve una sola vez."
          : "Abre la aplicación de códigos de tu teléfono y escribe los 6 dígitos de Pizza To Go."}
      </Typography>
      <TextField
        key={String(recovery)} autoFocus fullWidth disabled={loading}
        label={recovery ? "Código de recuperación" : "Código de 6 dígitos"}
        value={passcode} autoComplete="one-time-code"
        onChange={(event) => setPasscode(
          recovery ? event.target.value.toUpperCase() : event.target.value.replace(/\D/g, "").slice(0, 6),
        )}
        slotProps={{ htmlInput: { inputMode: recovery ? "text" : "numeric", maxLength: 16 } }}
      />
      <Button type="submit" variant="contained" size="large" disabled={!ready || loading} sx={{ height: 52, fontWeight: 700 }}>
        {loading ? "Comprobando…" : "Entrar"}
      </Button>
      <Button onClick={() => { setRecovery(!recovery); setPasscode(""); }}>
        {recovery ? "Usar el código del teléfono" : "No tengo mi teléfono"}
      </Button>
      <Button color="inherit" onClick={onBack}>Volver</Button>
    </Box>
  );
}
