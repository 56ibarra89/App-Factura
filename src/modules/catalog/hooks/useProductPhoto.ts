import { useEffect, useState } from "react";
import type { Product } from "../model/catalog.types";
import { photoKey, productPhotoCache } from "../api/productPhotoCache";

export function useProductPhoto({ id, photoVersion, imageUrl }: Product) {
  const [result, setResult] = useState<{ key: string; url?: string }>();
  const key = photoKey({ id, photoVersion });
  const saved = key ? productPhotoCache.get(key) : undefined;

  useEffect(() => {
    if (!key || !id || saved) return;
    let active = true;
    productPhotoCache.load(id, key)
      .then((url) => { if (active) setResult({ key, url }); })
      .catch(() => { if (active) setResult({ key }); });
    return () => { active = false; };
  }, [id, key, saved]);

  if (!key) return { imageUrl, loading: false };
  if (saved) return { imageUrl: saved, loading: false };
  if (result?.key !== key) return { imageUrl: undefined, loading: true };
  return { imageUrl: result.url, loading: false };
}
