# Number strip for the starting gate plates: python3 gate_numbers.py out.png N
import sys, os
from PIL import Image, ImageDraw, ImageFont
atlas, N = sys.argv[1], int(sys.argv[2])
cw, ch = 128, 112
img = Image.new('RGB', (cw * N, ch), (245, 205, 40)); dr = ImageDraw.Draw(img)
font = None
for f in ('/System/Library/Fonts/Supplemental/Arial Bold.ttf', '/System/Library/Fonts/Helvetica.ttc'):
    if os.path.exists(f): font = ImageFont.truetype(f, 92); break
for i in range(N):
    dr.rectangle([i * cw + 3, 3, i * cw + cw - 4, ch - 4], outline=(20, 20, 20), width=5)
    t = str(i + 1); bb = dr.textbbox((0, 0), t, font=font)
    dr.text((i * cw + (cw - (bb[2] - bb[0])) / 2 - bb[0], (ch - (bb[3] - bb[1])) / 2 - bb[1]), t, fill=(15, 15, 15), font=font)
img.save(atlas)
