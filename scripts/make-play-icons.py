import os, sys
from PIL import Image, ImageDraw

SRC_CANDIDATES = ["play-app/play-icon.png", "play-app/icon-512.png", "play-app/images/Logo.png", "favicon-512.png"]
src_path = next((p for p in SRC_CANDIDATES if os.path.isfile(p)), None)
if not src_path:
    print("No source icon found", file=sys.stderr)
    sys.exit(1)

src_img = Image.open(src_path).convert("RGBA")

def make_circular_icon(im, size, add_ring=True):
    sq = im.resize((size, size), Image.LANCZOS)
    scale = 4
    big = size * scale
    mask_big = Image.new("L", (big, big), 0)
    pad = max(2, int(round(size * 0.015))) * scale
    ImageDraw.Draw(mask_big).ellipse((pad, pad, big - pad, big - pad), fill=255)
    mask = mask_big.resize((size, size), Image.LANCZOS)
    out = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    out.paste(sq, (0, 0), mask)
    if add_ring and size >= 72:
        ring_big = Image.new("RGBA", (big, big), (0, 0, 0, 0))
        dr = ImageDraw.Draw(ring_big)
        rw = max(2, int(round(size * 0.014))) * scale
        dr.ellipse((pad, pad, big - pad, big - pad), outline=(0, 243, 255, 225), width=rw)
        in_pad = pad + rw
        dr.ellipse((in_pad, in_pad, big - in_pad, big - in_pad), outline=(251, 191, 36, 175), width=max(1, rw // 2))
        out = Image.alpha_composite(out, ring_big.resize((size, size), Image.LANCZOS))
    return out

def make_adaptive_foreground(im, canvas_size=432):
    fg = Image.new("RGBA", (canvas_size, canvas_size), (0, 0, 0, 0))
    inner = int(round(canvas_size * 0.72))
    circ = make_circular_icon(im, inner, add_ring=True)
    off = (canvas_size - inner) // 2
    fg.paste(circ, (off, off), circ)
    return fg

os.makedirs("play-app/icons", exist_ok=True)
os.makedirs("play-app/images", exist_ok=True)

for tag, sz in [("mdpi", 48), ("hdpi", 72), ("xhdpi", 96), ("xxhdpi", 144), ("xxxhdpi", 192)]:
    make_circular_icon(src_img, sz, add_ring=(sz >= 72)).save(f"play-app/icons/ic_{tag}.png", "PNG", optimize=True)

make_adaptive_foreground(src_img, 432).save("play-app/icons/ic_launcher_foreground.png", "PNG", optimize=True)
make_circular_icon(src_img, 256, add_ring=True).save("play-app/icons/splash_logo.png", "PNG", optimize=True)
make_circular_icon(src_img, 192, add_ring=True).save("play-app/images/Logo.png", "PNG", optimize=True)
print("[ICONS] Generated crisp circular icons + Android Adaptive foreground from", src_path)
