// FR-004: the browser checks a photo before anything is sent (the server checks again).
import { ACCEPTED_EXTENSIONS, ACCEPTED_TYPES, MAX_UPLOAD_BYTES } from "./config";

/** "ok", or why the photo can't be used: not a JPEG/PNG ("type") or over 10 MB ("size"). Type is checked first. */
export type FileCheck = "ok" | "type" | "size";

export function validateFile(file: { name: string; type: string; size: number }): FileCheck {
  const name = file.name.toLowerCase();
  const extensionOk = ACCEPTED_EXTENSIONS.some((ext) => name.endsWith(ext) && name.length > ext.length);
  const typeOk = (ACCEPTED_TYPES as readonly string[]).includes(file.type);
  if (!extensionOk || !typeOk) return "type";
  return file.size > MAX_UPLOAD_BYTES ? "size" : "ok";
}

const MB = 1024 * 1024;

/** The size on the file row: "1.8 MB" from 1 MB, otherwise whole kilobytes ("512 KB", at least "1 KB"). */
export function formatSize(bytes: number): string {
  if (bytes >= MB) return `${(bytes / MB).toFixed(1)} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}
