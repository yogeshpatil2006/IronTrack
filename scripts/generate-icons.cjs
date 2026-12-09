// Pure Node.js PNG generator using built-in zlib (CommonJS)
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

function createPNG(width, height) {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

  const ihdrData = Buffer.alloc(13);
  ihdrData.writeUInt32BE(width, 0);
  ihdrData.writeUInt32BE(height, 4);
  ihdrData[8] = 8;
  ihdrData[9] = 6;
  ihdrData[10] = 0;
  ihdrData[11] = 0;
  ihdrData[12] = 0;
  const ihdrChunk = makeChunk('IHDR', ihdrData);

  const rowBytes = width * 4;
  const rawData = Buffer.alloc((rowBytes + 1) * height);

  for (let y = 0; y < height; y++) {
    const rowOffset = y * (rowBytes + 1);
    rawData[rowOffset] = 0;
    const ny = y / height;
    for (let x = 0; x < width; x++) {
      const pixelOffset = rowOffset + 1 + x * 4;
      const nx = x / width;

      // Gradient interpolation from indigo (#818CF8) to lavender (#A78BFA)
      const t = (nx + ny) / 2;
      const gradR = Math.round(129 + (167 - 129) * t);
      const gradG = Math.round(140 + (139 - 140) * t);
      const gradB = Math.round(248 + (250 - 248) * t);

      const inLeftOuter = nx >= 0.14 && nx <= 0.20 && ny >= 0.40 && ny <= 0.60;
      const inLeftInner = nx >= 0.22 && nx <= 0.30 && ny >= 0.33 && ny <= 0.67;
      const inRightInner = nx >= 0.70 && nx <= 0.78 && ny >= 0.33 && ny <= 0.67;
      const inRightOuter = nx >= 0.80 && nx <= 0.86 && ny >= 0.40 && ny <= 0.60;
      const inBar = nx >= 0.30 && nx <= 0.70 && ny >= 0.468 && ny <= 0.532;

      if (inBar) {
        rawData[pixelOffset] = 241;
        rawData[pixelOffset + 1] = 245;
        rawData[pixelOffset + 2] = 249;
        rawData[pixelOffset + 3] = 255;
      } else if (inLeftInner || inRightInner || inLeftOuter || inRightOuter) {
        rawData[pixelOffset] = gradR;
        rawData[pixelOffset + 1] = gradG;
        rawData[pixelOffset + 2] = gradB;
        rawData[pixelOffset + 3] = 255;
      } else {
        // #090B12 -> #141824 subtle radial shading
        const dx = nx - 0.5;
        const dy = ny - 0.5;
        const dist = Math.sqrt(dx * dx + dy * dy);
        if (dist < 0.45) {
          rawData[pixelOffset] = 20;
          rawData[pixelOffset + 1] = 24;
          rawData[pixelOffset + 2] = 36;
          rawData[pixelOffset + 3] = 255;
        } else {
          rawData[pixelOffset] = 9;
          rawData[pixelOffset + 1] = 11;
          rawData[pixelOffset + 2] = 18;
          rawData[pixelOffset + 3] = 255;
        }
      }
    }
  }

  const compressed = zlib.deflateSync(rawData);
  const idatChunk = makeChunk('IDAT', compressed);
  const iendChunk = makeChunk('IEND', Buffer.alloc(0));

  return Buffer.concat([signature, ihdrChunk, idatChunk, iendChunk]);
}

function makeChunk(type, data) {
  const len = data.length;
  const chunk = Buffer.alloc(4 + 4 + len + 4);
  chunk.writeUInt32BE(len, 0);
  chunk.write(type, 4);
  data.copy(chunk, 8);

  const crcTable = getCRCTable();
  let crc = 0xffffffff;
  for (let i = 4; i < 8 + len; i++) {
    crc = (crc >>> 8) ^ crcTable[(crc ^ chunk[i]) & 0xff];
  }
  crc = (crc ^ 0xffffffff) >>> 0;
  chunk.writeUInt32BE(crc, 8 + len);
  return chunk;
}

let crcTableCache = null;
function getCRCTable() {
  if (crcTableCache) return crcTableCache;
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      if (c & 1) c = 0xedb88320 ^ (c >>> 1);
      else c = c >>> 1;
    }
    table[n] = c;
  }
  crcTableCache = table;
  return table;
}

const dir = path.join(__dirname, '../public/icons');
if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });

fs.writeFileSync(path.join(dir, 'icon-192.png'), createPNG(192, 192));
fs.writeFileSync(path.join(dir, 'icon-512.png'), createPNG(512, 512));
console.log('Generated IronTrack PNG icons successfully');
