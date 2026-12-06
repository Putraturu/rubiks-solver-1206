import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const FACE_ORDER = 'URFDLB';
const OPPOSITE = [3, 4, 5, 0, 1, 2];
const P2_MOVES = [0, 1, 2, 9, 10, 11, 4, 7, 13, 16];
const P2_REVERSED = [16, 13, 7, 4, 11, 10, 9, 2, 1, 0];
const ONE_FORWARD = Array.from({ length: 18 }, (_, i) => i);
const ONE_REVERSED = Array.from({ length: 18 }, (_, i) => 17 - i);
const FACT = [1, 1, 2, 6, 24, 120, 720, 5040, 40320];

const CORNER_SLOTS = [
  [8, 9, 20], [6, 18, 38], [0, 36, 47], [2, 45, 11],
  [29, 26, 15], [27, 44, 24], [33, 53, 42], [35, 17, 51],
];
const EDGE_SLOTS = [
  [5, 10], [7, 19], [3, 37], [1, 46], [32, 16], [28, 25],
  [30, 43], [34, 52], [23, 12], [21, 41], [50, 39], [48, 14],
];
const CORNER_LABELS = ['URF', 'UFL', 'ULB', 'UBR', 'DFR', 'DLF', 'DBL', 'DRB'];
const EDGE_LABELS = ['UR', 'UF', 'UL', 'UB', 'DR', 'DF', 'DL', 'DB', 'FR', 'FL', 'BL', 'BR'];

const QUARTERS = [
  { cp: [3, 0, 1, 2, 4, 5, 6, 7], co: [0, 0, 0, 0, 0, 0, 0, 0],
    ep: [3, 0, 1, 2, 4, 5, 6, 7, 8, 9, 10, 11], eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
  { cp: [4, 1, 2, 0, 7, 5, 6, 3], co: [2, 0, 0, 1, 1, 0, 0, 2],
    ep: [8, 1, 2, 3, 11, 5, 6, 7, 4, 9, 10, 0], eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
  { cp: [1, 5, 2, 3, 0, 4, 6, 7], co: [1, 2, 0, 0, 2, 1, 0, 0],
    ep: [0, 9, 2, 3, 4, 8, 6, 7, 1, 5, 10, 11], eo: [0, 1, 0, 0, 0, 1, 0, 0, 1, 1, 0, 0] },
  { cp: [0, 1, 2, 3, 5, 6, 7, 4], co: [0, 0, 0, 0, 0, 0, 0, 0],
    ep: [0, 1, 2, 3, 5, 6, 7, 4, 8, 9, 10, 11], eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
  { cp: [0, 2, 6, 3, 4, 1, 5, 7], co: [0, 1, 2, 0, 0, 2, 1, 0],
    ep: [0, 1, 10, 3, 4, 5, 9, 7, 8, 2, 6, 11], eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
  { cp: [0, 1, 3, 7, 4, 5, 2, 6], co: [0, 0, 1, 2, 0, 0, 2, 1],
    ep: [0, 1, 2, 11, 4, 5, 6, 10, 8, 9, 3, 7], eo: [0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 1, 1] },
];

function combine(a, b) {
  const cp = new Int8Array(8), co = new Int8Array(8);
  for (let to = 0; to < 8; to++) {
    const from = b.cp[to];
    cp[to] = a.cp[from];
    co[to] = (a.co[from] + b.co[to]) % 3;
  }
  const ep = new Int8Array(12), eo = new Int8Array(12);
  for (let to = 0; to < 12; to++) {
    const from = b.ep[to];
    ep[to] = a.ep[from];
    eo[to] = (a.eo[from] + b.eo[to]) & 1;
  }
  return { cp, co, ep, eo };
}

function buildMoveCubies() {
  const out = new Array(18);
  for (let face = 0; face < 6; face++) {
    let state = {
      cp: Int8Array.from({ length: 8 }, (_, i) => i), co: new Int8Array(8),
      ep: Int8Array.from({ length: 12 }, (_, i) => i), eo: new Int8Array(12),
    };
    const q = QUARTERS[face];
    const qc = {
      cp: Int8Array.from(q.cp), co: Int8Array.from(q.co),
      ep: Int8Array.from(q.ep), eo: Int8Array.from(q.eo),
    };
    for (let power = 0; power < 3; power++) {
      state = combine(state, qc);
      out[face * 3 + power] = state;
    }
  }
  return out;
}

function encodeTwist(co) {
  let c = 0;
  for (let i = 0; i < 7; i++) c = c * 3 + co[i];
  return c;
}

function decodeTwist(code) {
  const co = new Int8Array(8);
  let rest = code, sum = 0;
  for (let i = 6; i >= 0; i--) {
    co[i] = rest % 3;
    sum += co[i];
    rest = (rest / 3) | 0;
  }
  co[7] = (3 - (sum % 3)) % 3;
  return co;
}

function encodeFlip(eo) {
  let e = 0;
  for (let i = 0; i < 11; i++) e = e * 2 + eo[i];
  return e;
}

function decodeFlip(code) {
  const eo = new Int8Array(12);
  let rest = code, sum = 0;
  for (let i = 10; i >= 0; i--) {
    eo[i] = rest & 1;
    sum += eo[i];
    rest >>= 1;
  }
  eo[11] = sum & 1;
  return eo;
}

function rankPerm(a, n) {
  let r = 0;
  for (let i = 0; i < n; i++) {
    let smaller = 0;
    for (let j = i + 1; j < n; j++) if (a[j] < a[i]) smaller++;
    r = r * (n - i) + smaller;
  }
  return r;
}

function unrankPerm(code, n) {
  const digits = new Int8Array(n);
  let rest = code;
  for (let i = 0; i < n; i++) {
    const f = FACT[n - 1 - i];
    digits[i] = (rest / f) | 0;
    rest %= f;
  }
  const available = new Int8Array(n);
  for (let i = 0; i < n; i++) available[i] = i;
  const out = new Int8Array(n);
  let count = n;
  for (let i = 0; i < n; i++) {
    const d = digits[i];
    out[i] = available[d];
    for (let k = d; k < count - 1; k++) available[k] = available[k + 1];
    count--;
  }
  return out;
}

function parseFacelets(text) {
  if (typeof text !== 'string' || text.length !== 54) return null;
  const cp = new Int8Array(8), co = new Int8Array(8);
  const ep = new Int8Array(12), eo = new Int8Array(12);
  const usedCorners = new Uint8Array(8), usedEdges = new Uint8Array(12);
  for (let i = 0; i < 8; i++) {
    const slot = CORNER_SLOTS[i];
    let ori = 0;
    while (ori < 3 && text[slot[ori]] !== 'U' && text[slot[ori]] !== 'D') ori++;
    if (ori === 3) return null;
    const label = text[slot[ori]] + text[slot[(ori + 1) % 3]] + text[slot[(ori + 2) % 3]];
    const j = CORNER_LABELS.indexOf(label);
    if (j < 0 || usedCorners[j]) return null;
    usedCorners[j] = 1;
    cp[i] = j;
    co[i] = ori;
  }
  for (let i = 0; i < 12; i++) {
    const a = text[EDGE_SLOTS[i][0]], b = text[EDGE_SLOTS[i][1]];
    let j = EDGE_LABELS.indexOf(a + b), o = 0;
    if (j < 0) {
      j = EDGE_LABELS.indexOf(b + a);
      o = 1;
    }
    if (j < 0 || usedEdges[j]) return null;
    usedEdges[j] = 1;
    ep[i] = j;
    eo[i] = o;
  }
  return { cp, co, ep, eo };
}

const stateStack = [];
for (let depth = 0; depth <= 14; depth++) {
  stateStack.push({
    cp: new Int8Array(8), co: new Int8Array(8),
    ep: new Int8Array(12), eo: new Int8Array(12),
  });
}

function writeChild(src, move, moves, dst) {
  const m = moves[move];
  for (let to = 0; to < 8; to++) {
    const from = m.cp[to];
    dst.cp[to] = src.cp[from];
    dst.co[to] = (src.co[from] + m.co[to]) % 3;
  }
  for (let to = 0; to < 12; to++) {
    const from = m.ep[to];
    dst.ep[to] = src.ep[from];
    dst.eo[to] = (src.eo[from] + m.eo[to]) & 1;
  }
}

function fillQueueTwist(dist, goal, queue, twMove, slMove) {
  dist[goal] = 0;
  queue[0] = goal;
  let head = 0, tail = 1;
  while (head < tail) {
    const idx = queue[head++];
    const tw = (idx / 495) | 0;
    const sl = idx - tw * 495;
    const nd = dist[idx] + 1;
    const twBase = tw * 18, slBase = sl * 18;
    for (let m = 0; m < 18; m++) {
      const next = twMove[twBase + m] * 495 + slMove[slBase + m];
      if (dist[next] === 255) {
        dist[next] = nd;
        queue[tail++] = next;
      }
    }
  }
}

function fillQueueFlip(dist, goal, queue, flMove, slMove) {
  dist[goal] = 0;
  queue[0] = goal;
  let head = 0, tail = 1;
  while (head < tail) {
    const idx = queue[head++];
    const fl = (idx / 495) | 0;
    const sl = idx - fl * 495;
    const nd = dist[idx] + 1;
    const flBase = fl * 18, slBase = sl * 18;
    for (let m = 0; m < 18; m++) {
      const next = flMove[flBase + m] * 495 + slMove[slBase + m];
      if (dist[next] === 255) {
        dist[next] = nd;
        queue[tail++] = next;
      }
    }
  }
}

function fillQueueTwistFlip(dist, goal, queue, twMove, flMove) {
  dist[goal] = 0;
  queue[0] = goal;
  let head = 0, tail = 1;
  while (head < tail) {
    const idx = queue[head++];
    const tw = (idx / 2048) | 0;
    const fl = idx - tw * 2048;
    const nd = dist[idx] + 1;
    const twBase = tw * 18, flBase = fl * 18;
    for (let m = 0; m < 18; m++) {
      const next = twMove[twBase + m] * 2048 + flMove[flBase + m];
      if (dist[next] === 255) {
        dist[next] = nd;
        queue[tail++] = next;
      }
    }
  }
}

function fillQueuePhase2(dist, queue, permMove, spMove) {
  dist[0] = 0;
  queue[0] = 0;
  let head = 0, tail = 1;
  while (head < tail) {
    const idx = queue[head++];
    const perm = (idx / 24) | 0;
    const sp = idx - perm * 24;
    const nd = dist[idx] + 1;
    const permBase = perm * 10, spBase = sp * 10;
    for (let j = 0; j < 10; j++) {
      const next = permMove[permBase + j] * 24 + spMove[spBase + j];
      if (dist[next] === 255) {
        dist[next] = nd;
        queue[tail++] = next;
      }
    }
  }
}

function buildTables() {
  const moves = buildMoveCubies();
  const combMask = new Int32Array(495);
  const maskToComb = new Int16Array(4096).fill(-1);
  let count = 0;
  for (let a = 0; a < 9; a++) {
    for (let b = a + 1; b < 10; b++) {
      for (let c = b + 1; c < 11; c++) {
        for (let d = c + 1; d < 12; d++) {
          const mask = (1 << a) | (1 << b) | (1 << c) | (1 << d);
          combMask[count] = mask;
          maskToComb[mask] = count;
          count++;
        }
      }
    }
  }
  const goalSlice = maskToComb[0xf00];

  const twMove = new Uint16Array(2187 * 18);
  for (let tw = 0; tw < 2187; tw++) {
    const co = decodeTwist(tw);
    for (let m = 0; m < 18; m++) {
      const q = moves[m];
      const next = new Int8Array(8);
      for (let to = 0; to < 8; to++) next[to] = (co[q.cp[to]] + q.co[to]) % 3;
      twMove[tw * 18 + m] = encodeTwist(next);
    }
  }

  const flMove = new Uint16Array(2048 * 18);
  for (let fl = 0; fl < 2048; fl++) {
    const eo = decodeFlip(fl);
    for (let m = 0; m < 18; m++) {
      const q = moves[m];
      const next = new Int8Array(12);
      for (let to = 0; to < 12; to++) next[to] = (eo[q.ep[to]] + q.eo[to]) & 1;
      flMove[fl * 18 + m] = encodeFlip(next);
    }
  }

  const slMove = new Uint16Array(495 * 18);
  for (let sl = 0; sl < 495; sl++) {
    const mask = combMask[sl];
    for (let m = 0; m < 18; m++) {
      const ep = moves[m].ep;
      let next = 0;
      for (let to = 0; to < 12; to++) if (mask & (1 << ep[to])) next |= 1 << to;
      slMove[sl * 18 + m] = maskToComb[next];
    }
  }

  const cpMove = new Uint16Array(40320 * 10);
  const epMove = new Uint16Array(40320 * 10);
  const spMove = new Uint8Array(24 * 10);
  for (let j = 0; j < 10; j++) {
    const q = moves[P2_MOVES[j]];
    for (let r = 0; r < 40320; r++) {
      const cp = unrankPerm(r, 8);
      const nextCp = new Int8Array(8);
      for (let to = 0; to < 8; to++) nextCp[to] = cp[q.cp[to]];
      cpMove[r * 10 + j] = rankPerm(nextCp, 8);
      const ep = unrankPerm(r, 8);
      const nextEp = new Int8Array(8);
      for (let to = 0; to < 8; to++) nextEp[to] = ep[q.ep[to]];
      epMove[r * 10 + j] = rankPerm(nextEp, 8);
    }
    for (let r = 0; r < 24; r++) {
      const sp = unrankPerm(r, 4);
      const nextSp = new Int8Array(4);
      for (let k = 0; k < 4; k++) nextSp[k] = sp[q.ep[8 + k] - 8];
      spMove[r * 10 + j] = rankPerm(nextSp, 4);
    }
  }

  const twSl = new Uint8Array(2187 * 495).fill(255);
  fillQueueTwist(twSl, goalSlice, new Int32Array(2187 * 495), twMove, slMove);
  const flSl = new Uint8Array(2048 * 495).fill(255);
  fillQueueFlip(flSl, goalSlice, new Int32Array(2048 * 495), flMove, slMove);
  const twFl = new Uint8Array(2187 * 2048).fill(255);
  fillQueueTwistFlip(twFl, 0, new Int32Array(2187 * 2048), twMove, flMove);
  const cpSp = new Uint8Array(40320 * 24).fill(255);
  fillQueuePhase2(cpSp, new Int32Array(40320 * 24), cpMove, spMove);
  const epSp = new Uint8Array(40320 * 24).fill(255);
  fillQueuePhase2(epSp, new Int32Array(40320 * 24), epMove, spMove);

  return { moves, maskToComb, twMove, flMove, slMove, cpMove, epMove, spMove, twSl, flSl, twFl, cpSp, epSp };
}

let tableCache = null;
function getTables() {
  if (tableCache === null) tableCache = buildTables();
  return tableCache;
}

let nodeCount = 0;
const nodeBudget = 12000000;
let activeLimit = nodeBudget;
let aborted = false;
let localStop = false;
let candidateFull = false;
let candidateNodeStart = 0;
const candidateNodeCap = 250000;
const candidateLimit = 100000;
let bestSequence = null;
let bestLength = Infinity;
let bestPhaseTwo = null;
let orderOne = ONE_FORWARD;
let orderTwo = P2_MOVES;
const pathOne = [];
const pathTwo = [];
const candidates = [];
const seenCandidates = new Set();
let minPhaseOneDepth = -1;

function searchPhaseTwo(T, cp, ep, sp, remaining, lastFace, atRoot) {
  if (localStop || aborted) return false;
  const h = Math.max(T.cpSp[cp * 24 + sp], T.epSp[ep * 24 + sp]);
  if (h > remaining) return false;
  if (remaining === 0) {
    if (h !== 0) return false;
    if (bestPhaseTwo === null || pathTwo.length < bestPhaseTwo.length) bestPhaseTwo = pathTwo.slice();
    return true;
  }
  for (let k = 0; k < 10; k++) {
    const move = orderTwo[k];
    const face = (move / 3) | 0;
    if (face === lastFace && !atRoot) continue;
    if (lastFace >= 0 && OPPOSITE[face] === lastFace && face < lastFace) continue;
    nodeCount++;
    if (nodeCount >= activeLimit) {
      aborted = true;
      return false;
    }
    if (nodeCount - candidateNodeStart >= candidateNodeCap) {
      localStop = true;
      return false;
    }
    pathTwo.push(move);
    if (searchPhaseTwo(T, T.cpMove[cp * 10 + k], T.epMove[ep * 10 + k], T.spMove[sp * 10 + k], remaining - 1, face, false)) return true;
    pathTwo.pop();
    if (localStop || aborted) return false;
  }
  return false;
}

function collectCandidate(T, state, lastFace) {
  const cp = rankPerm(state.cp, 8);
  const ep = rankPerm(state.ep, 8);
  const slicePieces = new Int8Array(4);
  for (let k = 0; k < 4; k++) slicePieces[k] = state.ep[8 + k] - 8;
  const sp = rankPerm(slicePieces, 4);
  const key = (((cp * 40320 + ep) * 24 + sp) * 7 + lastFace + 1);
  if (seenCandidates.has(key)) return;
  seenCandidates.add(key);
  candidates.push({ cp, ep, sp, lastFace, moves: pathOne.slice() });
  if (candidates.length >= candidateLimit) candidateFull = true;
}

function processCandidates(T) {
  for (const cand of candidates) {
    if (aborted) break;
    if (cand.moves.length >= bestLength) continue;
    const limit = Math.min(18, bestLength - cand.moves.length - 1);
    const h2 = Math.max(T.cpSp[cand.cp * 24 + cand.sp], T.epSp[cand.ep * 24 + cand.sp]);
    if (h2 > limit) continue;
    localStop = false;
    candidateNodeStart = nodeCount;
    bestPhaseTwo = null;
    for (let d2 = h2; d2 <= limit; d2++) {
      pathTwo.length = 0;
      const found = searchPhaseTwo(T, cand.cp, cand.ep, cand.sp, d2, cand.lastFace, true);
      localStop = false;
      if (found) {
        const combined = mergeMoves(cand.moves.concat(bestPhaseTwo));
        if (combined.length < bestLength) {
          bestSequence = combined;
          bestLength = combined.length;
        }
        break;
      }
      if (aborted) break;
    }
  }
  localStop = false;
}

function searchPhaseOne(T, tw, fl, sl, remaining, lastFace, state) {
  if (aborted || candidateFull) return;
  const h = Math.max(T.twSl[tw * 495 + sl], T.flSl[fl * 495 + sl], T.twFl[tw * 2048 + fl]);
  if (h > remaining) return;
  if (remaining === 0) {
    if (h === 0) collectCandidate(T, state, lastFace);
    return;
  }
  for (let k = 0; k < 18; k++) {
    const move = orderOne[k];
    const face = (move / 3) | 0;
    if (face === lastFace) continue;
    if (lastFace >= 0 && OPPOSITE[face] === lastFace && face < lastFace) continue;
    nodeCount++;
    if (nodeCount >= activeLimit) {
      aborted = true;
      return;
    }
    pathOne.push(move);
    const child = stateStack[pathOne.length];
    writeChild(state, move, T.moves, child);
    searchPhaseOne(T, T.twMove[tw * 18 + move], T.flMove[fl * 18 + move], T.slMove[sl * 18 + move], remaining - 1, face, child);
    pathOne.pop();
    if (aborted || candidateFull) return;
  }
}

function mergeMoves(sequence) {
  const out = [];
  for (const move of sequence) {
    const prev = out[out.length - 1];
    if (prev !== undefined && ((prev / 3) | 0) === ((move / 3) | 0)) {
      const turns = (prev % 3) + (move % 3) + 2;
      out.pop();
      if (turns % 4 !== 0) out.push(((move / 3) | 0) * 3 + (turns % 4) - 1);
    } else {
      out.push(move);
    }
  }
  return out;
}

function moveName(move) {
  return FACE_ORDER[(move / 3) | 0] + ['', '2', "'"][move % 3];
}

function searchPass(T, tw, fl, sl, firstOrder, secondOrder) {
  orderOne = firstOrder;
  orderTwo = secondOrder;
  minPhaseOneDepth = -1;
  for (let d1 = 0; d1 <= 12; d1++) {
    if (aborted) break;
    if (d1 + 1 >= bestLength) break;
    if (minPhaseOneDepth >= 0 && d1 > minPhaseOneDepth + 2) break;
    candidateFull = false;
    candidates.length = 0;
    seenCandidates.clear();
    pathOne.length = 0;
    searchPhaseOne(T, tw, fl, sl, d1, -1, stateStack[0]);
    if (candidates.length === 0) continue;
    if (minPhaseOneDepth < 0) minPhaseOneDepth = d1;
    processCandidates(T);
  }
}

export function solveCube(facelets) {
  const T = getTables();
  const start = parseFacelets(facelets);
  if (start === null) return '';
  let mask = 0;
  for (let i = 0; i < 12; i++) if (start.ep[i] >= 8) mask |= 1 << i;
  const tw = encodeTwist(start.co), fl = encodeFlip(start.eo), sl = T.maskToComb[mask];
  stateStack[0].cp.set(start.cp);
  stateStack[0].co.set(start.co);
  stateStack[0].ep.set(start.ep);
  stateStack[0].eo.set(start.eo);
  nodeCount = 0;
  aborted = false;
  localStop = false;
  bestSequence = null;
  bestLength = Infinity;
  activeLimit = nodeBudget;
  searchPass(T, tw, fl, sl, ONE_FORWARD, P2_MOVES);
  activeLimit = nodeBudget;
  if (!aborted && bestSequence !== null) {
    searchPass(T, tw, fl, sl, ONE_REVERSED, P2_REVERSED);
  }
  if (bestSequence === null) {
    nodeCount = 0;
    aborted = false;
    activeLimit = 30000000;
    searchPass(T, tw, fl, sl, ONE_FORWARD, P2_MOVES);
  }
  return bestSequence === null ? '' : bestSequence.map(moveName).join(' ');
}

const invokedDirectly = typeof process.argv[1] === 'string' && /main\.ts$/.test(process.argv[1]);
if (invokedDirectly) {
  const inputDir = process.env.MAKEFUN_INPUT_DIR ?? '/input';
  const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
  for (const id of readdirSync(inputDir).sort()) {
    const text = readFileSync(join(inputDir, id, 'cube.txt'), 'utf8');
    mkdirSync(join(outputDir, id), { recursive: true });
    writeFileSync(join(outputDir, id, 'solution.txt'), solveCube(text.trim()) + '\n');
  }
}
