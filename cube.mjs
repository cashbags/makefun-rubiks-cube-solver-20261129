// Cube model for the Rubik's Cube solver entry.
//
// Written from scratch for this entry. The geometry below is derived from the
// 3D coordinates of the 54 facelets, not copied from any existing cube library:
// every cubie slot, every facelet of every slot, and every face turn is computed
// from the position of a facelet in space and the direction its face points.
//
// A facelet string is Kociemba's order: faces U, R, F, D, L, B, nine facelets
// each, read row by row as the face is seen from outside the cube, U up for the
// side faces, F at the bottom of U's picture and F at the top of D's. A move is
// a face letter, optionally followed by 2 (half turn) or ' (counter-clockwise
// quarter turn); each counts one move in the half-turn metric.

export const FACES = 'URFDLB';

// ---------------------------------------------------------------- 3D geometry
//
// A facelet is a unit square on the cube surface. Its centre has integer
// coordinates (x, y, z) with each component -1, 0 or +1, and its outward normal
// is one of the six axis directions. For a face seen from outside, with the
// picture's up direction as the rules state, row 0 is the top row and column 0
// the left column. The six faces, derived by working out where "up" and
// "right" point for a viewer standing outside each face:
//
//   U: viewer above, F at the bottom of the picture  -> (col-1, +1, row-1)
//   D: viewer below, F at the top of the picture    -> (col-1, -1, 1-row)
//   F: viewer in front, U up                        -> (col-1, 1-row, +1)
//   B: viewer behind, U up                          -> (1-col, 1-row, -1)
//   R: viewer at the right, U up                    -> (+1, 1-row, 1-col)
//   L: viewer at the left, U up                     -> (-1, 1-row, col-1)

const FACE_POS = [
  (r, c) => [c - 1, 1, r - 1], // U
  (r, c) => [1, 1 - r, 1 - c], // R
  (r, c) => [c - 1, 1 - r, 1], // F
  (r, c) => [c - 1, -1, 1 - r], // D
  (r, c) => [-1, 1 - r, c - 1], // L
  (r, c) => [1 - c, 1 - r, -1], // B
];
const FACE_NORMAL = [
  [0, 1, 0], [1, 0, 0], [0, 0, 1], [0, -1, 0], [-1, 0, 0], [0, 0, -1],
];

/** Position and normal of facelet i, as [x, y, z, nx, ny, nz]. */
function faceletGeom(i) {
  const face = (i / 9) | 0;
  const rest = i % 9;
  const p = FACE_POS[face]((rest / 3) | 0, rest % 3);
  const n = FACE_NORMAL[face];
  return [p[0], p[1], p[2], n[0], n[1], n[2]];
}

const GEOM = Array.from({ length: 54 }, (_, i) => faceletGeom(i));
const GEOM_KEY = new Map(GEOM.map((g, i) => [g.join(','), i]));

/** Index of the facelet at position p with normal n. */
function faceletAt(p, n) {
  return GEOM_KEY.get([p[0], p[1], p[2], n[0], n[1], n[2]].join(','));
}

/** Rotate vector v by +90 degrees about the named axis (right-hand rule). */
function rot90(v, axis, sign) {
  const [x, y, z] = v;
  if (axis === 0) return sign > 0 ? [x, -z, y] : [x, z, -y]; // about X
  if (axis === 1) return sign > 0 ? [z, y, -x] : [-z, y, x]; // about Y
  return sign > 0 ? [-y, x, z] : [y, -x, z]; // about Z
}

/**
 * The facelet permutation of a clockwise quarter turn of `face`, as seen
 * looking at that face: a clockwise turn seen from outside is a +90 degree
 * rotation about the face's outward normal (right-hand rule: a positive
 * rotation looks clockwise to a viewer standing on the normal's tip looking
 * back toward the origin). perm[i] is the facelet the sticker at i moves to.
 */
function quarterTurnPerm(face) {
  const n = FACE_NORMAL[face];
  const axis = n[0] !== 0 ? 0 : n[1] !== 0 ? 1 : 2;
  // A positive rotation about n looks counter-clockwise to a viewer standing
  // on the tip of n looking back at the origin, which is exactly where the
  // viewer outside this face stands; a clockwise turn is therefore negative.
  const sign = -n[axis];
  const perm = new Array(54);
  for (let i = 0; i < 54; i++) {
    const g = GEOM[i];
    // Only the layer of this face turns; every other facelet stays put.
    if (g[axis] !== n[axis]) {
      perm[i] = i;
      continue;
    }
    const p2 = rot90([g[0], g[1], g[2]], axis, sign);
    const n2 = rot90([g[3], g[4], g[5]], axis, sign);
    perm[i] = faceletAt(p2, n2);
  }
  return perm;
}

// ---------------------------------------------------------------- cubie slots
//
// A corner slot is a position with all three coordinates +-1; an edge slot has
// exactly one coordinate 0. The slot's facelets are the facelets sitting at
// that position, one per axis. A slot lists its facelets in canonical order:
// the facelet on the U/D axis first (the primary facelet), then the others in
// a fixed order, so a cubie's orientation is the offset of its primary-coloured
// facelet inside that list.

function slotFacelets(pos) {
  const out = [];
  for (let a = 0; a < 3; a++) {
    if (pos[a] === 0) continue;
    const n = [0, 0, 0];
    n[a] = pos[a];
    out.push(faceletAt(pos, n));
  }
  return out;
}

// Corners: U layer then D layer, each in +x+z, +x-z, -x-z, -x+z order.
export const CORNER_POS = [
  [1, 1, 1], [1, 1, -1], [-1, 1, -1], [-1, 1, 1],
  [1, -1, 1], [1, -1, -1], [-1, -1, -1], [-1, -1, 1],
];
// Edges: U ring, D ring, middle ring.
export const EDGE_POS = [
  [1, 1, 0], [0, 1, 1], [-1, 1, 0], [0, 1, -1],
  [1, -1, 0], [0, -1, 1], [-1, -1, 0], [0, -1, -1],
  [1, 0, 1], [-1, 0, 1], [-1, 0, -1], [1, 0, -1],
];

const CORNER_FACELETS = CORNER_POS.map((p) => {
  const fs = slotFacelets(p);
  // Primary facelet first (the one whose normal is on the U/D axis), then the
  // other two in cyclic order around the corner: the triple
  // (primary, second, third) must be left-handed (determinant -1), so that a
  // twist of +1 always means the same physical rotation for every corner.
  fs.sort((a, b) => {
    const pa = GEOM[a][4] !== 0 ? 0 : 1;
    const pb = GEOM[b][4] !== 0 ? 0 : 1;
    return pa - pb || a - b;
  });
  const pn = GEOM[fs[0]].slice(3);
  const n1 = GEOM[fs[1]].slice(3);
  const n2 = GEOM[fs[2]].slice(3);
  const cross = [n1[1] * n2[2] - n1[2] * n2[1], n1[2] * n2[0] - n1[0] * n2[2], n1[0] * n2[1] - n1[1] * n2[0]];
  const det = pn[0] * cross[0] + pn[1] * cross[1] + pn[2] * cross[2];
  if (det === 1) {
    const t = fs[1];
    fs[1] = fs[2];
    fs[2] = t;
  }
  return fs;
});
const EDGE_FACELETS = EDGE_POS.map((p) => {
  const fs = slotFacelets(p);
  // Primary facelet first: U/D when the edge has one, else F/B.
  fs.sort((a, b) => {
    const rank = (i) => (GEOM[i][4] !== 0 ? 0 : GEOM[i][5] !== 0 ? 1 : 2);
    return rank(a) - rank(b) || a - b;
  });
  return fs;
});

/** The colours of the cubie that belongs in a slot, in canonical facelet order. */
function slotColours(facelets) {
  return facelets.map((i) => FACES[(i / 9) | 0]).join('');
}
const CORNER_COLOURS = CORNER_FACELETS.map(slotColours);
const EDGE_COLOURS = EDGE_FACELETS.map(slotColours);
const CORNER_BY_COLOURS = new Map(CORNER_COLOURS.map((c, i) => [[...c].sort().join(''), i]));
const EDGE_BY_COLOURS = new Map(EDGE_COLOURS.map((c, i) => [[...c].sort().join(''), i]));

// ---------------------------------------------------------------- the cube

/** A cube in cubie form: cp/co for the 8 corners, ep/eo for the 12 edges. */
export class Cube {
  constructor(o) {
    this.cp = o ? o.cp.slice() : [0, 1, 2, 3, 4, 5, 6, 7];
    this.co = o ? o.co.slice() : [0, 0, 0, 0, 0, 0, 0, 0];
    this.ep = o ? o.ep.slice() : [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
    this.eo = o ? o.eo.slice() : [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
  }

  clone() {
    return new Cube(this);
  }

  /** Compose this cube with move m (m.cp[to] is the source slot of the cubie now at to). */
  applyMove(m) {
    const cp = new Array(8);
    const co = new Array(8);
    for (let to = 0; to < 8; to++) {
      const from = m.cp[to];
      cp[to] = this.cp[from];
      co[to] = (this.co[from] + m.co[to]) % 3;
    }
    const ep = new Array(12);
    const eo = new Array(12);
    for (let to = 0; to < 12; to++) {
      const from = m.ep[to];
      ep[to] = this.ep[from];
      eo[to] = (this.eo[from] + m.eo[to]) % 2;
    }
    this.cp = cp;
    this.co = co;
    this.ep = ep;
    this.eo = eo;
    return this;
  }

  /** Apply move number m (face * 3 + power: 0 quarter, 1 half, 2 counter-quarter). */
  turn(m) {
    return this.applyMove(MOVES18[m]);
  }

  apply(moves) {
    for (const m of moves) this.turn(m);
    return this;
  }

  isSolved() {
    for (let i = 0; i < 8; i++) if (this.cp[i] !== i || this.co[i] !== 0) return false;
    for (let i = 0; i < 12; i++) if (this.ep[i] !== i || this.eo[i] !== 0) return false;
    return true;
  }

  /** The inverse cube: the state that undoes this one. */
  inverse() {
    const out = new Cube();
    for (let i = 0; i < 8; i++) {
      out.cp[this.cp[i]] = i;
      out.co[this.cp[i]] = (3 - this.co[i]) % 3;
    }
    for (let i = 0; i < 12; i++) {
      out.ep[this.ep[i]] = i;
      out.eo[this.ep[i]] = this.eo[i];
    }
    return out;
  }

  /** The facelet string of this cube. */
  toFacelets() {
    const out = new Array(54);
    for (let i = 0; i < 6; i++) out[9 * i + 4] = FACES[i];
    for (let i = 0; i < 8; i++) {
      const cols = CORNER_COLOURS[this.cp[i]];
      const fs = CORNER_FACELETS[i];
      for (let n = 0; n < 3; n++) out[fs[(n + this.co[i]) % 3]] = cols[n];
    }
    for (let i = 0; i < 12; i++) {
      const cols = EDGE_COLOURS[this.ep[i]];
      const fs = EDGE_FACELETS[i];
      for (let n = 0; n < 2; n++) out[fs[(n + this.eo[i]) % 2]] = cols[n];
    }
    return out.join('');
  }

  /** The cube a facelet string names, or null when it names no reachable cube. */
  static fromFacelets(s) {
    if (typeof s !== 'string' || !/^[URFDLB]{54}$/.test(s)) return null;
    for (let i = 0; i < 6; i++) if (s[9 * i + 4] !== FACES[i]) return null;
    const c = new Cube();
    const seenC = new Set();
    for (let i = 0; i < 8; i++) {
      const fs = CORNER_FACELETS[i];
      const letters = fs.map((f) => s[f]);
      const key = [...letters].sort().join('');
      const j = CORNER_BY_COLOURS.get(key);
      if (j === undefined || seenC.has(j)) return null;
      seenC.add(j);
      c.cp[i] = j;
      // Orientation: where the cubie's primary colour sits in this slot.
      c.co[i] = letters.indexOf(CORNER_COLOURS[j][0]);
    }
    const seenE = new Set();
    for (let i = 0; i < 12; i++) {
      const fs = EDGE_FACELETS[i];
      const letters = fs.map((f) => s[f]);
      const key = [...letters].sort().join('');
      const j = EDGE_BY_COLOURS.get(key);
      if (j === undefined || seenE.has(j)) return null;
      seenE.add(j);
      c.ep[i] = j;
      c.eo[i] = letters.indexOf(EDGE_COLOURS[j][0]);
    }
    if (c.toFacelets() !== s) return null;
    return c;
  }
}

// ---------------------------------------------------------------- the 18 moves
//
// A quarter turn's cubie effect is read off the facelet permutation: turn the
// solved cube's stickers by the permutation and parse the result back.

function moveFromPerm(perm) {
  const solved = new Cube().toFacelets().split('');
  const moved = new Array(54);
  for (let i = 0; i < 54; i++) moved[perm[i]] = solved[i];
  return Cube.fromFacelets(moved.join(''));
}

const QUARTER = [];
for (let f = 0; f < 6; f++) QUARTER.push(moveFromPerm(quarterTurnPerm(f)));

/** The 18 moves, face * 3 + power, as cubie permutations. */
export const MOVES18 = [];
for (let f = 0; f < 6; f++) {
  MOVES18.push(QUARTER[f]);
  const half = new Cube().applyMove(QUARTER[f]).applyMove(QUARTER[f]);
  MOVES18.push({ cp: half.cp, co: half.co, ep: half.ep, eo: half.eo });
  const counter = new Cube().applyMove(QUARTER[f]).applyMove(QUARTER[f]).applyMove(QUARTER[f]);
  MOVES18.push({ cp: counter.cp, co: counter.co, ep: counter.ep, eo: counter.eo });
}

/** The name of move number m: U, U2, U', R, ... */
export const moveName = (m) => FACES[(m / 3) | 0] + ['', '2', "'"][m % 3];

/** A move string (moves separated by white space) as move numbers, or null when a token is no move. */
export function parseMoves(text) {
  const out = [];
  for (const tok of text.split(/\s+/)) {
    if (tok === '') continue;
    const m = /^([URFDLB])([2']?)$/.exec(tok);
    if (m === null) return null;
    out.push(FACES.indexOf(m[1]) * 3 + (m[2] === '' ? 0 : m[2] === '2' ? 1 : 2));
  }
  return out;
}

/** The inverse of move number m. */
export const inverseMove = (m) => (m % 3 === 1 ? m : m + (m % 3 === 0 ? 2 : -2));

// ---------------------------------------------------------------- whole-cube rotations
//
// A rotation is a 3x3 signed permutation matrix with determinant +1, given as
// the images of the X, Y and Z unit vectors. It relabels the cube: the facelet
// at (p, n) moves to (R p, R n). A move on face f in the rotated frame is the
// same physical turn as a move on face R^-1(f) in the original frame.

function applyMat(R, v) {
  return [R[0][0] * v[0] + R[0][1] * v[1] + R[0][2] * v[2],
    R[1][0] * v[0] + R[1][1] * v[1] + R[1][2] * v[2],
    R[2][0] * v[0] + R[2][1] * v[1] + R[2][2] * v[2]];
}

function invertMat(R) {
  // For a rotation matrix the inverse is the transpose.
  return [[R[0][0], R[1][0], R[2][0]], [R[0][1], R[1][1], R[2][1]], [R[0][2], R[1][2], R[2][2]]];
}

function matFromColumns(cx, cy, cz) {
  return [[cx[0], cy[0], cz[0]], [cx[1], cy[1], cz[1]], [cx[2], cy[2], cz[2]]];
}

/**
 * Rotate a cube by R, for solving with a different pair of faces on the U/D
 * axis. A bare geometric rotation moves the centres, which the cubie model
 * cannot hold, so the colours are relabelled by the same rotation's face map
 * afterwards: the face that R sends to face f is renamed f, which puts the
 * centres back and turns the rotation into a relabelling of the whole cube
 * (conjugation by R). Returns { cube, faceBack }: the relabelled cube, and
 * the map from a face in the relabelled frame back to the face of the same
 * physical turn in the original frame (faceBack[f'] = the face R^-1 sends
 * f' to).
 */
export function rotateCube(cube, R) {
  const Ri = invertMat(R);
  const old = cube.toFacelets();
  const next = new Array(54);
  for (let i = 0; i < 54; i++) {
    const g = GEOM[i];
    const p2 = applyMat(R, [g[0], g[1], g[2]]);
    const n2 = applyMat(R, [g[3], g[4], g[5]]);
    next[faceletAt(p2, n2)] = old[i];
  }
  // The rotation's face map: sigma(f) is the face R sends f's normal to.
  const sigma = FACE_NORMAL.map((n) => {
    const to = applyMat(R, n);
    return FACE_NORMAL.findIndex((m) => m[0] === to[0] && m[1] === to[1] && m[2] === to[2]);
  });
  const relabelled = next.map((ch) => FACES[sigma[FACES.indexOf(ch)]]).join('');
  const faceBack = FACE_NORMAL.map((n) => {
    const back = applyMat(Ri, n);
    return FACE_NORMAL.findIndex((m) => m[0] === back[0] && m[1] === back[1] && m[2] === back[2]);
  });
  return { cube: Cube.fromFacelets(relabelled), faceBack };
}

/** The three rotations that put each opposite-face pair on the U/D axis. */
export const AXES = [
  matFromColumns([1, 0, 0], [0, 1, 0], [0, 0, 1]), // identity: U/D stay U/D
  matFromColumns([0, 1, 0], [-1, 0, 0], [0, 0, 1]), // +90 about Z: R/L become U/D
  matFromColumns([1, 0, 0], [0, 0, 1], [0, -1, 0]), // +90 about X: F/B become U/D
];
