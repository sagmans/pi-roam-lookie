# AGENTS.md

Guidance for coding agents in this repository. Keep [README.md](README.md)
true when behavior changes.

| Path | Purpose |
| --- | --- |
| `plugin.ts` | Pi Roam plugin entry. |
| `web.tsx` | Web facet that loads the stylesheet and fonts. |
| `look.css` | Lookie tokens, materials and fallbacks. |
| `fonts/` | OpenMono subset files and their license notes. |
| `scripts/contrast.ts` | WCAG contrast table for the token pairs. |
| `scripts/subset-fonts.sh` | Rebuilds the shipped font subsets. |
| `test/` | Static and browser tests. |

## Checks

Run `scripts/setup-hooks` once after cloning. Never use `--no-verify`.
`pre-commit` runs staged Biome and shell lint; `pre-push` runs
`npm run check`, `npm test` and the lockfile, audit, signature and pack gates
plus the shared secret, dependency, SAST, complexity and duplication scanners.
`npm run check` needs Node 26.15.1 or newer. Commit with
`git commit -s -S -m "<subject>" -m "<why>"` and follow
`.githooks/GIT_CONVENTION.md`.
