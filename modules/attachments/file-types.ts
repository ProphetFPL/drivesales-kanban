/** Allowed attachment types (spec §6.5). Keep in sync with the bucket's allowed_mime_types. */
export const ALLOWED_FILE_TYPES: Record<string, string> = {
  pdf: "application/pdf",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  gif: "image/gif",
  webp: "image/webp",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  csv: "text/csv",
  txt: "text/plain",
  zip: "application/zip",
};

export const ACCEPT_ATTRIBUTE = Object.keys(ALLOWED_FILE_TYPES)
  .map((ext) => `.${ext}`)
  .join(",");

export function extensionOf(fileName: string): string {
  const i = fileName.lastIndexOf(".");
  return i >= 0 ? fileName.slice(i + 1).toLowerCase() : "";
}

/** MIME type decided by extension (browsers report CSV/DOCX inconsistently). */
export function mimeFor(fileName: string): string | null {
  return ALLOWED_FILE_TYPES[extensionOf(fileName)] ?? null;
}

/** Storage-safe file name: keeps letters, digits, dot, dash, underscore. */
export function safeFileName(fileName: string): string {
  const ext = extensionOf(fileName);
  const base = fileName.slice(0, fileName.length - (ext ? ext.length + 1 : 0));
  const cleanBase =
    base
      .normalize("NFKD")
      .replace(/[̀-ͯ]/g, "")
      .replace(/[^A-Za-z0-9._-]+/g, "-")
      .replace(/-+/g, "-")
      .replace(/^[-.]+|[-.]+$/g, "")
      .slice(0, 100) || "file";
  return ext ? `${cleanBase}.${ext}` : cleanBase;
}

export function isImage(fileType: string): boolean {
  return fileType.startsWith("image/");
}
