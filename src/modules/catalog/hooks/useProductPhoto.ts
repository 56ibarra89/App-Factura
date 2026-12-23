import { useEffect, useState } from "react";
import type { Product } from "../model/catalog.types";
import { photoDataUrl } from "../model/productPhoto";
import { productPhotoGateway } from "../api/productPhotoGateway";

export function useProductPhoto({ id, photoVersion, imageUrl }: Product) {
  const [result, setResult] = useState<{ key: string; url?: string }>();
  const key = id && photoVersion ? id + ":" + photoVersion : undefined;

  useEffect(() => {
    if (!key || !id) {
      setResult(undefined);
      return;
    }
    const controller = new AbortController();
    const { signal } = controller;
    productPhotoGateway.read(id, signal)
      .then(photoDataUrl)
      .then((url) => { if (!signal.aborted) setResult({ key, url }); })
      .catch(() => { if (!signal.aborted) setResult({ key }); });
    return () => controller.abort();
  }, [id, key]);

  if (!key) return { imageUrl, loading: false };
  if (result?.key !== key) return { imageUrl: undefined, loading: true };
  return { imageUrl: result.url, loading: false };
}
