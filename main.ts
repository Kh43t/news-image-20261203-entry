import { createHash } from "node:crypto";
import { copyFileSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const source = join(here, "entry.png");

function digest(bytes) {
  return createHash("sha256").update(bytes).digest("hex");
}

function looksLikeImage(bytes) {
  const png = bytes.length > 8
    && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e
    && bytes[3] === 0x47 && bytes[4] === 0x0d && bytes[5] === 0x0a
    && bytes[6] === 0x1a && bytes[7] === 0x0a;
  const jpeg = bytes.length > 3
    && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  return png || jpeg;
}

function wholeImage(bytes) {
  if (bytes[0] === 0x89) {
    // PNG must end with the IEND chunk (12 bytes: length, "IEND", CRC).
    const tail = bytes.subarray(bytes.length - 12);
    return tail[4] === 0x49 && tail[5] === 0x45 && tail[6] === 0x4e && tail[7] === 0x44;
  }
  // JPEG must end with the EOI marker 0xFF 0xD9.
  return bytes[bytes.length - 2] === 0xff && bytes[bytes.length - 1] === 0xd9;
}

const payload = readFileSync(source);
if (!looksLikeImage(payload)) {
  throw new Error("entry.png is neither a PNG nor a JPEG (bad magic bytes)");
}
if (!wholeImage(payload)) {
  throw new Error("entry.png is truncated (missing PNG IEND or JPEG EOI)");
}
if (payload.length > 1048576) {
  throw new Error(`entry.png is ${payload.length} bytes, over the 1 MiB cap`);
}

const outDir = process.env.MAKEFUN_OUTPUT_DIR;
if (!outDir) {
  throw new Error("MAKEFUN_OUTPUT_DIR is not set");
}
mkdirSync(outDir, { recursive: true });
const target = join(outDir, "entry.png");
copyFileSync(source, target);

const written = readFileSync(target);
if (!written.equals(payload)) {
  throw new Error("output bytes differ from entry.png");
}
const info = statSync(target);
console.log(`entry.png: ${payload.length} bytes, sha256 ${digest(payload)}`);
console.log(`wrote ${target} (${info.size} bytes, byte-identical)`);
