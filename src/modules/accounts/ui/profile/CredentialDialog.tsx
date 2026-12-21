import { useState } from "react";
import {
  Alert, Button, Dialog, DialogActions, DialogContent, DialogContentText, DialogTitle,
  IconButton, InputAdornment, Stack, TextField,
} from "@mui/material";
import Visibility from "@mui/icons-material/Visibility";
import VisibilityOff from "@mui/icons-material/VisibilityOff";
import type { CredentialKind } from "../../model/account.types";

interface CredentialDialogProps {
  kind: CredentialKind;
  saving: boolean;
  unsaved: boolean;
  onClose: () => void;
  onSave: (kind: CredentialKind, current: string, value: string, confirm: string) => Promise<string | undefined>;
}

function SecretField({ name, label, hint, pin = false }: {
  name: string; label: string; hint?: string; pin?: boolean;
}) {
  const [visible, setVisible] = useState(false);
  return (
    <TextField
      name={name} label={label} required helperText={hint}
      type={visible ? "text" : "password"}
      autoComplete={name === "current" ? "current-password" : "new-password"}
      slotProps={{
        htmlInput: { maxLength: pin ? 6 : 128, inputMode: pin ? "numeric" : "text" },
        input: {
          endAdornment: (
            <InputAdornment position="end">
              <IconButton
                edge="end" aria-label={(visible ? "Ocultar " : "Mostrar ") + label}
                onClick={() => setVisible(!visible)}
              >
                {visible ? <VisibilityOff /> : <Visibility />}
              </IconButton>
            </InputAdornment>
          ),
        },
      }}
    />
  );
}

export function CredentialDialog({ kind, saving, unsaved, onSave, onClose }: CredentialDialogProps) {
  const [error, setError] = useState("");
  const isPin = kind === "pin";
  const action = isPin ? "Cambiar PIN" : "Cambiar contraseña";

  return (
    <Dialog open fullWidth maxWidth="xs" aria-labelledby="credential-title" onClose={saving ? undefined : onClose}>
      <form
        onChange={() => setError("")}
        onSubmit={async (event) => {
          event.preventDefault();
          const fields = new FormData(event.currentTarget);
          const message = await onSave(
            kind, String(fields.get("current")), String(fields.get("value")), String(fields.get("confirm") ?? ""),
          );
          if (message) setError(message);
          else onClose();
        }}
      >
        <DialogTitle id="credential-title" fontWeight={700}>{action}</DialogTitle>
        <DialogContent>
          <Stack component="fieldset" disabled={saving} spacing={2.5} sx={{ m: 0, p: 0, border: 0, minWidth: 0 }}>
            <DialogContentText>Al guardar, se cerrarán tus sesiones y tendrás que volver a iniciar sesión.</DialogContentText>
            {unsaved && (
              <Alert severity="warning">
                Perderás los cambios pendientes en Perfil. Para conservarlos, cancela y guárdalos primero.
              </Alert>
            )}
            <SecretField name="current" label="Contraseña actual" />
            {isPin ? (
              <SecretField name="value" label="Nuevo PIN" pin hint="Usa 6 dígitos." />
            ) : (
              <>
                <SecretField name="value" label="Nueva contraseña" hint="Usa de 8 a 128 caracteres con mayúscula, minúscula, número y un símbolo de @$!%*?&." />
                <SecretField name="confirm" label="Confirmar nueva contraseña" />
              </>
            )}
            {error && <Alert severity="error">{error}</Alert>}
          </Stack>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 3 }}>
          <Button disabled={saving} color="inherit" onClick={onClose}>Cancelar</Button>
          <Button disabled={saving} variant="contained" type="submit">{saving ? "Guardando…" : action}</Button>
        </DialogActions>
      </form>
    </Dialog>
  );
}
