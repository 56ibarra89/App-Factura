import { useRef, useState } from "react";
import { ApiClientError } from "../../../shared/api";
import { productPhotoGateway } from "../api/productPhotoGateway";
import { photoDataUrl, validatePhoto } from "../model/productPhoto";
import { useCatalog } from "./useCatalog";

export function useProductPhotoEditor(id: string, onSaved: (message: string) => void) {
  const { setPhotoVersion } = useCatalog();
  const [selection, setSelection] = useState<{ file: File; preview: string }>();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const running = useRef(false);

  async function select(file: File) {
    if (running.current) return;
    setSelection(undefined);
    const validation = validatePhoto(file);
    if (validation) return setError(validation);
    setError("");
    running.current = true;
    setBusy(true);
    try {
      const preview = await photoDataUrl(file);
      const image = new Image();
      image.src = preview;
      await image.decode();
      if (image.naturalWidth * image.naturalHeight > 25_000_000) {
        setError("La foto supera los 25 megapíxeles. Elige una más pequeña.");
        return;
      }
      setSelection({ file, preview });
    } catch {
      setError("No se pudo abrir la imagen. Prueba con otra foto.");
    } finally {
      running.current = false;
      setBusy(false);
    }
  }

  async function save(action: "upload" | "remove") {
    if (running.current || (action === "upload" && !selection)) return;
    running.current = true;
    setBusy(true);
    setError("");
    try {
      if (action === "remove") {
        await productPhotoGateway.remove(id);
        setPhotoVersion(id, undefined);
        onSaved("Foto eliminada");
      } else if (selection) {
        const version = await productPhotoGateway.upload(id, selection.file);
        setPhotoVersion(id, version);
        onSaved("Foto guardada");
      }
    } catch (cause) {
      const status = cause instanceof ApiClientError ? cause.status : undefined;
      if (status === 403) setError("Solo un administrador conectado al servidor local puede cambiar fotos.");
      else if (status === 400) setError("Elige una imagen JPG, PNG o WebP válida y sin animación.");
      else if (status === 413) setError("La foto supera los 10 MB. Elige una más pequeña.");
      else if (status === 404) setError("El producto o la función de fotos no están disponibles en este servidor.");
      else setError("No se pudo confirmar el cambio. Revisa la conexión y vuelve a intentarlo.");
    } finally {
      running.current = false;
      setBusy(false);
    }
  }

  return { selection, error, busy, select, save };
}
