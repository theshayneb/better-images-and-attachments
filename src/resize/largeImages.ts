import type { App, TFile } from "obsidian";
import { Dimensions, imageDimensions, RESIZABLE_EXTENSIONS } from "./dimensions";

export interface LargeImageSettings {
    /** Images bigger than this many megabytes are listed. */
    minMegabytes: number;
    /** Images whose longer side is more than this many pixels are listed. */
    minLongSide: number;
    /** Suggested longer side after resizing, in pixels. */
    targetLongSide: number;
}

export const DEFAULT_LARGE_IMAGE_SETTINGS: LargeImageSettings = { minMegabytes: 1, minLongSide: 3000, targetLongSide: 1920 };

export interface LargeImage {
    file: TFile;
    bytes: number;
    width: number;
    height: number;
}

const MB = 1024 * 1024;
/** Images read at once while scanning. */
const READ_BATCH = 8;

export function longSide({ width, height }: Dimensions): number {
    return Math.max(width, height);
}

export function isLarge(bytes: number, dims: Dimensions, settings: LargeImageSettings): boolean {
    return bytes > settings.minMegabytes * MB || longSide(dims) > settings.minLongSide;
}

/**
 * Suggested longer side: the target from settings, or, for an image already
 * within it (listed for its file size), three quarters of its current size.
 */
export function suggestedLongSide(dims: Dimensions, settings: LargeImageSettings): number {
    const current = longSide(dims);
    return current > settings.targetLongSide ? settings.targetLongSide : Math.max(1, Math.round(current * 0.75));
}

export interface ResizePlan {
    width: number;
    height: number;
    /** New size as a percentage of the current size, per side. */
    percent: number;
    /** Rough new file size, scaling the current one by the change in area. */
    estimatedBytes: number;
}

/** What resizing to a longer side of `newLongSide` px gives. Never enlarges. */
export function planResize(image: Pick<LargeImage, "width" | "height" | "bytes">, newLongSide: number): ResizePlan {
    const scale = Math.min(1, Math.max(1, newLongSide) / longSide(image));
    const width = Math.max(1, Math.round(image.width * scale));
    const height = Math.max(1, Math.round(image.height * scale));
    return {
        width,
        height,
        percent: Math.round(scale * 100),
        estimatedBytes: Math.round(image.bytes * ((width * height) / (image.width * image.height))),
    };
}

export function formatBytes(bytes: number): string {
    if (bytes >= MB) return `${(bytes / MB).toFixed(1)} MB`;
    return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

export function isResizable(file: TFile): boolean {
    return RESIZABLE_EXTENSIONS.includes(file.extension.toLowerCase());
}

/**
 * PNG, JPG and WebP images among `files` that are over the limits, biggest
 * file first. Reads each image to get its dimensions from the header.
 */
export async function findLargeImages(
    app: App,
    files: TFile[],
    settings: LargeImageSettings,
    onProgress?: (done: number, total: number) => void
): Promise<LargeImage[]> {
    const candidates = files.filter(isResizable);
    const found: LargeImage[] = [];
    for (let start = 0; start < candidates.length; start += READ_BATCH) {
        const batch = candidates.slice(start, start + READ_BATCH);
        const results = await Promise.all(
            batch.map(async (file) => {
                try {
                    const dims = imageDimensions(new Uint8Array(await app.vault.readBinary(file)));
                    return dims ? { file, bytes: file.stat.size, ...dims } : null;
                } catch {
                    return null; // unreadable: leave it out
                }
            })
        );
        for (const image of results) if (image && isLarge(image.bytes, image, settings)) found.push(image);
        onProgress?.(Math.min(start + READ_BATCH, candidates.length), candidates.length);
    }
    return found.sort((first, second) => second.bytes - first.bytes);
}
