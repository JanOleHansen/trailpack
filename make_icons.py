"""Draws the placeholder app icons into icons/ (needs: pip install Pillow)."""
from pathlib import Path
from PIL import Image, ImageDraw

out = Path(__file__).parent / "icons"
out.mkdir(exist_ok=True)

def icon(name, size, scale):
    big = 1024
    image = Image.new("RGB", (big, big), "#1f6048")
    draw = ImageDraw.Draw(image)
    at = lambda x, y: (big / 2 + (x - .5) * big * scale, big / 2 + (y - .5) * big * scale)
    draw.polygon([at(.08, .76), at(.40, .24), at(.72, .76)], fill="#f5f6f4")
    draw.polygon([at(.46, .76), at(.68, .42), at(.92, .76)], fill="#7cc4a4")
    image.resize((size, size), Image.LANCZOS).save(out / name)

icon("icon-192.png", 192, 1)
icon("icon-512.png", 512, 1)
icon("maskable-512.png", 512, .74)  # keeps the drawing inside the safe circle
icon("apple-touch-icon.png", 180, .92)
