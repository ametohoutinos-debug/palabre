/** Conversion fichier → data URL, avec compression pour connexion faible. */

export function readAsDataURL(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const fr = new FileReader();
    fr.onload = () => resolve(String(fr.result));
    fr.onerror = () => reject(new Error("Lecture impossible"));
    fr.readAsDataURL(file);
  });
}

/** Photo : redimensionnée à 1280 px max puis recompressée sous 1,4 Mo. */
export async function imageToDataUrl(file: File): Promise<string> {
  let bitmap: ImageBitmap | null = null;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    return readAsDataURL(file);
  }
  const maxW = 1280;
  const scale = Math.min(1, maxW / bitmap.width);
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const ctx = canvas.getContext("2d");
  if (!ctx) return readAsDataURL(file);
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close?.();

  let q = 0.74;
  let out = canvas.toDataURL("image/jpeg", q);
  while (out.length > 1_350_000 && q > 0.38) {
    q -= 0.14;
    out = canvas.toDataURL("image/jpeg", q);
  }
  return out;
}

export const MAX_ATTACHMENT = 1_000_000;

export async function documentToDataUrl(file: File): Promise<string> {
  if (file.size > MAX_ATTACHMENT) {
    throw new Error(`« ${file.name} » dépasse 1 Mo. Choisissez un fichier ou une vidéo plus courte.`);
  }
  return readAsDataURL(file);
}

export function blobToDataURL(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const fr = new FileReader();
    fr.onload = () => resolve(String(fr.result));
    fr.onerror = () => reject(new Error("Audio illisible"));
    fr.readAsDataURL(blob);
  });
}
