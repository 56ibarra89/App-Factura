import { useState, type FormEvent } from "react";
import {
  Alert, Box, Button, Checkbox, Dialog, DialogActions, DialogContent, DialogContentText,
  DialogTitle, FormControlLabel, Stack, TextField, Typography,
} from "@mui/material";
import { QrCode } from "../../../../shared/ui";
import { useSecondFactor } from "../../hooks/useSecondFactor";
import { SecretField } from "./SecretField";

interface SecondFactorDialogProps {
  enabled: boolean;
  onChanged: (enabled: boolean) => void;
  onClose: () => void;
}

function CodeField({ label, hint, recovery = false }: { label: string; hint?: string; recovery?: boolean }) {
  return (
    <TextField
      name="passcode" label={label} helperText={hint} required autoComplete="one-time-code"
      slotProps={{ htmlInput: { maxLength: recovery ? 16 : 7, inputMode: recovery ? "text" : "numeric" } }}
    />
  );
}

export function SecondFactorDialog({ enabled, onChanged, onClose }: SecondFactorDialogProps) {
  // Al activarlo cambia `enabled`, pero faltan por mostrar los códigos de recuperación.
  const [disabling] = useState(enabled);
  const [saved, setSaved] = useState(false);
  const {
    busy, error, setup, recoveryCodes, needsCodeToDisable, clearError, prepare, enable, disable,
  } = useSecondFactor(onChanged);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const current = String(fields.get("current") ?? "");
    const passcode = String(fields.get("passcode") ?? "").trim();
    if (recoveryCodes) onClose();
    else if (disabling) void disable(current, passcode, onClose);
    else if (setup) void enable(passcode);
    else void prepare(current);
  }

  const action = recoveryCodes ? "Terminar" : disabling ? "Quitar código" : setup ? "Activar" : "Continuar";

  return (
    <Dialog
      open fullWidth maxWidth="xs" aria-labelledby="second-factor-title"
      onClose={busy || setup ? undefined : onClose}
    >
      <form onSubmit={submit} onChange={clearError}>
        <DialogTitle id="second-factor-title" fontWeight={700}>
          {recoveryCodes ? "Guarda tus códigos de recuperación" : disabling ? "Quitar código del teléfono" : "Activar código del teléfono"}
        </DialogTitle>
        <DialogContent>
          <Stack spacing={2.5}>
            {recoveryCodes ? (
              <>
                <DialogContentText>
                  El código ya está activo. Si pierdes el teléfono, cada uno de estos permite entrar una vez.
                  No se volverán a mostrar.
                </DialogContentText>
                <Box sx={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 1, p: 2, border: 1, borderColor: "divider", borderRadius: 1.5 }}>
                  {recoveryCodes.map((code) => (
                    <Typography key={code} align="center" sx={{ fontFamily: "monospace", userSelect: "all" }}>{code}</Typography>
                  ))}
                </Box>
                <Button variant="outlined" color="inherit" onClick={() => void navigator.clipboard?.writeText(recoveryCodes.join("\n"))}>
                  Copiar códigos
                </Button>
                <FormControlLabel
                  control={<Checkbox checked={saved} onChange={(event) => setSaved(event.target.checked)} />}
                  label="Ya los guardé en un lugar seguro"
                />
              </>
            ) : disabling ? (
              <>
                <DialogContentText>Volverás a entrar en la nube sólo con tu usuario y contraseña.</DialogContentText>
                <SecretField name="current" label="Contraseña actual" />
                {needsCodeToDisable && <CodeField label="Código del teléfono o de recuperación" recovery />}
              </>
            ) : setup ? (
              <>
                <DialogContentText>
                  Escanea el cuadro con Google Authenticator, Microsoft Authenticator u otra aplicación similar.
                </DialogContentText>
                <Box textAlign="center"><QrCode value={setup.secretUri} label="Cuadro QR para la aplicación del teléfono" /></Box>
                <Typography variant="body2" color="text.secondary" align="center">
                  ¿No puedes escanearlo? Escribe esta clave:
                  <Box component="span" sx={{ display: "block", mt: 0.5, fontFamily: "monospace", color: "text.primary", userSelect: "all" }}>
                    {setup.secret.match(/.{4}/g)?.join(" ")}
                  </Box>
                </Typography>
                <CodeField label="Código de 6 dígitos" hint="El que muestra ahora el teléfono." />
              </>
            ) : (
              <>
                <DialogContentText>
                  Para entrar en la nube se pedirá, además de tu contraseña, un código que cambia cada 30 segundos en tu teléfono.
                </DialogContentText>
                <SecretField name="current" label="Contraseña actual" />
              </>
            )}
            {error && <Alert severity="error">{error}</Alert>}
          </Stack>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 3 }}>
          {!recoveryCodes && <Button disabled={busy} color="inherit" onClick={onClose}>Cancelar</Button>}
          <Button disabled={busy || (recoveryCodes !== undefined && !saved)} variant="contained" type="submit">
            {busy ? "Un momento…" : action}
          </Button>
        </DialogActions>
      </form>
    </Dialog>
  );
}
