import { useState } from "react";
import { IconButton, InputAdornment, TextField } from "@mui/material";
import Visibility from "@mui/icons-material/Visibility";
import VisibilityOff from "@mui/icons-material/VisibilityOff";

export function SecretField({ name, label, hint, pin = false }: {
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
