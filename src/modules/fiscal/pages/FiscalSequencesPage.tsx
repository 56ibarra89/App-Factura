import React, { useState } from "react";
import { Alert, Box, Typography, Button } from "@mui/material";
import AddIcon from "@mui/icons-material/Add";
import { BackButton, ConfirmDialog, PageHeader } from "../../../shared/ui";
import { useCorrelativos } from "../hooks/useCorrelativos";
import CorrelativoTable from "../ui/admin/CorrelativoTable";
import CorrelativoFormModal from "../ui/admin/CorrelativoFormModal";
import type { Correlativo } from "../model/fiscal.types";
import { getRangeAlerts } from "../model/invoiceRange";

const FiscalSequencesPage: React.FC = () => {
  const {
    correlativos,
    loading,
    loadError,
    activeFactura,
    saveCorrelativo,
    updateCorrelativo,
    deleteCorrelativo,
  } = useCorrelativos();
  const alerts = loading || loadError ? [] : getRangeAlerts(correlativos);

  const [openModal, setOpenModal] = useState(false);
  const [editingCorrelativo, setEditingCorrelativo] = useState<Partial<Correlativo> | null>(null);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const handleOpenModal = (correlativo?: Partial<Correlativo>) => {
    setEditingCorrelativo(correlativo || null);
    setOpenModal(true);
  };
  const handleCloseModal = () => {
    setEditingCorrelativo(null);
    setOpenModal(false);
  };

  const handleSaveCorrelativo = async (formData: Partial<Correlativo>) => {
    try {
      if (formData.id) {
        await updateCorrelativo(formData.id, formData);
      } else {
        await saveCorrelativo(formData);
      }
      handleCloseModal();
    } catch (error) {
      console.error("Error al guardar correlativo en UI:", error);
      throw error;
    }
  };

  return (
    <Box
      sx={{
        minHeight: "100vh",
        bgcolor: "background.default",
        pt: 4,
        pb: 4,
        px: { xs: 2, md: 6 },
      }}
    >
      <PageHeader
        title="Control Fiscal y Resoluciones"
        startContent={<BackButton to="/admin" />}
        actions={
          <Button
            variant="contained"
            color="primary"
            startIcon={<AddIcon />}
            onClick={() => handleOpenModal()}
            sx={{ borderRadius: 2, textTransform: "none" }}
          >
            Nuevo
          </Button>
        }
      />

      {}
      <Box sx={{ mt: 5 }}>
        {deleteError && (
          <Alert
            severity="error"
            onClose={() => setDeleteError(null)}
            sx={{ mb: 2 }}
          >
            {deleteError}
          </Alert>
        )}
        {loadError && (
          <Alert severity="error" sx={{ mb: 2 }}>
            {loadError}
          </Alert>
        )}
        {alerts.map(({ severity, message }) => (
          <Alert key={message} severity={severity} sx={{ mb: 2 }}>
            {message}
          </Alert>
        ))}
        <Typography variant="h6" fontWeight={600} gutterBottom>
          Historial de Talonarios
        </Typography>
        <CorrelativoTable
          correlativos={correlativos}
          loading={loading || !!loadError}
          onDelete={(id) => setDeleteId(id)}
          onUpdate={(correlativo) => handleOpenModal(correlativo)}
        />
      </Box>

      {}
      <CorrelativoFormModal
        open={openModal}
        initialData={editingCorrelativo}
        activeRange={activeFactura}
        onClose={handleCloseModal}
        onSave={handleSaveCorrelativo}
      />

      {}
      <ConfirmDialog
        open={!!deleteId}
        title="Eliminar Talonario"
        message="¿Quieres eliminar este talonario? Solo es posible si todavía no tiene facturas emitidas. Esta acción no se puede deshacer."
        loading={deleting}
        onConfirm={async () => {
          if (!deleteId || deleting) return;
          setDeleting(true);
          setDeleteError(null);
          try {
            await deleteCorrelativo(deleteId);
            setDeleteId(null);
          } catch (error) {
            setDeleteId(null);
            setDeleteError(
              error instanceof Error
                ? error.message
                : "No se pudo eliminar el talonario.",
            );
          } finally {
            setDeleting(false);
          }
        }}
        onClose={() => {
          if (!deleting) setDeleteId(null);
        }}
      />
    </Box>
  );
};

export default FiscalSequencesPage;

