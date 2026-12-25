import React, { useState, useEffect } from "react";
import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  TextField,
  Divider,
  Button,
  Box,
  Alert,
  MenuItem,
} from "@mui/material";
import type { Correlativo, CorrelativoStatus } from "../../model/fiscal.types";
import { getRangeUsage } from "../../model/invoiceRange";
import { getBusinessDateString, parseBusinessDayEnd } from "../../../../shared/format";

interface FormValues {
  resolutionNumber: string;
  prefix: string;
  startNumber: string;
  endNumber: string;
  currentNumber: string;
  issueDate: string;
  expirationDate: string;
  status: CorrelativoStatus;
}

const toDateInput = (value?: Date): string => (value ? getBusinessDateString(value) : "");

/** Un talonario nuevo empieza vacío: los datos fiscales salen de la autorización, no del sistema. */
const toFormValues = (range?: Partial<Correlativo> | null): FormValues => ({
  resolutionNumber: range?.resolutionNumber ?? "",
  prefix: range?.prefix ?? "",
  startNumber: range?.startNumber?.toString() ?? "",
  endNumber: range?.endNumber?.toString() ?? "",
  currentNumber: range?.currentNumber?.toString() ?? "",
  issueDate: toDateInput(range?.issueDate),
  expirationDate: toDateInput(range?.expirationDate),
  status: range?.status ?? "Activo",
});

interface CorrelativoFormModalProps {
  open: boolean;
  initialData?: Partial<Correlativo> | null;
  activeRange?: Correlativo;
  onClose: () => void;
  onSave: (formData: Partial<Correlativo>) => Promise<void>;
}

const CorrelativoFormModal: React.FC<CorrelativoFormModalProps> = ({
  open,
  initialData,
  activeRange,
  onClose,
  onSave,
}) => {
  const [formData, setFormData] = useState<FormValues>(() => toFormValues(initialData));

  const [saving, setSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setErrorMessage(null);
      setSaving(false);
      setFormData(toFormValues(initialData));
    }
  }, [open, initialData]);

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  const startNumber = Number(formData.startNumber);
  const endNumber = Number(formData.endNumber);
  const currentNumber = Number(formData.currentNumber || formData.startNumber);
  const hasValidRange =
    Number.isInteger(startNumber) &&
    startNumber >= 1 &&
    Number.isInteger(endNumber) &&
    endNumber >= startNumber &&
    Number.isInteger(currentNumber) &&
    currentNumber >= startNumber;
  const usage = getRangeUsage({ startNumber, endNumber, currentNumber });
  const replacesActiveRange =
    formData.status === "Activo" && !!activeRange && activeRange.id !== initialData?.id;

  const handleSubmit = async () => {
    const resolutionNumber = formData.resolutionNumber.trim();
    const prefix = formData.prefix.trim();
    const { issueDate, expirationDate, status } = formData;

    if (!resolutionNumber) {
      setErrorMessage("Ingresa el número de resolución.");
      return;
    }
    if (status === "Reservado" && !prefix) {
      setErrorMessage("El talonario para emergencias necesita un prefijo propio.");
      return;
    }
    if (!formData.startNumber || !formData.endNumber) {
      setErrorMessage("Ingresa el rango inicial y el rango final autorizados.");
      return;
    }
    if (
      !Number.isInteger(startNumber) ||
      startNumber < 1 ||
      !Number.isInteger(endNumber) ||
      endNumber < startNumber
    ) {
      setErrorMessage(
        "El rango final debe ser un entero mayor o igual al rango inicial (mínimo 1).",
      );
      return;
    }
    if (
      !Number.isInteger(currentNumber) ||
      currentNumber < startNumber ||
      // Un talonario agotado queda un número después del final; aun así se puede corregir.
      (currentNumber > endNumber && currentNumber !== initialData?.currentNumber)
    ) {
      setErrorMessage(
        "El próximo número debe estar dentro del rango inicial y final.",
      );
      return;
    }
    if (
      initialData?.id &&
      typeof initialData.currentNumber === "number" &&
      currentNumber < initialData.currentNumber
    ) {
      setErrorMessage(
        "El número actual no puede retroceder respecto al consecutivo ya alcanzado.",
      );
      return;
    }
    const nextIssueDate = new Date(`${issueDate}T12:00:00-06:00`);
    // El talonario sirve hasta terminar su último día, no hasta el mediodía.
    const nextExpirationDate = parseBusinessDayEnd(expirationDate);
    if (Number.isNaN(nextIssueDate.getTime()) || !nextExpirationDate) {
      setErrorMessage(
        "Selecciona la fecha de aprobación y la fecha de vencimiento.",
      );
      return;
    }
    if (issueDate > expirationDate) {
      setErrorMessage(
        "La fecha de vencimiento debe ser igual o posterior a la fecha de aprobación.",
      );
      return;
    }

    setErrorMessage(null);
    setSaving(true);
    try {
      if (initialData?.id) {
        const diffPayload: Partial<Correlativo> = { id: initialData.id };
        if (resolutionNumber !== (initialData.resolutionNumber ?? "").trim()) {
          diffPayload.resolutionNumber = resolutionNumber;
        }
        if (prefix !== (initialData.prefix ?? "").trim()) {
          diffPayload.prefix = prefix;
        }
        if (startNumber !== initialData.startNumber) {
          diffPayload.startNumber = startNumber;
        }
        if (endNumber !== initialData.endNumber) {
          diffPayload.endNumber = endNumber;
        }
        if (currentNumber !== initialData.currentNumber) {
          diffPayload.currentNumber = currentNumber;
        }
        if (issueDate !== toDateInput(initialData.issueDate)) {
          diffPayload.issueDate = nextIssueDate;
        }
        if (expirationDate !== toDateInput(initialData.expirationDate)) {
          diffPayload.expirationDate = nextExpirationDate;
        }
        if (status !== initialData.status) {
          diffPayload.status = status;
        }
        await onSave(diffPayload);
      } else {
        await onSave({
          documentType: "Factura",
          resolutionNumber,
          prefix,
          startNumber,
          endNumber,
          currentNumber,
          issueDate: nextIssueDate,
          expirationDate: nextExpirationDate,
          status,
        });
      }
      onClose();
    } catch (error) {
      const msg =
        error instanceof Error && error.message
          ? error.message
          : "No se pudo guardar el talonario.";
      setErrorMessage(msg);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth PaperProps={{ sx: { borderRadius: 3 } }}>
      <DialogTitle sx={{ fontWeight: 700, pb: 1 }}>
        {initialData?.id ? "Actualizar Talonario" : "Nuevo Talonario"}
      </DialogTitle>
      <Divider />
      <DialogContent sx={{ pt: 3 }}>
        <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(12, 1fr)', gap: 3 }}>
          <Box sx={{ gridColumn: 'span 12' }}>
            <TextField
              fullWidth
              label="Número de Resolución DGI"
              name="resolutionNumber"
              value={formData.resolutionNumber}
              onChange={handleInputChange}
              variant="outlined"
            />
          </Box>
          <Box sx={{ gridColumn: 'span 12' }}>
            <TextField
              fullWidth
              label={formData.status === "Reservado" ? "Prefijo propio" : "Prefijo (opcional)"}
              name="prefix"
              value={formData.prefix}
              onChange={handleInputChange}
              variant="outlined"
            />
          </Box>
          <Box sx={{ gridColumn: { xs: 'span 12', sm: 'span 4' } }}>
            <TextField
              fullWidth
              type="number"
              label="Rango Inicial"
              name="startNumber"
              value={formData.startNumber}
              onChange={handleInputChange}
              variant="outlined"
            />
          </Box>
          <Box sx={{ gridColumn: { xs: 'span 12', sm: 'span 4' } }}>
            <TextField
              fullWidth
              type="number"
              label="Rango Final"
              name="endNumber"
              value={formData.endNumber}
              onChange={handleInputChange}
              variant="outlined"
            />
          </Box>
          <Box sx={{ gridColumn: { xs: 'span 12', sm: 'span 4' } }}>
            <TextField
              fullWidth
              type="number"
              label="Próximo número"
              name="currentNumber"
              value={formData.currentNumber}
              onChange={handleInputChange}
              variant="outlined"
              helperText={initialData?.id ? undefined : "Vacío: empieza en el rango inicial"}
            />
          </Box>
          <Box sx={{ gridColumn: 'span 6' }}>
            <TextField
              fullWidth
              type="date"
              label="Fecha de Aprobación"
              name="issueDate"
              InputLabelProps={{ shrink: true }}
              value={formData.issueDate}
              onChange={handleInputChange}
              variant="outlined"
            />
          </Box>
          <Box sx={{ gridColumn: 'span 6' }}>
            <TextField
              fullWidth
              type="date"
              label="Fecha de Vencimiento"
              name="expirationDate"
              InputLabelProps={{ shrink: true }}
              value={formData.expirationDate}
              onChange={handleInputChange}
              variant="outlined"
            />
          </Box>
          <Box sx={{ gridColumn: 'span 12' }}>
            <TextField
              select
              fullWidth
              label="Estado"
              name="status"
              value={formData.status}
              onChange={handleInputChange}
              variant="outlined"
              helperText={
                formData.status === "Reservado"
                  ? "Sólo lo usa la nube cuando falla el servidor local. Necesita un prefijo propio."
                  : undefined
              }
            >
              <MenuItem value="Activo">Activo</MenuItem>
              <MenuItem value="Agotado">Agotado</MenuItem>
              <MenuItem value="Vencido">Vencido</MenuItem>
              <MenuItem value="Reservado">Reservado para emergencias</MenuItem>
            </TextField>
          </Box>
          {hasValidRange && (
            <Box sx={{ gridColumn: 'span 12' }}>
              <Alert severity="info">
                Facturas autorizadas: {usage.total}. Usadas: {usage.used}. Restantes: {usage.remaining}.
              </Alert>
            </Box>
          )}
          {replacesActiveRange && (
            <Box sx={{ gridColumn: 'span 12' }}>
              <Alert severity="warning">
                Al guardar, el talonario activo {activeRange.resolutionNumber} pasará a Vencido y dejará de usarse.
              </Alert>
            </Box>
          )}
        </Box>
      </DialogContent>
      <Divider />
      {errorMessage && (
        <Box sx={{ px: 3, pb: 1 }}>
          <Alert severity="error">{errorMessage}</Alert>
        </Box>
      )}
      <DialogActions sx={{ p: 2 }}>
        <Button onClick={onClose} color="inherit" disabled={saving} sx={{ textTransform: "none" }}>
          Cancelar
        </Button>
        <Button onClick={handleSubmit} variant="contained" color="primary" disabled={saving} sx={{ textTransform: "none", borderRadius: 2 }}>
          {saving ? "Guardando..." : initialData?.id ? "Actualizar" : "Guardar"}
        </Button>
      </DialogActions>
    </Dialog>
  );
};

export default CorrelativoFormModal;
