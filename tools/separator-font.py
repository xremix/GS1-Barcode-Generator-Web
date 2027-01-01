#!/usr/bin/env python3
"""Writes the one-glyph font for the group separator symbol (U+241D) into app.html.

System fonts draw this symbol as two tiny letters. This one is a filled box with a readable "GS",
and it stays ordinary text that can be selected and copied. Run it only after changing the glyph.
"""
import base64
import re
from pathlib import Path
from struct import pack

ADVANCE, ASCENT, DESCENT = 1300, 800, -200
BOX = [(110, -170), (1190, -170), (1250, -110), (1250, 710), (1190, 770), (110, 770), (50, 710), (50, -110)]
G = [(590, 570), (190, 570), (190, 30), (590, 30), (590, 330), (400, 330), (400, 235), (495, 235), (495, 125),
     (285, 125), (285, 475), (590, 475)]
S = [(1110, 570), (710, 570), (710, 252), (1015, 252), (1015, 125), (710, 125), (710, 30), (1110, 30), (1110, 348),
     (805, 348), (805, 475), (1110, 475)]


def wind(points, clockwise):
    area = sum(x1 * y2 - x2 * y1 for (x1, y1), (x2, y2) in zip(points, points[1:] + points[:1]))
    return points if (area < 0) == clockwise else points[::-1]


contours = [wind(BOX, True), wind(G, False), wind(S, False)]  # opposite direction cuts the letters out
points = [point for contour in contours for point in contour]
bounds = (min(x for x, _ in points), min(y for _, y in points), max(x for x, _ in points), max(y for _, y in points))

ends, total = [], 0
for contour in contours:
    total += len(contour)
    ends.append(total - 1)
glyph = pack('>5h', len(contours), *bounds) + pack(f'>{len(ends)}H', *ends) + pack('>H', 0) + b'\x01' * total
for axis in (0, 1):
    previous = 0
    for point in points:
        glyph += pack('>h', point[axis] - previous)
        previous = point[axis]
glyph += b'\0' * (-len(glyph) % 4)

subtable = pack('>7H', 4, 32, 0, 4, 4, 1, 0) + pack('>2H', 0x241D, 0xFFFF) + pack('>H', 0) \
    + pack('>2H', 0x241D, 0xFFFF) + pack('>2H', (1 - 0x241D) & 0xFFFF, 1) + pack('>2H', 0, 0)


def name_table():
    names = {1: 'GS1 Separator', 2: 'Regular', 4: 'GS1 Separator', 6: 'GS1Separator'}
    records, strings = b'', b''
    for number, text in names.items():
        data = text.encode('utf-16-be')
        records += pack('>6H', 3, 1, 0x409, number, len(data), len(strings))
        strings += data
    return pack('>3H', 0, len(names), 6 + len(records)) + records + strings


tables = {
    'OS/2': pack('>H h H H H', 4, ADVANCE, 400, 5, 0) + pack('>11h', 650, 600, 0, 75, 650, 600, 0, 350, 50, 300, 0)
            + b'\0' * 10 + pack('>4L', 0, 0, 0, 0) + b'NONE' + pack('>3H', 0x40, 0x241D, 0x241D)
            + pack('>3h2H', ASCENT, DESCENT, 0, ASCENT, -DESCENT) + pack('>2L', 1, 0) + pack('>2h3H', 500, 700, 0, 32, 0),
    'cmap': pack('>2H', 0, 1) + pack('>2HL', 3, 1, 12) + subtable,
    'glyf': glyph,
    'head': pack('>4L2H2Q4h2H3h', 0x10000, 0x10000, 0, 0x5F0F3CF5, 3, 1000, 0, 0, *bounds, 0, 8, 2, 0, 0),
    'hhea': pack('>L3hH11hH', 0x10000, ASCENT, DESCENT, 0, ADVANCE, 50, 50, 1250, 1, 0, 0, 0, 0, 0, 0, 0, 2),
    'hmtx': pack('>HhHh', ADVANCE, 0, ADVANCE, bounds[0]),
    'loca': pack('>3H', 0, 0, len(glyph) // 2),
    'maxp': pack('>L14H', 0x10000, 2, total, len(contours), 0, 0, 2, 0, 0, 0, 0, 0, 0, 0, 0),
    'name': name_table(),
    'post': pack('>2L2h5L', 0x30000, 0, -100, 50, 1, 0, 0, 0, 0),
}


def checksum(data):
    data += b'\0' * (-len(data) % 4)
    return sum(int.from_bytes(data[i:i + 4], 'big') for i in range(0, len(data), 4)) & 0xFFFFFFFF


offset = 12 + 16 * len(tables)
directory, body = pack('>L4H', 0x10000, len(tables), 128, 3, len(tables) * 16 - 128), b''
for tag in sorted(tables):
    data = tables[tag]
    directory += tag.encode() + pack('>3L', checksum(data), offset + len(body), len(data))
    body += data + b'\0' * (-len(data) % 4)
font = directory + body
head = offset + body.index(pack('>3L', 0x10000, 0x10000, 0))
font = font[:head + 8] + pack('>L', (0xB1B0AFBA - checksum(font)) & 0xFFFFFFFF) + font[head + 12:]

page = Path(__file__).resolve().parent.parent / 'app.html'
html, count = re.subn(r'(url\(data:font/ttf;base64,)[^)]*', lambda m: m[1] + base64.b64encode(font).decode(),
                      page.read_text(encoding='utf-8'))
assert count == 1, 'app.html needs exactly one embedded font'
page.write_text(html, encoding='utf-8')
print(f'{len(font)} bytes')
