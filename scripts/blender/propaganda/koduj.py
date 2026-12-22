# KLATKI PNG -> PĘTLA WEBM (VP9) — koder wbudowany w Blendera, bez ffmpeg w systemie. Ten sam plik gra w Chrome i w Electronie.
#   blender -b --factory-startup --python-exit-code 1 --python scripts/blender/propaganda/koduj.py -- <katalog klatek> <wynik.webm> [kl./s 24] [jakość HIGH]
# Bez dźwięku i bez krzywej tonów (klatki mają już gotowe barwy). Klucz co 24 klatki: pętla wraca na początek bez czekania na dekoder.
import sys
from pathlib import Path
import bpy


def koduj(klatki, wynik, fps=24, jakosc='HIGH'):
    pliki = sorted(Path(klatki).resolve().glob('*.png'))
    if not pliki: raise SystemExit(f'Brak klatek PNG w {klatki}')
    obraz = bpy.data.images.load(str(pliki[0])); W, H = obraz.size
    s = bpy.data.scenes.new('Koder'); bpy.context.window.scene = s
    s.render.resolution_x, s.render.resolution_y, s.render.resolution_percentage = W, H, 100
    s.render.fps, s.frame_start, s.frame_end = int(fps), 1, len(pliki)
    s.view_settings.view_transform = 'Standard'; s.view_settings.look = 'None'
    s.sequencer_colorspace_settings.name = 'sRGB'
    se = s.sequence_editor_create()
    pasek = se.strips.new_image('film', str(pliki[0]), 1, 1)
    for p in pliki[1:]: pasek.elements.append(p.name)
    pasek.frame_final_duration = len(pliki) if hasattr(pasek, 'frame_final_duration') else len(pliki)
    r = s.render
    r.use_sequencer = True; r.use_compositing = False
    if hasattr(r.image_settings, 'media_type'): r.image_settings.media_type = 'VIDEO'
    r.image_settings.file_format = 'FFMPEG'
    f = r.ffmpeg
    f.format = 'WEBM'; f.codec = 'WEBM'; f.audio_codec = 'NONE'; f.gopsize = 24; f.ffmpeg_preset = 'GOOD'
    f.constant_rate_factor = jakosc
    wynik = Path(wynik).resolve(); wynik.parent.mkdir(parents=True, exist_ok=True)
    r.filepath = str(wynik); r.use_file_extension = False
    bpy.ops.render.render(animation=True, scene=s.name)
    if not wynik.exists(): raise SystemExit(f'Koder nie zapisał {wynik}')
    print(f'[koduj] {len(pliki)} klatek {W}x{H} @{fps} -> {wynik} ({wynik.stat().st_size/1e6:.2f} MB)')


if __name__ == '__main__':
    a = sys.argv[sys.argv.index('--') + 1:]
    koduj(a[0], a[1], *([int(a[2])] if len(a) > 2 else []), *a[3:4])
