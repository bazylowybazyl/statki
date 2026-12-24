# Wspólne czcionki i barwy rysunków (plan.py, przekroj.py).
import numpy as np
from PIL import ImageFont

F = lambda n, b=False: ImageFont.truetype('C:/Windows/Fonts/' + ('seguisb.ttf' if b else 'segoeui.ttf'), n)
TLO, TEKST, CICHY = (18, 23, 30), (238, 240, 236), (158, 170, 180)
B = {k: np.array(v, float) for k, v in dict(plytka=(121, 219, 208), laguna=(38, 160, 182), glebia=(12, 84, 132), row=(6, 36, 84), piasek=(241, 218, 166), miasto=(203, 194, 178), zielen=(74, 128, 66), park=(112, 158, 84),
     stare=(96, 90, 86), kanal=(44, 52, 64), poklad=(74, 84, 98), doki=(98, 88, 66), sciana=(66, 62, 62), planeta=(22, 40, 58)).items()}
