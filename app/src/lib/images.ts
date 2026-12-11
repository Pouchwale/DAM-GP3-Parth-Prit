/**
 * Scanned pages go to the server as JPEG quality 92 at full resolution (SPEC "Mobile APK").
 * Nothing is downscaled; a page smaller than 1500 px on its long side is brought up to 1500 px so
 * the reader on the server gets enough pixels per character.
 */
import { File } from 'expo-file-system';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import type { IncomingFile } from './queue';

const MIN_LONG_SIDE = 1500;
const JPEG_QUALITY = 0.92;

export async function preparePage(uri: string, name: string): Promise<IncomingFile> {
  const original = await ImageManipulator.manipulate(uri).renderAsync();
  let ref = original;
  const longSide = Math.max(original.width, original.height);
  if (longSide > 0 && longSide < MIN_LONG_SIDE) {
    const ctx = ImageManipulator.manipulate(original);
    ref = await (original.width >= original.height
      ? ctx.resize({ width: MIN_LONG_SIDE })
      : ctx.resize({ height: MIN_LONG_SIDE })
    ).renderAsync();
  }
  const saved = await ref.saveAsync({ compress: JPEG_QUALITY, format: SaveFormat.JPEG });
  const size = new File(saved.uri).size;
  return { uri: saved.uri, name, mime: 'image/jpeg', size };
}

/** "scan-20261211-1642-p1.jpg": the server records its own time; this is only a readable name. */
export function scanFileName(page: number, at = new Date()): string {
  const p = (n: number) => String(n).padStart(2, '0');
  const stamp = `${at.getFullYear()}${p(at.getMonth() + 1)}${p(at.getDate())}-${p(at.getHours())}${p(at.getMinutes())}${p(at.getSeconds())}`;
  return `scan-${stamp}-p${page}.jpg`;
}
