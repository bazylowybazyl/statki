# WSPÓLNA BLOKADA KARTY: jeden render naraz na całym komputerze. Plik .tmp/blender/tor21/gpu.lock z PID właściciela
# zakłada się atomowo (O_EXCL). Wpis po procesie, który już nie żyje, usuwa jeden sprzątający naraz: pilnuje tego blokada
# systemowa na pliku gpu.lock.straz (system sam ją zwalnia, gdy proces zginie), a właściciel jest sprawdzany jeszcze raz pod nią.
import os
import time
from pathlib import Path

REPO = next(p for p in Path(__file__).resolve().parents if (p / '.git').exists())


def wspolne_repo(repo=REPO):
    """Główny folder repozytorium. W worktree `.git` to plik ze wskazaniem katalogu, a w nim `commondir` prowadzi do wspólnego `.git`:
    bez tego każde drzewo miałoby własną kolejkę i dwie sceny weszłyby do pamięci naraz."""
    g = repo / '.git'
    if g.is_dir(): return repo
    k = Path(g.read_text(encoding='utf-8').split(':', 1)[1].strip()); k = k if k.is_absolute() else (repo / k).resolve()
    c = k / 'commondir'
    return (k / c.read_text(encoding='utf-8').strip()).resolve().parent if c.exists() else repo


PLIK = wspolne_repo() / '.tmp/blender/tor21/gpu.lock'


def zyje(pid, od=None):
    """Czy działa proces, który założył wpis. `od` — czas założenia: proces młodszy od wpisu to inny program z tym samym PID."""
    if pid <= 0: return False
    if os.name != 'nt':
        try: os.kill(pid, 0); return True
        except OSError: return False
    import ctypes
    from ctypes import wintypes
    k = ctypes.WinDLL('kernel32', use_last_error=True)
    k.OpenProcess.restype = wintypes.HANDLE
    k.GetExitCodeProcess.argtypes = [wintypes.HANDLE, ctypes.POINTER(wintypes.DWORD)]
    k.GetProcessTimes.argtypes = [wintypes.HANDLE] + [ctypes.POINTER(wintypes.FILETIME)] * 4
    k.CloseHandle.argtypes = [wintypes.HANDLE]
    h = k.OpenProcess(0x1000, False, pid)
    if not h: return ctypes.get_last_error() == 5
    try:
        kod = wintypes.DWORD(); k.GetExitCodeProcess(h, ctypes.byref(kod))
        if kod.value != 259: return False
        t = [wintypes.FILETIME() for _ in range(4)]
        if od is not None and k.GetProcessTimes(h, *map(ctypes.byref, t)):
            start = ((t[0].dwHighDateTime << 32) + t[0].dwLowDateTime) / 1e7 - 11644473600
            if start > od + 2: return False
        return True
    finally: k.CloseHandle(h)


def _wpis():
    """(PID, czas założenia) albo None, gdy pliku nie ma lub właśnie jest zapisywany / kasowany. PID = 0 — wpis pusty albo
    nieczytelny (blokada takiego nie zapisuje, zostaje po ręcznej zmianie pliku): po 10 s jest martwy."""
    try: tresc, czas = PLIK.read_bytes().strip(), PLIK.stat().st_mtime
    except OSError: return None
    return (int(tresc) if tresc.isdigit() and int(tresc) < 2 ** 32 else 0), czas


def _martwy(w):
    return w is not None and (not zyje(w[0], w[1]) if w[0] else time.time() - w[1] > 10)


def _usun():
    """Kasowanie z powtórkami: na Windows plik otwarty akurat do odczytu przez czekającego odmawia usunięcia."""
    for _ in range(100):
        try: PLIK.unlink(); return True
        except FileNotFoundError: return True
        except OSError: time.sleep(.02)
    return False


def _sprzataj():
    """Usuwa martwy wpis. Najwyżej jeden proces naraz; kto nie dostał straży, po prostu czeka dalej."""
    with open(PLIK.with_name(PLIK.name + '.straz'), 'a+b') as f:
        try:
            if os.name == 'nt':
                import msvcrt; f.seek(0); msvcrt.locking(f.fileno(), msvcrt.LK_NBLCK, 1)
            else:
                import fcntl; fcntl.flock(f, fcntl.LOCK_EX | fcntl.LOCK_NB)
        except OSError: return
        try:
            if _martwy(_wpis()): _usun()                      # drugi raz, już pod strażą: wpis mógł w międzyczasie dostać żywego
        finally:
            if os.name == 'nt': f.seek(0); msvcrt.locking(f.fileno(), msvcrt.LK_UNLCK, 1)


def wolna_pamiec():
    """Wolna pamięć [GB]: (fizyczna, do zadeklarowania razem z plikiem stronicowania). Poza Windows bez ograniczeń."""
    if os.name != 'nt': return 99.0, 99.0
    import ctypes
    class M(ctypes.Structure): _fields_ = [('dl', ctypes.c_ulong), ('proc', ctypes.c_ulong)] + [(k, ctypes.c_ulonglong) for k in ('fiz', 'fizw', 'str_', 'strw', 'wir', 'wirw', 'roz')]
    m = M(); m.dl = ctypes.sizeof(M); ctypes.windll.kernel32.GlobalMemoryStatusEx(ctypes.byref(m)); return m.fizw / 2 ** 30, m.strw / 2 ** 30


class MiejsceBudowy:
    """Najwyżej `ile` scen w pamięci naraz na całym komputerze: gotowa scena z miastem zajmuje kilka GB i czeka z nimi na kartę.
    Trzyma je blokada systemowa na pliku, więc proces ubity w dowolnej chwili sam zwalnia miejsce."""
    def __init__(self, ile=int(os.environ.get('TOR21_SCENY', 1)), log=print, limit=7200):      # jedna: przy dwóch i grze w Chrome brakowało pamięci (2026-12-23)
        self.ile, self.log, self.limit, self.czekanie, self.f = ile, log, limit, 0.0, None

    def __enter__(self):
        if os.name != 'nt': return self
        import msvcrt
        PLIK.parent.mkdir(parents=True, exist_ok=True); t0 = time.time(); zgloszone = False
        while True:
            for i in range(self.ile):
                f = open(PLIK.with_name(f'budowa-{i}.lock'), 'a+b')
                try: f.seek(0); msvcrt.locking(f.fileno(), msvcrt.LK_NBLCK, 1); self.f = f; self._pamiec(); self.czekanie = time.time() - t0; return self
                except OSError: f.close()
            if not zgloszone: self.log(f'czekam na miejsce w pamięci (scen naraz: {self.ile})'); zgloszone = True
            if time.time() - t0 > self.limit: raise TimeoutError(f'Brak miejsca na budowę sceny dłużej niż {self.limit} s')
            time.sleep(.5)

    def _pamiec(self, fiz=4.0, razem=9.0, limit=2400):
        """Gry testowe innych sesji biorą po 10–16 GB: scena czeka, aż się zmieści. Po `limit` s rusza mimo to, żeby nie stanąć na dobre."""
        t0 = time.time(); zgloszone = False
        while time.time() - t0 < limit:
            a, b = wolna_pamiec(); gra = sum(1 for _ in (Path.home() / '.hullfall' / 'kolejka-chrome').glob('trzyma-*.json'))      # gra testowa dopiero rośnie: zostaw jej miejsce
            if a >= fiz and b >= razem + 5 * gra: return
            if not zgloszone: self.log(f'czekam na pamięć: wolne {a:.1f} GB, z plikiem stronicowania {b:.1f} GB'); zgloszone = True
            time.sleep(3)

    def __exit__(self, *_):
        if self.f: self.f.close()


class LekkaPraca(MiejsceBudowy):
    """Eksport siatek bez sceny (ok. 1–2 GB, kilka minut, bez karty): osobne miejsce, jedna taka praca naraz. Nie czeka za scenami z miastem, ale
    też pyta o pamięć, więc nie wejdzie, gdy gra testowa i scena zajęły prawie wszystko."""
    def __enter__(self):
        if os.name != 'nt': return self
        import msvcrt
        PLIK.parent.mkdir(parents=True, exist_ok=True); t0 = time.time()
        while True:
            f = open(PLIK.with_name('lekka-praca.lock'), 'a+b')
            try: f.seek(0); msvcrt.locking(f.fileno(), msvcrt.LK_NBLCK, 1); self.f = f; break
            except OSError: f.close(); time.sleep(.5)
            if time.time() - t0 > self.limit: raise TimeoutError('Brak miejsca na lekką pracę')
        while time.time() - t0 < self.limit:
            a, b = wolna_pamiec()
            if a >= 2.5 and b >= 5.5: return self
            time.sleep(3)
        raise TimeoutError('Brak pamięci na lekką pracę')


class Blokada:
    def __init__(self, log=print, limit=3600):
        self.log, self.limit, self.czekanie = log, limit, 0.0

    def __enter__(self):
        PLIK.parent.mkdir(parents=True, exist_ok=True)
        t0 = time.time(); zgloszone = False
        while True:
            try:
                f = os.open(PLIK, os.O_CREAT | os.O_EXCL | os.O_WRONLY)
                os.write(f, str(os.getpid()).encode()); os.close(f); break
            except (FileExistsError, PermissionError):
                w = _wpis()
                if _martwy(w): _sprzataj(); time.sleep(.02); continue
                pid = w[0] if w else 0
                if pid and not zgloszone: self.log(f'czekam na kartę (render procesu {pid})'); zgloszone = True
                if time.time() - t0 > self.limit: raise TimeoutError(('Karta zajęta przez proces ' + str(pid) if pid else f'Nieczytelny wpis w {PLIK}') + f' dłużej niż {self.limit} s')
                time.sleep(.5)
        self.czekanie = time.time() - t0
        return self

    def __exit__(self, *_):
        w = _wpis()
        if w is None: time.sleep(.05); w = _wpis()
        if w and w[0] == os.getpid(): _usun()
