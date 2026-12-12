// Trust the bytes, never the client's Content-Type or name.

import type { SupportedMimeType } from "./types.ts";

export interface ImageInfo {
  mimeType: SupportedMimeType;
  width: number;
  height: number;
}

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

function startsWith(bytes: Uint8Array, prefix: number[]): boolean {
  if (bytes.length < prefix.length) return false;
  for (let i = 0; i < prefix.length; i++) {
    if (bytes[i] !== prefix[i]) return false;
  }
  return true;
}

export function detectImageType(bytes: Uint8Array): SupportedMimeType | null {
  if (startsWith(bytes, PNG_SIGNATURE)) return "image/png";
  if (startsWith(bytes, [0xff, 0xd8, 0xff])) return "image/jpeg";
  return null;
}

function readU32(bytes: Uint8Array, offset: number): number {
  return (
    ((bytes[offset] << 24) |
      (bytes[offset + 1] << 16) |
      (bytes[offset + 2] << 8) |
      bytes[offset + 3]) >>> 0
  );
}

function readU16(bytes: Uint8Array, offset: number): number {
  return (bytes[offset] << 8) | bytes[offset + 1];
}

function chunkType(bytes: Uint8Array, offset: number): string {
  return String.fromCharCode(
    bytes[offset],
    bytes[offset + 1],
    bytes[offset + 2],
    bytes[offset + 3],
  );
}

function inspectPng(bytes: Uint8Array): ImageInfo | null {
  // Signature (8) + IHDR (25) + IEND (12).
  if (bytes.length < 8 + 25 + 12) return null;
  if (readU32(bytes, 8) !== 13 || chunkType(bytes, 12) !== "IHDR") return null;
  const width = readU32(bytes, 16);
  const height = readU32(bytes, 20);
  if (width === 0 || height === 0) return null;
  if (chunkType(bytes, bytes.length - 8) !== "IEND") return null;
  return { mimeType: "image/png", width, height };
}

function isSofMarker(marker: number): boolean {
  return marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 &&
    marker !== 0xc8 && marker !== 0xcc;
}

function inspectJpeg(bytes: Uint8Array): ImageInfo | null {
  // Allow a little trailing padding.
  let hasEoi = false;
  const tailStart = Math.max(2, bytes.length - 64);
  for (let i = bytes.length - 2; i >= tailStart; i--) {
    if (bytes[i] === 0xff && bytes[i + 1] === 0xd9) {
      hasEoi = true;
      break;
    }
  }
  if (!hasEoi) return null;

  let i = 2;
  while (i < bytes.length) {
    if (bytes[i] !== 0xff) return null;
    while (i < bytes.length && bytes[i] === 0xff) i++;
    if (i >= bytes.length) return null;
    const marker = bytes[i++];
    if (marker === 0x00) return null;
    if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
      continue;
    }
    if (marker === 0xd9 || marker === 0xda) return null;
    if (i + 1 >= bytes.length) return null;
    const length = readU16(bytes, i);
    if (length < 2 || i + length > bytes.length) return null;
    if (isSofMarker(marker)) {
      if (length < 8) return null;
      const height = readU16(bytes, i + 3);
      const width = readU16(bytes, i + 5);
      if (width === 0 || height === 0) return null;
      return { mimeType: "image/jpeg", width, height };
    }
    i += length;
  }
  return null;
}

export function inspectImage(bytes: Uint8Array): ImageInfo | null {
  const type = detectImageType(bytes);
  if (type === "image/png") return inspectPng(bytes);
  if (type === "image/jpeg") return inspectJpeg(bytes);
  return null;
}
