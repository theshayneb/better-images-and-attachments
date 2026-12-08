import type { App, TFile } from "obsidian";

const MIME: Record<string, string> = { png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", webp: "image/webp" };

/** Turns image data into smaller image data of the same format. Replaceable in tests, which have no canvas. */
export type ImageEncoder = (data: ArrayBuffer, extension: string, width: number, height: number) => Promise<ArrayBuffer>;

function loadImage(data: ArrayBuffer): Promise<{ image: HTMLImageElement; done: () => void }> {
    const url = URL.createObjectURL(new Blob([data]));
    const image = activeDocument.createElement("img");
    return new Promise((resolve, reject) => {
        image.onload = () => resolve({ image, done: () => URL.revokeObjectURL(url) });
        image.onerror = () => {
            URL.revokeObjectURL(url);
            reject(new Error("couldn't read the image"));
        };
        image.src = url;
    });
}

function canvas(width: number, height: number): HTMLCanvasElement {
    const el = activeDocument.createElement("canvas");
    el.width = width;
    el.height = height;
    return el;
}

/**
 * Draws the image at `width` × `height` and encodes it in its own format.
 * Shrinks in steps of at most half, which keeps big reductions sharp. The
 * browser applies the photo's rotation flag while drawing, so the result is
 * upright (camera details and location are not kept).
 */
export const canvasEncoder: ImageEncoder = async (data, extension, width, height) => {
    const { image, done } = await loadImage(data);
    try {
        let source: CanvasImageSource = image;
        let sourceWidth = image.naturalWidth;
        let sourceHeight = image.naturalHeight;
        while (sourceWidth / 2 > width && sourceHeight / 2 > height) {
            const step = canvas(Math.round(sourceWidth / 2), Math.round(sourceHeight / 2));
            const ctx = step.getContext("2d");
            if (!ctx) throw new Error("no canvas available");
            ctx.imageSmoothingQuality = "high";
            ctx.drawImage(source, 0, 0, step.width, step.height);
            source = step;
            sourceWidth = step.width;
            sourceHeight = step.height;
        }
        const out = canvas(width, height);
        const ctx = out.getContext("2d");
        if (!ctx) throw new Error("no canvas available");
        ctx.imageSmoothingQuality = "high";
        ctx.drawImage(source, 0, 0, width, height);
        const mime = MIME[extension.toLowerCase()] ?? "image/png";
        const blob = await new Promise<Blob | null>((resolve) => out.toBlob(resolve, mime, 0.9));
        if (!blob || blob.type !== mime) throw new Error("couldn't save in the same format");
        return await blob.arrayBuffer();
    } finally {
        done();
    }
};

/** Resizes `file` in place: same path, name and format, so links keep working. Returns the new size in bytes. */
export async function resizeInPlace(app: App, file: TFile, width: number, height: number, encode: ImageEncoder = canvasEncoder): Promise<number> {
    const resized = await encode(await app.vault.readBinary(file), file.extension, width, height);
    await app.vault.modifyBinary(file, resized);
    return resized.byteLength;
}
