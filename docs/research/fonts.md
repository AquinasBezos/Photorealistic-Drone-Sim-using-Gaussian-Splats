# Fonts and asset licences for the browser FPV sim

Status: research notes, not legal advice. "Verified" means the licence was read from a licence file or registry page that was actually opened (URL given). "UNVERIFIED" means it came from a search snippet or memory and must be checked before shipping.

## 1. OSD font (MAX7456 / Betaflight style)

**Betaflight repositories**
- Configurator licence: GPL-3.0. Verified: https://raw.githubusercontent.com/betaflight/betaflight-configurator/master/LICENSE and https://github.com/betaflight/betaflight-configurator (badge "License: GPL v3").
- Firmware licence: GPL-3.0. Verified: https://github.com/betaflight/betaflight/blob/master/LICENSE.
- Font files live in `resources/osd/1/` (and `resources/osd/2/`). The listing of `resources/osd/1` shows `betaflight`, `bold`, `clarity`, `default`, `digital`, `extra_large`, `impact`, `impact_mini`, `large`, `vision`, each as `.mcm` plus `.png`. Verified: https://github.com/betaflight/betaflight-configurator/tree/master/resources/osd/1 (the listing was truncated, so there may be more).
- No LICENSE, README or copyright notice was found in those font folders. No separate font licence was found anywhere. Verified absence only for the pages opened.
- Firmware glyph source: `src/main/drivers/osd_symbols.h` is GPL-3.0 with the header "max7456 symbols for the mwosd font set", author Nathan Tsoi, Copyright (C) 2016. Verified: https://raw.githubusercontent.com/betaflight/betaflight/master/src/main/drivers/osd_symbols.h. `max7456.c` is GPL-3.0 (Cleanflight and Betaflight header). Verified: https://raw.githubusercontent.com/betaflight/betaflight/master/src/main/drivers/max7456.c
- Glyph table: index 0xFF is SYM_END_OF_FONT, 032 to 095 are ASCII. Glyph images are base64 PNG. Verified: https://betaflight.com/docs/development/OSD-Glyps

**Position on the .mcm files**
- The files are inside a GPL-3.0 repository and no separate font licence was found. Authorship of the default `.mcm` artwork is UNVERIFIED.
- Copying `.mcm` glyph data into a public web bundle would most likely count as copying GPL-covered material. Conservative reading (UNVERIFIED legal view): it would require the whole distributed app to be offered under GPL-3.0. Do not copy `.mcm` or `osd_symbols.h` data. Draw our own 12x18 glyph set, or use an OFL font.
- Community fonts (HD OSD Font Tools by ondrascz, https://github.com/ondrascz/HD-OSD-Font-Tools) show no licence on the page or in the file listing. Treat as UNLICENSED until confirmed.
- mcm2img (https://github.com/bri3d/mcm2img) shows no licence on the page read. UNVERIFIED.

**.mcm format (partly verified)**
- Snippet only, from Analog Devices design note AN 4117 (URL: https://www.analog.com/en/design-notes/generating-custom-characters-and-graphics-by-using-the-max7456s-memory-and-ev-kit-file-formats.html). The page could not be opened (timeouts), so this is from search results: 12 x 18 = 216 pixels, 4 pixels per byte, so 54 bytes per character; 2 bits per pixel; bit pair 11 = transparent; the first 54 bytes of each 64-byte block are used; the file is ASCII text with CRLF line endings. Full bit-pair mapping for black and white is UNVERIFIED. Check AN 4117 Figure 3 before writing any parser.

**Freely licensed blocky pixel alternatives (OFL 1.1, all verified by OFL.txt and npm)**
- Press Start 2P: OFL-1.1. Copyright 2012 The Press Start 2P Project Authors. Licence: https://raw.githubusercontent.com/google/fonts/main/ofl/pressstart2p/OFL.txt. npm: @fontsource/press-start-2p (https://registry.npmjs.org/@fontsource/press-start-2p/latest). Grid is 8x8, not 12x18.
- Silkscreen: OFL-1.1. Copyright 2001 The Silkscreen Project Authors. https://raw.githubusercontent.com/google/fonts/main/ofl/silkscreen/OFL.txt. npm: @fontsource/silkscreen.
- Pixelify Sans: OFL-1.1. Copyright 2021 The Pixelify Sans Project Authors. https://raw.githubusercontent.com/google/fonts/main/ofl/pixelifysans/OFL.txt. npm: @fontsource/pixelify-sans.
- None of these is a 12x18 MAX7456 clone. Recommended path: our own glyph set, licensed under our project licence.

## 2. HUD / goggles sans-serif

| Name | Designer / copyright holder | Licence | URL | Self-host | Attribution | npm | woff2 size |
|---|---|---|---|---|---|---|---|
| Barlow | The Barlow Project Authors (https://github.com/jpt/barlow) | OFL-1.1 | https://raw.githubusercontent.com/google/fonts/main/ofl/barlow/OFL.txt | Yes, bundle | Keep licence text with the font | @fontsource/barlow (5.3.1, OFL-1.1) | not measured; npm unpacked 1.6 MB, all weights/subsets |
| Inter | The Inter Project Authors (https://github.com/rsms/inter) | OFL-1.1 | https://raw.githubusercontent.com/google/fonts/main/ofl/inter/OFL.txt | Yes | Same | @fontsource/inter (5.3.2) | not measured; npm unpacked 4.3 MB |
| Roboto | The Roboto Project Authors | OFL-1.1 | https://raw.githubusercontent.com/google/fonts/main/ofl/roboto/OFL.txt | Yes | Same | @fontsource/roboto (5.3.1) | not measured |

Pick: Barlow (DIN-like, condensed weights suit OSD-style HUD text).

## 3. Y2K display fonts

| Name | Copyright holder | Licence | URL | npm |
|---|---|---|---|---|
| Orbitron | The Orbitron Project Authors, Reserved Font Name "Orbitron" | OFL-1.1 | https://raw.githubusercontent.com/google/fonts/main/ofl/orbitron/OFL.txt | @fontsource/orbitron (5.3.1); unpacked 114 KB |
| Michroma | The Michroma Project Authors | OFL-1.1 | https://raw.githubusercontent.com/google/fonts/main/ofl/michroma/OFL.txt | @fontsource/michroma; unpacked 78 KB |
| Audiowide | Brian J. Bonislawsky DBA Astigmatic, Reserved Font Name "Audiowide" | OFL-1.1 | https://raw.githubusercontent.com/google/fonts/main/ofl/audiowide/OFL.txt | @fontsource/audiowide; unpacked 67 KB |
| Oxanium | The Oxanium Project Authors | OFL-1.1 | https://raw.githubusercontent.com/google/fonts/main/ofl/oxanium/OFL.txt | @fontsource/oxanium; unpacked 242 KB |
| Exo 2 | The Exo 2 Project Authors | OFL-1.1 | https://raw.githubusercontent.com/google/fonts/main/ofl/exo2/OFL.txt | @fontsource/exo-2; unpacked 2.3 MB |

Self-hosting and bundling: all OFL, so yes. Attribution: keep the OFL text. Reserved Font Names (Orbitron, Audiowide) mean a modified version cannot use that name. Registry metadata: https://registry.npmjs.org/@fontsource/<name>/latest (opened for each).

## 4. LCD / segment fonts

| Name | Copyright holder | Licence | URL | npm |
|---|---|---|---|---|
| VT323 | The VT323 Project Authors | OFL-1.1 | https://raw.githubusercontent.com/google/fonts/main/ofl/vt323/OFL.txt | @fontsource/vt323; unpacked 87 KB |
| Share Tech Mono | Carrois Type Design, Reserved Font Name "Share" | OFL-1.1 | https://raw.githubusercontent.com/google/fonts/main/ofl/sharetechmono/OFL.txt | @fontsource/share-tech-mono; unpacked 41 KB |
| DSEG | Keshikan (repo https://github.com/keshikan/DSEG) | CONFLICTING, see below | https://raw.githubusercontent.com/keshikan/DSEG/master/README.md | none on fontsource; npm `dseg` 0.46.0 (registry metadata says OFL-1.1); unpacked 14 MB |

- DSEG: the README contains "Licensed under SIL OPEN FONT LICENSE Version 1.1" but also "The license is original, not OFL1.1. When use this, read the attached document please." The attached file is `DSEG-LICENSE.txt` (https://raw.githubusercontent.com/keshikan/DSEG/master/DSEG-LICENSE.txt, not opened). Read it before bundling. Ship only the woff2 subset we need.
- Pick: VT323 for the LCD look. Fully OFL, small.

## 5. Library licences (verified via LICENSE files or registry)

- three.js: MIT. LICENSE: https://raw.githubusercontent.com/mrdoob/three.js/dev/LICENSE ("Copyright 2010-2026 three.js authors"). Registry: https://registry.npmjs.org/three/latest (0.187.0, MIT).
- @sparkjsdev/spark: MIT. LICENSE: https://raw.githubusercontent.com/sparkjsdev/spark/main/LICENSE. Registry: https://registry.npmjs.org/@sparkjsdev/spark/latest (2.4.0, MIT).
- Vite: MIT. Registry only: https://registry.npmjs.org/vite/latest (8.4.4). Dev tool, not bundled into output beyond its runtime code; check the licence of anything it emits.
- Playwright: Apache-2.0. Registry only: https://registry.npmjs.org/playwright/latest (1.66.1). Dev/test only.
- Vitest: MIT. Registry only: https://registry.npmjs.org/vitest/latest (5.1.2). Dev/test only.
- Note: Syncopate is listed as Apache-2.0 on fontsource (https://registry.npmjs.org/@fontsource/syncopate/latest). Not in the recommended set.

## 6. GPL-3.0 and Betaflight: summary of the GNU FAQ (not legal advice)

Source: https://www.gnu.org/licenses/gpl-faq.html (opened).
- "How does the GPL apply to fonts?": the FAQ describes an experimental font exception that lets documents embed a GPL font without the document becoming GPL. It is written for documents, not web apps. It does not clearly cover shipping a font file in a web app.
- "In what cases is the output of a GPL program covered by the GPL too?": output is generally not covered by the program's code licence. Exceptions are programs that display full screens of art from the program itself.
- "Subclassing is creating a derivative work": the FAQ treats derivative-work status as a question of copying and combining code.
- Not found on the page read: an explicit statement on reimplementing formulas or constants from GPL code. Any position on that is UNVERIFIED.

Practical reading (UNVERIFIED, for planning):
- Reimplementing the same formulas and constants from scratch, without copying code or font files, is a lower risk than copying code. Keep a clean-room note recording what was taken (numbers and formulas only).
- Copying `.mcm` files, glyph bitmaps, or `osd_symbols.h` data counts as copying. Do not do it unless the whole web app is released under GPL-3.0.

## Recommended set (one per role)

- OSD glyphs: our own 12x18 glyph set, licensed with the project. Stand-in until drawn: Press Start 2P (OFL-1.1).
- HUD sans: Barlow (OFL-1.1).
- Y2K display: Orbitron (OFL-1.1).
- LCD / segment: VT323 (OFL-1.1). DSEG only after its licence file is read.
- Libraries: three.js (MIT), @sparkjsdev/spark (MIT), Vite (MIT), Playwright (Apache-2.0, dev only), Vitest (MIT, dev only).

## Gaps

- woff2 file sizes were not measured. Only npm unpacked sizes are given, and they cover all formats and subsets.
- Designer names for the Google Fonts entries are from OFL copyright lines (project authors), not individual designer pages.
- The MAX7456 application note could not be opened (timeouts). Bit-pair mapping is UNVERIFIED.
- Authorship and licence of Betaflight's default `.mcm` glyph artwork: not established.
- HD OSD Font Tools and mcm2img: no licence found.
- DSEG: conflicting licence statements, needs DSEG-LICENSE.txt.
- GPL FAQ: no explicit answer on reimplementing formulas.
- Vite and Playwright and Vitest licences come from npm registry metadata, not their LICENSE files.
