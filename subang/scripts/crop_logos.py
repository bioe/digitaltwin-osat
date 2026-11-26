"""Crop the brand logo bubbles out of the floor plan PNGs into public/logos.
Run from repo root: python subang/scripts/crop_logos.py"""
from pathlib import Path
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
R, Z = 23, 4  # bubble radius in plan px, upscale factor
G = {  # name: bubble centre (x, y) in G Floor.png pixels
    'subway': (838, 664), 'burgerking': (905, 664), 'pillbox': (1010, 664), 'bestfriend': (1062, 664),
    'airasia': (1116, 662), 'transnusa': (1167, 664), 'adcrew': (1220, 664), 'helloglass': (1270, 687),
    'firefly': (564, 811), 'batikair': (500, 889), 'cimb': (649, 870), 'superstrap': (776, 868),
    'mynews': (585, 1006), 'coffeebean': (839, 1006), 'watsons': (943, 1006), 'zus': (1002, 1006),
    'beryls': (1059, 1006), 'jetsetgo': (1115, 1011), 'starbucks': (1201, 1006), 'tealive': (1269, 1006),
    'hertz': (1043, 827), 'famousamos': (1226, 786), 'krispykreme': (1313, 843), 'maybank': (1404, 663),
    'petitemaison': (1449, 692), 'bungkus': (1582, 692), 'kopisaigon': (1641, 683), 'nasikandar': (1743, 665),
    'zulan': (1793, 662), 'affin': (1346, 917), 'teagarden': (1447, 1006), 'cu': (1513, 1006),
    'kapitan': (1576, 1006), 'puas': (1642, 1006), 'cafemesra': (1607, 199), 'seveneleven': (1774, 330),
    'obriens': (1653, 442), 'shins': (1354, 541),
}
M = {
    'oldtown': (896, 440), 'sks': (608, 798), 'selcare': (1460, 440), 'skypark': (1669, 440),
    'skylounge': (1535, 604), 'pdrm': (1530, 798),
}
out = ROOT / 'public' / 'logos'
out.mkdir(parents=True, exist_ok=True)
for plan, spots in (('G Floor.png', G), ('M Floor.png', M)):
    im = Image.open(ROOT / 'materials' / plan).convert('RGBA')
    for name, (x, y) in spots.items():
        c = im.crop((x - R, y - R, x + R, y + R)).resize((2 * R * Z, 2 * R * Z), Image.LANCZOS)
        mask = Image.new('L', c.size, 0)
        ImageDraw.Draw(mask).ellipse((2, 2, c.width - 3, c.height - 3), fill=255)
        c.putalpha(mask)
        c.save(out / f'{name}.png')
print('wrote', len(G) + len(M), 'logos to', out)
