// Test photos for the predict e2e suites (010 T050), made at run time: no image files in the repo. A small PNG
// encoder (zlib from Node) draws a dark, sandy seafloor-like texture; the mock API returns invented shapes whatever
// the pixels are.
import { deflateSync } from "node:zlib";
import type { Page } from "@playwright/test";

const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});

function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (const b of buf) c = CRC_TABLE[(c ^ b) & 0xff]! ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}

/** A width × height RGB PNG of a dim seafloor texture (deterministic). */
export function seafloorPng(width: number, height: number): Buffer {
  const raw = Buffer.alloc((width * 3 + 1) * height);
  let seed = 7;
  const rand = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
  for (let y = 0; y < height; y++) {
    const row = y * (width * 3 + 1);
    raw[row] = 0;
    const depth = y / height;
    for (let x = 0; x < width; x++) {
      const ripple = Math.sin(x / 23 + Math.sin(y / 31) * 2) * 6 + Math.sin(y / 17) * 4;
      const grain = rand() * 18;
      const i = row + 1 + x * 3;
      raw[i] = Math.min(255, 38 + depth * 46 + ripple + grain);
      raw[i + 1] = Math.min(255, 46 + depth * 40 + ripple + grain);
      raw[i + 2] = Math.min(255, 48 + depth * 22 + ripple * 0.6 + grain * 0.8);
    }
  }
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header.set([8, 2, 0, 0, 0], 8);
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", header),
    chunk("IDAT", deflateSync(raw)),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

export type Photo = { name: string; mimeType: string; buffer: Buffer };

let cached: Buffer | null = null;
/** A 4:3 photo. `name` picks the mock's behaviour (busy.jpg, fail.jpg, slow.jpg, unsure.jpg). */
export function photo(name = "seafloor_0142.png"): Photo {
  cached ??= seafloorPng(320, 240);
  return { name, mimeType: name.endsWith(".png") ? "image/png" : "image/jpeg", buffer: cached };
}

/** A 16:9 photo, for the overlay mapping check (FR-006). */
export const widePhoto = (): Photo => ({ name: "wide.png", mimeType: "image/png", buffer: seafloorPng(320, 180) });

/** Just over the 10 MB limit (10 × 1024 × 1024 + 1 bytes). The browser refuses it before sending. */
export const tooLargePhoto = (): Photo => ({
  name: "huge.jpg",
  mimeType: "image/jpeg",
  buffer: Buffer.alloc(10 * 1024 * 1024 + 1),
});

/** A file that isn't a photo. */
export const notAPhoto = (): Photo => ({ name: "notes.txt", mimeType: "text/plain", buffer: Buffer.from("hello") });

/** The file input of the empty well, or of "Choose another photo" once a photo is in. */
export async function choose(page: Page, file: Photo) {
  await page.locator('input[type="file"]').first().setInputFiles(file);
}

/** Drops `file` on the image well, the way a browser does on a real drag (dragenter → dragover → drop). */
export async function dropOnWell(page: Page, file: Photo, { release = true } = {}) {
  const data = await page.evaluateHandle(
    ({ name, mimeType, bytes }) => {
      const dt = new DataTransfer();
      dt.items.add(new File([new Uint8Array(bytes)], name, { type: mimeType }));
      return dt;
    },
    { name: file.name, mimeType: file.mimeType, bytes: [...file.buffer] },
  );
  const well = page.getByTestId("image-well");
  await well.dispatchEvent("dragenter", { dataTransfer: data });
  await well.dispatchEvent("dragover", { dataTransfer: data });
  if (release) await well.dispatchEvent("drop", { dataTransfer: data });
}

/** Counts requests to /api/v1/predict from now on. */
export function countPredictRequests(page: Page) {
  const seen = { count: 0 };
  page.on("request", (req) => {
    if (new URL(req.url()).pathname === "/api/v1/predict") seen.count++;
  });
  return seen;
}
