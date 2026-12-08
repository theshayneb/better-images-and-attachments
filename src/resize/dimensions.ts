export interface Dimensions {
    width: number;
    height: number;
}

/** Image formats the large-image finder handles: the ones a canvas can write back in the same format. */
export const RESIZABLE_EXTENSIONS = ["png", "jpg", "jpeg", "webp"];

const ascii = (bytes: Uint8Array, from: number, to: number) => String.fromCharCode(...bytes.subarray(from, to));
const be16 = (bytes: Uint8Array, at: number) => (bytes[at] << 8) | bytes[at + 1];
const be32 = (bytes: Uint8Array, at: number) => ((bytes[at] << 24) | (bytes[at + 1] << 16) | (bytes[at + 2] << 8) | bytes[at + 3]) >>> 0;
const le16 = (bytes: Uint8Array, at: number) => bytes[at] | (bytes[at + 1] << 8);
const le24 = (bytes: Uint8Array, at: number) => bytes[at] | (bytes[at + 1] << 8) | (bytes[at + 2] << 16);

function pngDimensions(bytes: Uint8Array): Dimensions | null {
    if (bytes.length < 24 || bytes[0] !== 0x89 || ascii(bytes, 1, 4) !== "PNG" || ascii(bytes, 12, 16) !== "IHDR") return null;
    return { width: be32(bytes, 16), height: be32(bytes, 20) };
}

function jpegDimensions(bytes: Uint8Array): Dimensions | null {
    if (bytes[0] !== 0xff || bytes[1] !== 0xd8) return null;
    let at = 2;
    while (at + 9 < bytes.length) {
        if (bytes[at] !== 0xff) return null;
        const marker = bytes[at + 1];
        if (marker === 0xff) {
            at++; // fill byte
            continue;
        }
        // Markers without a length: restart markers, start/end of image, TEM.
        if ((marker >= 0xd0 && marker <= 0xd9) || marker === 0x01) {
            at += 2;
            continue;
        }
        // Start-of-frame markers carry the size (C4, C8 and CC are other segments).
        if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
            return { height: be16(bytes, at + 5), width: be16(bytes, at + 7) };
        }
        at += 2 + be16(bytes, at + 2);
    }
    return null;
}

function webpDimensions(bytes: Uint8Array): Dimensions | null {
    if (bytes.length < 30 || ascii(bytes, 0, 4) !== "RIFF" || ascii(bytes, 8, 12) !== "WEBP") return null;
    const chunk = ascii(bytes, 12, 16);
    if (chunk === "VP8X") return { width: 1 + le24(bytes, 24), height: 1 + le24(bytes, 27) };
    if (chunk === "VP8 ") return { width: le16(bytes, 26) & 0x3fff, height: le16(bytes, 28) & 0x3fff };
    if (chunk === "VP8L") {
        const [b1, b2, b3, b4] = [bytes[21], bytes[22], bytes[23], bytes[24]];
        return { width: 1 + (((b2 & 0x3f) << 8) | b1), height: 1 + (((b4 & 0x0f) << 10) | (b3 << 2) | ((b2 & 0xc0) >> 6)) };
    }
    return null;
}

/** Width and height stored in a PNG, JPEG or WebP file's header, or null if it can't be read. */
export function imageDimensions(bytes: Uint8Array): Dimensions | null {
    return pngDimensions(bytes) ?? jpegDimensions(bytes) ?? webpDimensions(bytes);
}
