import { useRef, useState } from "react";
import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Button,
  Typography,
  Box,
  Grid,
  alpha,
  IconButton,
  Alert,
} from "@mui/material";
import CloseIcon from '@mui/icons-material/Close';
import EventSeatIcon from '@mui/icons-material/EventSeat';
import { LOGIN_COLORS } from "../../../shared/theme";

interface TableOption {
  id: string;
  label: string;
}

interface Props {
  open: boolean;
  onClose: () => void;
  onConfirm: (tableId: string | string[]) => Promise<void>;
  options: TableOption[];
  title: string;
  multiSelect?: boolean;
  maxSelection?: number;
  disableRestoreFocus?: boolean;
  disableEnforceFocus?: boolean;
}

export default function TableSelectDialog({
  open,
  onClose,
  onConfirm,
  options,
  title,
  multiSelect = false,
  maxSelection,
  disableRestoreFocus,
  disableEnforceFocus,
}: Props) {
  const [selectedTables, setSelectedTables] = useState<string[]>([]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const submittingRef = useRef(false);

  const handleToggleTable = (id: string) => {
    setSubmitError(null);
    if (multiSelect) {
      setSelectedTables((prev) => {
        if (prev.includes(id)) {
          return prev.filter((t) => t !== id);
        }
        if (maxSelection && prev.length >= maxSelection) {
          return prev;
        }
        return [...prev, id];
      });
    } else {
      setSelectedTables([id]);
    }
  };

  const handleConfirm = async () => {
    if (!selectedTables.length || submittingRef.current) return;
    submittingRef.current = true;
    setIsSubmitting(true);
    setSubmitError(null);
    try {
      await onConfirm(multiSelect ? selectedTables : selectedTables[0]);
      setSelectedTables([]);
    } catch (error) {
      setSubmitError(error instanceof Error ? error.message : "No se pudo actualizar la mesa.");
    } finally {
      submittingRef.current = false;
      setIsSubmitting(false);
    }
  };

  const handleClose = () => {
    if (submittingRef.current) return;
    setSelectedTables([]);
    setSubmitError(null);
    onClose();
  };

  return (
    <Dialog
      open={open}
      onClose={handleClose}
      maxWidth="sm"
      fullWidth
      disableRestoreFocus={disableRestoreFocus}
      disableEnforceFocus={disableEnforceFocus}
      PaperProps={{
        sx: {
          borderRadius: 2,
          boxShadow: "0 8px 24px rgba(0,0,0,0.12)",
        }
      }}
    >
      <DialogTitle sx={{
        m: 0,
        p: 3,
        pb: 2,
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center'
      }}>
        <Typography component="div" variant="h6" fontWeight="bold" color="text.primary">
          {title}
        </Typography>
        <IconButton
          aria-label="close"
          onClick={handleClose}
          disabled={isSubmitting}
          sx={{
            color: 'grey.500',
            "&:hover": { bgcolor: "action.hover" }
          }}
        >
          <CloseIcon />
        </IconButton>
      </DialogTitle>

      <DialogContent dividers sx={{ p: 3, bgcolor: "action.hover", borderTop: "1px solid", borderColor: "grey.200" }}>
        {options.length === 0 ? (
          <Box sx={{ py: 6, textAlign: 'center' }}>
            <EventSeatIcon sx={{ fontSize: 60, color: 'grey.300', mb: 2 }} />
            <Typography variant="h6" color="text.secondary" fontWeight="medium">
              Sin mesas disponibles
            </Typography>
            <Typography variant="body2" color="text.secondary">
              No hay mesas vacías para realizar esta acción.
            </Typography>
          </Box>
        ) : (
          <Grid container spacing={2}>
            {multiSelect && (
              <Grid size={12}>
                <Typography variant="body2" color="text.secondary" sx={{ mb: 1, ml: 0.5, fontWeight: "medium" }}>
                  Selecciona {maxSelection ? `hasta ${maxSelection}` : "una o más"} mesas:
                </Typography>
              </Grid>
            )}
            {options.map((opt) => {
              const isSelected = selectedTables.includes(opt.id);

              // Simplificamos el texto si viene con mucho detalle
              const parts = opt.label.split('-');
              const subTitle = parts[0]?.trim() || '';
              const shortTitle = parts.slice(1).join('-').trim() || opt.label;

              return (
                <Grid size={{ xs: 6, sm: 4 }} key={opt.id}>
                  <Button
                    fullWidth
                    variant={isSelected ? "contained" : "outlined"}
                    onClick={() => handleToggleTable(opt.id)}
                    disabled={isSubmitting}
                    sx={{
                      height: 100,
                      display: 'flex',
                      flexDirection: 'column',
                      justifyContent: 'center',
                      borderRadius: 2,
                      borderWidth: 1,
                      borderColor: isSelected ? LOGIN_COLORS.primary : "divider",
                      color: isSelected ? "white" : "text.primary",
                      bgcolor: isSelected ? LOGIN_COLORS.primary : "background.paper",
                      boxShadow: "none",
                      "&:hover": {
                        borderWidth: 1,
                        borderColor: isSelected ? LOGIN_COLORS.primary : LOGIN_COLORS.primary,
                        bgcolor: isSelected ? LOGIN_COLORS.primary : alpha(LOGIN_COLORS.primary, 0.05),
                        color: isSelected ? "white" : LOGIN_COLORS.primary,
                        boxShadow: "none",
                      },
                      transition: "background-color 120ms ease-out, border-color 120ms ease-out, color 120ms ease-out",
                    }}
                  >
                    <EventSeatIcon sx={{ mb: 1, fontSize: 28, opacity: isSelected ? 1 : 0.7 }} />
                    <Typography variant="subtitle1" fontWeight="bold" lineHeight={1.2}>
                      {shortTitle}
                    </Typography>
                    {subTitle && subTitle !== shortTitle && (
                      <Typography variant="caption" sx={{ opacity: 0.8, mt: 0.5, fontSize: "0.7rem", fontWeight: "medium" }}>
                        {subTitle}
                      </Typography>
                    )}
                  </Button>
                </Grid>
              );
            })}
          </Grid>
        )}
      </DialogContent>

      {submitError && <Alert severity="error" sx={{ mx: 3, mb: 1 }}>{submitError}</Alert>}
      <DialogActions sx={{ p: 3, pt: 2, pb: 3, bgcolor: "action.hover" }}>
        <Button
          onClick={handleClose}
          disabled={isSubmitting}
          variant="text"
          color="inherit"
          sx={{ fontWeight: "bold", borderRadius: 2, px: 3 }}
        >
          Cancelar
        </Button>
        <Button
          onClick={handleConfirm}
          variant="contained"
          disabled={selectedTables.length === 0 || isSubmitting}
          disableElevation
          sx={{
            fontWeight: "bold",
            borderRadius: 2,
            px: 4,
            bgcolor: LOGIN_COLORS.primary,
            "&:hover": {
              bgcolor: LOGIN_COLORS.primaryDark
            }
          }}
        >
          {isSubmitting ? "Guardando…" : "Confirmar"}
        </Button>
      </DialogActions>
    </Dialog>
  );
}

