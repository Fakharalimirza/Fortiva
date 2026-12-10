// Customer document storage (Phase 8.5): the file bytes, on disk. Metadata lives
// in the repository. Files are written under SERVER-GENERATED UUID names inside
// INTERNAL_UPLOAD_DIR, which must never be inside public/ — these are personal
// documents and are only ever served through the admin download route.

import { createHash, randomUUID } from 'crypto';
import { createReadStream } from 'fs';
import { mkdir, rm, stat, writeFile } from 'fs/promises';
import path from 'path';
import { Readable } from 'stream';

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export type StoredDocument = {
  document: {
    originalName: string;
    mimeType: string;
    sizeBytes: number;
  };
  stream: ReadableStream;
  size: number;
};

export function getDocumentStorage() {
  // Resolved per call so the folder is read from the environment each time.
  const configured = (process.env.INTERNAL_UPLOAD_DIR || '.data/uploads').trim();
  const root = path.resolve(process.cwd(), configured);

  const resolve = (storedName: string): string | null => {
    // Names come from our own rows, never from a request — the pattern check
    // keeps a tampered row from escaping the upload folder.
    if (!UUID_PATTERN.test(storedName)) return null;
    return path.join(root, storedName);
  };

  return {
    root,

    /** Writes the bytes; returns the opaque on-disk name and the content hash. */
    async put(bytes: Uint8Array): Promise<{ storedName: string; sha256: string }> {
      await mkdir(root, { recursive: true });
      const storedName = randomUUID();
      // 'wx' fails instead of ever overwriting an existing file.
      await writeFile(path.join(root, storedName), bytes, { flag: 'wx' });
      return { storedName, sha256: createHash('sha256').update(bytes).digest('hex') };
    },

    /** Removes a stored file; used when its row could not be written. */
    async remove(storedName: string): Promise<void> {
      const filePath = resolve(storedName);
      if (!filePath) return;
      await rm(filePath, { force: true });
    },

    /** Opens a stored file for streaming; null when the name is malformed or the file is gone. */
    async open(storedName: string): Promise<{ stream: ReadableStream; size: number } | null> {
      const filePath = resolve(storedName);
      if (!filePath) return null;
      let size: number;
      try {
        size = (await stat(filePath)).size;
      } catch {
        return null;
      }
      return {
        stream: Readable.toWeb(createReadStream(filePath)) as ReadableStream,
        size,
      };
    },
  };
}
