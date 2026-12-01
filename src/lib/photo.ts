import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';

import type { CoverPhoto } from './store';

const MAX_WIDTH = 1280;

/** Lets the host pick a photo, crops it wide (16:9 where the device allows) and shrinks it to a small JPEG. */
export async function pickCoverPhoto(): Promise<CoverPhoto | null> {
  const picked = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    allowsEditing: true,
    aspect: [16, 9],
    quality: 1,
  });
  const asset = picked.canceled ? undefined : picked.assets[0];
  if (!asset) return null;

  const context = ImageManipulator.manipulate(asset.uri);
  if (!asset.width || asset.width > MAX_WIDTH) context.resize({ width: MAX_WIDTH });
  const image = await context.renderAsync();
  const saved = await image.saveAsync({ format: SaveFormat.JPEG, compress: 0.8, base64: true });
  if (!saved.base64) throw new Error('Could not read that photo. Try another one.');
  return { uri: saved.uri, base64: saved.base64 };
}

export function base64ToBytes(base64: string) {
  const clean = base64.replace(/^data:[^,]+,/, '');
  const binary = atob(clean);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

/** Unique enough for file names. */
export function randomId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
}
