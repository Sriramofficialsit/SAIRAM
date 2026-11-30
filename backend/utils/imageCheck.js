// Checks an uploaded picture before it's stored: the bytes must really be a
// PNG, JPEG or WebP image (by their signature, not the name the browser
// gave them) and its size in pixels must be readable and within limits.
// SVG and anything else is refused: an SVG can carry script.
//
// parseImageDataUrl("data:image/webp;base64,....", { maxBytes, minSide, maxSide })
//   -> { buffer, contentType, width, height }   or throws ImageError

class ImageError extends Error {}

const DATA_URL_RE = /^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/]+={0,2})$/;

const isPng = (b) => b.length > 24 && b.readUInt32BE(0) === 0x89504e47 && b.readUInt32BE(4) === 0x0d0a1a0a;
const isJpeg = (b) => b.length > 4 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff;
const isWebp = (b) => b.length > 30 && b.toString("ascii", 0, 4) === "RIFF" && b.toString("ascii", 8, 12) === "WEBP";

const pngSize = (b) => ({ width: b.readUInt32BE(16), height: b.readUInt32BE(20) });

const webpSize = (b) => {
    const chunk = b.toString("ascii", 12, 16);
    if (chunk === "VP8X") {
        return { width: 1 + b.readUIntLE(24, 3), height: 1 + b.readUIntLE(27, 3) };
    }
    if (chunk === "VP8L" && b[20] === 0x2f) {
        const bits = b.readUInt32LE(21);
        return { width: 1 + (bits & 0x3fff), height: 1 + ((bits >> 14) & 0x3fff) };
    }
    if (chunk === "VP8 " && b[23] === 0x9d && b[24] === 0x01 && b[25] === 0x2a) {
        return { width: b.readUInt16LE(26) & 0x3fff, height: b.readUInt16LE(28) & 0x3fff };
    }
    return null;
};

// Walks the JPEG segments to the first SOF (start of frame) marker
const jpegSize = (b) => {
    let i = 2;
    while (i + 9 < b.length) {
        if (b[i] !== 0xff) return null;
        const marker = b[i + 1];
        if (marker === 0xd8 || (marker >= 0xd0 && marker <= 0xd7) || marker === 0x01) { i += 2; continue; }
        const length = b.readUInt16BE(i + 2);
        const isSof = marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker);
        if (isSof) return { height: b.readUInt16BE(i + 5), width: b.readUInt16BE(i + 7) };
        i += 2 + length;
    }
    return null;
};

const parseImageDataUrl = (value, { maxBytes, minSide = 16, maxSide = 1024 }) => {
    const match = DATA_URL_RE.exec(String(value || ""));
    if (!match) throw new ImageError("Upload a PNG, JPEG or WebP picture");

    const [, contentType, base64] = match;
    // Reject before decoding anything oversized
    if (base64.length > Math.ceil(maxBytes / 3) * 4 + 4) {
        throw new ImageError(`The picture is too large (max ${Math.round(maxBytes / 1024)} KB)`);
    }
    const buffer = Buffer.from(base64, "base64");
    if (buffer.length > maxBytes) throw new ImageError(`The picture is too large (max ${Math.round(maxBytes / 1024)} KB)`);

    const kinds = { "image/png": [isPng, pngSize], "image/jpeg": [isJpeg, jpegSize], "image/webp": [isWebp, webpSize] };
    const [isKind, sizeOf] = kinds[contentType];
    if (!isKind(buffer)) throw new ImageError("That file isn't the kind of picture it claims to be");

    const size = sizeOf(buffer);
    if (!size || !size.width || !size.height) throw new ImageError("Couldn't read the picture's size");
    if (size.width < minSide || size.height < minSide || size.width > maxSide || size.height > maxSide) {
        throw new ImageError(`The picture must be between ${minSide} and ${maxSide} pixels on each side`);
    }

    return { buffer, contentType, width: size.width, height: size.height };
};

module.exports = { parseImageDataUrl, ImageError };
