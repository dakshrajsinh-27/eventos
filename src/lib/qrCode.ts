/**
 * Lightweight, dependency-free QR Code generator (Byte mode, EC Level L, Versions 1..6).
 * Generates a boolean[][] matrix (true = dark module) scannable by standard QR readers.
 */

const EXP = new Uint8Array(512);
const LOG = new Uint8Array(256);
(() => {
  let x = 1;
  for (let i = 0; i < 255; i++) {
    EXP[i] = x;
    EXP[i + 255] = x;
    LOG[x] = i;
    x = x & 0x80 ? (x << 1) ^ 0x11d : x << 1;
    x &= 0xff;
  }
})();

function gfMul(a: number, b: number): number {
  if (a === 0 || b === 0) return 0;
  return EXP[LOG[a] + LOG[b]];
}

function rsGenerator(degree: number): number[] {
  let poly = [1];
  for (let i = 0; i < degree; i++) {
    const next = new Array<number>(poly.length + 1).fill(0);
    const factor = EXP[i];
    for (let j = 0; j < poly.length; j++) {
      next[j] ^= poly[j];
      next[j + 1] ^= gfMul(poly[j], factor);
    }
    poly = next;
  }
  return poly;
}

function rsEncode(data: number[], ecLen: number): number[] {
  const gen = rsGenerator(ecLen);
  const res = new Array<number>(data.length + ecLen).fill(0);
  for (let i = 0; i < data.length; i++) res[i] = data[i];
  for (let i = 0; i < data.length; i++) {
    const coef = res[i];
    if (coef !== 0) {
      for (let j = 0; j < gen.length; j++) {
        res[i + j] ^= gfMul(gen[j], coef);
      }
    }
  }
  return res.slice(data.length);
}

interface VersionSpec {
  version: number;
  size: number;
  dataBytes: number;
  ecBytesPerBlock: number;
  blocks: number;
  align: number[];
}

// EC Level L specs for Versions 1..6 (single block for v1-v5, 2 blocks for v6)
const VERSIONS: VersionSpec[] = [
  { version: 1, size: 21, dataBytes: 19, ecBytesPerBlock: 7, blocks: 1, align: [] },
  { version: 2, size: 25, dataBytes: 34, ecBytesPerBlock: 10, blocks: 1, align: [6, 18] },
  { version: 3, size: 29, dataBytes: 55, ecBytesPerBlock: 15, blocks: 1, align: [6, 22] },
  { version: 4, size: 33, dataBytes: 80, ecBytesPerBlock: 20, blocks: 1, align: [6, 26] },
  { version: 5, size: 37, dataBytes: 108, ecBytesPerBlock: 26, blocks: 1, align: [6, 30] },
  { version: 6, size: 41, dataBytes: 136, ecBytesPerBlock: 18, blocks: 2, align: [6, 34] },
];

export function generateQrMatrix(text: string): boolean[][] {
  const utf8 = Array.from(new TextEncoder().encode(text));
  const spec = VERSIONS.find((v) => utf8.length + 2 <= v.dataBytes) ?? VERSIONS[VERSIONS.length - 1];
  const payload = utf8.slice(0, spec.dataBytes - 2);

  // Bit stream: 0100 (Byte mode) + 8-bit length + bytes + terminator + padding
  const bits: number[] = [];
  const pushBits = (val: number, len: number) => {
    for (let i = len - 1; i >= 0; i--) bits.push((val >> i) & 1);
  };
  pushBits(0b0100, 4);
  pushBits(payload.length, 8);
  for (const b of payload) pushBits(b, 8);
  const maxBits = spec.dataBytes * 8;
  for (let i = 0; i < 4 && bits.length < maxBits; i++) bits.push(0);
  while (bits.length % 8 !== 0) bits.push(0);
  const padBytes = [0xec, 0x11];
  let padIdx = 0;
  while (bits.length < maxBits) {
    pushBits(padBytes[padIdx % 2], 8);
    padIdx++;
  }

  const dataCodewords: number[] = [];
  for (let i = 0; i < bits.length; i += 8) {
    let byte = 0;
    for (let j = 0; j < 8; j++) byte = (byte << 1) | bits[i + j];
    dataCodewords.push(byte);
  }

  const blockSize = Math.floor(dataCodewords.length / spec.blocks);
  const dataBlocks: number[][] = [];
  const ecBlocks: number[][] = [];
  for (let b = 0; b < spec.blocks; b++) {
    const slice = dataCodewords.slice(b * blockSize, (b + 1) * blockSize);
    dataBlocks.push(slice);
    ecBlocks.push(rsEncode(slice, spec.ecBytesPerBlock));
  }

  const allCodewords: number[] = [];
  for (let i = 0; i < blockSize; i++) {
    for (let b = 0; b < spec.blocks; b++) allCodewords.push(dataBlocks[b][i]);
  }
  for (let i = 0; i < spec.ecBytesPerBlock; i++) {
    for (let b = 0; b < spec.blocks; b++) allCodewords.push(ecBlocks[b][i]);
  }

  const n = spec.size;
  const grid: (boolean | null)[][] = Array.from({ length: n }, () => Array(n).fill(null));
  const reserved: boolean[][] = Array.from({ length: n }, () => Array(n).fill(false));

  const setFixed = (r: number, c: number, val: boolean) => {
    if (r >= 0 && r < n && c >= 0 && c < n) {
      grid[r][c] = val;
      reserved[r][c] = true;
    }
  };

  const drawFinder = (r0: number, c0: number) => {
    for (let r = -1; r <= 7; r++) {
      for (let c = -1; c <= 7; c++) {
        if (r0 + r < 0 || r0 + r >= n || c0 + c < 0 || c0 + c >= n) continue;
        const inSep = r === -1 || r === 7 || c === -1 || c === 7;
        const dark = !inSep && (r === 0 || r === 6 || c === 0 || c === 6 || (r >= 2 && r <= 4 && c >= 2 && c <= 4));
        setFixed(r0 + r, c0 + c, dark);
      }
    }
  };

  drawFinder(0, 0);
  drawFinder(0, n - 7);
  drawFinder(n - 7, 0);

  // Alignment patterns
  for (const ar of spec.align) {
    for (const ac of spec.align) {
      if ((ar === 6 && ac === 6) || (ar === 6 && ac === n - 7) || (ar === n - 7 && ac === 6)) continue;
      for (let dr = -2; dr <= 2; dr++) {
        for (let dc = -2; dc <= 2; dc++) {
          const dark = Math.max(Math.abs(dr), Math.abs(dc)) !== 1;
          setFixed(ar + dr, ac + dc, dark);
        }
      }
    }
  }

  // Timing patterns
  for (let i = 8; i < n - 8; i++) {
    if (!reserved[6][i]) setFixed(6, i, i % 2 === 0);
    if (!reserved[i][6]) setFixed(i, 6, i % 2 === 0);
  }

  // Dark module & reserve format info strips
  setFixed(4 * spec.version + 9, 8, true);
  for (let i = 0; i < 9; i++) {
    if (!reserved[8][i]) reserved[8][i] = true;
    if (!reserved[i][8]) reserved[i][8] = true;
  }
  for (let i = 0; i < 8; i++) {
    if (!reserved[8][n - 1 - i]) reserved[8][n - 1 - i] = true;
    if (!reserved[n - 1 - i][8]) reserved[n - 1 - i][8] = true;
  }

  // Place data bits zig-zag with mask 0 ((r + c) % 2 === 0)
  const bitStream: number[] = [];
  for (const cw of allCodewords) {
    for (let i = 7; i >= 0; i--) bitStream.push((cw >> i) & 1);
  }
  let bitIdx = 0;
  let up = true;
  for (let col = n - 1; col > 0; col -= 2) {
    if (col === 6) col--;
    for (let i = 0; i < n; i++) {
      const r = up ? n - 1 - i : i;
      for (let dc = 0; dc < 2; dc++) {
        const c = col - dc;
        if (!reserved[r][c]) {
          const rawBit = bitIdx < bitStream.length ? bitStream[bitIdx++] : 0;
          const masked = (r + c) % 2 === 0 ? rawBit ^ 1 : rawBit;
          grid[r][c] = masked === 1;
        }
      }
    }
    up = !up;
  }

  // Format string for EC Level L (01) + Mask 0 (000) -> 111011111000100
  const fmtBits = [1, 1, 1, 0, 1, 1, 1, 1, 1, 0, 0, 0, 1, 0, 0];
  const coords1: [number, number][] = [
    [8, 0], [8, 1], [8, 2], [8, 3], [8, 4], [8, 5], [8, 7], [8, 8],
    [7, 8], [5, 8], [4, 8], [3, 8], [2, 8], [1, 8], [0, 8],
  ];
  const coords2: [number, number][] = [
    [n - 1, 8], [n - 2, 8], [n - 3, 8], [n - 4, 8], [n - 5, 8], [n - 6, 8], [n - 7, 8],
    [8, n - 8], [8, n - 7], [8, n - 6], [8, n - 5], [8, n - 4], [8, n - 3], [8, n - 2], [8, n - 1],
  ];
  for (let i = 0; i < 15; i++) {
    const bit = fmtBits[i] === 1;
    grid[coords1[i][0]][coords1[i][1]] = bit;
    grid[coords2[i][0]][coords2[i][1]] = bit;
  }

  return grid.map((row) => row.map((v) => Boolean(v)));
}
