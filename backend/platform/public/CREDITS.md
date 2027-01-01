- `fonts/`: Urbanist, Inter, DM Mono, Figtree, Familjen Grotesk and Instrument Sans, SIL Open Font License 1.1 (see each licence file).
- `icons.svg`: Simple Icons (CC0 1.0), Font Awesome Free brands (CC BY 4.0), VS Code Codicons (CC BY 4.0) and Feather (MIT), exported with react-icons. Names and logos are trademarks of their owners.
- `effects/`: effect kit of the dynamic-portfolio project, without its film grain (an inline `data:` image, refused by the content security policy).
- `../cv-fonts/`: static TTF files of Urbanist, Inter, Figtree, Familjen Grotesk (400 and 700) and DM Mono (400) for the PDF CV, SIL Open Font License 1.1. Latin and Latin extended merged from the files of `fonts/`, without `GSUB`, so that one character is always one glyph. Rebuild from the repository root:

```sh
SOURCE_DATE_EPOCH=1798761600 uvx --from 'fonttools[woff]==4.69.1' python - <<'PY'
import tempfile
from pathlib import Path

from fontTools.merge import Merger
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont

SOURCE = Path('backend/platform/public/fonts')
TARGET = Path('backend/platform/cv-fonts')
FONTS = {
    'urbanist': ('Urbanist', 'wght', (400, 700)),
    'inter': ('Inter', 'wght', (400, 700)),
    'figtree': ('Figtree', 'wght', (400, 700)),
    'familjen-grotesk': ('Familjen Grotesk', 'wght', (400, 700)),
    'dm-mono': ('DM Mono', '400', (400,)),
}

TARGET.mkdir(exist_ok=True)
for slug, (family, axis, weights) in FONTS.items():
    for weight in weights:
        with tempfile.TemporaryDirectory() as work:
            parts = []
            for subset in ('latin', 'latin-ext'):
                font = TTFont(SOURCE / f'{slug}-{subset}-{axis}-normal.woff2')
                if 'fvar' in font:
                    instantiateVariableFont(font, {'wght': weight}, inplace=True)
                dropped = ['GSUB', 'STAT', 'HVAR', 'MVAR', 'avar', 'fvar', 'gvar']
                if subset == 'latin-ext':
                    dropped += ['GPOS', 'GDEF']
                for tag in dropped:
                    if tag in font:
                        del font[tag]
                font.flavor = None
                parts.append(f'{work}/{subset}.ttf')
                font.save(parts[-1])
            merged = Merger().merge(parts)
        style = 'Bold' if weight == 700 else 'Regular'
        postscript = f"{family.replace(' ', '')}-{style}"
        names = merged['name']
        names.names = [n for n in names.names if n.nameID in (0, 13, 14)]
        for name_id, value in (
            (1, family),
            (2, style),
            (3, f'{postscript};cv'),
            (4, f'{family} {style}'),
            (6, postscript),
        ):
            names.setName(value, name_id, 3, 1, 0x409)
        merged['OS/2'].usWeightClass = weight
        merged['OS/2'].fsType = 0
        merged['OS/2'].fsSelection = (merged['OS/2'].fsSelection & ~0x61) | (0x20 if weight == 700 else 0x40)
        merged['head'].macStyle = 1 if weight == 700 else 0
        merged.save(TARGET / f'{slug}-{weight}.ttf')
PY
```
