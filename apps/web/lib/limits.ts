/**
 * Upload limits checked in the browser BEFORE reading or sending a file, so nobody waits for an upload the
 * server will refuse. The server keeps its own checks (modules/multimedia/media.ts, education/materials.ts).
 */
const MB = 1024 * 1024;
/** `photo` is the original picture: it is shrunk before sending, so it may be far bigger than `image`. */
export const UPLOAD_LIMITS = { photo: 40 * MB, image: 8 * MB, video: 80 * MB, material: 50 * MB };
export type UploadKind = keyof typeof UPLOAD_LIMITS;

export function checkUpload(kind: UploadKind, size: number): 'file_too_big' | 'empty_text' | null {
  if (size <= 0) return 'empty_text';
  return size > UPLOAD_LIMITS[kind] ? 'file_too_big' : null;
}
/** Which limit a picked file falls under. Pictures the browser can re-encode count as photos. */
export const kindOf = (mime: string): UploadKind => (mime.startsWith('video/') ? 'video' : /^image\/(jpeg|png|webp)$/.test(mime) ? 'photo' : 'image');
/** Longest side capped, proportions kept, never enlarged. */
export function fitInside(width: number, height: number, max = 1920) {
  const k = Math.min(1, max / Math.max(width, height, 1));
  return { width: Math.max(1, Math.round(width * k)), height: Math.max(1, Math.round(height * k)) };
}
