import { Directory, File, Paths } from 'expo-file-system';
import * as ImageManipulator from 'expo-image-manipulator';
import type { ImagePickerAsset } from 'expo-image-picker';

const MAX_EDGE = 1600;
const MAX_FILE_BYTES = 4 * 1024 * 1024;
const SCAN_DIRECTORY = new Directory(Paths.document, 'scan-images');
const OWNED_FILENAME = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\.jpg$/i;

function ensureScanDirectory() {
  SCAN_DIRECTORY.create({ idempotent: true, intermediates: true });
}

export async function normalizeAndStorePhoto(asset: ImagePickerAsset, scanId: string) {
  ensureScanDirectory();
  const context = ImageManipulator.ImageManipulator.manipulate(asset.uri);
  if (asset.width > MAX_EDGE || asset.height > MAX_EDGE) {
    if (asset.width >= asset.height) {
      context.resize({ width: MAX_EDGE, height: null });
    } else {
      context.resize({ width: null, height: MAX_EDGE });
    }
  }
  const rendered = await context.renderAsync();
  const result = await rendered.saveAsync({
    compress: 0.82,
    format: ImageManipulator.SaveFormat.JPEG,
  });
  const temporary = new File(result.uri);
  const destination = new File(SCAN_DIRECTORY, `${scanId}.jpg`);
  if (destination.exists) destination.delete();
  temporary.copy(destination);
  try {
    temporary.delete();
  } catch {
    // The image-manipulator cache is best-effort cleanup.
  }
  const destinationSize = destination.size;
  if (destinationSize === null || destinationSize === 0 || destinationSize > MAX_FILE_BYTES) {
    destination.delete();
    throw new Error(
      destinationSize !== null && destinationSize > MAX_FILE_BYTES
        ? '사진 용량이 4MB를 넘습니다. 냉장고에 더 가까이 촬영해 주세요.'
        : '저장된 사진을 읽을 수 없습니다. 다시 촬영해 주세요.',
    );
  }
  return destination.uri;
}

export function deleteOwnedPhoto(uri: string) {
  ensureScanDirectory();
  const directoryUri = SCAN_DIRECTORY.uri.endsWith('/')
    ? SCAN_DIRECTORY.uri
    : `${SCAN_DIRECTORY.uri}/`;
  if (!uri.startsWith(directoryUri)) return;
  const filename = uri.slice(directoryUri.length);
  if (!OWNED_FILENAME.test(filename)) return;
  const file = new File(uri);
  if (file.exists) file.delete();
}

export function cleanupOrphanedPhotos(retainedUris: string[]) {
  ensureScanDirectory();
  const retained = new Set(retainedUris);
  for (const entry of SCAN_DIRECTORY.list()) {
    if (entry instanceof File && !retained.has(entry.uri)) {
      entry.delete();
    }
  }
}
