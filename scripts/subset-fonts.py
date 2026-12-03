#!/usr/bin/env python3
"""
Build the two self-hosted web fonts in src/assets/fonts/ (one file per family).

Why: the stock @fontsource files are full variable fonts (weight 200-900, width 75-125%)
split into a Latin file and a Latin-Extended file. The page only needs English text plus
the rupee sign, and only the weights and widths the CSS uses, so the stock set cost ~265 KB
in 4 requests and slowed the first paint on phones. These files are ~100 KB in 2 requests.

What it does, per family:
  1. copies the rupee sign (U+20B9) from the Latin-Extended file into the Latin file,
  2. limits the variation axes to what the CSS uses:
       Hubot Sans italic (display): weight 800 only, width 100-125%
       Mona Sans (body):            weight 400-800,   width 90-115%
  3. keeps English characters only (ASCII, Latin-1 punctuation and symbols, typographic
     quotes and dashes, rupee, euro) and saves WOFF2. Accented letters are left out: the
     site is English-only (design system rule 3); one would show in the fallback font.

If you use a new weight or width in the CSS, widen the limits below and re-run.
Then keep the weight/stretch ranges in astro.config.mjs in step.

Run (needs Python 3 with fonttools and brotli: `pip install fonttools brotli`):
    python3 scripts/subset-fonts.py
"""
from pathlib import Path

from fontTools import subset
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / 'node_modules' / '@fontsource-variable'
OUT = ROOT / 'src' / 'assets' / 'fonts'

RUPEE = 0x20B9
# ASCII, Latin-1 punctuation and symbols (nbsp © ® ° ½ ...), × ÷, dashes, quotes, bullets,
# ellipsis, primes, then euro, rupee, trademark and minus.
CHARS = (
    list(range(0x0020, 0x007F)) + list(range(0x00A0, 0x00C0)) + [0x00D7, 0x00F7]
    + list(range(0x2010, 0x2028)) + list(range(0x2030, 0x203B))
    + [0x20AC, RUPEE, 0x2122, 0x2212]
)

FAMILIES = [
    {
        'pkg': 'hubot-sans', 'style': 'italic', 'out': 'hubot-sans-italic-800.woff2',
        'limits': {'wght': 800, 'wdth': (100, 125, 125)},
    },
    {
        'pkg': 'mona-sans', 'style': 'normal', 'out': 'mona-sans-400-800.woff2',
        'limits': {'wght': (400, 400, 800), 'wdth': (90, 100, 115)},
    },
]


def add_rupee(latin: TTFont, ext: TTFont) -> None:
    """Copy the rupee glyph (a simple glyph, no components) and its variations from ext into latin."""
    for t in ('glyf', 'hmtx', 'gvar', 'cmap', 'maxp'):  # decompile before the glyph order changes
        latin[t], ext[t]
    name = ext.getBestCmap()[RUPEE]
    glyph = ext['glyf'][name]
    assert not glyph.isComposite(), 'rupee is expected to be a simple glyph'
    order = latin.getGlyphOrder() + [name]
    latin.setGlyphOrder(order)
    latin['glyf'].setGlyphOrder(order)
    latin['glyf'][name] = glyph
    latin['hmtx'][name] = ext['hmtx'][name]
    latin['gvar'].variations[name] = ext['gvar'].variations.get(name, [])
    for table in latin['cmap'].tables:
        if table.isUnicode():
            table.cmap[RUPEE] = name
    latin['maxp'].numGlyphs = len(order)
    # HVAR maps advance-width variations by glyph id and has no entry for the new glyph.
    # Without it, browsers take advance widths from the gvar phantom points (same values).
    del latin['HVAR']


def build(fam: dict) -> Path:
    files = SRC / fam['pkg'] / 'files'
    latin = TTFont(files / f"{fam['pkg']}-latin-standard-{fam['style']}.woff2")
    ext = TTFont(files / f"{fam['pkg']}-latin-ext-standard-{fam['style']}.woff2")
    assert latin['fvar'].axes[0].__dict__ == ext['fvar'].axes[0].__dict__, 'axes differ'
    add_rupee(latin, ext)

    font = instancer.instantiateVariableFont(latin, fam['limits'], updateFontNames=False)

    opts = subset.Options()
    opts.layout_features = ['*']
    opts.name_IDs = ['*']
    opts.notdef_outline = True
    opts.flavor = 'woff2'
    sub = subset.Subsetter(opts)
    sub.populate(unicodes=CHARS)
    sub.subset(font)

    OUT.mkdir(parents=True, exist_ok=True)
    out = OUT / fam['out']
    font.flavor = 'woff2'
    font.save(out)
    return out


if __name__ == '__main__':
    for fam in FAMILIES:
        path = build(fam)
        print(f'{path.relative_to(ROOT)}: {path.stat().st_size:,} bytes')
