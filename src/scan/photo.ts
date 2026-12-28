import { Directory, File, Paths } from 'expo-file-system';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';

/** A small copy without location or other hidden data. */
export type Photo = { uri: string; /** Base64. */ jpeg: string };

const LONGEST_SIDE = 1024;
const QUALITY = 0.8;
/** Where the libraries keep their temporary files. */
const CAMERA_FOLDER = 'ImagePicker';
const FOLDERS = [CAMERA_FOLDER, 'ImageManipulator'];
/** Faster than anyone can cancel. */
const TOO_FAST_MS = 200;
const OPTIONS: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], exif: false, quality: 1 };

/** Deletes one of the app's own copies. Never touches the person's gallery. */
export function deletePhoto(uri: string): void {
  if (!uri.startsWith(Paths.cache.uri)) return;
  try {
    new File(uri).delete();
  } catch {
    // Already gone.
  }
}

/** Deletes every photo the app still has. */
export async function deletePhotos(): Promise<void> {
  for (const name of FOLDERS) {
    try {
      const folder = new Directory(Paths.cache, name);
      if (folder.exists) folder.delete();
    } catch {
      // Tried again at the next scan and the next start.
    }
  }
}

/** Drawing the picture again leaves out all hidden data. */
async function makeSmall(uri: string): Promise<Photo> {
  try {
    // Made smaller while it is opened, because a huge photo can fill a phone's memory.
    const small = await ImageManipulator.manipulate(uri, {
      maxWidth: LONGEST_SIDE,
      maxHeight: LONGEST_SIDE,
    }).renderAsync();
    const saved = await small.saveAsync({
      format: SaveFormat.JPEG,
      compress: QUALITY,
      base64: true,
    });
    small.release();
    if (!saved.base64) throw new Error('The photo is empty');
    return { uri: saved.uri, jpeg: saved.base64 };
  } finally {
    deletePhoto(uri);
  }
}

/**
 * After Android rebuilt the page behind an open camera, the library still thinks it is open. It then
 * answers "cancelled" once without opening anything, so that answer is tried again.
 */
async function open(launch: typeof ImagePicker.launchCameraAsync) {
  const started = Date.now();
  const result = await launch(OPTIONS);
  return result.canceled && Date.now() - started < TOO_FAST_MS ? launch(OPTIONS) : result;
}

async function read(result: ImagePicker.ImagePickerResult): Promise<Photo | 'cancelled'> {
  const uri = result.assets?.[0]?.uri;
  return uri ? makeSmall(uri) : 'cancelled';
}

/** Uses the phone's own camera app. `blocked` means only the settings can allow it. */
export async function takePhoto(): Promise<Photo | 'cancelled' | 'notAllowed' | 'blocked'> {
  let permission = await ImagePicker.getCameraPermissionsAsync();
  if (!permission.granted) permission = await ImagePicker.requestCameraPermissionsAsync();
  if (!permission.granted) return permission.canAskAgain ? 'notAllowed' : 'blocked';
  return read(await open(ImagePicker.launchCameraAsync));
}

export async function choosePhoto(): Promise<Photo | 'cancelled'> {
  return read(await open(ImagePicker.launchImageLibraryAsync));
}

/** The newest photo the camera app wrote for us. */
function newestCameraFile(): string | null {
  const folder = new Directory(Paths.cache, CAMERA_FOLDER);
  if (!folder.exists) return null;
  const files = folder.list().filter((file): file is File => file instanceof File && file.size > 0);
  files.sort((a, b) => (b.lastModified ?? 0) - (a.lastModified ?? 0));
  return files[0]?.uri ?? null;
}

/**
 * The photo taken while Android closed the app to free memory. Android often loses the camera's
 * answer then, but the file is still there.
 */
export async function recoverPhoto(): Promise<Photo | null> {
  const result = await ImagePicker.getPendingResultAsync().catch(() => null);
  if (result && 'canceled' in result && result.canceled) return null;
  const waiting = result && 'assets' in result ? result.assets?.[0]?.uri : undefined;
  const uri = waiting ?? newestCameraFile();
  return uri ? makeSmall(uri) : null;
}
