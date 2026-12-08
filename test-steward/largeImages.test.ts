import { App, TFile } from "obsidian";
import { describe, expect, it, vi } from "vitest";
import { imageDimensions } from "../src/resize/dimensions";
import { DEFAULT_LARGE_IMAGE_SETTINGS, findLargeImages, formatBytes, isLarge, planResize, suggestedLongSide } from "../src/resize/largeImages";
import { resizeInPlace } from "../src/resize/resizeImage";

const MB = 1024 * 1024;

function png(width: number, height: number): Uint8Array {
  const bytes = new Uint8Array(33);
  bytes.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52]);
  new DataView(bytes.buffer).setUint32(16, width);
  new DataView(bytes.buffer).setUint32(20, height);
  return bytes;
}

function jpeg(width: number, height: number): Uint8Array {
  // SOI, an APP0 segment to skip, then SOF0 with the size.
  const app0 = [0xff, 0xe0, 0x00, 0x10, ...new Array(14).fill(0)];
  const sof0 = [0xff, 0xc0, 0x00, 0x11, 0x08, height >> 8, height & 0xff, width >> 8, width & 0xff, 3, ...new Array(9).fill(0)];
  return new Uint8Array([0xff, 0xd8, ...app0, ...sof0, 0xff, 0xd9]);
}

function webp(kind: "VP8X" | "VP8L" | "VP8 ", width: number, height: number): Uint8Array {
  const bytes = new Uint8Array(40);
  const text = (at: number, s: string) => [...s].forEach((c, i) => (bytes[at + i] = c.charCodeAt(0)));
  text(0, "RIFF");
  text(8, "WEBP");
  text(12, kind);
  const view = new DataView(bytes.buffer);
  if (kind === "VP8X") {
    view.setUint16(24, (width - 1) & 0xffff, true);
    bytes[26] = (width - 1) >> 16;
    view.setUint16(27, (height - 1) & 0xffff, true);
    bytes[29] = (height - 1) >> 16;
  } else if (kind === "VP8L") {
    bytes[20] = 0x2f;
    view.setUint32(21, (width - 1) | ((height - 1) << 14), true);
  } else {
    view.setUint16(26, width, true);
    view.setUint16(28, height, true);
  }
  return bytes;
}

describe("reading an image's size from its header", () => {
  it("handles PNG, JPEG and the three kinds of WebP", () => {
    expect(imageDimensions(png(6000, 4000))).toEqual({ width: 6000, height: 4000 });
    expect(imageDimensions(jpeg(4032, 3024))).toEqual({ width: 4032, height: 3024 });
    expect(imageDimensions(webp("VP8X", 5000, 3000))).toEqual({ width: 5000, height: 3000 });
    expect(imageDimensions(webp("VP8L", 3500, 2000))).toEqual({ width: 3500, height: 2000 });
    expect(imageDimensions(webp("VP8 ", 1024, 768))).toEqual({ width: 1024, height: 768 });
  });

  it("gives up on anything else", () => {
    expect(imageDimensions(new TextEncoder().encode("<!doctype html>"))).toBeNull();
    expect(imageDimensions(new Uint8Array([0xff, 0xd8, 0x00]))).toBeNull();
  });
});

describe("what counts as large, and the suggestion", () => {
  const settings = DEFAULT_LARGE_IMAGE_SETTINGS;

  it("lists images over 1 MB or over 3000 px on the longer side", () => {
    expect(isLarge(2 * MB, { width: 800, height: 600 }, settings)).toBe(true);
    expect(isLarge(500 * 1024, { width: 4000, height: 1000 }, settings)).toBe(true);
    expect(isLarge(500 * 1024, { width: 3000, height: 2000 }, settings)).toBe(false);
  });

  it("suggests 1920 px on the longer side, or three quarters for an image already within it", () => {
    expect(suggestedLongSide({ width: 6000, height: 4000 }, settings)).toBe(1920);
    expect(suggestedLongSide({ width: 3000, height: 4000 }, settings)).toBe(1920);
    expect(suggestedLongSide({ width: 1600, height: 1200 }, settings)).toBe(1200);
  });

  it("works out the new size, percentage and rough file size, and never enlarges", () => {
    expect(planResize({ width: 6000, height: 4000, bytes: 6 * MB }, 1920)).toEqual({ width: 1920, height: 1280, percent: 32, estimatedBytes: Math.round(6 * MB * 0.1024) });
    expect(planResize({ width: 3024, height: 4032, bytes: MB }, 1920)).toMatchObject({ width: 1440, height: 1920, percent: 48 });
    expect(planResize({ width: 800, height: 600, bytes: MB }, 5000)).toMatchObject({ width: 800, height: 600, percent: 100 });
  });

  it("formats sizes", () => {
    expect(formatBytes(6.2 * MB)).toBe("6.2 MB");
    expect(formatBytes(600 * 1024)).toBe("600 KB");
  });
});

describe("scanning", () => {
  it("finds the large PNG, JPG and WebP images among the files given, biggest first", async () => {
    const app = new App();
    const add = (path: string, bytes: Uint8Array, size: number) => app.vault.seedFile(path, { content: bytes.buffer as ArrayBuffer, size });
    add("Books/Images/Dune.jpg", jpeg(6000, 4000), 6 * MB);
    add("Trips/Rome.png", png(4032, 3024), 400 * 1024);
    add("Trips/Small.png", png(800, 600), 100 * 1024);
    add("Trips/Big.webp", webp("VP8X", 1200, 900), 3 * MB);
    add("Trips/Anim.gif", new Uint8Array([0x47, 0x49, 0x46]), 9 * MB);
    add("Trips/Broken.jpg", new Uint8Array([1, 2, 3]), 9 * MB);
    const progress = vi.fn();

    const files = app.vault.getFiles();
    const found = await findLargeImages(app as never, files as never, DEFAULT_LARGE_IMAGE_SETTINGS, progress);

    expect(found.map((image) => image.file.path)).toEqual(["Books/Images/Dune.jpg", "Trips/Big.webp", "Trips/Rome.png"]);
    expect(found[0]).toMatchObject({ width: 6000, height: 4000, bytes: 6 * MB });
    expect(progress).toHaveBeenLastCalledWith(5, 5);
  });
});

describe("resizing", () => {
  it("writes the smaller image over the original, keeping its path", async () => {
    const app = new App();
    const file = app.vault.seedFile("Books/Images/Dune.jpg", { content: jpeg(6000, 4000).buffer as ArrayBuffer });
    const encode = vi.fn(async () => new Uint8Array([1, 2, 3]).buffer);

    const bytes = await resizeInPlace(app as never, file as never, 1920, 1280, encode);

    expect(encode).toHaveBeenCalledWith(expect.any(ArrayBuffer), "jpg", 1920, 1280);
    expect(bytes).toBe(3);
    expect(app.vault.getAbstractFileByPath("Books/Images/Dune.jpg")).toBe(file);
    expect((file as TFile)._content.byteLength).toBe(3);
  });

  it("leaves the original alone if the image can't be resized", async () => {
    const app = new App();
    const original = jpeg(6000, 4000).buffer as ArrayBuffer;
    const file = app.vault.seedFile("Books/Images/Dune.jpg", { content: original });

    await expect(resizeInPlace(app as never, file as never, 1920, 1280, async () => Promise.reject(new Error("couldn't read the image")))).rejects.toThrow();
    expect((file as TFile)._content).toBe(original);
  });
});
