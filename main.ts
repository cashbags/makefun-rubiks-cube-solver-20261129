// Entry point: node /bot/main.ts
//
// Reads every instance in MAKEFUN_INPUT_DIR (<id>/cube.txt), solves it, and
// writes <id>/solution.txt under MAKEFUN_OUTPUT_DIR. One run, one wall for
// the whole set; the search counts nodes, never the clock, so two runs write
// the same bytes. Node builtins only, no network, nothing read outside the
// input and output directories.
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { Cube, moveName } from './cube.mjs';
import { solveCube } from './search.mjs';
import { initTables } from './coords.mjs';

// Improvement nodes per view of a cube: six views (three axes, each as
// itself and inverted) share the work, so this is the budget each view gets.
const NODES_PER_VIEW = 4000000;

const I = process.env.MAKEFUN_INPUT_DIR ?? '/input';
const O = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

initTables();
for (const id of readdirSync(I).sort()) {
  const cube = Cube.fromFacelets(readFileSync(join(I, id, 'cube.txt'), 'utf8').trim());
  if (cube === null) throw new Error(`${id}/cube.txt names no cube`);
  const { moves } = solveCube(cube, NODES_PER_VIEW);
  mkdirSync(join(O, id), { recursive: true });
  writeFileSync(join(O, id, 'solution.txt'), (moves ?? []).map(moveName).join(' ') + '\n');
}
