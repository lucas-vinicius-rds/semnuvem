import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";

const outDir = path.resolve(process.cwd(), "public", "icons");
fs.mkdirSync(outDir, { recursive: true });

// Precompute CRC32 table for valid PNG chunk encoding
const crcTable = new Uint32Array(256);
for (let n = 0; n < 256; n += 1) {
  let c = n;
  for (let k = 0; k < 8; k += 1) {
    c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  }
  crcTable[n] = c >>> 0;
}

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i += 1) {
    c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function makeChunk(type, data) {
  const typeBytes = Buffer.from(type, "ascii");
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const combined = Buffer.concat([typeBytes, data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(combined), 0);
  return Buffer.concat([len, combined, crc]);
}

function encodePngRgba(width, height, rgba) {
  const stride = width * 4 + 1;
  const raw = Buffer.alloc(stride * height);
  for (let y = 0; y < height; y += 1) {
    const rowStart = y * stride;
    raw[rowStart] = 0; // filter type None
    rgba.copy(raw, rowStart + 1, y * width * 4, (y + 1) * width * 4);
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const idat = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    makeChunk("IHDR", ihdr),
    makeChunk("IDAT", idat),
    makeChunk("IEND", Buffer.alloc(0)),
  ]);
}

function sdRoundedBox(x, y, cx, cy, halfW, halfH, r) {
  const qx = Math.abs(x - cx) - halfW + r;
  const qy = Math.abs(y - cy) - halfH + r;
  const out = Math.hypot(Math.max(qx, 0), Math.max(qy, 0));
  const inside = Math.min(Math.max(qx, qy), 0);
  return out + inside - r;
}

function distToSegment(px, py, ax, ay, bx, by) {
  const abx = bx - ax;
  const aby = by - ay;
  const apx = px - ax;
  const apy = py - ay;
  const abLenSq = abx * abx + aby * aby;
  const t = abLenSq === 0 ? 0 : Math.min(1, Math.max(0, (apx * abx + apy * aby) / abLenSq));
  return Math.hypot(px - (ax + abx * t), py - (ay + aby * t));
}

function isInsideDiamond(x, y) {
  // Vertices: (32,16), (48,25), (32,34), (16,25)
  return Math.abs(x - 32) / 16 + Math.abs(y - 25) / 9 <= 1;
}

function blendOver(dst, r, g, b, alpha) {
  const inv = 1 - alpha;
  dst[0] = dst[0] * inv + r * alpha;
  dst[1] = dst[1] * inv + g * alpha;
  dst[2] = dst[2] * inv + b * alpha;
  dst[3] = Math.min(1, dst[3] + alpha * (1 - dst[3]));
}

function sampleIconSvg(vx, vy, maskable) {
  const px = [0, 0, 0, 0];

  if (maskable) {
    px[0] = 79;
    px[1] = 70;
    px[2] = 229;
    px[3] = 1;
  } else {
    const bgDist = sdRoundedBox(vx, vy, 32, 32, 32, 32, 16);
    if (bgDist <= 0) {
      px[0] = 79;
      px[1] = 70;
      px[2] = 229;
      px[3] = 1;
    } else {
      return px;
    }
  }

  // Apply safe-zone scaling when maskable
  const scale = maskable ? 0.76 : 1;
  const ax = 32 + (vx - 32) / scale;
  const ay = 32 + (vy - 32) / scale;

  if (isInsideDiamond(ax, ay)) {
    blendOver(px, 255, 255, 255, 1);
  }

  const dMid = Math.min(
    distToSegment(ax, ay, 16, 33, 32, 42),
    distToSegment(ax, ay, 32, 42, 48, 33)
  );
  if (dMid <= 2) {
    blendOver(px, 224, 231, 255, 1);
  }

  const dBot = Math.min(
    distToSegment(ax, ay, 16, 41, 32, 50),
    distToSegment(ax, ay, 32, 50, 48, 41)
  );
  if (dBot <= 2) {
    blendOver(px, 199, 210, 254, 1);
  }

  return px;
}

function renderIcon(size, maskable) {
  const rgba = Buffer.alloc(size * size * 4);
  const sub = 4;
  const subSamples = sub * sub;

  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      let rSum = 0;
      let gSum = 0;
      let bSum = 0;
      let aSum = 0;

      for (let sy = 0; sy < sub; sy += 1) {
        for (let sx = 0; sx < sub; sx += 1) {
          const vx = ((x + (sx + 0.5) / sub) / size) * 64;
          const vy = ((y + (sy + 0.5) / sub) / size) * 64;
          const sample = sampleIconSvg(vx, vy, maskable);
          rSum += sample[0] * sample[3];
          gSum += sample[1] * sample[3];
          bSum += sample[2] * sample[3];
          aSum += sample[3];
        }
      }

      const avgA = aSum / subSamples;
      const offset = (y * size + x) * 4;
      if (avgA > 0) {
        rgba[offset] = Math.round(rSum / aSum);
        rgba[offset + 1] = Math.round(gSum / aSum);
        rgba[offset + 2] = Math.round(bSum / aSum);
        rgba[offset + 3] = Math.round(avgA * 255);
      }
    }
  }

  return encodePngRgba(size, size, rgba);
}

const specs = [
  { name: "icon-192.png", size: 192, maskable: false },
  { name: "icon-512.png", size: 512, maskable: false },
  { name: "icon-maskable-512.png", size: 512, maskable: true },
  { name: "apple-touch-icon.png", size: 180, maskable: false },
];

for (const spec of specs) {
  const png = renderIcon(spec.size, spec.maskable);
  fs.writeFileSync(path.join(outDir, spec.name), png);
  console.log(`Generated ${spec.name} (${png.length} bytes)`);
}
