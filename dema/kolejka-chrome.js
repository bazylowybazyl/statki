// KOLEJKA CHROME NARZĘDZI NA CAŁY KOMPUTER (prośba użytkownika 2026-12-14: „2 chromy naraz maks”).
// Headless Chrome z grą na WebGPU deklaruje ~10–11 GB pamięci (proces GPU 6–7 GB, strona ~4 GB). Kilka sesji, każda z
// własnym harnessem, zjadało RAM (aplikacja: „Your computer is almost out of memory”) i rozdmuchiwało pagefile na C:.
// Procesy node — także z innych worktree i z innych sesji — dzielą katalog `KATALOG_KOLEJKI` (w katalogu domowym, nie
// w %TEMP% / AppData: ten sam dla każdego procesu użytkownika):
//   `trzyma-<pid>-<los>.json`            proces z prawem do Chrome — najwyżej `limitChrome()` naraz,
//   `czeka-<ms>-<pid>-<los>.json`        bilet w kolejce; kolejność biletów = kolejność nazw (kto pierwszy, ten pierwszy),
//   `zamek`                              krótki zamek na przegląd katalogu i zamianę biletu w „trzyma”.
// Liczy się PROCES, nie Chrome: proces, który już trzyma miejsce, otwiera kolejne Chrome bez czekania (skrypt z dwoma
// Chrome naraz nie zakleszczy się sam ze sobą). Wpis martwy = proces nie żyje albo plik bez pulsu dłużej niż `MARTWY_MS`
// (numer procesu użyty ponownie po twardym ubiciu); Chrome-sieroty martwego wpisu (profile z pliku) dostaje `sieroty()`.
// BEZCZYNNOŚĆ (prośba użytkownika 2026-12-28: „17 czeka, trzeba to odchudzić”): Chrome, który od `limitCiszyMs()` nie dostał
// polecenia, oddaje miejsce, gdy ktoś czeka (`StraznikBezczynnosci`, wpięty w oba `startChrome`).
// DRUGIE MIEJSCE TYLKO DLA DEM (decyzja użytkownika 2026-12-28: „drugi Chrome tylko dla dem przy 10 GB wolnego RAM; gra i
// pomiary same”): przy limicie 1 obok JEDNEGO dema wejdzie drugie demo, gdy wolne jest `DRUGIE_GB` (obok dema, które dopiero
// się wczytuje — o `REZERWA_GB` więcej). Rodzaj przebiegu stoi w pliku kolejki (`rodzaj`); brak rodzaju (stary kod w innym
// worktree) = przebieg sam. Kolejność zostaje: demo nie wyprzedza czekającej gry, więc gra się doczeka.
// HULLFALL_CHROME_DRUGIE_GB — próg (0 = wyłączone).
// HULLFALL_CHROME_MAX — limit (domyślnie 1; 0 = bez kolejki). Błąd systemu plików nie blokuje narzędzia: ostrzeżenie
// i Chrome bez kolejki.
// AGENT: kolejka pilnuje tylko narzędzi. PRZED startem gry albo pomiaru sprawdź, czy użytkownik nie gra: zero połączeń na porcie 5173 i brak dużego Chrome mówią tylko o HULLFALL. Inną grę
// widać na liście procesów i w obciążeniu karty (`nvidia-smi`). Gdy gra, nie zaczynaj, a własną trwającą sesję zamknij.
// AGENT: nowe miejsce, które startuje Chrome narzędzia, bierze miejsce PRZED spawn i oddaje je przy zamknięciu — przez
// `czekajNaMiejsceChrome(profil)` / `closeChrome` z dema/rdzen-cdp.js (wzór: oba `startChrome`).
import { readdirSync, statSync, unlinkSync, renameSync, mkdirSync, readFileSync, writeFileSync, utimesSync, openSync, closeSync, existsSync } from 'node:fs';
import { join, basename } from 'node:path';
import { homedir, freemem } from 'node:os';

export const KATALOG_KOLEJKI = join(homedir(), '.hullfall', 'kolejka-chrome');
export const LIMIT_DOMYSLNY = 1;   // prośba użytkownika 2026-12-24: „zmniejsz kolejke do jednego przebiegu naraz” (wcześniej 2)
/** Co ile proces odświeża czas swojego pliku (puls). */
const PULS_MS = 30_000;
/** Plik bez pulsu dłużej niż to = martwy, nawet gdy proces o tym numerze żyje (numer użyty ponownie). */
export const MARTWY_MS = 30 * 60_000;
/** Zamek starszy niż to = porzucony (proces padł w trakcie przeglądu, który trwa milisekundy). */
const ZAMEK_STARY_MS = 30_000;
/** Co ile czekający wypisuje, na co czeka. */
const LOG_CO_MS = 60_000;
const RE_TRZYMA = /^trzyma-(\d+)-[a-z0-9]+\.json$/;
const RE_CZEKA = /^czeka-(\d+)-(\d+)-[a-z0-9]+\.json$/;
const BEZ_KOLEJKI = Object.freeze({ profil() {}, zwolnij() {} });

/** Limit Chrome naraz z `HULLFALL_CHROME_MAX` (puste / złe → domyślny; 0 = bez kolejki). */
export function limitChrome(env = process.env) {
  const v = env.HULLFALL_CHROME_MAX;
  if (v === undefined || String(v).trim() === '') return LIMIT_DOMYSLNY;
  const n = Math.floor(Number(v));
  return Number.isFinite(n) && n >= 0 ? n : LIMIT_DOMYSLNY;
}

/** Wolny RAM [GB], przy którym obok dema wejdzie drugie demo. */
export const DRUGIE_GB = 10;
/** Zapas [GB] na demo, które ma miejsce krócej niż `SWIEZY_MS` i jeszcze nie zajęło swojej pamięci (zmierzone 4–4,7). */
export const REZERWA_GB = 4.5, SWIEZY_MS = 90_000;
/** Próg drugiego miejsca [GB] z `HULLFALL_CHROME_DRUGIE_GB` (puste / złe → domyślny; 0 = drugiego miejsca nie ma). */
export function progDrugiegoGB(env = process.env) {
  const v = env.HULLFALL_CHROME_DRUGIE_GB;
  const n = v === undefined || String(v).trim() === '' ? NaN : Number(v);
  return Number.isFinite(n) && n >= 0 ? n : DRUGIE_GB;
}

/** Po ilu sekundach bez poleceń Chrome oddaje miejsce czekającym. */
export const CISZA_DOMYSLNA_S = 60;
/** Limit bezczynności [ms] z `HULLFALL_CHROME_CISZA` w sekundach (puste / złe → domyślny; 0 = bez strażnika). */
export function limitCiszyMs(env = process.env) {
  const v = env.HULLFALL_CHROME_CISZA;
  const n = v === undefined || String(v).trim() === '' ? NaN : Number(v);
  return (Number.isFinite(n) && n >= 0 ? n : CISZA_DOMYSLNA_S) * 1000;
}

/**
 * Strażnik bezczynnego Chrome. `stan()` → `{ wToku, licznik }`: polecenie albo zamierzone czekanie w toku i licznik, który
 * rośnie z każdym poleceniem. Bezczynność liczy się w KROKACH zegara, nie z różnicy czasu: liczenie, które blokuje wątek
 * (porównanie obrazów, Python przez execFileSync), nie daje kroków, więc nie wygląda na bezczynność.
 */
export class StraznikBezczynnosci {
  constructor({ stan, ktosCzeka, zamknij, limitMs = limitCiszyMs(), krokMs = 5000 }) {
    this.stan = stan; this.ktosCzeka = ktosCzeka; this.zamknij = zamknij;
    this.limitMs = limitMs; this.krokMs = krokMs;
    this._licznik = -1; this._bez = 0; this._zegar = null;
  }

  start() {
    if (this._zegar || !(this.limitMs > 0)) return this;
    this._zegar = setInterval(() => this.tyk(), this.krokMs);
    this._zegar.unref?.();
    return this;
  }

  stop() { if (this._zegar) clearInterval(this._zegar); this._zegar = null; }

  /** Jeden krok zegara; true = Chrome właśnie zamykane. Póki nikt nie czeka, bezczynny Chrome zostaje. */
  tyk() {
    const s = this.stan();
    if (s.wToku || s.licznik !== this._licznik) { this._licznik = s.licznik; this._bez = 0; return false; }
    this._bez += this.krokMs;
    if (this._bez < this.limitMs || !this.ktosCzeka()) return false;
    this.stop();
    this.zamknij(this._bez);
    return true;
  }
}

/** Czy proces o tym numerze żyje (sygnał 0 — tylko sprawdzenie, także na Windows). */
export function pidZyje(pid) {
  if (!(pid > 0)) return false;
  try { process.kill(pid, 0); return true; } catch (e) { return e.code === 'EPERM'; }
}

/** Krótki opis procesu do komunikatów innych czekających: katalog (worktree) i polecenie. */
export function opisProcesu() {
  const cmd = process.argv.slice(1).map((a, i) => (i === 0 ? basename(a) : a)).join(' ');
  return `${basename(process.cwd())}: ${cmd}`.slice(0, 180);
}

const losowe = () => Math.random().toString(36).slice(2, 8);
const czytajJson = (p) => { try { return JSON.parse(readFileSync(p, 'utf8')); } catch { return null; } };
const usun = (p) => { try { unlinkSync(p); } catch { /* już nie ma */ } };

export class KolejkaChrome {
  /**
   * @param {{ dir?: string, max?: number, pid?: number, opis?: string, zyje?: (pid:number)=>boolean,
   *   sleep?: (ms:number)=>Promise<void>, log?: (s:string)=>void, sieroty?: (profile:string[])=>void,
   *   krokMs?: number, pulsMs?: number, teraz?: ()=>number, rodzaj?: string | (()=>string), wolnaGB?: ()=>number,
   *   drugieGB?: number }} o
   * `rodzaj`: 'demo' — może dzielić komputer z drugim demem; wszystko inne idzie samo.
   * Opcje poza `sieroty` i `rodzaj` są dla testów (kilka „procesów” w jednym, szybki krok).
   */
  constructor(o = {}) {
    this.dir = o.dir || KATALOG_KOLEJKI;
    this._max = o.max;
    this.pid = o.pid || process.pid;
    this.opis = o.opis || opisProcesu();
    this.zyje = o.zyje || pidZyje;
    this.sleep = o.sleep || ((ms) => new Promise((r) => setTimeout(r, ms)));
    this.log = o.log || ((s) => process.stderr.write(`${s}\n`));
    this.sieroty = o.sieroty || null;
    this.krokMs = o.krokMs ?? 1000;
    this.pulsMs = o.pulsMs ?? PULS_MS;
    this.teraz = o.teraz || Date.now;
    this._rodzaj = o.rodzaj || 'sam';
    this.wolnaGB = o.wolnaGB || (() => freemem() / 2 ** 30);
    this._drugieGB = o.drugieGB;
    /** Ścieżka mojego pliku: bilet w kolejce albo „trzyma”. */
    this._plik = null;
    this._trzyma = false;
    this._ile = 0;
    this._profile = new Set();
    this._zajmowanie = null;
    this._puls = null;
  }

  get max() { return this._max ?? limitChrome(); }
  /** Rodzaj czytany przy użyciu: skrypt może ustawić zmienne środowiska już po imporcie modułu. */
  get rodzaj() { return typeof this._rodzaj === 'function' ? this._rodzaj() : this._rodzaj; }
  get drugieGB() { return this._drugieGB ?? progDrugiegoGB(); }
  /** Czy ten proces trzyma teraz miejsce. */
  get trzyma() { return this._trzyma; }

  /**
   * Czeka na miejsce (pierwsze Chrome procesu) albo dolicza kolejne Chrome do już trzymanego. Zwraca uchwyt:
   * `profil(ścieżka)` — profil Chrome do ubicia sieroty, gdyby proces padł twardo; `zwolnij()` — przy zamknięciu Chrome.
   */
  async zajmij() {
    if (this.max <= 0) return BEZ_KOLEJKI;
    while (!this._trzyma) {
      if (!this._zajmowanie) this._zajmowanie = this._czekaj().finally(() => { this._zajmowanie = null; });
      if (!(await this._zajmowanie)) return BEZ_KOLEJKI;
    }
    this._ile++;
    let oddany = false, mojProfil = null;
    return {
      profil: (p) => {
        if (oddany || !p) return;
        mojProfil = p; this._profile.add(p); this._zapisz();
      },
      zwolnij: () => {
        if (oddany) return;
        oddany = true;
        if (mojProfil) this._profile.delete(mojProfil);
        if (--this._ile <= 0) this._oddaj(); else this._zapisz();
      }
    };
  }

  /** Czy czeka jakiś inny żywy proces (sam podgląd katalogu, bez zamka). */
  ktosCzeka() {
    try {
      const now = Date.now();
      for (const name of readdirSync(this.dir)) {
        const m = RE_CZEKA.exec(name), pid = m ? Number(m[2]) : 0;
        if (!pid || pid === this.pid || !this.zyje(pid)) continue;
        try { if (now - statSync(join(this.dir, name)).mtimeMs < MARTWY_MS) return true; } catch { /* bilet właśnie zniknął */ }
      }
    } catch { /* brak katalogu — nikt nie czeka */ }
    return false;
  }

  /** Wyjście procesu (synchronicznie): plik tego procesu precz. */
  zwolnijSync() {
    this._zatrzymajPuls();
    if (this._plik) usun(this._plik);
    this._plik = null; this._trzyma = false; this._ile = 0; this._profile.clear();
  }

  _tresc() {
    return JSON.stringify({ pid: this.pid, opis: this.opis, rodzaj: this.rodzaj, od: new Date(this.teraz()).toISOString(), profile: [...this._profile] });
  }

  _zapisz() {
    if (!this._plik) return;
    try { writeFileSync(this._plik, this._tresc()); } catch { /* opis tylko dla innych — bez znaczenia dla kolejki */ }
  }

  _oddaj() {
    this._zatrzymajPuls();
    if (this._plik) usun(this._plik);
    this._plik = null; this._trzyma = false; this._ile = 0; this._profile.clear();
  }

  _startujPuls() {
    if (this._puls || !(this.pulsMs > 0)) return;
    this._puls = setInterval(() => {
      if (!this._plik) return;
      const t = new Date();
      try { utimesSync(this._plik, t, t); } catch { /* plik usunięty — przegląd go odtworzy */ }
    }, this.pulsMs);
    this._puls.unref?.();
  }

  _zatrzymajPuls() {
    if (this._puls) clearInterval(this._puls);
    this._puls = null;
  }

  _awaria(e) {
    this.log(`[kolejka Chrome] błąd kolejki (${e?.code || e?.message || e}) — Chrome bez kolejki`);
    return false;
  }

  /** Bilet w kolejce, potem przegląd co `krokMs`, aż przyjdzie kolej. true = trzymam, false = awaria (bez kolejki). */
  async _czekaj() {
    let bilet;
    try {
      mkdirSync(this.dir, { recursive: true });
      bilet = join(this.dir, `czeka-${String(this.teraz()).padStart(15, '0')}-${String(this.pid).padStart(10, '0')}-${losowe()}.json`);
      writeFileSync(bilet, this._tresc(), { flag: 'wx' });
    } catch (e) { return this._awaria(e); }
    this._plik = bilet;
    this._startujPuls();
    const t0 = this.teraz();
    let ostatniLog = null;
    try {
      for (;;) {
        const r = await this._przeglad(bilet);
        if (r.sieroty.length && this.sieroty) { try { this.sieroty(r.sieroty); } catch { /* sprzątanie nie blokuje */ } }
        if (r.mam) {
          this._plik = r.mam; this._trzyma = true;
          if (ostatniLog !== null) this.log(`[kolejka Chrome] mam miejsce po ${Math.round((this.teraz() - t0) / 1000)} s`);
          return true;
        }
        const now = this.teraz();
        if (ostatniLog === null) {
          const kto = r.trzymajacy.map((w) => `pid ${w.pid} (${w.opis || '?'})`).join('; ');
          this.log(`[kolejka Chrome] zajęte ${r.trzymajacy.length}/${this.max}: ${kto}. Czekam${r.przede ? ` — przede mną w kolejce ${r.przede}` : ''} (limit: HULLFALL_CHROME_MAX).`);
          ostatniLog = now;
        } else if (now - ostatniLog >= LOG_CO_MS) {
          this.log(`[kolejka Chrome] czekam ${Math.round((now - t0) / 1000)} s (zajęte ${r.trzymajacy.length}/${this.max}${r.przede ? `, przede mną ${r.przede}` : ''})`);
          ostatniLog = now;
        }
        await this.sleep(this.krokMs);
      }
    } catch (e) {
      this._zatrzymajPuls();
      if (this._plik) usun(this._plik);
      this._plik = null;
      return this._awaria(e);
    }
  }

  async _zamek() {
    const z = join(this.dir, 'zamek');
    for (let i = 0; ; i++) {
      try { closeSync(openSync(z, 'wx')); return; } catch (e) {
        // EPERM / EACCES / EBUSY: na Windows plik w trakcie usuwania — jak zajęty
        if (!['EEXIST', 'EPERM', 'EACCES', 'EBUSY'].includes(e.code) || i > 20_000) throw e;
        try {
          if (Date.now() - statSync(z).mtimeMs > ZAMEK_STARY_MS) { usun(z); continue; }
        } catch { continue; /* zamek właśnie zniknął */ }
        await this.sleep(5 + Math.floor(Math.random() * 20));
      }
    }
  }

  /** Czy pierwszy w kolejce może wejść jako DRUGI: demo obok jednego dema, przy dość wolnym RAM. */
  _drugieDlaDema(trzymajacy, now) {
    if (this.max !== 1 || trzymajacy.length !== 1 || this.rodzaj !== 'demo' || trzymajacy[0].rodzaj !== 'demo') return false;
    const prog = this.drugieGB;
    if (!(prog > 0)) return false;
    const ma = now - Date.parse(trzymajacy[0].od);
    return this.wolnaGB() >= prog + (ma >= SWIEZY_MS ? 0 : REZERWA_GB);   // nieznany czas (NaN) = świeży
  }

  /** Pod zamkiem: martwe wpisy precz, policz trzymających i bilety przede mną; gdy jest miejsce — bilet → „trzyma”. */
  async _przeglad(bilet) {
    await this._zamek();
    try {
      if (!existsSync(bilet)) writeFileSync(bilet, this._tresc());   // ktoś uznał mój bilet za martwy (zegar) — wracam
      const now = Date.now();
      const trzymajacy = [], czekajacy = [], sieroty = [];
      for (const name of readdirSync(this.dir)) {
        let m = RE_TRZYMA.exec(name), pid, trzyma = true;
        if (m) pid = Number(m[1]);
        else { m = RE_CZEKA.exec(name); if (!m) continue; pid = Number(m[2]); trzyma = false; }
        const p = join(this.dir, name);
        if (p === bilet) { czekajacy.push(name); continue; }
        let mtime;
        try { mtime = statSync(p).mtimeMs; } catch { continue; }
        // mój numer, ale nie mój plik = pozostałość po procesie o tym samym numerze (proces ma jeden plik naraz)
        const zywy = pid !== this.pid && this.zyje(pid) && now - mtime < MARTWY_MS;
        if (!zywy) {
          if (trzyma) for (const prof of czytajJson(p)?.profile || []) sieroty.push(prof);
          usun(p);
          continue;
        }
        if (trzyma) { const j = czytajJson(p); trzymajacy.push({ pid, opis: j?.opis || '', rodzaj: j?.rodzaj || 'sam', od: j?.od }); }
        else czekajacy.push(name);
      }
      czekajacy.sort();
      const przede = Math.max(0, czekajacy.indexOf(basename(bilet)));
      let mam = null;
      if (trzymajacy.length + przede < this.max || (przede === 0 && this._drugieDlaDema(trzymajacy, now))) {
        mam = join(this.dir, `trzyma-${this.pid}-${losowe()}.json`);
        renameSync(bilet, mam);
      }
      return { mam, trzymajacy, przede, sieroty };
    } finally {
      usun(join(this.dir, 'zamek'));
    }
  }
}
