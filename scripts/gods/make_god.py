"""
Turn any statue picture into a site-ready cut-out: background removed, toned to the
black / grey / gold palette, saved as a transparent WebP in src/assets/gods/.

Why this exists: pictures saved from Pinterest and similar sites are other people's
work, so they are not shipped in this repo. Save the ones you have the right to use
into scripts/gods/inbox/, run this, and import the result like the others
(see src/pages/RoadIndex.jsx for how a god is placed).

    python3 -m venv .venv && .venv/bin/pip install "rembg[cpu]" pillow
    .venv/bin/python scripts/gods/make_god.py scripts/gods/inbox/*.jpg

Optional: --shades adds the gold sunglasses (set --eye-x/--eye-y as 0..1 of the
cut-out's width/height, --lens-w as a fraction of the width).
"""
import argparse, math, os, sys
from PIL import Image, ImageDraw, ImageEnhance, ImageFilter, ImageOps
from rembg import new_session, remove

OUT = os.path.join(os.path.dirname(__file__), '..', '..', 'src', 'assets', 'gods')

def tone(im, cut):
    a = cut.split()[3].filter(ImageFilter.GaussianBlur(0.7))
    g = ImageEnhance.Contrast(ImageOps.autocontrast(ImageOps.grayscale(im), cutoff=1)).enhance(1.2)
    rgb = Image.merge('RGB', (g.point(lambda v: min(255, int(v * 1.02))), g, g.point(lambda v: int(v * 0.94))))
    out = rgb.convert('RGBA'); out.putalpha(a)
    return out.crop(out.getbbox())

def shades(im, ex, ey, lw):
    W, H = im.size; s = 3
    ov = Image.new('RGBA', (W * s, H * s), (0, 0, 0, 0)); d = ImageDraw.Draw(ov)
    w, h = lw * W, lw * W * 0.6
    for dx in (-0.62, 0.62):
        cx, cy = ex * W + dx * w, ey * H
        pts = []
        for i in range(64):
            t = 2 * math.pi * i / 64; c, sn = math.cos(t), math.sin(t)
            pts.append(((cx + math.copysign(abs(c) ** 0.5, c) * w / 2) * s, (cy + math.copysign(abs(sn) ** 0.5, sn) * h / 2) * s))
        d.polygon(pts, fill=(255, 201, 0, 205)); d.line(pts + [pts[0]], fill=(255, 244, 160, 255), width=3 * s)
    d.line([((ex * W - 0.1 * w) * s, ey * H * s), ((ex * W + 0.1 * w) * s, ey * H * s)], fill=(255, 201, 0, 255), width=8 * s)
    ov = ov.resize((W, H), Image.LANCZOS); im = im.copy(); im.alpha_composite(ov); return im

if __name__ == '__main__':
    ap = argparse.ArgumentParser(); ap.add_argument('files', nargs='+')
    ap.add_argument('--shades', action='store_true'); ap.add_argument('--eye-x', type=float, default=.5)
    ap.add_argument('--eye-y', type=float, default=.3); ap.add_argument('--lens-w', type=float, default=.2)
    a = ap.parse_args(); sess = new_session('isnet-general-use'); os.makedirs(OUT, exist_ok=True)
    for f in a.files:
        im = Image.open(f).convert('RGB'); im.thumbnail((1500, 1900))
        out = tone(im, remove(im, session=sess))
        if a.shades: out = shades(out, a.eye_x, a.eye_y, a.lens_w)
        name = os.path.splitext(os.path.basename(f))[0] + '.webp'
        out.save(os.path.join(OUT, name), quality=90, method=6); print('wrote', name, out.size)
