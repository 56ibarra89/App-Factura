import { useMemo } from "react";
import { Box } from "@mui/material";
import qrcode from "qrcode-generator";

const QUIET_ZONE = 4;

/** Siempre negro sobre blanco: con el tema oscuro muchas cámaras no lo leerían. */
export function QrCode({ value, label, size = 200 }: { value: string; label: string; size?: number }) {
  const { path, side } = useMemo(() => {
    const code = qrcode(0, "M");
    code.addData(value);
    code.make();
    const count = code.getModuleCount();
    let d = "";
    for (let row = 0; row < count; row += 1) {
      for (let column = 0; column < count; column += 1) {
        if (code.isDark(row, column)) d += `M${column + QUIET_ZONE} ${row + QUIET_ZONE}h1v1h-1z`;
      }
    }
    return { path: d, side: count + QUIET_ZONE * 2 };
  }, [value]);

  return (
    <Box
      component="svg" role="img" aria-label={label} viewBox={`0 0 ${side} ${side}`} shapeRendering="crispEdges"
      sx={{ width: size, height: size, maxWidth: "100%", bgcolor: "common.white", color: "common.black", borderRadius: 1 }}
    >
      <path d={path} fill="currentColor" />
    </Box>
  );
}
