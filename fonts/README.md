# OpenMono, as Lookie ships it

- Source: <https://github.com/anomalyco/openmono/releases/download/v1.002/OpenMono-1.002.zip>
- Version: 1.002 (SIL Open Font License 1.1, see `OFL.txt` beside this file;
  no Reserved Font Name is declared)
- Archive SHA-256:
  `2b07d38113893d8cac6398ab05d27f360ab505d0a413eb1834df0da3ded1613b`
- Subset on: 2026-12-23
- Cuts: the SemiCondensed width only — Regular (upright + italic), Medium,
  SemiBold — declared in `look.css` at `font-stretch: 100%`: the descriptor
  only selects a file, so the page needs no `font-stretch`.
- Range:

  ```text
  U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2190-21FF,U+2212,U+2215,U+25A0-25FF,U+2600-26FF,U+FEFF,U+FFFD,U+10C0DE
  ```

- Command, per cut:

  ```sh
  uvx --from "fonttools[woff]==4.60.1" pyftsubset <src> --unicodes="U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2190-21FF,U+2212,U+2215,U+25A0-25FF,U+2600-26FF,U+FEFF,U+FFFD,U+10C0DE" --layout-features="*" --name-IDs=0,1,2,3,4,5,6,13,14 --flavor=woff2 --output-file=fonts/<out>
  ```

Rebuild: `npm run fonts:subset` (runs `scripts/subset-fonts.sh`).
