// 010 T045: the client-side check before a photo is sent (FR-004, US1.3–1.4) and the size on the file row.
import { describe, expect, test } from "vitest";
import { MAX_UPLOAD_BYTES } from "@/lib/predict/config";
import { formatSize, validateFile } from "@/lib/predict/file";

const file = (name: string, type: string, size = 1000) => ({ name, type, size });

describe("validateFile", () => {
  test("accepts JPEG and PNG by extension and type, in any letter case", () => {
    expect(validateFile(file("a.jpg", "image/jpeg"))).toBe("ok");
    expect(validateFile(file("a.JPEG", "image/jpeg"))).toBe("ok");
    expect(validateFile(file("seafloor.Png", "image/png"))).toBe("ok");
  });

  test("needs both the extension and the type", () => {
    expect(validateFile(file("a.png", "image/gif"))).toBe("type");
    expect(validateFile(file("a.gif", "image/png"))).toBe("type");
    expect(validateFile(file("a.txt", "text/plain"))).toBe("type");
    expect(validateFile(file("jpg", "image/jpeg"))).toBe("type");
    expect(validateFile(file("a.png", ""))).toBe("type");
  });

  test("allows exactly 10 MB (10 × 1024 × 1024 bytes) and refuses one byte more", () => {
    expect(MAX_UPLOAD_BYTES).toBe(10 * 1024 * 1024);
    expect(validateFile(file("a.jpg", "image/jpeg", MAX_UPLOAD_BYTES))).toBe("ok");
    expect(validateFile(file("a.jpg", "image/jpeg", MAX_UPLOAD_BYTES + 1))).toBe("size");
  });

  test("a wrong type is reported before the size", () => {
    expect(validateFile(file("a.gif", "image/gif", MAX_UPLOAD_BYTES + 1))).toBe("type");
  });
});

describe("formatSize", () => {
  test("megabytes with one decimal from 1 MB", () => {
    expect(formatSize(1024 * 1024)).toBe("1.0 MB");
    expect(formatSize(1.84 * 1024 * 1024)).toBe("1.8 MB");
    expect(formatSize(MAX_UPLOAD_BYTES)).toBe("10.0 MB");
  });

  test("whole kilobytes below 1 MB, at least 1 KB", () => {
    expect(formatSize(512 * 1024)).toBe("512 KB");
    expect(formatSize(1500)).toBe("1 KB");
    expect(formatSize(10)).toBe("1 KB");
  });
});
