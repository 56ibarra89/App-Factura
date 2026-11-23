import { useState, useEffect, useRef } from "react";
import {
  Alert,
  Dialog, DialogTitle, DialogContent, DialogActions,
  Button, TextField, Typography, Box, InputAdornment
} from "@mui/material";
import EventSeatIcon from "@mui/icons-material/EventSeat";
import { LOGIN_COLORS } from "../../../shared/theme";
import {
  getDefaultReservationTimes,
  getSuggestedReservationTimes,
  resolveReservationDates,
} from "../model/reservationTime";

interface Props {
  open: boolean;
  mesaId: string | null;
  onClose: () => void;
  onConfirm: (
    nombre: string,
    monto: number,
    resTime?: string,
    expTime?: string,
  ) => Promise<void> | void;
  disableRestoreFocus?: boolean;
  disableEnforceFocus?: boolean;
}

export default function ReservationDialog({
  open,
  mesaId,
  onClose,
  onConfirm,
  disableRestoreFocus,
  disableEnforceFocus
}: Props) {
  const [nombre, setNombre] = useState("");
  const [monto, setMonto] = useState("");
  const [reservationTime, setReservationTime] = useState("");
  const [expirationTime, setExpirationTime] = useState("");
  const [reservationDay, setReservationDay] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const nameInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      const defaults = getDefaultReservationTimes(new Date());
      setReservationDay(defaults.day);
      setReservationTime(defaults.reservationTime);
      setExpirationTime(defaults.expirationTime);
    }
  }, [open]);

  const handleReservationTimeChange = (newTime: string) => {
    setReservationTime(newTime);
    if (!newTime) return;

    const suggestion = getSuggestedReservationTimes(new Date(), newTime);
    if (suggestion) {
      setReservationDay(suggestion.day);
      setExpirationTime(suggestion.expirationTime);
    }
  };

  useEffect(() => {
    if (open) {
      setErrorMessage(null);
      setSubmitting(false);
      const timer = setTimeout(() => {
        nameInputRef.current?.focus();
      }, 150);
      return () => clearTimeout(timer);
    }
  }, [open]);

  const handleConfirm = async () => {
    if (!nombre.trim() || submitting) return;

    const parsedMonto = parseFloat(monto) || 0;

    const { resDate, expDate } = resolveReservationDates(reservationDay, reservationTime, expirationTime);
    if ((reservationTime && !resDate) || (expirationTime && !expDate)) {
      setErrorMessage("Revisa la hora de la reserva y su vencimiento.");
      return;
    }
    if (expDate && expDate.getTime() <= Date.now()) {
      setErrorMessage("El vencimiento de la reserva debe ser posterior a la hora actual.");
      return;
    }

    setSubmitting(true);
    setErrorMessage(null);
    try {
      await onConfirm(
        nombre,
        parsedMonto,
        resDate ? resDate.toISOString() : undefined,
        expDate ? expDate.toISOString() : undefined,
      );

      setNombre("");
      setMonto("");
      setReservationTime("");
      setExpirationTime("");
    } catch (error: unknown) {
      setErrorMessage(
        error instanceof Error && error.message.trim().length > 0
          ? error.message
          : "No se pudo registrar la reserva.",
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleCancel = () => {
    if (submitting) return;
    setErrorMessage(null);
    setNombre("");
    setMonto("");
    onClose();
  };

  return (
    <Dialog
      open={open}
      onClose={handleCancel}
      disableRestoreFocus={disableRestoreFocus}
      disableEnforceFocus={disableEnforceFocus}
      PaperProps={{
        sx: { borderRadius: 4, p: 1, minWidth: 400 }
      }}
    >
      <DialogTitle sx={{ fontWeight: "900", display: "flex", alignItems: "center", gap: 1.5, pb: 1 }}>
        <EventSeatIcon sx={{ color: LOGIN_COLORS.primary, fontSize: 28 }} />
        Reservar Mesa
      </DialogTitle>

      <DialogContent sx={{ pb: 3 }}>
        <Typography variant="body2" color="text.secondary" mb={3}>
          Estás registrando una reserva para la {mesaId ? mesaId.replace("F", "Planta ").replace("-M", ", Mesa ") : "Mesa seleccionada"}.
        </Typography>

        <Box display="flex" flexDirection="column" gap={3}>
          <TextField
            inputRef={nameInputRef}
            fullWidth
            label="Nombre del Cliente *"
            variant="outlined"
            placeholder="Ej. Juan Pérez"
            value={nombre}
            onChange={(e) => setNombre(e.target.value)}
          />

          <TextField
            fullWidth
            label="Monto de Anticipo (Opcional)"
            variant="outlined"
            type="number"
            placeholder="0.00"
            value={monto}
            onChange={(e) => setMonto(e.target.value)}
            InputProps={{
              startAdornment: <InputAdornment position="start">$</InputAdornment>,
            }}
          />

          <Box display="flex" gap={2}>
            <TextField
              fullWidth
              label="Hora de Reserva"
              variant="outlined"
              type="time"
              value={reservationTime}
            helperText={reservationDay}
              onChange={(e) => handleReservationTimeChange(e.target.value)}
              InputLabelProps={{ shrink: true }}
            />

            <TextField
              fullWidth
              label="Límite de Tolerancia (Auto-vence)"
              variant="outlined"
              type="time"
              value={expirationTime}
              onChange={(e) => setExpirationTime(e.target.value)}
              InputLabelProps={{ shrink: true }}
            />
          </Box>
          {errorMessage && (
            <Alert severity="error" sx={{ mt: 2 }}>
              {errorMessage}
            </Alert>
          )}
        </Box>
      </DialogContent>

      <DialogActions sx={{ px: 3, pb: 3 }}>
        <Button
          onClick={handleCancel}
          disabled={submitting}
          variant="text"
          sx={{ fontWeight: "bold", textTransform: "none", color: "text.secondary" }}
        >
          Cancelar
        </Button>
        <Button
          onClick={() => void handleConfirm()}
          variant="contained"
          disabled={!nombre.trim() || submitting}
          sx={{
            bgcolor: LOGIN_COLORS.primary,
            fontWeight: "bold",
            textTransform: "none",
            borderRadius: 2,
            px: 3,
            "&:hover": { bgcolor: LOGIN_COLORS.primaryDark }
          }}
        >
          Confirmar Reserva
        </Button>
      </DialogActions>
    </Dialog>
  );
}

