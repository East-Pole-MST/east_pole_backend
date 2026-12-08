// Test helpers and fixtures for the OCR service. Not imported by deployed code.

function u32(value: number): number[] {
  return [(value >>> 24) & 0xff, (value >>> 16) & 0xff, (value >>> 8) & 0xff, value & 0xff];
}

function ascii(text: string): number[] {
  return [...text].map((c) => c.charCodeAt(0));
}

/** Builds a structurally valid PNG header + IEND (no real pixel data). */
export function makePng(width: number, height: number): Uint8Array {
  return new Uint8Array([
    0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
    ...u32(13), ...ascii("IHDR"), ...u32(width), ...u32(height), 8, 2, 0, 0, 0,
    ...u32(0), // CRC (not validated)
    ...u32(0), ...ascii("IDAT"), ...u32(0),
    ...u32(0), ...ascii("IEND"), 0xae, 0x42, 0x60, 0x82,
  ]);
}

/** Builds a structurally valid JPEG with a baseline frame header. */
export function makeJpeg(width: number, height: number): Uint8Array {
  return new Uint8Array([
    0xff, 0xd8, // SOI
    0xff, 0xe0, 0x00, 0x04, 0x00, 0x00, // APP0 (empty)
    0xff, 0xc0, 0x00, 0x11, 0x08,
    (height >> 8) & 0xff, height & 0xff, (width >> 8) & 0xff, width & 0xff,
    0x03, 0x01, 0x22, 0x00, 0x02, 0x11, 0x01, 0x03, 0x11, 0x01, // SOF0
    0xff, 0xda, 0x00, 0x08, 0x01, 0x01, 0x00, 0x00, 0x3f, 0x00, // SOS
    0x12, 0x34, 0x56, // entropy data
    0xff, 0xd9, // EOI
  ]);
}

export function makeGif(): Uint8Array {
  return new Uint8Array([...ascii("GIF89a"), 1, 0, 1, 0, 0, 0, 0, 0x3b]);
}

/** Wraps bytes in a multipart request the way the browser would. */
export function multipartRequest(
  fields: { image?: Uint8Array | null; filename?: string; type?: string; language?: string },
  headers: Record<string, string> = { Authorization: "Bearer test-token" },
): Request {
  const form = new FormData();
  if (fields.image) {
    const copy = fields.image.slice();
    form.append(
      "image",
      new File([copy.buffer as ArrayBuffer], fields.filename ?? "upload.png", {
        type: fields.type ?? "image/png",
      }),
    );
  }
  if (fields.language !== undefined) form.append("language", fields.language);
  return new Request("http://localhost/functions/v1/ocr", {
    method: "POST",
    headers,
    body: form,
  });
}

// ---- Canned OCR.space responses (provider fixtures) -------------------------

export const FIXTURE_CLEAN_PRINTED = {
  ParsedResults: [
    {
      TextOrientation: "0",
      FileParseExitCode: 1,
      ParsedText: "Meeting Notes\r\nBuy milk\r\n",
      TextOverlay: {
        Lines: [
          {
            LineText: "Meeting Notes",
            Words: [
              { WordText: "Meeting", Left: 10, Top: 10, Height: 20, Width: 80 },
              { WordText: "Notes", Left: 100, Top: 12, Height: 18, Width: 60 },
            ],
          },
          {
            LineText: "Buy milk",
            Words: [
              { WordText: "Buy", Left: 10, Top: 50, Height: 20, Width: 40 },
              { WordText: "milk", Left: 60, Top: 50, Height: 20, Width: 50 },
            ],
          },
        ],
      },
    },
  ],
  OCRExitCode: 1,
  IsErroredOnProcessing: false,
};

export const FIXTURE_ROTATED_PARTIAL = {
  ParsedResults: [
    {
      TextOrientation: "90",
      FileParseExitCode: 1,
      ParsedText: "Rotated text",
      TextOverlay: { Lines: [{ LineText: "Rotated text", Words: [] }] },
    },
  ],
  OCRExitCode: 2,
  IsErroredOnProcessing: false,
};

export const FIXTURE_BLANK = {
  ParsedResults: [
    { TextOrientation: "0", FileParseExitCode: 1, ParsedText: "", TextOverlay: { Lines: [] } },
  ],
  OCRExitCode: 1,
  IsErroredOnProcessing: false,
};

export const FIXTURE_PROVIDER_ERROR = {
  OCRExitCode: 3,
  IsErroredOnProcessing: true,
  ErrorMessage: ["Invalid API key SECRET-KEY-VALUE"],
};

export function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}
