#!/usr/bin/env bash
# Subsets OpenMono's SemiCondensed cuts to the Latin + UI-symbol range Lookie uses and writes them to fonts/, with the
# licence and a provenance note. Meant to be re-run only for a new OpenMono release: the output is kept beside
# this script, and `npm run fonts:subset` is how it is rebuilt. fonttools runs through uvx in a throwaway environment,
# pinned, so nothing is installed globally.
set -euo pipefail

VERSION="1.002"
URL="https://github.com/anomalyco/openmono/releases/download/v${VERSION}/OpenMono-${VERSION}.zip"
# The release archive's digest, so a changed or tampered download fails here instead of shipping.
SHA256="2b07d38113893d8cac6398ab05d27f360ab505d0a413eb1834df0da3ded1613b"
FONTTOOLS="fonttools[woff]==4.60.1"
# Latin-1 Supplement, the Latin Extended-A letters browsers' default subsets carry, general punctuation, currency,
# arrows, box drawing and geometric shapes, misc symbols (the UI glyphs) and U+10C0DE (the app glyph some sets ship).
UNICODES="U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2190-21FF,U+2212,U+2215,U+25A0-25FF,U+2600-26FF,U+FEFF,U+FFFD,U+10C0DE"
# Source file in the archive's woff2/ folder -> the name Lookie ships it under (weight, then style).
FACES=(
	"OpenMono-SemiCondensed.woff2 openmono-400-upright.woff2"
	"OpenMono-SemiCondensedItalic.woff2 openmono-400-italic.woff2"
	"OpenMono-SemiCondensedMedium.woff2 openmono-500-upright.woff2"
	"OpenMono-SemiCondensedSemiBold.woff2 openmono-600-upright.woff2"
)

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
TMP="${TMPDIR:-/tmp}"
TMP="${TMP%/}"
ZIP="${TMP}/OpenMono-${VERSION}.zip"
FONTS="${ROOT}/fonts"
README="${FONTS}/README.md"

mkdir -p "${FONTS}"
if [ ! -f "${ZIP}" ]; then
	echo "download ${URL}"
	curl --fail --silent --show-error --location --max-time 300 --output "${ZIP}" "${URL}"
fi
echo "${SHA256}  ${ZIP}" | shasum -a 256 --check --status - || {
	echo "sha256 mismatch: ${ZIP} is not OpenMono ${VERSION}" >&2
	exit 1
}

WORK="$(mktemp -d "${TMP}/openmono-${VERSION}.XXXXXX")"
trap 'rm -rf "${WORK}"' EXIT
unzip -q "${ZIP}" -d "${WORK}"

for face in "${FACES[@]}"; do
	read -r src out <<<"${face}"
	uvx --from "${FONTTOOLS}" pyftsubset "${WORK}/OpenMono-${VERSION}/woff2/${src}" \
		--unicodes="${UNICODES}" --layout-features="*" --name-IDs=0,1,2,3,4,5,6,13,14 --flavor=woff2 \
		--output-file="${FONTS}/${out}"
done
cp "${WORK}/OpenMono-${VERSION}/OFL.txt" "${FONTS}/OFL.txt"

cat >"${README}" <<EOF
# OpenMono, as Lookie ships it

- Source: <${URL}>
- Version: ${VERSION} (SIL Open Font License 1.1, see \`OFL.txt\` beside this file;
  no Reserved Font Name is declared)
- Archive SHA-256:
  \`${SHA256}\`
- Subset on: $(date -u +%Y-%m-%d)
- Cuts: the SemiCondensed width only — Regular (upright + italic), Medium,
  SemiBold — declared in \`look.css\` at \`font-stretch: 100%\`: the descriptor
  only selects a file, so the page needs no \`font-stretch\`.
- Range:

  \`\`\`text
  ${UNICODES}
  \`\`\`

- Command, per cut:

  \`\`\`sh
  uvx --from "${FONTTOOLS}" pyftsubset <src> --unicodes="${UNICODES}" --layout-features="*" --name-IDs=0,1,2,3,4,5,6,13,14 --flavor=woff2 --output-file=fonts/<out>
  \`\`\`

Rebuild: \`npm run fonts:subset\` (runs \`scripts/subset-fonts.sh\`).
EOF

for face in "${FACES[@]}"; do
	read -r _ out <<<"${face}"
	printf '%7d  %s\n' "$(wc -c <"${FONTS}/${out}")" "fonts/${out}"
done
