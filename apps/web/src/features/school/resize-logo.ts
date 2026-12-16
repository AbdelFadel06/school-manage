import { LOGO_MAX_BYTES, LOGO_MAX_SIDE } from '@ecole/shared';

/** Taille approximative (octets) d'une image encodée en data URL base64. */
const dataUrlBytes = (dataUrl: string) =>
  Math.floor(((dataUrl.length - dataUrl.indexOf(',') - 1) * 3) / 4);

/**
 * Réduit le logo dans le navigateur avant l'envoi (données mobiles chères) :
 * 320 px de côté au plus, PNG (transparence gardée), sinon JPEG sur fond blanc s'il reste trop lourd.
 * PNG et JPEG plutôt que WebP : ils s'impriment tels quels sur les bulletins et reçus PDF.
 */
export async function resizeLogo(file: File): Promise<string> {
  if (!file.type.startsWith('image/')) throw new Error('not-image');
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, LOGO_MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('canvas');
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();

  const png = canvas.toDataURL('image/png');
  if (dataUrlBytes(png) <= LOGO_MAX_BYTES) return png;

  ctx.globalCompositeOperation = 'destination-over';
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  for (const quality of [0.85, 0.7, 0.5]) {
    const jpeg = canvas.toDataURL('image/jpeg', quality);
    if (dataUrlBytes(jpeg) <= LOGO_MAX_BYTES) return jpeg;
  }
  throw new Error('too-large');
}
