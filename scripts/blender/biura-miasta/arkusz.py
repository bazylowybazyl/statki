# -*- coding: utf-8 -*-
"""Skleja obrazy w siatkę: python arkusz.py <wynik> <kolumn> <obraz…>"""
import sys
from PIL import Image
I = [Image.open(p).convert('RGB') for p in sys.argv[3:]]; K = int(sys.argv[2]); w, h = I[0].size; R = (len(I) + K - 1) // K
P = Image.new('RGB', (w * K, h * R), I[0].getpixel((3, 3)))
for k, i in enumerate(I): P.paste(i, (k % K * w, k // K * h))
P.save(sys.argv[1]); print(sys.argv[1], P.size)
