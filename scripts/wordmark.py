"""Writes web/src/pass/wordmark.ts: the outlines of "Backed" (Mona Sans, weight 800, expanded) for the 3D name in the
footer, at a font size of 1000 with the baseline at 0 and y down. Letters are spaced from their own outlines, so that
each one stands apart once it is extruded.
  python -X utf8 scripts/wordmark.py
"""
import pathlib
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont
from fontTools.pens.basePen import BasePen

ROOT = pathlib.Path(__file__).resolve().parents[1]
FONT = ROOT / 'web/node_modules/@fontsource-variable/mona-sans/files/mona-sans-latin-standard-normal.woff2'
GAP = 34  # the narrowest air between two letters, in thousandths of the size
WORD = 'Backed'

font = instantiateVariableFont(TTFont(FONT), {'wght': 800, 'wdth': 125})
font.flavor = None
glyphs, cmap = font.getGlyphSet(), font.getBestCmap()
K = 1000 / font['head'].unitsPerEm


class Svg(BasePen):
    """Only M, L, Q, C and Z, with every point written out; also keeps the outline as straight edges."""

    def __init__(self, glyph_set):
        super().__init__(glyph_set)
        self.out, self.edges, self.at, self.start = [], [], None, None

    def p(self, *points):
        return ' '.join(f'{round(x * K, 1):g} {round(-y * K, 1):g}' for x, y in points)

    def edge(self, b):
        self.edges.append((self.at, (b[0] * K, b[1] * K)))
        self.at = (b[0] * K, b[1] * K)

    def curve(self, *c):
        a = (self.at[0] / K, self.at[1] / K)
        pts = (a, *c)
        for i in range(1, 13):
            t, q = i / 12, list(pts)
            while len(q) > 1:
                q = [((1 - t) * u[0] + t * v[0], (1 - t) * u[1] + t * v[1]) for u, v in zip(q, q[1:])]
            self.edge(q[0])

    def _moveTo(self, a):
        self.out.append('M' + self.p(a))
        self.at = self.start = (a[0] * K, a[1] * K)

    def _lineTo(self, a):
        self.out.append('L' + self.p(a))
        self.edge(a)

    def _qCurveToOne(self, a, b):
        self.out.append('Q' + self.p(a, b))
        self.curve(a, b)

    def _curveToOne(self, a, b, c):
        self.out.append('C' + self.p(a, b, c))
        self.curve(a, b, c)

    def _closePath(self):
        self.out.append('Z')
        self.edge((self.start[0] / K, self.start[1] / K))


def sides(edges):
    """The leftmost and rightmost ink of every row of a glyph."""
    rows = {}
    for (x0, y0), (x1, y1) in edges:
        lo, hi = sorted((y0, y1))
        for row in range(int(lo // 6) + 1, int(hi // 6) + 1):
            x = x0 + (x1 - x0) * ((row * 6 - y0) / (y1 - y0))
            l, r = rows.get(row, (x, x))
            rows[row] = (min(l, x), max(r, x))
    return rows


paths, places, previous, x, tall, right = [], [], None, 0.0, 0.0, 0.0
for ch in WORD:
    pen = Svg(glyphs)
    glyphs[cmap[ord(ch)]].draw(pen)
    paths.append(''.join(pen.out))
    rows = sides(pen.edges)
    if previous:
        # as close as the nearest rows allow
        x = max(places[-1] + previous[row][1] + GAP - rows[row][0] for row in rows.keys() & previous.keys())
    places.append(x)
    previous = rows
    tall = max(tall, max(max(a[1], b[1]) for a, b in pen.edges))
    right = x + max(r for _, r in rows.values())

out = ['// Written by scripts/wordmark.py: "Backed" in Mona Sans 800 expanded, size 1000, baseline 0, y down.',
       '// Mona Sans is © GitHub, under the SIL Open Font License 1.1.',
       f'export const WORD_WIDTH = {right:.1f};',
       f'export const WORD_TALL = {tall:.1f};',
       'export const LETTERS: { x: number; d: string }[] = [',
       *(f"  {{ x: {x:.1f}, d: '{d}' }}," for x, d in zip(places, paths)),
       '];']
with open(ROOT / 'web/src/pass/wordmark.ts', 'w', encoding='utf8', newline=chr(10)) as f:
    print(*out, sep=chr(10), file=f)
print('wordmark.ts: width', round(right), 'tall', round(tall), 'x', [round(v) for v in places])
