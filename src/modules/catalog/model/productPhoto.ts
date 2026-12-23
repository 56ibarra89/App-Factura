export const photoTypes = ["image/jpeg", "image/png", "image/webp"];

export function validatePhoto(file: File): string | undefined {
  if (!file.size || !photoTypes.includes(file.type)) return "Selecciona una foto JPG, PNG o WebP válida.";
  if (file.size > 10 * 1024 * 1024) return "La foto supera los 10 MB. Elige una más pequeña.";
}

// Electron admite imágenes data: en su política de contenido. Solo viven en la vista.
export function photoDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}
