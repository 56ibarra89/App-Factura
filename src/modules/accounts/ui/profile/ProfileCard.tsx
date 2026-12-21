import { Avatar, Box, ButtonBase, Card, Divider, Stack, Typography, alpha } from "@mui/material";
import PersonOutline from "@mui/icons-material/PersonOutline";
import DesktopWindowsOutlined from "@mui/icons-material/DesktopWindowsOutlined";
import LockOutlined from "@mui/icons-material/LockOutlined";
import Security from "@mui/icons-material/Security";
import { ROLE_LABELS, useAuth } from "../../../auth";
import type { AccountData, AccountSection } from "../../model/account.types";

const sections = [
  { id: "profile", label: "Perfil", icon: PersonOutline },
  { id: "appearance", label: "Apariencia", icon: DesktopWindowsOutlined },
  { id: "security", label: "Seguridad", icon: LockOutlined },
] as const;

interface ProfileCardProps {
  profile: AccountData;
  initials: string;
  section: AccountSection;
  onSelect: (section: AccountSection) => void;
}

export function ProfileCard({ profile, initials, section, onSelect }: ProfileCardProps) {
  const { role, accessRoleName } = useAuth();
  return (
    <Card sx={{ p: { xs: 1, sm: 1.5, lg: 2 } }}>
      <Stack direction="row" alignItems="center" spacing={2} sx={{ p: { xs: 1, lg: 1.5 } }}>
        <Avatar sx={{
          bgcolor: "primary.main", color: "primary.contrastText", fontWeight: 700,
          width: { xs: 56, xl: 80 }, height: { xs: 56, xl: 80 }, fontSize: { xs: 22, xl: 28 },
        }}>
          {initials}
        </Avatar>
        <Box sx={{ minWidth: 0, overflowWrap: "anywhere" }}>
          <Typography variant="h6" fontWeight={800} lineHeight={1.25}>
            {profile.nombreCompleto || profile.nombreUsuario}
          </Typography>
          <Typography color="text.secondary" mt={0.5}>@{profile.nombreUsuario}</Typography>
          <Stack direction="row" alignItems="center" spacing={1} mt={1}>
            <Security color="primary" fontSize="small" />
            <Typography variant="body2">{accessRoleName || (role && ROLE_LABELS[role]) || "Sin rol"}</Typography>
          </Stack>
        </Box>
      </Stack>
      <Divider sx={{ mx: 1, my: { xs: 1, md: 2 } }} />
      <Stack component="nav" aria-label="Mi cuenta" direction={{ xs: "row", md: "column" }} spacing={0.5}>
        {sections.map(({ id, label, icon: Icon }) => {
          const active = section === id;
          return (
            <ButtonBase
              key={id}
              aria-current={active ? "page" : undefined}
              onClick={() => onSelect(id)}
              sx={{
                flex: { xs: 1, md: "initial" }, minHeight: 50, py: 1, px: { md: 2 },
                gap: { xs: 0.5, sm: 1.75 }, borderRadius: 1.25,
                flexDirection: { xs: "column", sm: "row" },
                justifyContent: { xs: "center", md: "flex-start" },
                fontSize: { xs: 13, sm: 17 }, fontWeight: 600,
                bgcolor: (theme) => active ? alpha(theme.palette.primary.main, theme.palette.mode === "dark" ? 0.24 : 0.1) : undefined,
                "&:hover": { bgcolor: active ? undefined : "action.hover" },
                "&.Mui-focusVisible": { outline: "2px solid", outlineColor: "primary.main" },
              }}
            >
              <Icon sx={{ color: active ? "primary.main" : "text.secondary" }} />
              {label}
            </ButtonBase>
          );
        })}
      </Stack>
    </Card>
  );
}
