import {
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogContentText,
  DialogTitle,
} from "@mui/material";

interface CustomerMatchDialogProps {
  open: boolean;
  canSearchCustomers: boolean;
  onConfirmAsNew: () => void;
  onCancel: () => void;
}

export default function CustomerMatchDialog({
  open,
  canSearchCustomers,
  onConfirmAsNew,
  onCancel,
}: CustomerMatchDialogProps) {
  return (
    <Dialog open={open} onClose={onCancel} maxWidth="sm" fullWidth>
      <DialogTitle>Ya existe una ficha con ese nombre o teléfono</DialogTitle>
      <DialogContent>
        <DialogContentText>
          {canSearchCustomers
            ? "Vuelve al pedido para elegir la ficha correcta en la búsqueda. Si se trata de otra persona, puedes crear una ficha nueva."
            : "Si se trata de otra persona, puedes crear una ficha nueva."}
          {" También puedes volver y continuar el cobro con los datos del pedido."}
        </DialogContentText>
      </DialogContent>
      <DialogActions>
        <Button onClick={onCancel}>Volver al pedido</Button>
        <Button variant="contained" onClick={onConfirmAsNew}>Crear ficha nueva</Button>
      </DialogActions>
    </Dialog>
  );
}
