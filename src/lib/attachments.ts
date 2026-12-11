function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open("medvault-demo-attachments", 1);
    request.onupgradeneeded = () => request.result.createObjectStore("files");
    request.onsuccess = () => resolve(request.result);
    request.onerror = () =>
      reject(new Error("Your browser could not open local document storage."));
  });
}
export async function saveAttachment(id: string, file: File) {
  const db = await openDatabase();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction("files", "readwrite");
      tx.objectStore("files").put(file, id);
      tx.oncomplete = () => resolve();
      tx.onerror = () =>
        reject(new Error("The document could not be stored on this device."));
    });
  } finally {
    db.close();
  }
}
export async function getAttachment(id: string): Promise<File | undefined> {
  const db = await openDatabase();
  try {
    return await new Promise((resolve, reject) => {
      const request = db.transaction("files").objectStore("files").get(id);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () =>
        reject(new Error("This document could not be opened."));
    });
  } finally {
    db.close();
  }
}

export async function clearAttachments() {
  const db = await openDatabase();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction("files", "readwrite");
      tx.objectStore("files").clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () =>
        reject(new Error("The imported demo files could not be removed."));
    });
  } finally {
    db.close();
  }
}
