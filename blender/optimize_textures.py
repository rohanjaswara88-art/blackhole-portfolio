"""Shrink the Blender-baked disk map for the web (PNG ~13 MB -> WebP ~1-2 MB, alpha kept).
Run with a normal Python that has Pillow:  python blender/optimize_textures.py"""
import os
from PIL import Image

TEX = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "public", "textures")
src = os.path.join(TEX, "disk.png")
im = Image.open(src).convert("RGBA")
dst = os.path.join(TEX, "disk.webp")
im.save(dst, "WEBP", quality=93, method=6, alpha_quality=100)
print("disk.webp", os.path.getsize(dst))
