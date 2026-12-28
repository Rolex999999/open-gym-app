type Permission = { granted: boolean; canAskAgain: boolean };
type Result = { canceled: boolean; assets: { uri: string }[] | null };

const CACHE = 'file:///cache/';
const start = () => ({
  permission: { granted: true, canAskAgain: true } as Permission,
  /** What Android's question ends with. */
  answer: { granted: true, canAskAgain: true } as Permission,
  asked: 0,
  cancels: false,
  /** Makes the camera and the gallery fail. */
  broken: false,
  /** Runs while the camera or gallery is open. */
  whileOpen: null as null | (() => void | Promise<void>),
  /** Making the small copy waits for this. */
  hold: null as null | Promise<unknown>,
  /** Waiting because Android closed the app while the camera was open. */
  pending: null as null | Result,
  /** The picker still thinks it is open, as after Android rebuilt the page. */
  stuck: false,
  options: [] as unknown[],
  loads: [] as unknown[],
  saves: [] as unknown[],
  files: new Set<string>(),
  /** Files the camera app never wrote to. */
  empty: new Set<string>(),
  made: 0,
  /** What is written in a text file. */
  texts: new Map<string, string>(),
  /** Pretends a file is this large. */
  size: null as null | number,
  /** Android's questions about folders and files. */
  folder: 'chosen' as 'chosen' | 'closed' | 'broken',
  /** The file the person picks. Null when they close the question. */
  picks: null as null | string,
  /** The storage loses the end of what is written. */
  losesText: false,
  phoneFull: false,
  shared: [] as { uri: string; text: string | undefined; options: unknown }[],
  sharingFails: false,
});

/** Stands in for the camera, the gallery, resizing, sharing and files. */
export const testPhotos = {
  ...start(),
  reset() {
    Object.assign(testPhotos, start());
  },
  /** A photo as the camera app leaves it. */
  add(): Result {
    const uri = `${CACHE}ImagePicker/${++testPhotos.made}.jpg`;
    testPhotos.files.add(uri);
    return { canceled: false, assets: [{ uri }] };
  },
};

// expo-image-picker
export const getCameraPermissionsAsync = async () => testPhotos.permission;
export async function requestCameraPermissionsAsync() {
  testPhotos.asked++;
  testPhotos.permission = testPhotos.answer;
  return testPhotos.permission;
}
async function launch(options: unknown): Promise<Result> {
  testPhotos.options.push(options);
  if (testPhotos.stuck) {
    testPhotos.stuck = false;
    return { canceled: true, assets: null };
  }
  if (testPhotos.broken) throw new Error('no app');
  await testPhotos.whileOpen?.();
  return testPhotos.cancels ? { canceled: true, assets: null } : testPhotos.add();
}
export const launchCameraAsync = launch;
export const launchImageLibraryAsync = launch;
export async function getPendingResultAsync() {
  const { pending } = testPhotos;
  testPhotos.pending = null;
  return pending;
}

// expo-image-manipulator
export const SaveFormat = { JPEG: 'jpeg' };
export const ImageManipulator = {
  manipulate(uri: string, options: unknown) {
    testPhotos.loads.push([uri, options]);
    return {
      async renderAsync() {
        await testPhotos.hold;
        return {
          async saveAsync(options: unknown) {
            testPhotos.saves.push(options);
            const uri = `${CACHE}ImageManipulator/${++testPhotos.made}.jpg`;
            testPhotos.files.add(uri);
            return { uri, base64: `PHOTO${testPhotos.made}` };
          },
          release() {},
        };
      },
      release() {},
    };
  },
};

// expo-file-system
export const Paths = { cache: { uri: CACHE } };
export const CHOSEN_FOLDER = 'content://chosen/';
const drop = (start: string) =>
  [...testPhotos.files].filter((uri) => uri.startsWith(start)).forEach((uri) => testPhotos.files.delete(uri));
export class File {
  readonly uri: string;
  constructor(from: string | Directory, name = '') {
    this.uri = typeof from === 'string' ? from : from.uri + name;
  }
  static async pickFileAsync() {
    const { picks } = testPhotos;
    return picks === null
      ? { canceled: true, result: null }
      : { canceled: false, result: new File(picks) };
  }
  /** Finishes later, like the real one. Until then the file is empty. */
  async write(text: string) {
    testPhotos.files.add(this.uri);
    testPhotos.texts.set(this.uri, '');
    for (let turn = 0; turn < 20; turn++) await Promise.resolve();
    if (testPhotos.phoneFull) throw new Error('no space left');
    testPhotos.texts.set(this.uri, testPhotos.losesText ? text.slice(0, -5) : text);
  }
  async text() {
    const text = testPhotos.texts.get(this.uri);
    if (text === undefined) throw new Error('cannot be read');
    return text;
  }
  get exists() {
    return testPhotos.files.has(this.uri);
  }
  get size() {
    if (testPhotos.size !== null) return testPhotos.size;
    return testPhotos.empty.has(this.uri) ? 0 : 1000;
  }
  /** Later files have higher numbers. */
  get lastModified() {
    return parseInt(this.uri.split('/').at(-1) ?? '', 10);
  }
  delete() {
    if (!this.exists) throw new Error('no such file');
    drop(this.uri);
  }
}
export class Directory {
  readonly uri: string;
  constructor(parent: { uri: string }, name?: string) {
    this.uri = name === undefined ? parent.uri : `${parent.uri}${name}/`;
  }
  static async pickDirectoryAsync() {
    if (testPhotos.folder === 'broken') throw new Error('no app');
    if (testPhotos.folder === 'closed') {
      // The finished app has shortened class names, so the usual code is not there.
      throw Object.assign(
        new Error(
          "Call to function 'FileSystem.pickDirectoryAsync' has been rejected.\n→ Caused by: The file picker was cancelled by the user",
        ),
        { code: 'ERR_X' },
      );
    }
    return new Directory({ uri: CHOSEN_FOLDER });
  }
  create() {}
  createFile(name: string) {
    const file = new File(this, name);
    testPhotos.files.add(file.uri);
    return file;
  }
  get exists() {
    return [...testPhotos.files].some((uri) => uri.startsWith(this.uri));
  }
  list() {
    if (!this.exists) throw new Error('no such folder');
    return [...testPhotos.files].filter((uri) => uri.startsWith(this.uri)).map((uri) => new File(uri));
  }
  delete() {
    if (!this.exists) throw new Error('no such folder');
    drop(this.uri);
  }
}

// expo-sharing
export async function shareAsync(uri: string, options: unknown) {
  if (testPhotos.sharingFails) throw new Error('no app');
  testPhotos.shared.push({ uri, text: testPhotos.texts.get(uri), options });
}
