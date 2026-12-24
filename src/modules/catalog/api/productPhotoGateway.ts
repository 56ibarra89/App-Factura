import { apiClient, authorizedFetch, getApiBaseUrl, isLocalServerUrl } from "../../../shared/api";

function photoPath(id: string) {
  return "/products/" + encodeURIComponent(id) + "/photo";
}

function localPhotoPath(id: string) {
  if (!isLocalServerUrl(getApiBaseUrl())) {
    throw new Error("Las fotos se administran desde el servidor local.");
  }
  return photoPath(id);
}

export const productPhotoGateway = {
  async read(id: string, signal: AbortSignal): Promise<Blob> {
    const response = await authorizedFetch(photoPath(id), { signal });
    const blob = await response.blob();
    if (blob.type !== "image/webp" || !blob.size) {
      throw new Error("El servidor no devolvió una foto válida.");
    }
    return blob;
  },

  upload(id: string, file: File) {
    const body = new FormData();
    body.append("file", file);
    return apiClient(localPhotoPath(id), {
      method: "PUT",
      body,
      trackUserActivity: true,
      validateResponse(value) {
        if (!value || typeof value !== "object" || !("version" in value)
          || typeof value.version !== "string" || !value.version) {
          throw new Error("No se pudo confirmar la versión de la foto.");
        }
        return value.version;
      },
    });
  },

  async remove(id: string) {
    await apiClient(localPhotoPath(id), { method: "DELETE", trackUserActivity: true });
  },
};
