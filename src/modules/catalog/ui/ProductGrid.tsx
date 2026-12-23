import { Box, Typography } from "@mui/material";
import ProductCard from "./ProductCard";
import type { Product } from "../model/catalog.types";

interface ProductGridProps {
  title: string;
  products: Product[];
  quantities: ReadonlyMap<Product, number>;
  onProductClick: (product: Product) => void;
}

export default function ProductGrid({ title, products, quantities, onProductClick }: ProductGridProps) {
  const hasPhotos = products.some((product) => product.photoVersion || product.imageUrl);
  return (
    <Box component="section" aria-label="Productos"
      sx={{ display: "flex", flexDirection: "column", minWidth: 0, minHeight: 0, flex: 1,
        "@media (max-width: 669px)": { minHeight: 280 },
      }}>
      <Typography component="h1" fontWeight={800}
        sx={{ px: { xs: 1.5, lg: 2.5 }, py: { xs: 1.5, lg: 2.5 }, fontSize: { xs: 22, lg: 28, xl: 32 }, lineHeight: 1.3 }}>
        {title}
      </Typography>
      <Box key={title} sx={{ overflowY: "auto", px: { xs: 1.5, lg: 2.5 }, pb: 2 }}>
        <Box sx={{
          display: "grid", gap: { xs: 1.25, lg: 2 },
          gridTemplateColumns: "repeat(auto-fill, minmax(min(100%, clamp(182px, 14vw, 195px)), 1fr))",
          gridAutoRows: hasPhotos ? "minmax(246px, 1fr)" : "minmax(164px, 1fr)",
        }}>
          {products.map((product) => (
            <ProductCard
              key={product.id ?? product.name}
              product={product}
              quantity={quantities.get(product) ?? 0}
              onClick={() => onProductClick(product)}
            />
          ))}
        </Box>
      </Box>
    </Box>
  );
}
