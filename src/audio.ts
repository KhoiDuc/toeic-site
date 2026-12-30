const DB_NAME = "toeic-audio-db";
const STORE_NAME = "handles";
const DIR_KEY = "root-dir";

interface DirectoryPickerWindow extends Window {
  showDirectoryPicker?: (options?: { mode?: "read" }) => Promise<FileSystemDirectoryHandle>;
}

export function supportsDirectoryPicker(): boolean {
  return typeof (window as DirectoryPickerWindow).showDirectoryPicker === "function";
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      req.result.createObjectStore(STORE_NAME);
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function saveDirHandle(handle: FileSystemDirectoryHandle): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readwrite");
    tx.objectStore(STORE_NAME).put(handle, DIR_KEY);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  db.close();
}

export async function loadDirHandle(): Promise<FileSystemDirectoryHandle | null> {
  try {
    const db = await openDb();
    const handle = await new Promise<FileSystemDirectoryHandle | null>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readonly");
      const req = tx.objectStore(STORE_NAME).get(DIR_KEY);
      req.onsuccess = () => resolve((req.result as FileSystemDirectoryHandle) ?? null);
      req.onerror = () => reject(req.error);
    });
    db.close();
    return handle;
  } catch {
    return null;
  }
}

export async function pickAudioDirectory(): Promise<FileSystemDirectoryHandle | null> {
  const picker = (window as DirectoryPickerWindow).showDirectoryPicker;
  if (!picker) return null;
  const handle = await picker({ mode: "read" });
  await saveDirHandle(handle);
  return handle;
}

export async function resolveAudioFile(
  dir: FileSystemDirectoryHandle,
  relPath: string
): Promise<File | null> {
  const perm = await (dir as unknown as {
    queryPermission?: (o: { mode: string }) => Promise<string>;
    requestPermission?: (o: { mode: string }) => Promise<string>;
  }).queryPermission?.({ mode: "read" });
  if (perm === "prompt") {
    const granted = await (dir as unknown as {
      requestPermission?: (o: { mode: string }) => Promise<string>;
    }).requestPermission?.({ mode: "read" });
    if (granted !== "granted") return null;
  } else if (perm === "denied") {
    return null;
  }

  const parts = relPath.split("/").filter(Boolean);
  const candidates: string[][] = [parts];
  // Allow user to pick either D:\Toeic or D:\Toeic\1. De thi
  if (parts[0] === "1. De thi" && parts.length > 1) {
    candidates.push(parts.slice(1));
  }

  for (const chain of candidates) {
    try {
      let cur: FileSystemDirectoryHandle = dir;
      for (let i = 0; i < chain.length - 1; i++) {
        cur = await cur.getDirectoryHandle(chain[i]);
      }
      const fh = await cur.getFileHandle(chain[chain.length - 1]);
      return await fh.getFile();
    } catch {
      // try next candidate
    }
  }
  return null;
}
