// Coordinates and tables for the two-phase solver.
//
// The search does not work on the cube directly; it works on small numbers
// that summarise the cube, in the style of Kociemba's two-phase algorithm:
//   twist  - corner orientations, 0..2186 (base 3 over the first 7 corners)
//   flip   - edge orientations, 0..2047 (base 2 over the first 11 edges)
//   slice  - which positions hold the four middle-slice edges, 0..494
//            (the combination half of the FRtoBR coordinate, 0..11879)
//   slice24- the order of those four edges, 0..23 (the permutation half)
//   corner - the order of the first six corners, 0..20159
//   edge6  - the order of the first six edges, 0..20159
//   edgeA  - the order of the first three edges, 0..1319
//   edgeB  - the order of the next three edges, 0..1319
//   parity - whether the corner permutation is even or odd
//
// A permutation coordinate splits into a combination part (which slots hold
// the chosen cubies, ranked by the combinadic) and a permutation part (their
// order, ranked by the Lehmer code). The two parts are independent: the
// combination part of a coordinate after a move depends only on the old
// combination part, which is what makes the pruning tables below work.
//
// All tables are built at run time from the cube model, so the repository
// ships no tables at all.

import { Cube, MOVES18 } from './cube.mjs';

// ---------------------------------------------------------------- small helpers

const factorial = (n) => {
  let r = 1;
  for (let i = 2; i <= n; i++) r *= i;
  return r;
};

const choose = (n, k) => {
  if (k < 0 || k > n) return 0;
  if (k > n - k) k = n - k;
  let s = 1;
  for (let i = 0; i < k; i++) s = (s * (n - i)) / (i + 1);
  return s;
};

// ---------------------------------------------------------------- permutation coordinates
//
// get: index = combinationRank * k! + lehmerCode.
//   combinationRank: the combinadic rank of the sorted slot positions that
//   hold the chosen cubies: sum over the i-th chosen slot p (0-based) of
//   C(p, i+1). Ranges over 0..C(n,k)-1.
//   lehmerCode: for the chosen cubies in slot order, the factorial number
//   system rank of their order relative to the sorted chosen cubie ids.
// set: the inverse; cubies outside the chosen set are left as -1 (unspecified).

function permGet(perm, chosen, fromEnd = false) {
  const n = perm.length;
  const k = chosen.length;
  const inSet = new Uint8Array(n);
  for (const c of chosen) inSet[c] = 1;
  let comb = 0;
  let placed = 0;
  const order = [];
  if (fromEnd) {
    // Rank the combination from the end of the slots: the rank is 0 exactly
    // when the chosen cubies occupy the last k slots. That is what the slice
    // coordinate needs, so that slice 0 means "the slice edges are home".
    for (let j = n - 1; j >= 0; j--) {
      if (inSet[perm[j]]) {
        comb += choose(n - 1 - j, placed + 1);
        order.push(perm[j]);
        placed++;
      }
    }
    order.reverse(); // back to ascending slot order for the Lehmer code
  } else {
    for (let j = 0; j < n; j++) {
      if (inSet[perm[j]]) {
        comb += choose(j, placed + 1);
        order.push(perm[j]);
        placed++;
      }
    }
  }
  let lehmer = 0;
  const rest = chosen.slice();
  for (let i = 0; i < k; i++) {
    const at = rest.indexOf(order[i]);
    lehmer = lehmer * (k - i) + at;
    rest.splice(at, 1);
  }
  return comb * factorial(k) + lehmer;
}

function permSet(perm, chosen, index, fromEnd = false) {
  const n = perm.length;
  const k = chosen.length;
  const fact = factorial(k);
  let comb = (index / fact) | 0;
  let lehmer = index % fact;
  // Recover the combination from the combinadic, largest part first.
  const parts = new Array(k);
  let remaining = comb;
  for (let i = k; i >= 1; i--) {
    let p = i - 1;
    while (choose(p + 1, i) <= remaining) p++;
    parts[i - 1] = p;
    remaining -= choose(p, i);
  }
  // parts are ascending distances; from the end they are distances from the
  // last slot, so the slots they name run in the opposite order.
  const slots = fromEnd ? parts.map((q) => n - 1 - q).reverse() : parts;
  // Recover the order from the Lehmer code.
  const rest = chosen.slice();
  const order = new Array(k);
  for (let i = 0; i < k; i++) {
    const f = factorial(k - 1 - i);
    const at = (lehmer / f) | 0;
    lehmer %= f;
    order[i] = rest[at];
    rest.splice(at, 1);
  }
  for (let j = 0; j < n; j++) perm[j] = -1;
  for (let i = 0; i < k; i++) perm[slots[i]] = order[i];
  return perm;
}

// ---------------------------------------------------------------- orientation coordinates

function twistGet(cube) {
  let v = 0;
  for (let i = 0; i < 7; i++) v = 3 * v + cube.co[i];
  return v;
}

function twistSet(cube, v) {
  let sum = 0;
  for (let i = 6; i >= 0; i--) {
    cube.co[i] = v % 3;
    sum += cube.co[i];
    v = (v / 3) | 0;
  }
  cube.co[7] = (3 - (sum % 3)) % 3;
  return cube;
}

function flipGet(cube) {
  let v = 0;
  for (let i = 0; i < 11; i++) v = 2 * v + cube.eo[i];
  return v;
}

function flipSet(cube, v) {
  let sum = 0;
  for (let i = 10; i >= 0; i--) {
    cube.eo[i] = v % 2;
    sum += cube.eo[i];
    v = (v / 2) | 0;
  }
  cube.eo[11] = (2 - (sum % 2)) % 2;
  return cube;
}

function cornerParity(cube) {
  let s = 0;
  for (let i = 7; i >= 1; i--) {
    for (let j = i - 1; j >= 0; j--) if (cube.cp[j] > cube.cp[i]) s++;
  }
  return s % 2;
}

// ---------------------------------------------------------------- the coordinate set

export const N = {
  twist: 2187,
  flip: 2048,
  sliceCoord: 11880, // FRtoBR: 495 combinations x 24 orders
  slice: 495,
  slice24: 24,
  corner: 20160, // URFtoDLF
  edge6: 20160, // URtoDF
  edgeA: 1320, // URtoUL
  edgeB: 1320, // UBtoDF
};

const COORDS = {
  twist: { get: twistGet, set: twistSet, size: N.twist },
  flip: { get: flipGet, set: flipSet, size: N.flip },
  sliceCoord: {
    // Ranked from the end, so slice 0 is the solved arrangement (the four
    // slice edges in the last four slots) and the pruning tables measure the
    // distance to the subgroup.
    get: (c) => permGet(c.ep, [8, 9, 10, 11], true),
    set: (c, v) => permSet(c.ep, [8, 9, 10, 11], v, true),
    size: N.sliceCoord,
  },
  corner: {
    get: (c) => permGet(c.cp, [0, 1, 2, 3, 4, 5]),
    set: (c, v) => permSet(c.cp, [0, 1, 2, 3, 4, 5], v),
    size: N.corner,
  },
  edge6: {
    // Only meaningful inside the subgroup: there the six edges sit in the
    // eight upper/lower slots, so the combination part stays under 28 and
    // the index under 20160. Outside the subgroup this can exceed the table,
    // so the search never reads it there; it merges edgeA and edgeB instead.
    get: (c) => permGet(c.ep, [0, 1, 2, 3, 4, 5]),
    set: (c, v) => permSet(c.ep, [0, 1, 2, 3, 4, 5], v),
    size: N.edge6,
  },
  edgeA: {
    get: (c) => permGet(c.ep, [0, 1, 2]),
    set: (c, v) => permSet(c.ep, [0, 1, 2], v),
    size: N.edgeA,
  },
  edgeB: {
    get: (c) => permGet(c.ep, [3, 4, 5]),
    set: (c, v) => permSet(c.ep, [3, 4, 5], v),
    size: N.edgeB,
  },
};

/** The starting coordinates of a cube. */
export function startCoords(cube) {
  const fr = COORDS.sliceCoord.get(cube);
  return {
    twist: COORDS.twist.get(cube),
    flip: COORDS.flip.get(cube),
    sliceCoord: fr,
    slice: (fr / 24) | 0,
    slice24: fr % 24,
    corner: COORDS.corner.get(cube),
    edge6: COORDS.edge6.get(cube),
    edgeA: COORDS.edgeA.get(cube),
    edgeB: COORDS.edgeB.get(cube),
    parity: cornerParity(cube),
  };
}

// ---------------------------------------------------------------- tables

/** Phase 2's moves: U, U2, U', R2, F2, D, D2, D', L2, B2. */
export const MOVES2 = [0, 1, 2, 4, 7, 9, 10, 11, 13, 16];
const IN_MOVES2 = new Uint8Array(18);
for (const m of MOVES2) IN_MOVES2[m] = 1;
export const isPhase2Move = (m) => IN_MOVES2[m] === 1;

/** Parity after a move: a quarter turn is an odd corner permutation, a half turn even. */
export const parityAfter = (parity, m) => (m % 3 === 1 ? parity : parity ^ 1);

/**
 * The moves allowed after a move of face f: never the same face twice, and
 * for opposite faces only in the order U then D, R then L, F then B. This
 * keeps the search from trying the same position twice (U D and D U are the
 * same turn pair).
 */
function nextMoves(moves, last) {
  const out = [];
  for (const m of moves) {
    const face = (m / 3) | 0;
    if (last === 6 || (face !== last && face !== last - 3)) out.push(m);
  }
  return out;
}
export const NEXT1 = Array.from({ length: 7 }, (_, last) => nextMoves([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17], last));
export const NEXT2 = Array.from({ length: 7 }, (_, last) => nextMoves(MOVES2, last));

function moveTable(name) {
  const { get, set, size } = COORDS[name];
  const table = new Int32Array(size * 18);
  const cube = new Cube();
  for (let i = 0; i < size; i++) {
    // Reset to a clean cube, then set only this coordinate.
    cube.cp = [0, 1, 2, 3, 4, 5, 6, 7];
    cube.co = [0, 0, 0, 0, 0, 0, 0, 0];
    cube.ep = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
    cube.eo = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
    set(cube, i);
    for (let f = 0; f < 6; f++) {
      // Apply the quarter turn again and again: after 1, 2, 3 turns the cube
      // holds the quarter, half and counter-quarter moves; a 4th restores it.
      for (let p = 0; p < 3; p++) {
        cube.applyMove(MOVES18[f * 3]);
        table[i * 18 + f * 3 + p] = get(cube);
      }
      cube.applyMove(MOVES18[f * 3]);
    }
  }
  return table;
}

/** Breadth-first distances to 0 over a coordinate product. */
function pruningTable(size, moves, step) {
  const table = new Uint8Array(size).fill(255);
  table[0] = 0;
  let frontier = [0];
  for (let depth = 1; frontier.length > 0; depth++) {
    const next = [];
    for (const i of frontier) {
      for (const m of moves) {
        const j = step(i, m);
        if (table[j] === 255) {
          table[j] = depth;
          next.push(j);
        }
      }
    }
    frontier = next;
  }
  return table;
}

export const T = { ready: false };

/** Build every table once. */
export function initTables() {
  if (T.ready) return;
  T.twistM = moveTable('twist');
  T.flipM = moveTable('flip');
  T.sliceM = moveTable('sliceCoord');
  T.cornerM = moveTable('corner');
  T.edge6M = moveTable('edge6');
  T.edgeAM = moveTable('edgeA');
  T.edgeBM = moveTable('edgeB');
  // The six-edge coordinate inside the subgroup, merged from the two triples:
  // inside the subgroup both triples stay under 336, so the table is 336x336.
  // A pair that puts two edges in one slot cannot occur, and reads -1.
  T.merge = new Int32Array(336 * 336);
  {
    const a = new Cube();
    const b = new Cube();
    for (let x = 0; x < 336; x++) {
      for (let y = 0; y < 336; y++) {
        COORDS.edgeA.set(a, x);
        COORDS.edgeB.set(b, y);
        let bad = false;
        for (let i = 0; i < 8; i++) {
          if (a.ep[i] !== -1) {
            if (b.ep[i] !== -1) {
              bad = true;
              break;
            }
            b.ep[i] = a.ep[i];
          }
        }
        T.merge[x * 336 + y] = bad ? -1 : COORDS.edge6.get(b);
      }
    }
  }
  const all18 = Array.from({ length: 18 }, (_, m) => m);
  // Distance to the subgroup, by (orientation, slice) pairs.
  T.prTwistSlice = pruningTable(N.slice * N.twist, all18, (i, m) => {
    const slice = i % N.slice;
    const twist = (i / N.slice) | 0;
    return T.twistM[twist * 18 + m] * N.slice + ((T.sliceM[slice * 24 * 18 + m] / 24) | 0);
  });
  T.prFlipSlice = pruningTable(N.slice * N.flip, all18, (i, m) => {
    const slice = i % N.slice;
    const flip = (i / N.slice) | 0;
    return T.flipM[flip * 18 + m] * N.slice + ((T.sliceM[slice * 24 * 18 + m] / 24) | 0);
  });
  // Distance to solved inside the subgroup, by (corner or edge order, slice order, parity).
  T.prCornerSlice = pruningTable(N.slice24 * N.corner * 2, MOVES2, (i, m) => {
    const parity = i % 2;
    const slice24 = ((i / 2) | 0) % N.slice24;
    const c = (i / 2 / N.slice24) | 0;
    return (T.cornerM[c * 18 + m] * N.slice24 + T.sliceM[slice24 * 18 + m]) * 2 + parityAfter(parity, m);
  });
  T.prEdgeSlice = pruningTable(N.slice24 * N.edge6 * 2, MOVES2, (i, m) => {
    const parity = i % 2;
    const slice24 = ((i / 2) | 0) % N.slice24;
    const c = (i / 2 / N.slice24) | 0;
    return (T.edge6M[c * 18 + m] * N.slice24 + T.sliceM[slice24 * 18 + m]) * 2 + parityAfter(parity, m);
  });
  T.ready = true;
}

/** The six-edge coordinate of a subgroup state, from its two triples. */
export const mergeEdge6 = (edgeA, edgeB) => T.merge[edgeA * 336 + edgeB];

/** Lower bound on the moves still needed to reach the subgroup. */
export const distToSubgroup = (flip, twist, slice) =>
  Math.max(T.prFlipSlice[N.slice * flip + slice], T.prTwistSlice[N.slice * twist + slice]);

/** Lower bound on the phase-2 moves still needed from inside the subgroup. */
export const distInSubgroup = (edge6, corner, slice24, parity) =>
  Math.max(
    T.prEdgeSlice[(N.slice24 * edge6 + slice24) * 2 + parity],
    T.prCornerSlice[(N.slice24 * corner + slice24) * 2 + parity],
  );
