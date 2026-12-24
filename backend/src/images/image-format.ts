const PNG_SIGNATURE = Buffer.from('89504e470d0a1a0a', 'hex');
const JPEG_SIGNATURE = Buffer.from('ffd8ff', 'hex');
const GIF_TRAILER = 0x3b;

export const SIGNATURE_BYTES = 12;

export type ImageFormat = 'jpeg' | 'png' | 'webp' | 'gif';

export function formatOf(start: Buffer): ImageFormat | null {
  const text = (from: number, to: number) => start.toString('latin1', from, to);
  if (start.subarray(0, JPEG_SIGNATURE.length).equals(JPEG_SIGNATURE)) {
    return 'jpeg';
  }
  if (start.subarray(0, PNG_SIGNATURE.length).equals(PNG_SIGNATURE)) {
    return 'png';
  }
  if (text(0, 4) === 'RIFF' && text(8, 12) === 'WEBP') {
    return 'webp';
  }
  return text(0, 6) === 'GIF87a' || text(0, 6) === 'GIF89a' ? 'gif' : null;
}

export function isComplete(format: ImageFormat, lastByte: number): boolean {
  return format !== 'gif' || lastByte === GIF_TRAILER;
}
