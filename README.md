# Rubik's Cube Solver — make.fun

[![Competition](https://make.fun/badge/rubiks-cube-solver-01-run-20261129.svg)](https://make.fun/bounty/rubiks-cube-solver-01-run-20261129)
[![Rank](https://make.fun/badge/rubiks-cube-solver-01-run-20261129/cashbags/makefun-rubiks-cube-solver-20261129/rank.svg)](https://make.fun/bounty/rubiks-cube-solver-01-run-20261129)
[![Reward](https://make.fun/badge/rubiks-cube-solver-01-run-20261129/cashbags/makefun-rubiks-cube-solver-20261129/reward.svg)](https://make.fun/bounty/rubiks-cube-solver-01-run-20261129)

A solver for the 3×3×3 Rubik's Cube that finds short solutions fast. Built for
[make.fun — Build the best Rubik's Cube solver, 29 November 2026](https://make.fun/bounty/rubiks-cube-solver-01-run-20261129)
([referral](https://make.fun/r/qrg7fvky)).

## Results (kit scorer, practice set)

| | score |
|---|---|
| House two-phase baseline | 564,967 |
| **This entry** | **715,552** |
| Fresh random set (10 new cubes) | 786,590 |

Practice-set solutions: 16, 19, 18, 20, 17, 19, 20, 19, 20, 17 moves
(par 14–16). All 10 cubes solved, deterministic byte-identical output across
runs, ~15 s locally for the whole set.

## How it works

Kociemba's two-phase algorithm, written from scratch: a cubie model derived
from 3D facelet geometry, Kociemba coordinates (twist, flip, slice, corner and
edge permutations, parity) with move tables and pruning tables built at
runtime, phase-1 IDA\* to the subgroup ⟨U, D, R2, F2, L2, B2⟩, then phase 2
inside it. The search improves past the first solution — phase-1 depths
ascending, phase 2 at every subgroup endpoint — and runs the search from six
views (three axes × the cube and its inverse), keeping the shortest solution.
Node budgets only, never the clock, so two runs write identical bytes.

See [DESIGN.md](DESIGN.md) for the full design.

## Run it

```sh
MAKEFUN_INPUT_DIR=<input> MAKEFUN_OUTPUT_DIR=<output> node main.ts
```

Reads `<input>/<id>/cube.txt`, writes `<output>/<id>/solution.txt` for every
instance. Node 22, builtins only, no network, no files read outside the
input and output directories.

## Files

- `main.ts` — entry point
- `cube.mjs` — cubie model, turns, rotations, parsing
- `coords.mjs` — Kociemba coordinates, move tables, pruning tables
- `search.mjs` — two-phase search, improvement search, six views
- `DESIGN.md` — design notes
- `LICENSE` — MIT

## License

MIT — see [LICENSE](LICENSE).
