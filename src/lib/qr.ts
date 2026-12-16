/** Byte-mode QR (versions 1–6, error correction M) for wallet addresses. */

const EXP = new Uint8Array(512);
const LOG = new Uint8Array(256);
(() => {
  let x = 1;
  for (let i = 0; i < 255; i++) {
    EXP[i] = x;
    LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i++) EXP[i] = EXP[i - 255]!;
})();

function mul(a: number, b: number) {
  if (!a || !b) return 0;
  return EXP[LOG[a]! + LOG[b]!]!;
}

type VersionSpec = { version: number; data: number; ec: number; blocks: number[] };

/** Data codeword counts per block for ECC level M. */
const SPECS: VersionSpec[] = [
  { version: 1, data: 16, ec: 10, blocks: [16] },
  { version: 2, data: 28, ec: 16, blocks: [28] },
  { version: 3, data: 44, ec: 26, blocks: [44] },
  { version: 4, data: 64, ec: 18, blocks: [32, 32] },
  { version: 5, data: 86, ec: 24, blocks: [43, 43] },
  { version: 6, data: 108, ec: 16, blocks: [27, 27, 27, 27] },
];

const ALIGN: Record<number, number[]> = {
  2: [6, 18],
  3: [6, 22],
  4: [6, 26],
  5: [6, 30],
  6: [6, 34],
};

function capacity(spec: VersionSpec) {
  return Math.floor((spec.data * 8 - 12) / 8);
}

function rsGenerator(degree: number) {
  let poly = [1];
  for (let i = 0; i < degree; i++) {
    const next = new Array(poly.length + 1).fill(0);
    for (let j = 0; j < poly.length; j++) {
      next[j] ^= poly[j]!;
      next[j + 1] ^= mul(poly[j]!, EXP[i]!);
    }
    poly = next;
  }
  return poly;
}

function rsEncode(data: number[], degree: number) {
  const gen = rsGenerator(degree);
  const ecc = new Array(degree).fill(0);
  for (const byte of data) {
    const factor = byte ^ ecc[0]!;
    ecc.shift();
    ecc.push(0);
    if (!factor) continue;
    for (let i = 0; i < degree; i++) ecc[i] ^= mul(gen[i + 1]!, factor);
  }
  return ecc;
}

function encodeData(bytes: Uint8Array, spec: VersionSpec) {
  const bits: number[] = [];
  const push = (value: number, len: number) => {
    for (let i = len - 1; i >= 0; i--) bits.push((value >> i) & 1);
  };
  push(0b0100, 4);
  push(bytes.length, 8);
  for (const b of bytes) push(b, 8);
  const capacityBits = spec.data * 8;
  const term = Math.min(4, capacityBits - bits.length);
  for (let i = 0; i < term; i++) bits.push(0);
  while (bits.length % 8) bits.push(0);
  const data: number[] = [];
  for (let i = 0; i < bits.length; i += 8) {
    let v = 0;
    for (let j = 0; j < 8; j++) v = (v << 1) | (bits[i + j] ?? 0);
    data.push(v);
  }
  let pad = 0xec;
  while (data.length < spec.data) {
    data.push(pad);
    pad = pad === 0xec ? 0x11 : 0xec;
  }
  return data;
}

function interleave(data: number[], spec: VersionSpec) {
  const blocks: number[][] = [];
  const eccs: number[][] = [];
  let offset = 0;
  for (const size of spec.blocks) {
    const block = data.slice(offset, offset + size);
    offset += size;
    blocks.push(block);
    eccs.push(rsEncode(block, spec.ec));
  }
  const out: number[] = [];
  const max = Math.max(...spec.blocks);
  for (let i = 0; i < max; i++) for (const block of blocks) if (i < block.length) out.push(block[i]!);
  for (let i = 0; i < spec.ec; i++) for (const ecc of eccs) out.push(ecc[i]!);
  return out;
}

function sizeOf(version: number) {
  return 17 + version * 4;
}

type Cell = boolean | null;

function blank(size: number): Cell[][] {
  return Array.from({ length: size }, () => Array<Cell>(size).fill(null));
}

function placeFinder(grid: Cell[][], row: number, col: number) {
  for (let r = -1; r <= 7; r++) {
    for (let c = -1; c <= 7; c++) {
      const rr = row + r;
      const cc = col + c;
      if (rr < 0 || cc < 0 || rr >= grid.length || cc >= grid.length) continue;
      const on = r >= 0 && r <= 6 && c >= 0 && c <= 6 && (r === 0 || r === 6 || c === 0 || c === 6 || (r >= 2 && r <= 4 && c >= 2 && c <= 4));
      grid[rr]![cc] = r >= 0 && r <= 6 && c >= 0 && c <= 6 ? on : false;
    }
  }
}

function placeAlignment(grid: Cell[][], version: number) {
  const centers = ALIGN[version];
  if (!centers) return;
  for (const row of centers) {
    for (const col of centers) {
      if (grid[row]![col] !== null) continue;
      for (let r = -2; r <= 2; r++) {
        for (let c = -2; c <= 2; c++) {
          grid[row + r]![col + c] = Math.max(Math.abs(r), Math.abs(c)) !== 1;
        }
      }
    }
  }
}

function reserve(grid: Cell[][], version: number) {
  const size = grid.length;
  placeFinder(grid, 0, 0);
  placeFinder(grid, 0, size - 7);
  placeFinder(grid, size - 7, 0);
  placeAlignment(grid, version);
  for (let i = 8; i < size - 8; i++) {
    if (grid[6]![i] === null) grid[6]![i] = i % 2 === 0;
    if (grid[i]![6] === null) grid[i]![6] = i % 2 === 0;
  }
  for (let i = 0; i < 9; i++) {
    if (grid[8]![i] === null) grid[8]![i] = false;
    if (grid[i]![8] === null) grid[i]![8] = false;
  }
  for (let i = 0; i < 8; i++) {
    grid[8]![size - 1 - i] = false;
    grid[size - 1 - i]![8] = false;
  }
  grid[size - 8]![8] = true;
}

function maskBit(mask: number, r: number, c: number) {
  switch (mask) {
    case 0:
      return (r + c) % 2 === 0;
    case 1:
      return r % 2 === 0;
    case 2:
      return c % 3 === 0;
    case 3:
      return (r + c) % 3 === 0;
    case 4:
      return (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0;
    case 5:
      return ((r * c) % 2) + ((r * c) % 3) === 0;
    case 6:
      return (((r * c) % 2) + ((r * c) % 3)) % 2 === 0;
    default:
      return (((r + c) % 2) + ((r * c) % 3)) % 2 === 0;
  }
}

function placeData(grid: Cell[][], bytes: number[], mask: number) {
  const size = grid.length;
  const bits: number[] = [];
  for (const b of bytes) for (let i = 7; i >= 0; i--) bits.push((b >> i) & 1);
  let bit = 0;
  let upward = true;
  for (let col = size - 1; col > 0; col -= 2) {
    if (col === 6) col--;
    for (let i = 0; i < size; i++) {
      const row = upward ? size - 1 - i : i;
      for (const c of [col, col - 1]) {
        if (grid[row]![c] !== null) continue;
        const dark = (bits[bit++] ?? 0) === 1;
        grid[row]![c] = maskBit(mask, row, c) ? !dark : dark;
      }
    }
    upward = !upward;
  }
}

function formatBits(mask: number) {
  const data = (0b00 << 3) | mask; // ECC M
  let rem = data << 10;
  for (let i = 14; i >= 10; i--) {
    if ((rem >> i) & 1) rem ^= 0b10100110111 << (i - 10);
  }
  return ((data << 10) | rem) ^ 0b101010000010010;
}

function placeFormat(grid: Cell[][], mask: number) {
  const bits = formatBits(mask);
  const size = grid.length;
  const bit = (i: number) => ((bits >> i) & 1) === 1;
  for (let i = 0; i < 15; i++) {
    const on = bit(i);
    if (i < 6) grid[i]![8] = on;
    else if (i < 8) grid[i + 1]![8] = on;
    else grid[size - 15 + i]![8] = on;

    if (i < 8) grid[8]![size - i - 1] = on;
    else if (i < 9) grid[8]![15 - i] = on;
    else grid[8]![15 - i - 1] = on;
  }
  grid[size - 8]![8] = true;
}

function penalty(grid: boolean[][]) {
  const size = grid.length;
  let score = 0;
  const runScore = (line: boolean[]) => {
    let run = 1;
    let s = 0;
    for (let i = 1; i < line.length; i++) {
      if (line[i] === line[i - 1]) run++;
      else {
        if (run >= 5) s += 3 + (run - 5);
        run = 1;
      }
    }
    if (run >= 5) s += 3 + (run - 5);
    return s;
  };
  for (let r = 0; r < size; r++) score += runScore(grid[r]!);
  for (let c = 0; c < size; c++) score += runScore(grid.map((row) => row[c]!));
  for (let r = 0; r < size - 1; r++) {
    for (let c = 0; c < size - 1; c++) {
      const v = grid[r]![c];
      if (v === grid[r]![c + 1] && v === grid[r + 1]![c] && v === grid[r + 1]![c + 1]) score += 3;
    }
  }
  const pattern = [true, false, true, true, true, false, true];
  const hasPattern = (line: boolean[], i: number) => pattern.every((v, k) => line[i + k] === v);
  const finderLike = (line: boolean[]) => {
    let s = 0;
    for (let i = 0; i <= line.length - 7; i++) {
      if (!hasPattern(line, i)) continue;
      const left = line.slice(Math.max(0, i - 4), i);
      const right = line.slice(i + 7, i + 11);
      if (left.length === 4 && left.every((v) => !v)) s += 40;
      if (right.length === 4 && right.every((v) => !v)) s += 40;
    }
    return s;
  };
  for (let r = 0; r < size; r++) score += finderLike(grid[r]!);
  for (let c = 0; c < size; c++) score += finderLike(grid.map((row) => row[c]!));
  let dark = 0;
  for (const row of grid) for (const cell of row) if (cell) dark++;
  const pct = (dark * 100) / (size * size);
  score += Math.floor(Math.abs(pct - 50) / 5) * 10;
  return score;
}

function materialize(grid: Cell[][]) {
  return grid.map((row) => row.map((cell) => cell === true));
}

export function qrModules(text: string): boolean[][] {
  const bytes = new TextEncoder().encode(text);
  const spec = SPECS.find((s) => bytes.length <= capacity(s));
  if (!spec) throw new Error("Address is too long for a QR code.");
  const codewords = interleave(encodeData(bytes, spec), spec);
  let best: boolean[][] | null = null;
  let bestScore = Infinity;
  for (let mask = 0; mask < 8; mask++) {
    const grid = blank(sizeOf(spec.version));
    reserve(grid, spec.version);
    placeData(grid, codewords, mask);
    placeFormat(grid, mask);
    const done = materialize(grid);
    const score = penalty(done);
    if (score < bestScore) {
      bestScore = score;
      best = done;
    }
  }
  return best!;
}

export function qrSvg(text: string, module = 5) {
  const modules = qrModules(text);
  const quiet = 4;
  const size = modules.length + quiet * 2;
  const dim = size * module;
  let path = "";
  for (let r = 0; r < modules.length; r++) {
    for (let c = 0; c < modules[r]!.length; c++) {
      if (!modules[r]![c]) continue;
      path += `M${(c + quiet) * module} ${(r + quiet) * module}h${module}v${module}h-${module}z`;
    }
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${dim} ${dim}" width="${dim}" height="${dim}" shape-rendering="crispEdges" role="img" aria-label="Address QR code"><rect width="${dim}" height="${dim}" fill="#fff"/><path fill="#111" d="${path}"/></svg>`;
}
