import { supabase } from './client';

export const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif', 'image/heic', 'image/heif'];
/** For the file input's accept attribute. Extensions too, because some systems report HEIC files with no type. */
export const IMAGE_ACCEPT = [...IMAGE_TYPES, '.heic', '.heif'].join(',');
export const MAX_UPLOAD_MB = 10;
const BUCKET = 'portfolio';
const isHeic = (file: File) => /^image\/hei[cf]$/.test(file.type) || /\.hei[cf]$/i.test(file.name);
export const isImageFile = (file: File) => IMAGE_TYPES.includes(file.type) || isHeic(file);

function encode(canvas: HTMLCanvasElement, type: string, quality: number) {
  return new Promise<Blob | null>(resolve => canvas.toBlob(resolve, type, quality));
}

/** Scales an image to fit `max` px on its long edge and re-encodes it as WebP. Where the browser can't encode WebP
 * (Safari), it falls back to JPEG, or PNG for formats that may be transparent. GIFs pass through untouched so they
 * keep their animation. HEIC is decoded wherever the browser can read it (Safari) and never stored as HEIC. */
async function shrink(file: File, max: number, quality: number): Promise<Blob> {
  if (file.type === 'image/gif') return file;
  const bitmap = await createImageBitmap(file).catch(() => {
    throw new Error(isHeic(file) ? `${file.name} is a HEIC photo, which this browser can't read. Export it as JPEG, or upload it from Safari.` : `${file.name} could not be read as an image.`);
  });
  const scale = Math.min(1, max / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale); canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  let blob = await encode(canvas, 'image/webp', quality);
  // Browsers that can't encode a type silently return PNG instead, which is huge for photos.
  if (blob?.type !== 'image/webp') blob = await encode(canvas, ['image/png', 'image/webp', 'image/avif'].includes(file.type) ? 'image/png' : 'image/jpeg', quality);
  if (!blob) throw new Error(`${file.name} could not be processed.`);
  return blob;
}

/** Uploads one image and returns the URL to store in the content. With Supabase it goes to the public `portfolio`
 * bucket (admins only may write, see supabase/schema.sql); in the local demo it becomes a data URL. */
export async function uploadImage(file: File): Promise<string> {
  if (!isImageFile(file)) throw new Error(`${file.name} isn't a JPEG, PNG, WebP, GIF, AVIF or HEIC image.`);
  if (file.size > MAX_UPLOAD_MB * 1024 * 1024) throw new Error(`${file.name} is over ${MAX_UPLOAD_MB} MB.`);
  if (!supabase) {
    // shortcut: the local demo keeps images inline in this browser's storage (about 5 MB in all), so they are shrunk hard; connect Supabase for real use
    const blob = await shrink(file, 1600, .82);
    return new Promise((resolve, reject) => { const reader = new FileReader(); reader.onload = () => resolve(reader.result as string); reader.onerror = () => reject(reader.error); reader.readAsDataURL(blob); });
  }
  const blob = await shrink(file, 2400, .9);
  const path = `projects/${crypto.randomUUID()}.${blob.type.split('/')[1] || 'img'}`;
  const { error } = await supabase.storage.from(BUCKET).upload(path, blob, { contentType: blob.type, cacheControl: '31536000' });
  if (error) throw new Error(`${file.name} could not be uploaded: ${error.message}`);
  return supabase.storage.from(BUCKET).getPublicUrl(path).data.publicUrl;
}

/** Deletes images from the bucket. URLs that aren't in this project's bucket (data URLs, other hosts) are ignored.
 * Returns how many could not be deleted. */
export async function deleteImages(urls: string[]): Promise<number> {
  if (!supabase || !urls.length) return 0;
  const prefix = supabase.storage.from(BUCKET).getPublicUrl('').data.publicUrl.replace(/\/?$/, '/');
  const paths = [...new Set(urls.filter(u => u.startsWith(prefix)).map(u => decodeURIComponent(u.slice(prefix.length))))];
  if (!paths.length) return 0;
  const { data, error } = await supabase.storage.from(BUCKET).remove(paths);
  return error ? paths.length : paths.length - (data?.length ?? 0);
}

/** Every image URL a content object uses. */
export function imagesIn(projects: { image: string; gallery: { src: string }[] }[]) {
  return projects.flatMap(p => [p.image, ...p.gallery.map(g => g.src)]).filter(Boolean);
}
