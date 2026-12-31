import type { Product } from "../model/catalog.types";
import { photoDataUrl } from "../model/productPhoto";
import { productPhotoGateway } from "./productPhotoGateway";

const DISK_NAME = "product-photos-v1";
const SIMULTANEOUS_LOADS = 4;

interface PhotoDisk {
  read(key: string): Promise<Blob | undefined>;
  write(key: string, photo: Blob): Promise<void>;
  /** Borra del equipo las fotos que ya no pertenecen al menú. */
  keepOnly(keys: string[]): Promise<void>;
}

interface PhotoJob {
  id: string;
  key: string;
  promise: Promise<string>;
  resolve(url: string): void;
  reject(error: unknown): void;
}

/** La versión cambia con cada foto nueva, así que una copia guardada nunca queda vieja. */
export function photoKey({ id, photoVersion }: Pick<Product, "id" | "photoVersion">) {
  return id && photoVersion ? id + ":" + photoVersion : undefined;
}

const diskUrl = (key: string) => new URL("/product-photos/" + encodeURIComponent(key), location.origin).href;

// El almacén solo existe en conexiones seguras. Sin él, las fotos quedan en memoria.
const browserDisk: PhotoDisk = {
  async read(key) {
    const saved = await (await caches.open(DISK_NAME)).match(diskUrl(key));
    return saved?.blob();
  },
  async write(key, photo) {
    await (await caches.open(DISK_NAME)).put(diskUrl(key), new Response(photo));
  },
  async keepOnly(keys) {
    const disk = await caches.open(DISK_NAME);
    const current = new Set(keys.map(diskUrl));
    const old = (await disk.keys()).filter(({ url }) => !current.has(url));
    await Promise.all(old.map((request) => disk.delete(request)));
  },
};

export function createProductPhotoCache(
  download: (id: string, signal: AbortSignal) => Promise<Blob>,
  disk: PhotoDisk,
  toUrl: (photo: Blob) => Promise<string>,
) {
  const memory = new Map<string, string>();
  const jobs = new Map<string, PhotoJob>();
  let visible: PhotoJob[] = [];
  let background: PhotoJob[] = [];
  let running = 0;
  let downloads = new AbortController();

  async function obtain({ id, key }: PhotoJob, signal: AbortSignal) {
    const saved = await disk.read(key).catch(() => undefined);
    if (saved) return toUrl(saved);
    const photo = await download(id, signal);
    void disk.write(key, photo).catch(() => undefined);
    return toUrl(photo);
  }

  function startNext() {
    while (running < SIMULTANEOUS_LOADS) {
      const job = visible.shift() ?? background.shift();
      if (!job) return;
      running++;
      void obtain(job, downloads.signal)
        .then((url) => {
          memory.set(job.key, url);
          job.resolve(url);
        }, job.reject)
        .finally(() => {
          running--;
          if (jobs.get(job.key) === job) jobs.delete(job.key);
          startNext();
        });
    }
  }

  function createJob(id: string, key: string): PhotoJob {
    let resolve!: PhotoJob["resolve"];
    let reject!: PhotoJob["reject"];
    const promise = new Promise<string>((onLoad, onError) => {
      resolve = onLoad;
      reject = onError;
    });
    // Quien muestra la foto atiende su propio error; una precarga fallida se reintenta después.
    promise.catch(() => undefined);
    const job = { id, key, promise, resolve, reject };
    jobs.set(key, job);
    return job;
  }

  return {
    get: (key: string) => memory.get(key),

    /** Pide una foto que está en pantalla; pasa delante de las que se bajan de fondo. */
    load(id: string, key: string): Promise<string> {
      const ready = memory.get(key);
      if (ready) return Promise.resolve(ready);
      let job = jobs.get(key);
      if (!job) {
        job = createJob(id, key);
        visible.push(job);
      } else if (background.includes(job)) {
        background = background.filter((other) => other !== job);
        visible.push(job);
      }
      startNext();
      return job.promise;
    },

    /** Deja listas las fotos del menú y retira las que ya no se usan. */
    preload(products: Product[]) {
      const photos = new Map<string, string>();
      for (const product of products) {
        const key = photoKey(product);
        if (key && product.id) photos.set(key, product.id);
      }
      // Sin versiones puede ser una falla pasajera de la nube: no se borra lo guardado.
      if (!photos.size) return;
      for (const key of memory.keys()) if (!photos.has(key)) memory.delete(key);
      void disk.keepOnly([...photos.keys()]).catch(() => undefined);
      for (const [key, id] of photos) {
        if (!memory.has(key) && !jobs.has(key)) background.push(createJob(id, key));
      }
      startNext();
    },

    /** Detiene las descargas al salir del menú; lo que ya está guardado se conserva. */
    stop() {
      const waiting = [...visible, ...background];
      visible = [];
      background = [];
      jobs.clear();
      downloads.abort();
      downloads = new AbortController();
      for (const job of waiting) job.reject(new DOMException("Descarga detenida", "AbortError"));
    },
  };
}

export const productPhotoCache = createProductPhotoCache(
  productPhotoGateway.read,
  browserDisk,
  photoDataUrl,
);
