// The solver: Kociemba's two-phase algorithm, then an improvement search.
//
// Two searches share one idea. Phase 1 walks the cube to the subgroup
// <U, D, R2, F2, L2, B2> (twist and flip zero, the four middle-slice edges
// home); phase 2 finishes inside the subgroup, where only U, U2, U', R2, F2,
// D, D2, D', L2, B2 are allowed. Both phases are depth-first searches pruned
// by the tables in coords.mjs, and both count nodes, never the clock, so two
// runs on one cube always take the same path.
//
//   firstSolution: the first solution of at most 22 moves, found the cheap
//     way (phase-1 depth ascending, phase-2 depth ascending, stop at once).
//   improve: one depth-first walk of the phase-1 tree, trying phase 2 at
//     every subgroup node it meets, looking only for something shorter than
//     the best so far. The bound tightens each time a shorter solution turns
//     up, and a fixed node budget stops the walk.
//
// The same search runs on six views of the cube (three axes, each as itself
// and inverted) and keeps the shortest answer: the subgroup depends on which
// faces are up and down, so another axis often finds a shorter road home.

import { Cube, moveName, inverseMove, rotateCube, AXES } from './cube.mjs';
import {
  T, N, MOVES2, NEXT1, NEXT2, startCoords, distToSubgroup, distInSubgroup,
  parityAfter, mergeEdge6, initTables,
} from './coords.mjs';

const MAX_LEN = 22;

/**
 * Replay the phase-1 path to the subgroup coordinates phase 2 needs.
 * Returns { edge6, corner, slice24, parity } or null when the two edge
 * triples collide (impossible for a real subgroup state).
 */
function replayPhase2(sc, path, d1) {
  let corner = sc.corner;
  let edgeA = sc.edgeA;
  let edgeB = sc.edgeB;
  let sliceCoord = sc.sliceCoord;
  let parity = sc.parity;
  for (let i = 0; i < d1; i++) {
    const m = path[i];
    corner = T.cornerM[corner * 18 + m];
    edgeA = T.edgeAM[edgeA * 18 + m];
    edgeB = T.edgeBM[edgeB * 18 + m];
    sliceCoord = T.sliceM[sliceCoord * 18 + m];
    parity = parityAfter(parity, m);
  }
  const edge6 = mergeEdge6(edgeA, edgeB);
  if (edge6 < 0) return null;
  return { edge6, corner, slice24: sliceCoord % 24, parity };
}

/**
 * Phase 2: depth-first search inside the subgroup. Finds a solution of at
 * most `limit` moves past `depth`, returning its total length, or -1. The
 * search is iterative-deepened on the phase-2 depth, so the first answer it
 * returns for one endpoint is the shortest that endpoint allows. `cap` is a
 * node cap for this call; the shared counter `spent` counts every node.
 */
function phase2Search(path, depth, limit, edge6, corner, slice24, parity, last, cap, spent) {
  const d2min = distInSubgroup(edge6, corner, slice24, parity);
  for (let d2 = d2min; d2 <= limit; d2++) {
    const found = phase2Depth(path, depth, d2, edge6, corner, slice24, parity, last, cap, spent);
    if (found >= 0) return found;
    if (spent.used >= cap) return -1;
  }
  return -1;
}

function phase2Depth(path, depth, togo, edge6, corner, slice24, parity, last, cap, spent) {
  if (++spent.used > cap) return -1;
  if (distInSubgroup(edge6, corner, slice24, parity) === 0) return depth;
  if (togo === 0) return -1;
  if (distInSubgroup(edge6, corner, slice24, parity) > togo) return -1;
  const next = NEXT2[last];
  for (let k = 0; k < next.length; k++) {
    const m = next[k];
    path[depth] = m;
    const r = phase2Depth(
      path, depth + 1, togo - 1,
      T.edge6M[edge6 * 18 + m], T.cornerM[corner * 18 + m],
      T.sliceM[slice24 * 18 + m], parityAfter(parity, m), (m / 3) | 0, cap, spent,
    );
    if (r >= 0) return r;
    if (spent.used >= cap) return -1;
  }
  return -1;
}

/** The first solution of at most 22 moves, or null. `cap` bounds the nodes. */
export function firstSolution(sc, cap = 20000000) {
  const path = new Int8Array(32);
  let best = null;
  const spent = { used: 0 };
  let stop = false;

  function tryPhase2(d1) {
    const p2 = replayPhase2(sc, path, d1);
    if (p2 === null) return false;
    const last = d1 === 0 ? 6 : (path[d1 - 1] / 3) | 0;
    const found = phase2Search(path, d1, MAX_LEN - d1, p2.edge6, p2.corner, p2.slice24, p2.parity, last, cap, spent);
    if (spent.used >= cap) stop = true;
    if (found >= 0) {
      best = Array.from(path.subarray(0, found));
      return true;
    }
    return false;
  }

  function phase1(depth, togo, flip, twist, sliceCoord, last) {
    if (best !== null || stop) return;
    const slice = (sliceCoord / 24) | 0;
    const d = distToSubgroup(flip, twist, slice);
    if (d > togo) return;
    if (togo === 0) {
      if (d === 0) tryPhase2(depth);
      return;
    }
    const next = NEXT1[last];
    for (let k = 0; k < next.length; k++) {
      const m = next[k];
      path[depth] = m;
      phase1(depth + 1, togo - 1, T.flipM[flip * 18 + m], T.twistM[twist * 18 + m], T.sliceM[sliceCoord * 18 + m], (m / 3) | 0);
      if (best !== null || stop) return;
    }
  }

  for (let d1 = 0; d1 <= MAX_LEN && best === null && !stop; d1++) {
    phase1(0, d1, sc.flip, sc.twist, sc.sliceCoord, 6);
  }
  return best;
}

/**
 * Look for a solution shorter than `bestLen`. Phase-1 depth ascending: for
 * each depth d1 in turn, every phase-1 path of exactly that length is walked
 * and phase 2 is tried at each subgroup endpoint it reaches, with the phase-2
 * depth ascending from its lower bound while the total stays under the best.
 * Shallow depths are cheap and heavily pruned, so the search reaches the
 * depths where short solutions live before the node budget runs out. A
 * single depth-first walk would dive deep first and never get there.
 * Returns { moves, nodes } with the best found (or null).
 */
export function improve(sc, bestLen, budget, callCap = 4000, stats = null) {
  initTables();
  const path = new Int8Array(32);
  let best = null;
  let bestLenNow = bestLen;
  const spent = { used: 0 };
  let stop = false;
  if (stats) {
    stats.phase1Nodes = 0;
    stats.phase2Calls = 0;
    stats.phase2Nodes = 0;
    stats.g1Nodes = 0;
    stats.minTotalSeen = Infinity;
    stats.callCapped = 0;
    stats.d1Reached = -1;
  }

  function tryPhase2(d1) {
    const p2 = replayPhase2(sc, path, d1);
    if (p2 === null) return;
    const d2min = distInSubgroup(p2.edge6, p2.corner, p2.slice24, p2.parity);
    if (stats && d1 + d2min < stats.minTotalSeen) stats.minTotalSeen = d1 + d2min;
    if (d2min >= bestLenNow - d1) return;
    const lastFace = d1 === 0 ? 6 : (path[d1 - 1] / 3) | 0;
    const callSpent = { used: 0 };
    if (stats) stats.phase2Calls++;
    const found = phase2Search(
      path, d1, bestLenNow - 1 - d1, p2.edge6, p2.corner, p2.slice24, p2.parity,
      lastFace, callCap, callSpent,
    );
    if (stats) {
      stats.phase2Nodes += callSpent.used;
      if (callSpent.used >= callCap) stats.callCapped++;
    }
    spent.used += callSpent.used;
    if (spent.used > budget) stop = true;
    if (found >= 0 && found < bestLenNow) {
      best = Array.from(path.subarray(0, found));
      bestLenNow = found;
    }
  }

  function phase1(depth, togo, flip, twist, sliceCoord, last) {
    if (stop) return;
    if (++spent.used > budget) {
      stop = true;
      return;
    }
    if (stats) stats.phase1Nodes++;
    const slice = (sliceCoord / 24) | 0;
    const d = distToSubgroup(flip, twist, slice);
    if (d > togo) return;
    if (togo === 0) {
      if (d === 0) {
        if (stats) stats.g1Nodes++;
        tryPhase2(depth);
      }
      return;
    }
    const next = NEXT1[last];
    for (let k = 0; k < next.length; k++) {
      const m = next[k];
      path[depth] = m;
      phase1(depth + 1, togo - 1, T.flipM[flip * 18 + m], T.twistM[twist * 18 + m], T.sliceM[sliceCoord * 18 + m], (m / 3) | 0);
      if (stop) return;
    }
  }

  for (let d1 = 0; d1 < bestLenNow && !stop; d1++) {
    if (stats) stats.d1Reached = d1;
    phase1(0, d1, sc.flip, sc.twist, sc.sliceCoord, 6);
  }
  return { moves: best, nodes: spent.used };
}

/** Solve one cube (one view) with an improvement budget. Returns move numbers. */
export function solveView(cube, budget) {
  initTables();
  const sc = startCoords(cube);
  const first = firstSolution(sc);
  if (first === null) return { moves: null, nodes: 0, firstLen: null };
  let best = first;
  if (budget > 0 && best.length > 13) {
    const r = improve(sc, best.length, budget);
    if (r.moves !== null && r.moves.length < best.length) best = r.moves;
    return { moves: best, nodes: r.nodes, firstLen: first.length };
  }
  return { moves: best, nodes: 0, firstLen: first.length };
}

/**
 * Solve a cube from six views: three axes, each as itself and inverted.
 * The improvement budget is split evenly. Returns the shortest answer found.
 */
export function solveCube(cube, budgetPerView) {
  const views = [];
  for (let a = 0; a < 3; a++) {
    const { cube: rot, faceBack } = rotateCube(cube, AXES[a]);
    views.push({ cube: rot, back: (moves) => moves.map((m) => faceBack[(m / 3) | 0] * 3 + (m % 3)), invert: false });
    const inv = rot.inverse();
    views.push({ cube: inv, back: (moves) => moves.map((m) => faceBack[(m / 3) | 0] * 3 + (m % 3)).map(inverseMove).reverse(), invert: true });
  }
  // The unrotated, uninverted view first: it is the cheapest to get right.
  const ordered = [views[0], views[1], views[2], views[3], views[4], views[5]];
  let best = null;
  let totalNodes = 0;
  let firstLen = null;
  for (const v of ordered) {
    const r = solveView(v.cube, budgetPerView);
    totalNodes += r.nodes;
    if (r.moves === null) continue;
    if (firstLen === null) firstLen = r.firstLen;
    const mapped = v.back(r.moves);
    if (best === null || mapped.length < best.length) best = mapped;
  }
  return { moves: best, nodes: totalNodes, firstLen };
}
