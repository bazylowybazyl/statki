# RENDER WIDOKU BAZY TORU 21 (osobny proces na widok):
#   blender -b --factory-startup --python-exit-code 1 --python scripts/blender/tor21/wspolne/render.py -- koncepcja=brak widok=start
# Parametry: koncepcja=<nazwa z scripts/blender/tor21/koncepcje | brak>, widok=<nazwa z trasa.py albo kadr_<nazwa> ze statki.py / przyroda.py>,
#            probki= (domyślnie dobrane do widoku), limit= (sekundy próbkowania, 42), szer= (1920), exr=1, zapis=blend (dokłada scenę .blend), gpu=0 (procesor).
#            widok=zblizenie nazwa=<plik> — własne ujęcie: m=<miejsce> oko=x,y,z cel=x,y,z fov= okret= albo z=<widok> px=kolumna,wiersz fov= dojazd= (trasa.zblizenie),
#            ped=1 — kadr w pędzie: tor rozmyty o drogę z migawki 1/120 s, wynik jako <widok>_ped.png (tak widzi go gracz przy 30 km/s).
# Wynik: .tmp/blender/tor21/<koncepcja>/<widok>.png + <widok>.json (czasy, próbki, pamięć karty, jasność obrazu po tonowaniu).
import importlib.util
import json
import os
import subprocess
import sys
import time
from pathlib import Path
import numpy as np
import bpy

T0 = time.time()
TU = Path(__file__).resolve().parent
sys.dont_write_bytecode = True
sys.path.insert(0, str(TU))
import baza
from blokada import Blokada, MiejsceBudowy

arg = dict(a.split('=', 1) for a in (sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []))
KONCEPCJA, WIDOK = arg.get('koncepcja', 'brak'), arg.get('widok', 'start')
PED = arg.get('ped') == '1'; PLIK_WY = (arg.get('nazwa', 'zblizenie') if WIDOK == 'zblizenie' else WIDOK) + ('_ped' if PED else '')
SZER = int(arg.get('szer', 1920)); WYS = round(SZER * 9 / 16)
PROBKI = dict({k: 64 for k in (*baza.trasa.KADRY_TRASY, *baza.trasa.KADRY_BOKU)}, tor=64, tor_bok=64, tunel=128, tunel_szybki=128, rampa=128)    # pozostałe widoki: 96
MODULY_KADROW = ('statki', 'przyroda')


def znajdz_kadr(nazwa):
    """Widok z trasa.py albo z modułu, który ma funkcję kadr_<nazwa>() (opis umowy: CZYTAJ.md, „Widoki z modułów”)."""
    if nazwa == 'zblizenie': return baza.trasa.zblizenie(arg, znajdz_kadr)
    if nazwa in baza.WIDOKI + baza.WIDOKI_DODATKOWE: return baza.widok(nazwa)
    znane = []; wlasne = TU.parent / 'koncepcje' / KONCEPCJA                     # koncepcja może mieć własne ujęcia w `kadry.py`
    if (wlasne / 'kadry.py').exists():
        sys.path.insert(0, str(wlasne)); import kadry
        if f := getattr(kadry, 'kadr_' + nazwa, None): return f(arg)
        znane += [k[5:] for k in dir(kadry) if k.startswith('kadr_')]
    for m in MODULY_KADROW:
        if not (TU / f'{m}.py').exists(): continue
        modul = importlib.import_module(m); f = getattr(modul, 'kadr_' + nazwa, None)
        if not f: znane += [k[5:] for k in dir(modul) if k.startswith('kadr_')]; continue
        k = dict(f()); brak = [q for q in ('miejsce', 'oko') if q not in k]
        if brak or ('cel' not in k and 'przod' not in k): raise SystemExit(f'{m}.kadr_{nazwa}() musi oddać miejsce, oko oraz cel albo przod')
        if k['miejsce'] not in baza.MIEJSCA: raise SystemExit(f'{m}.kadr_{nazwa}(): nieznane miejsce {k["miejsce"]}')
        k['oko'] = np.array(k['oko'], float)
        if 'przod' not in k: p = np.array(k['cel'], float) - k['oko']; k['przod'] = p / np.linalg.norm(p)
        k.setdefault('gora', np.array([0, 0, 1.0])); k.setdefault('fov', 50.0); k.setdefault('okret', None)
        return k
    raise SystemExit(f'Nieznany widok {nazwa}. Są: ' + ', '.join(baza.WIDOKI + baza.WIDOKI_DODATKOWE + tuple(znane)))


def jasnosc(o):
    """Średnia luminancja i udział pikseli prawie czarnych gotowego obrazu (wartości PNG 0–1, wagi Rec. 709)."""
    l = np.clip(o, 0, 1) @ np.array([.2126, .7152, .0722]); return round(float(l.mean()), 4), round(float((l < baza.trasa.JASNOSC['ciemny']).mean()), 4)


def log(*a): print(f'[tor21 {time.time() - T0:6.1f} s]', *a, flush=True)


def aces(c): return np.clip(c * (2.51 * c + .03) / (c * (2.43 * c + .59) + .14), 0, 1)          # acesGry (kolorGry.js)
def srgb(c): return np.where(c <= .0031308, c * 12.92, 1.055 * np.maximum(c, 1e-9) ** .41666 - .055)


def _zmniejsz(a, h, w):
    """Zmniejszenie z próbkowaniem liniowym w środkach pikseli (jak karta w mipach bloomu)."""
    def os(b, n, axis):
        m = b.shape[axis]; p = (np.arange(n) + .5) * m / n - .5; i = np.clip(np.floor(p).astype(int), 0, m - 1); f = p - np.floor(p)
        ks = [1, 1, 1]; ks[axis] = n
        return b.take(i, axis) * (1 - f.reshape(ks)) + b.take(np.minimum(i + 1, m - 1), axis) * f.reshape(ks)
    return os(os(a, h, 0), w, 1)


def bloom(o, sila=.38, prom=.4, prog=.9):
    """Bloom gry: próg na luminancji, pięć mipów z jądrami 6–22, kompozyt BloomNode (src/3d/tsl/bloomCompute.js)."""
    lum = o @ np.array([.2126, .7152, .0722]); t = np.clip((lum - prog) / .01, 0, 1)
    h, w = round(o.shape[0] / 2), round(o.shape[1] / 2)
    a = _zmniejsz(np.minimum(o, 60) * (t * t * (3 - 2 * t))[..., None], h, w)
    wynik = np.zeros_like(o)
    for r, wsp in zip((6, 10, 14, 18, 22), (1.0, .8, .6, .4, .2)):
        a = _zmniejsz(a, h, w) if a.shape[:2] != (h, w) else a
        k = np.exp(-.5 * (np.arange(-r + 1, r) / (r / 3)) ** 2); k /= k.sum()
        for ax in (1, 0):
            b = np.pad(a, [(r - 1, r - 1) if q == ax else (0, 0) for q in range(3)], 'edge')
            a = sum(k[i] * b.take(range(i, i + a.shape[ax]), ax) for i in range(len(k)))
        wynik += _zmniejsz(a, *o.shape[:2]) * (wsp + (1.2 - wsp - wsp) * prom)
        h, w = round(h / 2), round(w / 2)
    return o + wynik * sila


class PamiecKarty:
    """Szczyt pamięci karty TEGO procesu (liczniki Windows per PID; karta jest wspólna z innymi sesjami)."""
    SKRYPT = ("$m=0; while($true){ $s=0; Get-CimInstance Win32_PerfFormattedData_GPUPerformanceCounters_GPUProcessMemory -Filter \"Name LIKE 'pid_%d[_]%%'\" "
              "| ForEach-Object { $s+=$_.DedicatedUsage }; if($s -gt $m){ $m=$s; [Console]::Out.WriteLine([int64]($m/1MB)); [Console]::Out.Flush() }; Start-Sleep -Milliseconds 200 }")

    def __enter__(self):
        self.p = None
        try: self.p = subprocess.Popen(['powershell', '-NoProfile', '-Command', self.SKRYPT % os.getpid()], stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, text=True)
        except OSError: pass
        return self

    def __exit__(self, *_):
        self.MiB = 0
        if self.p:
            self.p.terminate(); w = (self.p.communicate()[0] or '').split(); self.MiB = int(w[-1]) if w else 0


def ustaw_cycles(ile_probek):
    sc = bpy.context.scene; sc.render.engine = 'CYCLES'; c = sc.cycles
    if arg.get('gpu') != '0':
        pr = bpy.context.preferences.addons['cycles'].preferences
        pr.compute_device_type = 'OPTIX'; pr.get_devices()
        for d in pr.devices: d.use = d.type == 'OPTIX'
        c.device = 'GPU'
    c.samples = ile_probek; c.use_adaptive_sampling = True; c.adaptive_threshold = .012; c.adaptive_min_samples = 24
    c.time_limit = float(arg.get('limit', 42))      # próbkowanie najwyżej tyle sekund: polecenie mieści się w minucie także przy zajętej karcie
    c.use_denoising = True; c.denoiser = 'OPENIMAGEDENOISE'; c.denoising_use_gpu = arg.get('gpu') != '0'
    c.denoising_input_passes = 'RGB_ALBEDO_NORMAL'; c.denoising_prefilter = 'ACCURATE'
    # Wycięcia to przezroczysty materiał: promień wzdłuż cięcia mija setki ścian, a po wyczerpaniu limitu zostaje czarna smuga.
    c.max_bounces, c.diffuse_bounces, c.glossy_bounces, c.transmission_bounces, c.transparent_max_bounces = 4, 2, 2, 0, 256
    c.sample_clamp_indirect = 3.0; c.sample_clamp_direct = 0.0
    c.caustics_reflective = c.caustics_refractive = False
    c.use_auto_tile = False; c.blur_glossy = 1.0
    c.use_light_tree = True
    sc.view_settings.view_transform = 'Raw'
    sc.render.film_transparent = False
    sc.render.use_persistent_data = False


def koncepcja():
    if KONCEPCJA == 'brak':
        if baza.S.miejsce == 'centrum': baza.wytnij_rampe()                 # sam otwór, żeby kadry rampy pokazywały drogę okrętu
        return
    p = TU.parent / 'koncepcje' / KONCEPCJA / 'koncepcja.py'
    sys.path.insert(0, str(p.parent))
    spec = importlib.util.spec_from_file_location('koncepcja', p); m = importlib.util.module_from_spec(spec); spec.loader.exec_module(m)
    miejsca = getattr(m, 'MIEJSCA', baza.trasa.MIEJSCA_BAZOWE)
    if baza.S.miejsce not in miejsca: raise SystemExit(f'Koncepcja „{KONCEPCJA}” nie ma miejsca „{baza.S.miejsce}” (widok {WIDOK}); są: ' + ', '.join(miejsca))
    m.zbuduj(baza.S.miejsce, baza)


def main():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    k = znajdz_kadr(WIDOK); probki = int(arg.get('probki', k.get('probki', PROBKI.get(WIDOK, 96))))
    baza.zbuduj(k['miejsce'], zywe=k.get('zywe', WIDOK)); baza.S.ped = PED
    baza.S.kadr = ({q: v for q, v in k.items()}, arg.get('z', '') if WIDOK == 'zblizenie' else WIDOK)
    koncepcja(); log('koncepcja gotowa')
    if k.get('przekroj') is not None:
        baza.wytnij(-40000, 30000, k['przekroj'], 40000, -12000, 20000, 'przekrój boczny')
    baza.zastosuj()
    if k.get('okret') is not None: baza.atlas(k['okret'])
    baza.ustaw_kamere(k, SZER, WYS)
    if PED: rozmycie = baza.ped(baza.trasa.R_RINGU * np.arctan2(k['okret'][0, 3], baza.trasa.R_RINGU + k['okret'][1, 3]) if k.get('okret') is not None else 0.0)
    baza.swiatla_pomocnicze(WIDOK, k, KONCEPCJA == 'brak')
    ustaw_cycles(probki)
    bpy.context.view_layer.update()
    budowa = time.time() - T0; log('scena zbudowana')
    kat = baza.WYNIKI / KONCEPCJA; kat.mkdir(parents=True, exist_ok=True)
    if arg.get('zapis') == 'blend': bpy.ops.wm.save_as_mainfile(filepath=str(kat / f'{PLIK_WY}.blend'), compress=True)
    exr = kat / f'{PLIK_WY}.exr'
    sc = bpy.context.scene
    sc.render.image_settings.file_format = 'OPEN_EXR'; sc.render.image_settings.color_mode = 'RGB'; sc.render.image_settings.color_depth = '16'
    sc.render.filepath = str(exr)
    with Blokada(log=log) as bl, PamiecKarty() as pam:
        t = time.time(); bpy.ops.render.render(write_still=True); render = time.time() - t
    log(f'render {render:.1f} s, pamięć karty do {pam.MiB} MiB')
    im = bpy.data.images.load(str(exr)); im.colorspace_settings.name = 'Non-Color'
    px = np.empty(4 * SZER * WYS, np.float32); im.pixels.foreach_get(px)
    o = np.nan_to_num(px.reshape(WYS, SZER, 4)[..., :3], nan=0, posinf=60)
    wy = srgb(aces(bloom(o))); srednia, ciemne = jasnosc(wy)
    out = bpy.data.images.new('wynik', SZER, WYS, alpha=False); out.colorspace_settings.name = 'Non-Color'
    px[:] = 1; px.reshape(WYS, SZER, 4)[..., :3] = wy; out.pixels.foreach_set(px)
    out.filepath_raw = str(kat / f'{PLIK_WY}.png'); out.file_format = 'PNG'; out.save()
    if arg.get('exr') != '1': exr.unlink()
    J = baza.trasa.JASNOSC; za_ciemny = WIDOK in J['widoki'] + J['dodatkowe'] and (srednia < J['srednia'] or ciemne >= J['udzial'])
    log(f'jasność: średnia {srednia:.3f}, prawie czarne {ciemne:.0%}' + (f' — ZA CIEMNO (kontrakt: co najmniej {J["srednia"]}, mniej niż {J["udzial"]:.0%})' if za_ciemny else ''))
    (kat / f'{PLIK_WY}.json').write_text(json.dumps(dict(widok=PLIK_WY, koncepcja=KONCEPCJA, miejsce=k['miejsce'], budowa_s=round(budowa, 1), czekanie_s=round(bl.czekanie, 1),
        render_s=round(render, 1), probki=probki, szer=SZER, karta_MiB=pam.MiB, razem_s=round(time.time() - T0, 1), srednia_luminancja=srednia, udzial_ciemnych=ciemne, polecenie=' '.join(f'{k}={v}' for k, v in arg.items()), uwagi=[t for t, _ in baza.S.uwagi]), ensure_ascii=False), encoding='utf-8')
    for t, b in baza.S.uwagi: log('!! BŁĄD' if b else '!! UWAGA', t)
    log('zapisano', kat / f'{PLIK_WY}.png')


with MiejsceBudowy(log=log): main()
