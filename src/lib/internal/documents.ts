// Customer documents — allow-list, limits and content checks (Phase 8.5).
// Pure module (no I/O, no server-only imports), so the rules can be unit-tested
// directly and mirrored by the admin UI. The service layer is the enforcer.

/** Maximum size of a single file. */
export const MAX_DOCUMENT_BYTES = 10 * 1024 * 1024;
/** Maximum number of files accepted in one upload. */
export const MAX_DOCUMENTS_PER_UPLOAD = 10;
/** Maximum combined size of one upload. */
export const MAX_UPLOAD_TOTAL_BYTES = 25 * 1024 * 1024;
/** Longest stored original file name — the extension is always kept. */
export const DOCUMENT_NAME_MAX_LENGTH = 200;

type DocumentType = {
  /** Stored and served back — derived from the extension, never from the browser. */
  mimeType: string;
  /** Recognises the real content; bytes that don't match the extension are rejected. */
  matches: (bytes: Uint8Array) => boolean;
};

const ascii = (text: string): number[] => Array.from(text, (char) => char.charCodeAt(0));

const startsWith = (bytes: Uint8Array, signature: number[]): boolean =>
  signature.every((byte, index) => bytes[index] === byte);

/** True when `signature` appears anywhere in bytes[from, to). */
const contains = (bytes: Uint8Array, signature: number[], from: number, to: number): boolean => {
  const last = Math.min(to, bytes.length) - signature.length;
  outer: for (let start = from; start <= last; start += 1) {
    for (let offset = 0; offset < signature.length; offset += 1) {
      if (bytes[start + offset] !== signature[offset]) continue outer;
    }
    return true;
  }
  return false;
};

// ISO base media files: size (4 bytes), "ftyp", then the brand.
const ISO_BRANDS = ['heic', 'heix', 'hevc', 'hevx', 'heim', 'heis', 'mif1', 'msf1'];

const isHeic = (bytes: Uint8Array): boolean => {
  if (!contains(bytes, ascii('ftyp'), 4, 8)) return false;
  return ISO_BRANDS.some((brand) => startsWith(bytes.subarray(8), ascii(brand)));
};

// Extension → type. Everything else is rejected.
export const DOCUMENT_TYPES: Readonly<Record<string, DocumentType>> = {
  pdf: {
    mimeType: 'application/pdf',
    // The header may be preceded by up to 1024 bytes of junk (ISO 32000-1 §7.5.2).
    matches: (bytes) => contains(bytes, ascii('%PDF-'), 0, 1024),
  },
  doc: {
    mimeType: 'application/msword',
    // Legacy Word/Excel are OLE compound files.
    matches: (bytes) => startsWith(bytes, [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]),
  },
  xls: {
    mimeType: 'application/vnd.ms-excel',
    matches: (bytes) => startsWith(bytes, [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]),
  },
  docx: {
    mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    // Office Open XML files are ZIP archives.
    matches: (bytes) => startsWith(bytes, ascii('PK\x03\x04')),
  },
  xlsx: {
    mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    matches: (bytes) => startsWith(bytes, ascii('PK\x03\x04')),
  },
  jpg: {
    mimeType: 'image/jpeg',
    matches: (bytes) => startsWith(bytes, [0xff, 0xd8, 0xff]),
  },
  jpeg: {
    mimeType: 'image/jpeg',
    matches: (bytes) => startsWith(bytes, [0xff, 0xd8, 0xff]),
  },
  png: {
    mimeType: 'image/png',
    matches: (bytes) => startsWith(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  },
  webp: {
    mimeType: 'image/webp',
    matches: (bytes) => startsWith(bytes, ascii('RIFF')) && contains(bytes, ascii('WEBP'), 8, 12),
  },
  heic: {
    mimeType: 'image/heic',
    matches: isHeic,
  },
};

/** Comma-separated list for `<input type="file" accept>`. */
export const DOCUMENT_ACCEPT = Object.keys(DOCUMENT_TYPES)
  .map((extension) => `.${extension}`)
  .join(',');

/** Lower-case extension of a file name, or '' when there is none. */
export function extensionOf(fileName: string): string {
  const dot = fileName.lastIndexOf('.');
  return dot === -1 ? '' : fileName.slice(dot + 1).toLowerCase();
}

/**
 * Keeps only the file name part (both separators) with control characters
 * removed, capped at `DOCUMENT_NAME_MAX_LENGTH`. The extension is always
 * preserved so the type check keeps working. Returns '' for an unusable name.
 */
export function sanitizeDocumentName(raw: string): string {
  const base = raw.split(/[\\/]/).pop() ?? '';
  const cleaned = base.replace(/[\u0000-\u001f\u007f]/g, '').trim();
  if (!cleaned) return '';
  if (cleaned.length <= DOCUMENT_NAME_MAX_LENGTH) return cleaned;

  const dot = cleaned.lastIndexOf('.');
  const extension = dot > 0 ? cleaned.slice(dot) : '';
  const stemLength = Math.max(1, DOCUMENT_NAME_MAX_LENGTH - extension.length);
  return `${cleaned.slice(0, stemLength)}${extension}`;
}

export type DocumentRejection =
  | 'badName'
  | 'empty'
  | 'tooLarge'
  | 'typeNotAllowed'
  | 'contentMismatch';

export type InspectedDocument =
  | { ok: true; name: string; mimeType: string; size: number }
  | { ok: false; name: string; reason: DocumentRejection };

/** Applies every per-file rule; the byte length is the source of truth for size. */
export function inspectDocument(file: {
  name: string;
  bytes: Uint8Array;
}): InspectedDocument {
  const name = sanitizeDocumentName(file.name);
  if (!name) return { ok: false, name: '', reason: 'badName' };

  const size = file.bytes.length;
  if (size === 0) return { ok: false, name, reason: 'empty' };
  if (size > MAX_DOCUMENT_BYTES) return { ok: false, name, reason: 'tooLarge' };

  const type = DOCUMENT_TYPES[extensionOf(name)];
  if (!type) return { ok: false, name, reason: 'typeNotAllowed' };
  if (!type.matches(file.bytes)) return { ok: false, name, reason: 'contentMismatch' };

  return { ok: true, name, mimeType: type.mimeType, size };
}

/** Human-readable size with the same unit the limits are quoted in ("10 MB"). */
export function formatBytes(bytes: number): string {
  const units = ['B', 'KB', 'MB', 'GB'];
  let value = Number.isFinite(bytes) && bytes > 0 ? bytes : 0;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit += 1;
  }
  return `${unit === 0 ? value : Number(value.toFixed(1))} ${units[unit]}`;
}

/** The limits as labels for messages and the upload form. */
export function documentLimits() {
  return {
    maxFiles: MAX_DOCUMENTS_PER_UPLOAD,
    maxSize: formatBytes(MAX_DOCUMENT_BYTES),
    maxTotal: formatBytes(MAX_UPLOAD_TOTAL_BYTES),
  };
}
