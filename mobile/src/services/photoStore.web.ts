import type { ImagePickerAsset } from 'expo-image-picker';

export async function normalizeAndStorePhoto(asset: ImagePickerAsset) {
  return asset.uri;
}

export function deleteOwnedPhoto() {
  // The presentation web build does not own files on the device.
}

export function cleanupOrphanedPhotos() {
  // The presentation web build keeps no app-owned photo directory.
}
