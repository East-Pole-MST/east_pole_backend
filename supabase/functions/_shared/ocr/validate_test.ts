import { assertEquals } from "@std/assert";
import { detectImageType, inspectImage } from "./validate.ts";
import { makeGif, makeJpeg, makePng } from "./testing.ts";

Deno.test("detects PNG and JPEG by magic bytes", () => {
  assertEquals(detectImageType(makePng(10, 10)), "image/png");
  assertEquals(detectImageType(makeJpeg(10, 10)), "image/jpeg");
});

Deno.test("rejects other formats and plain text", () => {
  assertEquals(detectImageType(makeGif()), null);
  assertEquals(detectImageType(new TextEncoder().encode("hello world")), null);
  assertEquals(inspectImage(makeGif()), null);
});

Deno.test("reads PNG dimensions", () => {
  assertEquals(inspectImage(makePng(640, 480)), {
    mimeType: "image/png",
    width: 640,
    height: 480,
  });
});

Deno.test("reads JPEG dimensions", () => {
  assertEquals(inspectImage(makeJpeg(800, 600)), {
    mimeType: "image/jpeg",
    width: 800,
    height: 600,
  });
});

Deno.test("rejects truncated PNG (missing IEND)", () => {
  const png = makePng(100, 100);
  assertEquals(inspectImage(png.slice(0, png.length - 12)), null);
});

Deno.test("rejects PNG with a zero dimension", () => {
  assertEquals(inspectImage(makePng(0, 100)), null);
});

Deno.test("rejects truncated JPEG (missing EOI)", () => {
  const jpeg = makeJpeg(100, 100);
  assertEquals(inspectImage(jpeg.slice(0, jpeg.length - 2)), null);
});

Deno.test("rejects JPEG with only a signature", () => {
  assertEquals(inspectImage(new Uint8Array([0xff, 0xd8, 0xff, 0xd9])), null);
});
