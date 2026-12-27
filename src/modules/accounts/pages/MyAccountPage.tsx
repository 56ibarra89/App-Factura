import { useState } from "react";
import { Alert, Box, Button, CircularProgress, Snackbar } from "@mui/material";
import { BackButton, PageHeader } from "../../../shared/ui";
import { useAccountSettings } from "../hooks/useAccountSettings";
import type { AccountSection, CredentialKind } from "../model/account.types";
import AccountMenu from "../ui/AccountMenu";
import { ProfileCard } from "../ui/profile/ProfileCard";
import { AccountSettingsForm } from "../ui/profile/AccountSettingsForm";
import { AppearanceCard } from "../ui/profile/AppearanceCard";
import { SecurityCard } from "../ui/profile/SecurityCard";
import { CredentialDialog } from "../ui/profile/CredentialDialog";
import { SecondFactorDialog } from "../ui/profile/SecondFactorDialog";

export default function MyAccountPage() {
  const [section, setSection] = useState<AccountSection>("profile");
  const [credential, setCredential] = useState<CredentialKind>();
  const [secondFactorOpen, setSecondFactorOpen] = useState(false);
  const {
    profile, draft, canEditEmail, saving, loadFailed, notice, retry, clearNotice, unsaved,
    changeField, saveProfile, changeTheme, saveCredential,
    offersSecondFactor, setSecondFactorEnabled,
  } = useAccountSettings();

  const initials = (profile?.nombreCompleto || profile?.nombreUsuario || "")
    .split(/\s+/).slice(0, 2).map((word) => word[0]).join("").toUpperCase();
  const busy = saving !== null;

  return (
    <Box minHeight="100vh" sx={{ bgcolor: "background.default", py: { xs: 2, sm: 4 }, px: { xs: 1.5, sm: 3, xl: 4 } }}>
      <PageHeader
        title="Mi cuenta"
        startContent={<BackButton to="/home" aria-label="Volver al inicio" sx={{ mr: 1 }} />}
        actions={<AccountMenu initials={initials} />}
      />

      {loadFailed ? (
        <Alert severity="error" action={<Button color="inherit" onClick={retry}>Reintentar</Button>}>
          No se pudo cargar la información del perfil.
        </Alert>
      ) : !profile || !draft ? (
        <Box textAlign="center"><CircularProgress aria-label="Cargando perfil" /></Box>
      ) : (
        <Box sx={{
          display: "grid", alignItems: "start", gap: { xs: 2, md: 3, xl: 4 },
          gridTemplateColumns: { xs: "minmax(0, 1fr)", md: "max(280px, 25%) minmax(0, 1fr)" },
        }}>
          <ProfileCard
            profile={profile} initials={initials} section={section}
            onSelect={(next) => { setSection(next); clearNotice(); }}
          />
          {section === "profile" && (
            <AccountSettingsForm
              data={draft} canEditEmail={canEditEmail} disabled={busy} saving={saving === "profile"}
              onChange={changeField} onSave={saveProfile}
            />
          )}
          {section === "appearance" && (
            <AppearanceCard disabled={busy} onSelect={changeTheme} />
          )}
          {section === "security" && (
            <SecurityCard
              disabled={busy}
              secondFactorEnabled={offersSecondFactor ? profile.secondFactorEnabled : undefined}
              onSecondFactor={() => { clearNotice(); setSecondFactorOpen(true); }}
              onChange={(kind) => { clearNotice(); setCredential(kind); }}
            />
          )}
          {secondFactorOpen && (
            <SecondFactorDialog
              enabled={profile.secondFactorEnabled === true} onChanged={setSecondFactorEnabled}
              onClose={() => setSecondFactorOpen(false)}
            />
          )}
          {credential && (
            <CredentialDialog
              kind={credential} saving={busy} unsaved={unsaved} onClose={() => setCredential(undefined)}
              onSave={saveCredential}
            />
          )}
        </Box>
      )}

      {notice && (
        <Snackbar open autoHideDuration={notice.severity === "error" ? null : 3500}
          onClose={clearNotice} anchorOrigin={{ vertical: "bottom", horizontal: "center" }}>
          <Alert severity={notice.severity} onClose={clearNotice}>{notice.message}</Alert>
        </Snackbar>
      )}
    </Box>
  );
}
