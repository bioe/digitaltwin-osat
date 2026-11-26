"""Replace the low-res plan crops in public/logos with sharper logos: big brands from Wikipedia
logo files, local tenants from the Subang Skypark tenant directory. Anything not found keeps its crop. Run after crop_logos.py:
    python subang/scripts/fetch_logos.py
"""
import io
import json
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

from PIL import Image, ImageChops, ImageDraw

OUT = Path(__file__).resolve().parent.parent / 'public' / 'logos'
SIZE = 256
UA = {'User-Agent': 'Mozilla/5.0 logo-fetch-script/1.0'}
TITLES = {  # logo file -> English Wikipedia article, or an exact 'File:' when the article search picks wrong
    'subway': 'Subway (restaurant)', 'burgerking': 'File:Burger King 2020.svg', 'airasia': 'AirAsia',
    'transnusa': 'TransNusa', 'firefly': 'Firefly (airline)', 'batikair': 'Batik Air Malaysia',
    'cimb': 'CIMB', 'mynews': 'MyNews', 'coffeebean': 'The Coffee Bean & Tea Leaf',
    'watsons': 'Watsons', 'zus': 'Zus Coffee', 
    'starbucks': 'Starbucks', 'tealive': 'Tealive', 'hertz': 'Hertz Global Holdings',
    'famousamos': 'Famous Amos', 'krispykreme': 'Krispy Kreme', 'maybank': 'Maybank',
    'affin': 'Affin Bank', 'seveneleven': '7-Eleven',
    'sks': 'SKS Airways', 'pdrm': 'File:Royal Malaysian Police.svg', 'cu': 'File:CU BI (2017).svg',
}

SKYPARK = 'https://www.subangskypark.com/wp-content/uploads/'
DIRECT = {  # logo file -> image on the airport's own tenant pages (passengers-information/while-youre-here)
    'oldtown': '2019/02/Old_town_logo.png', 'nasikandar': '2019/07/Untitled-1.jpg',
    'bungkus': '2023/01/BKK-Logo.png', 'obriens': '2024/08/obriens-irish-sandwich-bar-logo-2-edit.jpg',
    'teagarden': '2024/08/Tea-Garden-edit.jpg', 'petitemaison': '2024/11/Logo-edit.jpg',
    'puas': '2024/12/LOGO-PUAS.jpg', 'zulan': '2024/12/Zulan-Logo-Square-e1734681933640.jpg',
    'cafemesra': '2025/07/Mesra-logo.png', 'shins': '2025/07/Logo-e1751445379208.jpeg',
    'pillbox': '2019/07/27.jpg', 'selcare': '2019/07/Slecare.jpg',
    'beryls': '2024/12/Beryls-Logo-Square-jpg-e1734681202813.jpg',
    'helloglass': '2024/12/Hello-Glass-Logo-e1734683283393.jpeg', 'superstrap': '2019/08/SUPERSTRAP.jpg',
    'skylounge': '2019/02/Peugeot_lounge_logo.png', 'skypark': '2018/09/SkyPark-Pantone-Logo.png',
    'chocolatebox': '2019/02/Chocolate_box_logo.png', 'airportgadget': '2019/07/25.jpg',
}


def get(url: str) -> bytes:
    for wait in (2, 20, 60):  # Wikimedia throttles bursts: go slow, back off on 429
        time.sleep(wait)
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=30) as r:
                return r.read()
        except urllib.error.HTTPError as e:
            if e.code != 429:
                raise
    raise RuntimeError('rate limited')


SKIP = ('commons-logo', 'wiki', 'oojs', 'icon', 'symbol', 'portal', 'flag')


def thumb_url(title: str, key: str) -> str | None:
    """A file used on the article whose name says 'logo' - the infobox picture is often a photo."""
    q = urllib.parse.urlencode({
        'action': 'query', 'format': 'json', 'redirects': 1, 'titles': title,
        'prop': 'imageinfo', 'iiprop': 'url', 'iiurlwidth': 400,
        **({} if title.startswith('File:') else {'generator': 'images', 'gimlimit': 500}),
    })
    pages = json.loads(get('https://en.wikipedia.org/w/api.php?' + q)).get('query', {}).get('pages', {})
    if title.startswith('File:'):
        return next(iter(pages.values()))['imageinfo'][0]['thumburl']
    logos = [p for p in pages.values()
             if 'logo' in p['title'].lower() and not any(x in p['title'].lower() for x in SKIP) and p.get('imageinfo')]
    # prefer a file named after the brand over a parent company / partner logo
    logos.sort(key=lambda p: (key not in re.sub(r'[^a-z0-9]', '', p['title'].lower()), len(p['title'])))
    return logos[0]['imageinfo'][0]['thumburl'] if logos else None


def bubble(logo: Image.Image) -> Image.Image:
    """Logo centred on a disc, same look as the plan's bubbles. Disc takes the artwork's own background."""
    logo = logo.convert('RGBA')
    corner = logo.getpixel((1, 1))
    bg = corner[:3] if corner[3] > 250 else (255, 255, 255)
    flat = Image.alpha_composite(Image.new('RGBA', logo.size, bg + (255,)), logo).convert('RGB')
    # trim the empty margin so small artwork in a big square still fills the bubble
    box = ImageChops.difference(flat, Image.new('RGB', flat.size, bg)).point(lambda v: 255 if v > 24 else 0).getbbox()
    flat = flat.crop(box or (0, 0, *flat.size))
    # fit inside the circle: the logo's diagonal must not exceed ~92% of the diameter
    k = SIZE * 0.92 / (flat.width ** 2 + flat.height ** 2) ** 0.5
    flat = flat.resize((max(1, round(flat.width * k)), max(1, round(flat.height * k))), Image.LANCZOS)
    out = Image.new('RGBA', (SIZE, SIZE), (0, 0, 0, 0))
    ImageDraw.Draw(out).ellipse((1, 1, SIZE - 2, SIZE - 2), fill=bg)
    out.paste(flat, ((SIZE - flat.width) // 2, (SIZE - flat.height) // 2))
    return out


only = set(sys.argv[1:])
for name, src in {**TITLES, **DIRECT}.items():
    if only and name not in only:
        continue
    try:
        if name in DIRECT:
            url = SKYPARK + src
        else:
            url = thumb_url(src, re.sub(r'[^a-z0-9]', '', src.split(' (')[0].lower())[:5])
        if not url:
            print(f'-- {name}: no logo file on "{src}", keeping crop')
            continue
        bubble(Image.open(io.BytesIO(get(url)))).save(OUT / f'{name}.png')
        print(f'ok {name}: {url.rsplit("/", 1)[-1][:60]}')
    except Exception as e:  # one bad brand must not stop the rest
        print(f'!! {name}: {e}, keeping crop')
