// ============================================================
// NOWA GRA — KAMERA WEDŁUG CZYNNOŚCI (moduł czysty: bez three, DOM i okna; bez obiektów tworzonych w klatce).
//
// Decyzja użytkownika 2026-12-27: jeden kompromis dla całej gry to nie droga, każda czynność ma własną kamerę. Świat, okręt i klawisze lotu
// zostają te same, zmienia się tylko to, czego trzyma się kamera:
//   LOT (zwykły stan) — własnego okrętu: za rufą, w horyzoncie sterów, tak samo w zwykłym locie, w hipercruise i w skoku;
//   WALKA             — pola bitwy: skośnie z góry, 40° od pionu, z północą u góry i kadrem bitwy (`kadrBitwy.js`). Użytkownik 2026-12-28, po próbie
//                       kamery z boku: „w bitwe za bardzo zboku lepsza skośna ten drugi alt”.
// Alt przełącza te dwa widoki w każdej chwili: w locie na skośny, w walce za rufę. W ringu, na torze i w doku prowadzi kamera ringu
// (`stocznia/kadrRingu.js`, reżyser). Okrętu dłuższego niż `KAMERA_GRY.wielkiOkret` ona nie prowadzi: jej ramię mieści się pod dachem bramy i jest krótsze od niego.
//
// KOLEJNOŚĆ W KLATCE. `krokKamery` liczy kamerę gry, moduł planety obraca ją do horyzontu, a `klatka` (wołana z kadru skoku, hak `poKamerze` napędu)
// pokazuje właściwą pozę. Zmiana źródła to zawsze płynne przejście między dwoma ŻYWYMI pozami, więc skręcający okręt nie zatrzymuje obrazu.
// Kto wybiera czynność: `decyzja` z wejścia `we`, które wypełnia klej `kadr/modul.js`.
//
// POZA: azymut i kąt od pionu [°] w horyzoncie sterów (`cam.bazaLotu`, bez planety osie świata), przechył obrazu [°], przesunięcie celu od okrętu [m]
// w tych samych osiach, odległość oka [m], pole widzenia [°]. Ostatnio pokazana poza wraca do `k.az / kat / ofs`: od niej rusza wolna kamera i kadr ringu.
// ============================================================
import { KAMERA_GRY, bazaWolnej, kwaternionBazy, odlegloscWolnej, przelaczTryb, zastosujKadr, zoomNaEkranie } from '../kamera.js';
import { zerujRezysera } from '../stocznia/rezyserRingu.js';

const { min, max, abs, sqrt, sin, cos, tan, atan2, exp, log } = Math, DEG = Math.PI / 180;
const gladko = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));
const lagodnie = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * x * (x * (6 * x - 15) + 10));      // przejście kamery: rusza i staje bez szarpnięcia
const krotko = (x) => x - 360 * Math.round(x / 360);
const ogr = (x, a, b) => (x < a ? a : x > b ? b : x);

/** Źródła pozy: kamera ringu, za rufą, skośna, wolna (prawy przycisk). */
export const GRA = 0, LOT = 1, SKOS = 2, WOLNA = 3;
export const NAZWY = Object.freeze(['gra', 'lot', 'skos', 'wolna']);

export const KAMERY = {
  // --- za rufą
  dystans: 2.45,          // odległość oka w długościach okrętu (kółko ją mnoży)
  wielkiDalej: 0.35,      // superkapitał (od 1,8 do 5,3 km) ma oko o tyle długości dalej
  najblizej: 0.42, najdalej: 7,
  nad: 0.13,              // o tyle wysokości kadru okręt stoi poniżej środka: widać jego pokład, a przed dziobem jest miejsce na to, dokąd leci
  wPustce: 16,            // [°] tyle kamera patrzy w dół, gdy nie ma horyzontu planety
  nadLadem: 12,           // [°] a tyle nad lądem ringu: przed dziobem widać, jak obręcz wznosi się w łuk
  wZawisie: 34,           // [°] nisko i wolno oko idzie wyżej, żeby było widać miejsce lądowania
  zawisV: 220, zawisH: 9000,   // [m/s], [m nad gruntem] od tylu zaczyna się podnosić
  tauLot: 0.24, tauHiper: 0.14, // [s] tak kamera goni dziób
  obrotMax: 75,           // [°/s] uderzony, koziołkujący okręt nie kręci obrazem szybciej
  // --- wybór czynności
  trzymaj: 2.5,           // [s] po strzale albo trafieniu tyle jeszcze wolno zacząć walkę (cel bywa rozpoznany chwilę później)
  poWalce: 4,             // [s] kadr zostaje na wraku, zanim wróci za rufę
  wejscie: 16000, wejscieL: 6, wyjscie: 1.55,   // [m] i długości okrętu: do tylu walka mieści się czytelnie w kadrze; kończy się dopiero dalej (× `wyjscie`)
  zasieg: 1.3,            // × najdalsza broń gracza: dalej nie ma jeszcze walki
  // --- przejścia, ściany i grunt
  czasMin: 0.9, czasMax: 2.1, stopniNaS: 88, powrot: 0.6,   // `powrot` — po rozglądaniu kadr wraca o tyle szybciej
  poSkoku: 0.5,           // [s] po przestawieniu okrętu zmiana kamery to cięcie, nie przelot między dwoma miejscami
  sciana: 60, scianaD: 0.1, scianaMax: 600,   // [m] + część odległości, najwyżej tyle: pole ścian ringu nie widzi dalej niż 800 m
  zapasGruntu: 40, zapasD: 0.03, unosi: 0.09, opada: 0.7   // [m] + część odległości: tak wysoko nad gruntem trzyma się oko; [s] tak szybko się podnosi i wraca
};

const nowaPoza = () => ({ az: 0, kat: KAMERA_GRY.tiltDeg, rol: 0, x: 0, y: 0, z: 0, D: 1, fov: KAMERA_GRY.fov });
const przepisz = (a, b) => { b.az = a.az; b.kat = a.kat; b.rol = a.rol; b.x = a.x; b.y = a.y; b.z = a.z; b.D = a.D; b.fov = a.fov; };

/** Wektor świata w osiach horyzontu `m` (wiersze — osie), bez planety bez zmian. */
function lokalnie(m, x, y, z, o) {
  if (!m) { o[0] = x; o[1] = y; o[2] = z; return; }
  o[0] = m[0] * x + m[1] * y + m[2] * z; o[1] = m[3] * x + m[4] * y + m[5] * z; o[2] = m[6] * x + m[7] * y + m[8] * z;
}
function doSwiata(m, v) {
  if (!m) return;
  const x = v[0], y = v[1], z = v[2];
  v[0] = m[0] * x + m[3] * y + m[6] * z; v[1] = m[1] * x + m[4] * y + m[7] * z; v[2] = m[2] * x + m[5] * y + m[8] * z;
}

// Ramię za rufą: sprężyna krytyczna, więc przy ścianie rusza i staje bez szarpnięcia, a ruch jest ten sam przy każdej liczbie klatek.
function sprezyna(F, cel, omega, h) {
  const x0 = F.ramie - cel, e = exp(-omega * h), k = F.ramieV + omega * x0;
  F.ramie = cel + (x0 + k * h) * e; F.ramieV = (F.ramieV - k * omega * h) * e;
}

const _v = [0, 0, 0], _w = [0, 0, 0], _o = [0, 0, 0], _oko = [0, 0, 0], _baza = { prawo: [1, 0, 0], gora: [0, 1, 0], przod: [0, 0, -1] };

/** Obraz z ekranu (kierunek `f`, góra `g`, cel względem okrętu `o`, w osiach świata) → poza w horyzoncie `m`. */
function zObrazu(m, f, g, o, D, fov, S) {
  lokalnie(m, f[0], f[1], f[2], _v); const s = sqrt(_v[0] * _v[0] + _v[1] * _v[1]);
  S.kat = atan2(s, -_v[2]) / DEG; if (s > 1e-6) S.az = atan2(-_v[0], _v[1]) / DEG;
  const b = bazaWolnej(S.az, S.kat, _baza), p = b.prawo, q = b.gora; lokalnie(m, g[0], g[1], g[2], _w);
  S.rol = atan2(_w[0] * p[0] + _w[1] * p[1] + _w[2] * p[2], _w[0] * q[0] + _w[1] * q[1] + _w[2] * q[2]) / DEG;
  lokalnie(m, o[0], o[1], o[2], _v); S.x = _v[0]; S.y = _v[1]; S.z = _v[2]; S.D = D; S.fov = fov;
}

export class KameraCzynnosci {
  constructor() {
    this.wl = true;
    /** Alt: `dowodzi` — widok skośny także bez walki, `zRufy` — w tej walce za rufą. `walka` ustawia `decyzja`, `rozglada` — prawy przycisk trzymany w locie albo w walce. */
    this.dowodzi = false; this.zRufy = false; this.walka = false; this.rozglada = false;
    this.poWalce = 0;
    this.zrodlo = GRA; this.od = GRA; this.t = 1; this.czas = 1; this.dAz = 0; this.jest = false; this.wRingu = false; this.naSzynie = false;
    this.P = [nowaPoza(), nowaPoza(), nowaPoza(), nowaPoza()];
    this.stara = nowaPoza(); this.poza = nowaPoza();
    /** Obraz ostatniej klatki w osiach świata: od niego rusza przejście, więc nie skacze ani po zejściu z szyny, ani po zmianie horyzontu. */
    this.ekran = { f: [0, 1, 0], g: [0, 0, 1], o: [0, 0, 0], D: 1, fov: KAMERA_GRY.fov };
    this.mnoz = 1; this.fovW = KAMERA_GRY.fov; this.swoja = false;
    this.lot = { jest: false, az: 0, kat: 76, kurs: new Float64Array([0, 1, 0]), log: 0, logCel: 0, ped: 0, dop: 0, nisko: 0, ramie: 1, ramieV: 0, sklon: KAMERY.wPustce, px: NaN, py: NaN, pz: NaN, odSkoku: 0 };
    this.podnies = this.podniesCel = 0; this.nadGruntem = Infinity;
    /**
     * Wejście od kleju (obiekt trwały). `cele` — punkty kadru względem gracza (`utworzWejscieKadru`: [0] to gracz) albo null, `odl` — odległość do najbliższego
     * celu, `zasieg` — najdalsza broń gracza, `namiar` — namierzony wróg, `strzal` / `trafienie` — sekundy od strzału gracza z ręki i od trafienia w niego,
     * `blokada` — skok albo hipercruise, `dowodzenie` — otwarte wezwania, `wymiary` — długość, szerokość i wysokość kadłuba, `h` i `nad` — wysokość nad planetą
     * i nad najbliższym gruntem (planeta albo ląd ringu), `planeta` i `lad` — udział jej horyzontu i poziomu lądu ringu 0…1, `v` — prędkość, `poza` — okręt stoi poza murem ringu, `wMurach` —
     * między murami, `zaMiastem` — za krawędzią portu od strony Ziemi, `grunt(x, y, z)` — metry nad gruntem w punkcie sceny, `wolne(x, y, z)` — metry do ściany
     * ringu (punkt fizyki, tylko przy ringu), `obserwator` — widok z ziemi (Y).
     */
    this.we = { cele: null, odl: Infinity, zasieg: 0, namiar: false, strzal: Infinity, trafienie: Infinity, blokada: false, dowodzenie: false, zyje: true, wMurach: false, zaMiastem: false,
      wymiary: new Float64Array([1700, 600, 370]), h: NaN, nad: Infinity, planeta: 0, lad: 0, v: 0, poza: false, grunt: null, wolne: null, obserwator: false };
  }

  /** Prowadzi widok skośny: walka, Alt albo otwarte wezwania, poza ringiem. */
  get dowodzenie() { return this.wl && (this.dowodzi || this.we.dowodzenie || this.walka && !this.zRufy) && !this.wRingu; }

  /** Która czynność: raz na klatkę, przed `krokKamery` (czas gry: w pauzie nic się nie zmienia). */
  decyzja(dt) {
    const T = KAMERY, W = this.we, dal = min(max(T.wejscie, T.wejscieL * W.wymiary[0]), T.zasieg * max(12000, W.zasieg)), blisko = !!W.cele && W.cele.n > 1 && W.odl <= dal * (this.walka ? T.wyjscie : 1);
    if (W.blokada || !W.zyje && !this.walka) { this.walka = this.zRufy = false; this.poWalce = 0; return; }
    if (!this.walka) {
      if (blisko && (W.namiar || W.strzal < T.trzymaj || W.trafienie < T.trzymaj)) { this.walka = true; this.zRufy = false; this.poWalce = 0; }
      return;
    }
    if (blisko) this.poWalce = 0; else if ((this.poWalce += dt) > T.poWalce) this.walka = this.zRufy = false;
  }

  /** Prowadzi kamera ringu, toru albo doku? */
  _ring(k, c) {
    const r = k.ring, W = this.we, wielki = W.wymiary[0] > KAMERA_GRY.wielkiOkret; if (!r) return false;
    if (c.naObwodzie || r.start && !wielki) return true;
    const D = r.rezyser, P = r.tor?.poklad;
    if (r.obsluga?.waga || r.tor?.prowadzi || P && (P.prowadzi || P.naPlatformie || P.g > 0)) return true;
    const jest = r.tryb !== 'auto' ? W.wMurach : D && D.tryb !== 'wylaczony' ? D.M.wRingu : r.sila > 0;
    return jest && !wielki && !W.zaMiastem && !k.bitwa.blokada && !(this.walka && W.poza);
  }

  // ---- mysz i klawisz
  /** Alt: drugi z dwóch widoków, skośny albo zza rufy. W ringu jak dotąd wolna kamera z bieżącej pozy. */
  alt(k) {
    if (k.tryb === 'wolna' && !this.rozglada) { this.dowodzi = false; if (this.wRingu) przelaczTryb(k, 'zablokowana'); else this._zwolnij(k); }
    else if (this.wRingu) { przelaczTryb(k); this.swoja = true; }
    else if (this.walka) { this.zRufy = !this.zRufy; this.dowodzi = false; }
    else this.dowodzi = !this.dowodzi;
  }
  _zwolnij(k) { k.tryb = 'zablokowana'; k.powrotT = -1; k.zoomCel = min(k.zoomCel, k.zoomMax); }
  /** Prawy przycisk przeciągnięty: kamera rusza z tego, co widać. W widoku skośnym spod Altu obrót zostaje, gdzie indziej trwa do puszczenia. */
  zacznijObrot(k) {
    if (!this.wl || k.tryb === 'wolna') return;
    this.rozglada = !(this.zrodlo === SKOS && this.dowodzi); this.swoja = true;
    przelaczTryb(k, 'wolna');
  }
  koniecObrotu(k) {
    if (!this.rozglada) return;
    this.rozglada = false;
    if (k.tryb !== 'wolna') return;
    if (this.wRingu) przelaczTryb(k, 'zablokowana'); else this._zwolnij(k);
  }
  /** Kółko zmienia odległość tej kamery, na którą się patrzy. false — zoom gry (skośna, ring, wolna). */
  kolko(k, dy) {
    if (!this.wl || !this.jest) return false;
    const T = KAMERY, d = dy * KAMERA_GRY.kolko;
    if (k.tryb === 'wolna') { if (this.rozglada) this.mnoz = ogr(this.mnoz * exp(d), 0.05, 20); return this.rozglada; }
    if (this.zrodlo !== LOT) return false;
    this.lot.logCel = ogr(this.lot.logCel + d, log(T.najblizej), log(T.najdalej)); return true;
  }

  /**
   * Jak daleko na promieniu kursora leży punkt celu, gdy pod kursorem nie ma okrętu ani gruntu. o, d — promień, p — środek własnego okrętu, wszystko w jednym
   * układzie. Skośnie to miejsce na poziomie okrętu. Zza rufy o głębi decyduje wróg najbliższy kursorowi: strzał z poprawką leci na jego odległość, a nie w punkt
   * tuż przy własnym okręcie. Nad horyzontem punkt leży na granicy zasięgu.
   */
  glebiaKursora(k, o, d, p) {
    const c = k.cam, f = c.przod, Q = this.we.cele, dal = max(3 * c.odleglosc, c.odleglosc + 1.3 * max(9000, this.we.zasieg));
    if (this.jest && Q && this.zrodlo === LOT) {
      let naj = 0.94, j = 0;
      for (let i = 1; i < Q.n; i++) {
        const x = p[0] + Q.px[i] - o[0], y = p[1] + Q.py[i] - o[1], z = p[2] + Q.pz[i] - o[2], l = sqrt(x * x + y * y + z * z) || 1, w = (x * d[0] + y * d[1] + z * d[2]) / l;
        if (w > naj && x * f[0] + y * f[1] + z * f[2] > c.near) { naj = w; j = i; }
      }
      if (j) {
        const m = f[0] * d[0] + f[1] * d[1] + f[2] * d[2], t = (f[0] * (p[0] + Q.px[j] - o[0]) + f[1] * (p[1] + Q.py[j] - o[1]) + f[2] * (p[2] + Q.pz[j] - o[2])) / m;
        if (m > 0.05 && t > 0 && t < dal) return t;
      }
    }
    const b = c.bazaLotu, nx = b ? b[6] : 0, ny = b ? b[7] : 0, nz = b ? b[8] : 1, m = nx * d[0] + ny * d[1] + nz * d[2];
    const t = abs(m) > 1e-4 ? (nx * (p[0] - o[0]) + ny * (p[1] - o[1]) + nz * (p[2] - o[2])) / m : -1;
    return t > 0 && t < dal ? t : dal;
  }
  /** Kursor jest tuż przy wrogu (5°): nad planetą celuje się wtedy w niego z poprawką, a nie w ziemię za nim. */
  przyWrogu(o, d, p) {
    const Q = this.we.cele; if (!this.jest || !Q || this.zrodlo !== LOT && this.zrodlo !== SKOS) return false;
    for (let i = 1; i < Q.n; i++) { const x = p[0] + Q.px[i] - o[0], y = p[1] + Q.py[i] - o[1], z = p[2] + Q.pz[i] - o[2]; if (x * d[0] + y * d[1] + z * d[2] > 0.996 * sqrt(x * x + y * y + z * z)) return true; }
    return false;
  }
  /** Stan do pasa walki: 'wolna' tylko wtedy, gdy kamera zostaje wolna po puszczeniu myszy. */
  napis(k) { return this.wl && this.dowodzi && !this.wRingu ? 'dowodzenie' : k.tryb === 'wolna' && !this.rozglada ? 'wolna' : ''; }

  // ---- pozy
  /** Za rufą: dziób i kamera biorą ten sam horyzont co stery, więc skręt, wznoszenie i oblot planety nie kołyszą kadrem. */
  _pozaLotu(k, c, rama, hiper, dt) {
    const T = KAMERY, F = this.lot, W = this.we, P = this.P[LOT], m = c.bazaLotu, R = rama.R, L = max(60, W.wymiary[0]), h = hiper?.reczny3D ? hiper : null;
    const p = rama.pos, skok = !(abs(p[0] - F.px) + abs(p[1] - F.py) + abs(p[2] - F.pz) < 4000 + 4 * W.v * dt); F.px = p[0]; F.py = p[1]; F.pz = p[2];
    const nowa = !F.jest || skok && !W.blokada; F.odSkoku = nowa ? 0 : F.odSkoku + dt;
    lokalnie(m, R[0], R[3], R[6], _v);
    // Kurs kamery pamiętamy w świecie: obok bieguna lokalna północ potrafi obrócić się o pół obrotu w klatkę mimo prostego lotu.
    if (!nowa) { lokalnie(m, F.kurs[0], F.kurs[1], F.kurs[2], _w); if (_w[0] * _w[0] + _w[1] * _w[1] > 1e-8) F.az = atan2(-_w[0], _w[1]) / DEG; }
    const poziom = sqrt(_v[0] * _v[0] + _v[1] * _v[1]);
    let az = poziom > 1e-4 ? atan2(-_v[0], _v[1]) / DEG : nowa ? k.az : F.az, kat;
    // nisko i wolno: oko wyżej nad okrętem, żeby było widać, na czym siada
    const nisko = W.nad < T.zawisH ? gladko(1 - W.v / T.zawisV) * gladko(1 - W.nad / T.zawisH) : 0;
    F.nisko += (nisko - F.nisko) * (nowa ? 1 : 1 - exp(-dt / 1.1));
    const nadP = F.sklon += (this._sklon(c, h) - F.sklon) * (nowa ? 1 : 1 - exp(-dt / 0.5)); kat = ogr(90 - (nadP + (T.wZawisie - nadP) * F.nisko * (nadP < T.wZawisie ? 1 : 0)) + atan2(_v[2], poziom) / DEG, 3, 155);
    if (!W.zyje && !nowa) { az = F.az; kat = F.kat; }      // wrak koziołkuje, obraz stoi
    if (nowa) { F.az = az; F.kat = kat; F.jest = true; }
    const a = 1 - exp(-dt / (h ? T.tauHiper : T.tauLot)), krok = T.obrotMax * dt;
    F.az += ogr(krotko(az - F.az) * a, -krok, krok); F.kat += ogr((kat - F.kat) * a, -krok, krok);
    _w[0] = -sin(F.az * DEG); _w[1] = cos(F.az * DEG); _w[2] = 0; doSwiata(m, _w); F.kurs[0] = _w[0]; F.kurs[1] = _w[1]; F.kurs[2] = _w[2];
    // pęd: hipercruise odsuwa oko i poszerza kadr z prędkością, dopalacz robi to samo delikatnie
    F.ped += ((h ? sqrt(min(1, h.speed / max(1, h.vmax))) : 0) - F.ped) * (1 - exp(-dt / 0.32)); if (F.ped < 1e-4) F.ped = 0;
    F.dop += ((h || W.blokada ? 0 : gladko((W.v - 560) / 560)) - F.dop) * (1 - exp(-dt / 0.6)); if (F.dop < 1e-4) F.dop = 0;
    F.log += (F.logCel - F.log) * (1 - exp(-dt * KAMERA_GRY.zoomOmega));
    P.az = F.az; P.kat = F.kat; P.D = (T.dystans + T.wielkiDalej * gladko((L - 1800) / 3500)) * L * exp(F.log) * (1 + 0.48 * F.ped + 0.1 * F.dop); P.fov = KAMERA_GRY.fov + 4 * F.ped + 2 * F.dop;
    // tuż za bramą albo przy murze ringu ramię skraca się, żeby oko nie weszło w strop ani w ścianę
    const cel = W.wolne ? this._ramie(m, p, P) : 1; if (nowa) { F.ramie = cel; F.ramieV = 0; } else sprezyna(F, cel, cel < F.ramie ? 7 : 2, dt); P.D *= F.ramie;
    P.x = P.y = 0; P.z = T.nad * 2 * P.D * tan(P.fov * DEG / 2);
  }
  /** Jaka część ramienia za rufą jest wolna od ścian ringu (0,25…1). */
  _ramie(m, p, P) {
    const T = KAMERY, az = P.az * DEG, s = sin(P.kat * DEG), c = cos(P.kat * DEG);
    for (let f = 1; f > 0.25; f -= 0.125) {
      const D = P.D * f; _o[0] = sin(az) * s * D; _o[1] = -cos(az) * s * D; _o[2] = c * D; doSwiata(m, _o);
      if (this.we.wolne(p[0] + _o[0], p[1] + _o[1], p[2] + _o[2]) > min(T.scianaMax, T.sciana + T.scianaD * D)) return f;
    }
    return 0.25;
  }
  /** Ile stopni w dół patrzy kamera: nad planetą tyle, żeby horyzont leżał ok. 30% od góry kadru, tym mocniej, im bardziej stery trzymają się jej poziomu. */
  _sklon(c, hiper) {
    const T = KAMERY, W = this.we, H = hiper && Number.isFinite(hiper.h) ? hiper.h : W.h;
    if (!(W.planeta > 0) || !c.promienLotu || !Number.isFinite(H)) return T.wPustce + (T.nadLadem - T.wPustce) * gladko(W.lad);
    const R = c.promienLotu, kat = Math.acos(R / (R + max(0, H))) / DEG, nad = Math.atan(0.4 * tan(KAMERA_GRY.fov * DEG / 2)) / DEG;
    return T.wPustce + (min(36, kat + nad) - T.wPustce) * gladko(W.planeta);
  }
  /** Skośna: dawna kamera 40° z kadrem bitwy (`k.bitwa`, rig). Liczy się tutaj, bo przy ringu wynik `krokKamery` należy do reżysera. */
  _pozaSkosu(k) {
    const P = this.P[SKOS], b = bazaWolnej(0, KAMERA_GRY.tiltDeg, _baza), s = 1 / zoomNaEkranie(k), x = k.rig.offsetX * s, y = k.rig.offsetY * s;
    P.az = 0; P.kat = KAMERA_GRY.tiltDeg; P.x = b.prawo[0] * x - b.gora[0] * y; P.y = b.prawo[1] * x - b.gora[1] * y; P.z = b.prawo[2] * x - b.gora[2] * y;
    P.D = odlegloscWolnej(k.zoom * exp(k.bitwa.log), k.viewH); P.fov = KAMERA_GRY.fov;
  }

  /** Zmiana źródła: od tej klatki pokazujemy mieszankę dwóch poz, aż nowa zostanie sama. `stop` — dotychczasowe źródło przestaje żyć, więc rusza się od obrazu z ekranu. */
  _przejdz(cel, stop, m) {
    const zamroz = stop || this.t < 1 || this.zrodlo === WOLNA, E = this.ekran; if (zamroz) { this.stara.az = this.poza.az; zObrazu(m, E.f, E.g, E.o, E.D, E.fov, this.stara); }
    this.od = zamroz ? -1 : this.zrodlo;
    const S = zamroz ? this.stara : this.P[this.od], N = this.P[cel];
    this.dAz = krotko(N.az - S.az); this.t = 0;
    this.czas = ogr(0.6 + sqrt(this.dAz * this.dAz + (N.kat - S.kat) ** 2) / KAMERY.stopniNaS, KAMERY.czasMin, KAMERY.czasMax) * (this.zrodlo === WOLNA ? KAMERY.powrot : 1);
  }

  /**
   * Klatka obrazu, po kamerze gry i po obrocie do horyzontu. k, c — kamera i jej wynik, rama — poza obrazu gracza, dt — czas klatki (w pauzie też), hiper — migawka
   * hipercruise'u. → true, gdy pozę ustawiła kamera czynności; false — obraz zostaje taki, jaki dała kamera gry.
   */
  klatka(k, c, rama, u, kule, dt, hiper = null) {
    if (!this.wl || this.we.obserwator || !rama) { this.jest = false; return false; }
    const swoje = this._klatka(k, c, rama, u, kule, dt, hiper), E = this.ekran, p = rama.pos;
    for (let i = 0; i < 3; i++) { E.f[i] = c.przod[i]; E.g[i] = c.gora[i]; E.o[i] = c.cel[i] - c.wstrzas[i] - p[i] - (i === 0 ? u.X : i === 1 ? u.Y : 0); }
    E.D = c.odleglosc; E.fov = c.fov;
    return swoje;
  }
  _klatka(k, c, rama, u, kule, dt, hiper) {
    const G = this.P[GRA], p = rama.pos;
    // na szynie za krawędzią ringu obraz leży w ramie okrętu, a nie w poziomie sterów
    if (c.naObwodzie) { _o[0] = c.cel[0] - c.wstrzas[0] - u.X - p[0]; _o[1] = c.cel[1] - c.wstrzas[1] - u.Y - p[1]; _o[2] = c.cel[2] - c.wstrzas[2] - p[2]; zObrazu(c.bazaLotu, c.przod, c.gora, _o, c.odleglosc, c.fov, G); }
    else { G.az = k.az; G.kat = k.kat; G.rol = 0; G.x = k.ofs[0]; G.y = k.ofs[1]; G.z = k.ofs[2]; G.D = c.odleglosc; G.fov = c.fov; }
    this._pozaLotu(k, c, rama, hiper, dt); this._pozaSkosu(k);
    // wjazd na szynę za krawędzią i zjazd z niej zmieniają osie, w których stoi obraz: przejście rusza wtedy od ekranu
    let ring = this.wRingu, stop = c.naObwodzie !== this.naSzynie; this.naSzynie = c.naObwodzie;
    if (k.tryb !== 'wolna') {
      ring = this._ring(k, c);
      if (this.wRingu && !ring && k.ring?.rezyser) { zerujRezysera(k.ring.rezyser); stop = true; }      // przy powrocie w ring rusza od kadru z ekranu, nie od północy
      this.wRingu = ring;
    }
    const cel = k.tryb === 'wolna' ? WOLNA : ring ? GRA : this.dowodzenie ? SKOS : LOT, przestawiony = this.lot.odSkoku < KAMERY.poSkoku;
    if (cel === WOLNA) {
      if (this.zrodlo !== WOLNA) { this.mnoz = this.swoja && this.jest ? this.poza.D / c.odleglosc : 1; this.fovW = this.swoja && this.jest ? this.poza.fov : KAMERA_GRY.fov; this.zrodlo = WOLNA; this.t = 1; }
      const Q = this.P[WOLNA]; przepisz(G, Q); Q.D = c.odleglosc * this.mnoz; Q.fov = this.fovW; this.jest = true; przepisz(Q, this.poza);
      if (this.mnoz === 1 && this.fovW === KAMERA_GRY.fov) return true;
      this._pokaz(k, c, Q, rama, u, kule, dt); return true;
    }
    this.swoja = false;
    if (!this.jest) { this.jest = true; this.t = 1; }
    else if (cel !== this.zrodlo) { if (przestawiony || this.zrodlo === WOLNA && ring && k.powrotT >= 0) this.t = 1; else this._przejdz(cel, stop, c.bazaLotu); }
    else if (przestawiony) this.t = 1;
    this.zrodlo = cel;
    const N = this.P[cel], Q = this.poza;
    if (this.t < 1) {
      this.t = min(1, this.t + dt / this.czas);
      const S = this.od < 0 ? this.stara : this.P[this.od], g = lagodnie(this.t);
      this.dAz += krotko(N.az - S.az - this.dAz);
      Q.az = S.az + this.dAz * g; Q.kat = S.kat + (N.kat - S.kat) * g; Q.rol = S.rol + krotko(N.rol - S.rol) * g; Q.x = S.x + (N.x - S.x) * g; Q.y = S.y + (N.y - S.y) * g; Q.z = S.z + (N.z - S.z) * g;
      Q.D = exp(log(S.D) + (log(N.D) - log(S.D)) * g); Q.fov = S.fov + (N.fov - S.fov) * g;
    } else {
      przepisz(N, Q);
      if (cel === GRA) { this.podnies = this.podniesCel = 0; return false; }
    }
    this._pokaz(k, c, Q, rama, u, kule, dt);
    if (cel !== GRA) k.katPoza = Q.kat;      // wejście w ring rusza z tego pochylenia
    return true;
  }

  /** Poza → pola kamery klatki i stan `k` (od niego rusza wolna kamera, ring i następna klatka). */
  _pokaz(k, c, Q, rama, u, kule, dt) {
    const T = KAMERY, m = c.bazaLotu, W = this.we, p = rama.pos;
    let kat = Q.kat;
    if (W.grunt && W.nad < 40000) {
      // Oko nie wchodzi w ziemię: nad stokiem i przy zadartym dziobie patrzy bardziej z góry. W górę szybko, z powrotem spokojnie, żeby pagórki nie kołysały kadrem.
      const cel = this._unies(m, Q, p, u), e = this.podnies; this.podnies = this.lot.odSkoku < T.poSkoku ? cel : e + (cel - e) * (1 - exp(-dt / (cel > e ? T.unosi : T.opada)));
      kat -= this.podnies; this.nadGruntem = this._nad(m, Q, kat, p, u);
    } else { this.podnies = this.podnies > 0.01 ? this.podnies * exp(-dt / T.opada) : 0; this.podniesCel = this.podnies; kat -= this.podnies; this.nadGruntem = Infinity; }
    k.az = Q.az; k.kat = kat; k.ofs[0] = Q.x; k.ofs[1] = Q.y; k.ofs[2] = Q.z;
    bazaWolnej(Q.az, kat, c);
    if (Q.rol) { const s = sin(Q.rol * DEG), e = cos(Q.rol * DEG), P = c.prawo, B = c.gora; for (let i = 0; i < 3; i++) { const a = P[i], b = B[i]; P[i] = a * e - b * s; B[i] = b * e + a * s; } }
    doSwiata(m, c.przod); doSwiata(m, c.prawo); doSwiata(m, c.gora); kwaternionBazy(c, c.quaternion);
    _w[0] = Q.x; _w[1] = Q.y; _w[2] = Q.z; doSwiata(m, _w);
    c.fov = Q.fov; c.odleglosc = Q.D; c.pxNaJednostke = c.zoom = c.viewH / (2 * Q.D * tan(Q.fov * DEG / 2));
    const wx = c.wstrzasPx[0] / c.pxNaJednostke, wy = c.wstrzasPx[1] / c.pxNaJednostke;      // kop strzału i wstrząs trafienia w osiach tej kamery
    c.cel[0] = u.X + p[0] + _w[0]; c.cel[1] = u.Y + p[1] + _w[1]; c.cel[2] = p[2] + _w[2];
    for (let i = 0; i < 3; i++) c.cel[i] += c.wstrzas[i] = c.prawo[i] * wx + c.gora[i] * wy;
    c.position.x = c.cel[0] - c.przod[0] * Q.D; c.position.y = c.cel[1] - c.przod[1] * Q.D; c.position.z = c.cel[2] - c.przod[2] * Q.D;
    zastosujKadr(c, null, kule);
    // Nisko nad gruntem i obok ścian ringu bliska płaszczyzna nie może wycinać w nich dziury.
    if (this.nadGruntem < 5 * c.near) c.near = max(12, this.nadGruntem * 0.2);
    if (W.wolne) { const o = W.wolne(c.position.x - u.X, c.position.y - u.Y, c.position.z); if (o * 0.8 < c.near) c.near = max(12, o * 0.8); }
  }
  /** O ile stopni oko musi stać wyżej, żeby miało zapas nad gruntem: rozwiązanie z poprzedniej klatki poprawione dwa razy sieczną, więc nie drga. */
  _unies(m, Q, p, u) {
    const T = KAMERY, zapas = T.zapasGruntu + T.zapasD * Q.D, maks = max(0, Q.kat - 8); let e0 = min(this.podniesCel, maks), a0 = this._nad(m, Q, Q.kat - e0, p, u) - zapas;
    if (e0 === 0 && a0 >= 0) return (this.podniesCel = 0);
    let e1 = ogr(e0 - a0 / Q.D / DEG, 0, maks);
    for (let i = 0; i < 3 && abs(e1 - e0) > 0.002; i++) {
      const a1 = this._nad(m, Q, Q.kat - e1, p, u) - zapas, w = (a1 - a0) / (e1 - e0); if (e1 === 0 && a1 >= 0 || abs(a1) < 1) break;
      e0 = e1; a0 = a1; e1 = ogr(e1 - a1 / (w > 0.2 * Q.D * DEG ? w : Q.D * DEG), max(0, e1 - 25), min(maks, e1 + 25));
    }
    return (this.podniesCel = e1);
  }
  _nad(m, Q, kat, p, u) { this._oko(m, Q, kat, p, u); return this.we.grunt(_oko[0], _oko[1], _oko[2]); }
  _oko(m, Q, kat, p, u) {
    const az = Q.az * DEG, s = sin(kat * DEG);
    _oko[0] = Q.x + sin(az) * s * Q.D; _oko[1] = Q.y - cos(az) * s * Q.D; _oko[2] = Q.z + cos(kat * DEG) * Q.D; doSwiata(m, _oko);
    _oko[0] += u.X + p[0]; _oko[1] += u.Y + p[1]; _oko[2] += p[2];
  }

  /** Stan dla narzędzi (`__gra.kadr.czynnosc()`). */
  stan() {
    const r = (x) => +x.toFixed(2), Q = this.poza;
    return { czynnosc: this.walka ? 'walka' : this.dowodzi ? 'dowodzenie' : 'lot', kamera: NAZWY[this.zrodlo], przejscie: r(this.t), ring: this.wRingu, rozglada: this.rozglada, zRufy: this.zRufy, az: r(Q.az), kat: r(Q.kat), D: Math.round(Q.D), fov: r(Q.fov),
      podnies: r(this.podnies), ramie: r(this.lot.ramie), nadGruntem: Number.isFinite(this.nadGruntem) ? Math.round(this.nadGruntem) : null };
  }
}
