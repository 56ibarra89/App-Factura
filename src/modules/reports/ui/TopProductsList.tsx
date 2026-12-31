import { useMemo, useState } from "react";
import { Box, Card, CardContent, Chip, LinearProgress, Stack, Typography } from "@mui/material";
import type { MoneyFormatter } from "../model/reportFigures";
import type { TopProduct } from "../model/salesReport.types";

interface TopProductsListProps {
  products: TopProduct[];
  money: MoneyFormatter;
}

const ALL_CATEGORIES = "all";
const VISIBLE_PRODUCTS = 5;

export function TopProductsList({ products, money }: TopProductsListProps) {
  const [selectedCategory, setSelectedCategory] = useState(ALL_CATEGORIES);
  const categories = useMemo(
    () =>
      [...new Set(products.flatMap(({ categoryName }) => (categoryName ? [categoryName] : [])))]
        .sort((a, b) => a.localeCompare(b, "es")),
    [products],
  );
  const activeCategory = categories.includes(selectedCategory) ? selectedCategory : ALL_CATEGORIES;
  const visible = products
    .filter(({ categoryName }) => activeCategory === ALL_CATEGORIES || categoryName === activeCategory)
    .slice(0, VISIBLE_PRODUCTS);
  const highestQuantity = visible[0]?.quantity ?? 0;

  return (
    <Card sx={{ borderRadius: 2, height: "100%" }}>
      <CardContent sx={{ p: 3 }}>
        <Typography variant="h6" fontWeight={700} sx={{ mb: 2 }}>Productos más vendidos</Typography>
        {visible.length === 0 ? (
          <Typography variant="body2" color="text.secondary">Aparecerán con la primera venta.</Typography>
        ) : (
          <>
            {categories.length > 1 && (
              <Box display="flex" gap={1} flexWrap="wrap" sx={{ mb: 2, "@media print": { display: "none" } }}>
                {[ALL_CATEGORIES, ...categories].map((category) => (
                  <Chip
                    key={category}
                    label={category === ALL_CATEGORIES ? "Todos" : category}
                    color={activeCategory === category ? "primary" : "default"}
                    variant={activeCategory === category ? "filled" : "outlined"}
                    aria-pressed={activeCategory === category}
                    onClick={() => setSelectedCategory(category)}
                  />
                ))}
              </Box>
            )}
            <Stack spacing={2}>
              {visible.map((product) => (
                <Box key={`${product.categoryId ?? "other"}-${product.name}`}>
                  <Box display="flex" justifyContent="space-between" gap={2}>
                    <Typography variant="body1" fontWeight={600}>{product.name}</Typography>
                    <Typography variant="body1" fontWeight={600} sx={{ whiteSpace: "nowrap" }}>
                      {product.quantity} {product.quantity === 1 ? "unidad" : "unidades"}
                    </Typography>
                  </Box>
                  <Typography variant="body2" color="text.secondary" sx={{ fontVariantNumeric: "tabular-nums" }}>
                    {money(product.totalRevenue)}
                  </Typography>
                  <LinearProgress
                    aria-label={product.name}
                    variant="determinate"
                    value={highestQuantity > 0 ? (product.quantity / highestQuantity) * 100 : 0}
                    sx={{ mt: 0.75, height: 6, borderRadius: 3, bgcolor: "action.hover" }}
                  />
                </Box>
              ))}
            </Stack>
            <Typography variant="caption" color="text.secondary" display="block" sx={{ mt: 2 }}>
              Montos después de descuentos. Las unidades de regalo no suman dinero.
            </Typography>
          </>
        )}
      </CardContent>
    </Card>
  );
}
