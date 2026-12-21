import { Box, ButtonBase, Card, Stack, Switch, Typography, alpha, useTheme } from "@mui/material";
import Check from "@mui/icons-material/Check";
import { getAppTheme } from "../../../../shared/theme";
import type { ThemePreference } from "../../../../shared/preferences";

const previews = [
  { mode: "light", label: "Tema claro", palette: getAppTheme("light").palette },
  { mode: "dark", label: "Tema oscuro", palette: getAppTheme("dark").palette },
] as const;

interface AppearanceCardProps {
  disabled: boolean;
  onSelect: (mode: ThemePreference) => void;
}

export function AppearanceCard({ disabled, onSelect }: AppearanceCardProps) {
  const { mode } = useTheme().palette;
  return (
    <Card sx={{ p: { xs: 2, sm: 3, lg: 4 } }}>
      <Typography component="h2" variant="h5" fontWeight={800} mb={2.5}>Apariencia</Typography>
      <Stack
        direction="row" alignItems="center" justifyContent="space-between"
        sx={{ border: 1, borderColor: "divider", borderRadius: 1.5, pl: 2, pr: 1, py: 2 }}
      >
        <Box>
          <Typography component="label" htmlFor="dark-mode" fontSize={19} fontWeight={700}>
            Modo oscuro
          </Typography>
          <Typography color="text.secondary">Usa un fondo oscuro en la aplicación.</Typography>
        </Box>
        <Switch
          id="dark-mode" checked={mode === "dark"} disabled={disabled}
          onChange={(_, checked) => onSelect(checked ? "dark" : "light")}
          sx={{
            "& .MuiSwitch-switchBase.Mui-checked": { color: "primary.contrastText" },
            "& .MuiSwitch-switchBase.Mui-checked + .MuiSwitch-track": { opacity: 1, bgcolor: "primary.main" },
            "& .MuiSwitch-track": { height: 24, mt: "-5px", borderRadius: 2 },
          }}
        />
      </Stack>
      <Stack direction="row" spacing={{ xs: 1.5, sm: 3 }} mt={{ xs: 3, sm: 4 }} mx={{ lg: 3 }}>
        {previews.map(({ mode: choice, label, palette }) => {
          const selected = mode === choice;
          const fill = alpha(palette.text.primary, 0.12);
          return (
            <ButtonBase
              key={choice} aria-pressed={selected} disabled={disabled} onClick={() => onSelect(choice)}
              sx={{
                flex: 1, flexDirection: "column", gap: 1.5, borderRadius: 2,
                "&.Mui-focusVisible": { outline: "2px solid", outlineOffset: 4 },
                "&:hover .preview": { borderColor: "primary.main" },
              }}
            >
              <Box
                className="preview" aria-hidden
                sx={{
                  border: 2, borderColor: selected ? "primary.main" : "divider",
                  width: "100%", p: "5%", borderRadius: 2, position: "relative",
                }}
              >
                <Box sx={{ bgcolor: palette.background.default, aspectRatio: "16 / 9", borderRadius: 1.5, overflow: "hidden" }}>
                  <Stack direction="row" alignItems="center" gap="2%" sx={{ height: "14%", bgcolor: fill, px: "3%" }}>
                    <Box sx={{ width: "5%", aspectRatio: "1", bgcolor: "primary.main", mr: "auto" }} />
                    {[1, 2, 3].map((n) => <Box key={n} sx={{ width: "2%", aspectRatio: "1", borderRadius: "50%", bgcolor: palette.text.secondary }} />)}
                  </Stack>
                  <Box sx={{ height: "86%", p: "3%", display: "grid", gridTemplateColumns: "28% 1fr 1fr", gap: "6% 4%", gridTemplateRows: "58% 36%" }}>
                    <Box sx={{ gridRow: "span 2", borderRadius: 1, bgcolor: palette.action.hover, p: "8%" }}>
                      <Box sx={{ width: "28%", aspectRatio: "1", bgcolor: palette.action.disabled, borderRadius: "50%" }} />
                      <Box sx={{ height: "15%", bgcolor: "primary.main", opacity: 0.75, borderRadius: 0.5, my: "12%" }} />
                      <Box sx={{ height: "10%", width: "65%", bgcolor: fill, borderRadius: 0.5 }} />
                    </Box>
                    <Box sx={{ gridColumn: "span 2", bgcolor: fill, borderRadius: 1 }} />
                    <Box sx={{ bgcolor: fill, borderRadius: 1 }} />
                    <Box sx={{ bgcolor: fill, borderRadius: 1 }} />
                  </Box>
                </Box>
                {selected && (
                  <Check sx={{ position: "absolute", top: "4%", right: "3%", fontSize: { xs: 21, sm: 30 }, p: 0.5, bgcolor: "primary.main", color: "primary.contrastText", borderRadius: "50%" }} />
                )}
              </Box>
              <Typography fontSize={{ xs: 15, sm: 20 }} fontWeight={700}>{label}</Typography>
            </ButtonBase>
          );
        })}
      </Stack>
    </Card>
  );
}
