import { Box, Button, SvgIcon, Tab, Tabs, Typography, alpha, useMediaQuery } from "@mui/material";
import HomeOutlined from "@mui/icons-material/HomeOutlined";
import ArrowBack from "@mui/icons-material/ArrowBack";
import {
  mdiBaguette, mdiCakeVariantOutline, mdiCupWater, mdiFoodDrumstickOutline,
  mdiFoodForkDrink, mdiFoodOutline, mdiFrenchFries, mdiHamburger, mdiPizza, mdiTaco,
} from "@mdi/js";
import { useLocation, useNavigate, useSearchParams } from "react-router-dom";
import type { Category } from "../model/catalog.types";
import { CATEGORY_ICONS } from "./categoryIcons";
import { useAuth } from "../../auth";

const icons: Record<string, string> = {
  pizzas: mdiPizza, hamburguesas: mdiHamburger, bebidas: mdiCupWater,
  combos: mdiFoodOutline, "combos del menú": mdiFoodOutline,
  mexicanos: mdiTaco, "platillos mexicanos": mdiTaco, submarinos: mdiBaguette,
  alitas: mdiFoodDrumstickOutline, "alitas de pollo": mdiFoodDrumstickOutline,
  postres: mdiCakeVariantOutline, papas: mdiFrenchFries, complementos: mdiFoodForkDrink,
};

function categoryIcon(category: Category) {
  const path = icons[category.label.trim().toLocaleLowerCase("es")];
  const custom = category.icon && CATEGORY_ICONS[category.icon];
  if (custom && category.icon !== "Restaurant") return custom;
  return path ? <SvgIcon><path d={path} /></SvgIcon> : CATEGORY_ICONS.Restaurant;
}

interface CategoryTabsProps {
  categories: Category[];
  selectedTab: number | false;
  onTabChange: (event: React.SyntheticEvent, newValue: number) => void;
}

const CategoryTabs = ({
  categories,
  selectedTab,
  onTabChange,
}: CategoryTabsProps) => {
  const navigate = useNavigate();
  const location = useLocation();
  const { role } = useAuth();
  const [searchParams] = useSearchParams();
  const tableId = searchParams.get("tableId");

  const horizontal = useMediaQuery("(max-width: 899px)");
  const delivery = role === "despachador" || location.state?.fromDeliveryPage;
  const destination = tableId ? "/mesas" : delivery ? "/delivery" : "/home";

  return (
    <Box
      component="nav" aria-label="Catálogo"
      sx={{
        display: "flex", flexDirection: horizontal ? "row" : "column",
        width: horizontal ? "100%" : "clamp(160px, 16vw, 280px)",
        flexShrink: 0, minHeight: 0, bgcolor: "background.paper",
        p: { xs: 0.75, lg: 1.25 }, borderRight: horizontal ? 0 : 1,
        borderBottom: horizontal ? 1 : 0, borderColor: "divider",
      }}
    >
      <Button
        color="inherit" onClick={() => navigate(destination)}
        startIcon={destination === "/home" ? <HomeOutlined /> : <ArrowBack />}
        sx={{
          minHeight: 54, px: 1.5, fontWeight: 700, fontSize: 17, justifyContent: "flex-start",
          flexShrink: 0, "& .MuiButton-startIcon > svg": { fontSize: 26 },
        }}
      >
        {tableId ? "Mesas" : delivery ? "Delivery" : "Inicio"}
      </Button>
      {!horizontal && (
        <Typography color="text.secondary" fontSize={12} letterSpacing={1.2} fontWeight={700}
          sx={{ borderTop: 1, borderColor: "divider", mt: 1, px: 1.5, pt: 2.5, pb: 1.5 }}>
          CATEGORÍAS
        </Typography>
      )}
      <Tabs
        orientation={horizontal ? "horizontal" : "vertical"}
        aria-label="Categorías" value={selectedTab} onChange={onTabChange}
        variant="scrollable" allowScrollButtonsMobile
        sx={{
          minHeight: horizontal ? 54 : 0, flex: 1, minWidth: 0,
          "& .MuiTabs-indicator": { display: "none" },
          "& .MuiTabs-list": { gap: 0.5 },
        }}
      >
        {categories.map((category) => (
          <Tab
            key={category.id ?? category.label} icon={categoryIcon(category)} iconPosition="start"
            label={category.label}
            sx={{
              minHeight: horizontal ? 54 : "clamp(54px, 6.4vh, 72px)",
              px: { xs: 1, lg: 1.5 }, py: 1, minWidth: 0, maxWidth: "none",
              fontWeight: 600, fontSize: { xs: 14, lg: 16, xl: 17 },
              textAlign: "left", textTransform: "none", justifyContent: "flex-start",
              borderRadius: 1.5, color: "text.primary", overflowWrap: "anywhere",
              "& .MuiTab-icon": { fontSize: { xs: 22, lg: 26 }, mr: { xs: 1, lg: 1.5 } },
              "&:hover": { bgcolor: "action.hover" },
              "&.Mui-selected": {
                color: "text.primary", fontWeight: 750,
                bgcolor: (theme) => alpha(theme.palette.primary.main, theme.palette.mode === "dark" ? 0.32 : 0.12),
                "& .MuiTab-icon": { color: (theme) => theme.palette.mode === "dark" ? "primary.light" : "primary.dark" },
              },
              "&.Mui-focusVisible": { outline: "2px solid", outlineOffset: -2, outlineColor: "primary.main" },
            }}
          />
        ))}
      </Tabs>
    </Box>
  );
};

export default CategoryTabs;
