# Design — Rubik's Cube solver

## Goal

Find short solutions (near the 14–16-move par) for 10 scrambled cubes in
under 60 s on 1 CPU, deterministically, with the whole entry under 1 MiB.
The house two-phase baseline scores 564,967 on the practice set with 21–22
move solutions; this entry scores 715,552 with 16–20 moves, and 786,590 on a
fresh random set.

## The model (`cube.mjs`)

A cube is eight corners and twelve edges, each with a position and an
orientation. I built the model from 3D facelet geometry rather than copying a
table: each cubie's facelets have a position and an outward normal, a face
turn rotates the layer about the face's axis, and the corner/edge coordinates
are derived from where the cubies land. Consequences that took debugging to
get right:

- A clockwise turn as seen from outside a face is a *negative* rotation
  about that face's outward normal.
- Corner twist is only consistent across all corners if the canonical
  facelet order is cyclic left-handed (determinant −1); otherwise +1 means a
  different physical rotation on different corners.
- A bare geometric rotation moves the centres, so after rotating the cube the
  colours are relabelled by the rotation's face map — a rotation is a
  conjugation, and solution moves map back through the inverse face map.

The model was verified against the kit's reference cube: 300 random scrambles
produce identical facelet strings, and all 18 single moves match.

## Coordinates and tables (`coords.mjs`)

Kociemba's coordinates, in my own encoding (combinadic combination rank +
Lehmer-code permutation rank): corner twist (2187), edge flip (2048), the
slice coordinate (slice edges + 24 permutations of the middle slice), corner
permutation (20160), the two edge triples (1320 each), and parity. Move
tables for all 18 moves and queue-based BFS pruning tables are built at
runtime in ~2.3 s — nothing is shipped, so the repo stays at ~40 KB.

Two details matter: the slice coordinate ranks its combination from the end
so that slice 0 is the solved state, and the UR-to-DF coordinate is only
defined inside the subgroup, so it comes from a 336×336 merge table over the
two edge triples, which is valid exactly because both triples stay under 336
in the subgroup. The pruning tables' maxima are 9, 9, 14, 12, and their
value histograms match the kit baseline's tables exactly — the tables are
correct relabellings of the same mathematics.

## Search (`search.mjs`)

Kociemba's two phases, plus an improvement search:

1. **First solution** — phase 1 IDA\* to the subgroup, then phase 2 inside
   it, both depth-ascending. This reproduces the house baseline exactly
   (564,967, same lengths and moves), which is the sanity check that the
   tables and search are correct.
2. **Improve** — a single depth-first walk never reaches the good region (it
   dives deep; measured: 1M nodes, 0 phase-2 calls). Instead, phase-1 depths
   ascend: for each phase-1 depth, walk every phase-1 path of exactly that
   length and run phase 2 at each subgroup endpoint, phase-2 depth ascending
   from its lower bound while the total stays under the best. That finds
   16-move solutions in ~50 ms.
3. **Six views** — the cube is solved from three axes (U/D, R/L, F/B as the
   subgroup axis), each as itself and inverted, and the shortest solution
   wins. Six views at 1M nodes each scores 703,035; 3M each scores 715,552;
   5M each scores the same 715,552 — the budget curve is flat above 3M.

The budget is 4M nodes per view (24M nodes per cube, ~15 s for 10 cubes
locally; the grader's single CPU projects to ~20–25 s, inside the 60 s wall).
Everything is budgeted by fixed node counts, never the wall clock, so two
runs write identical bytes — verified with `diff -r`.

## Why not shorter

The two-phase optimum for these cubes is ~17–20 moves: with 30M nodes per
view on the worst cube, the search reaches phase-1 depth 13 and finds nothing
better, and the node cap is not the binding constraint. The gap to par is
the two-phase restriction itself (a solution must pass through the subgroup),
not search effort. I tried an optimal-polish pass — a full-cube IDA\* with
pattern-database heuristics (corner permutation, four-edge permutation) —
and measured it: the databases' maxima are only 7 and 6, far too weak to
prune a search whose gap to the threshold is 8–12 moves, so it burned its
whole node budget without finding anything. Building databases strong enough
to close that gap needs tables of tens of millions of states, which cannot
be built inside the 60 s wall in this environment, so the polish was dropped
rather than shipped as dead weight. Closing the remaining gap to par needs a
genuine optimal solver (large pattern databases or a different search), which
is the known quality gap of this entry.
