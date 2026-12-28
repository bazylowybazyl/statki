// ============================================================
// NOWA GRA — KAMERA WEDŁUG CZYNNOŚCI (moduł czysty: bez three, DOM i okna; bez obiektów tworzonych w klatce).
//
// Decyzja użytkownika 2026-12-27: jeden kompromis dla całej gry to nie droga, każda czynność ma własną kamerę. Świat, okręt i klawisze lotu
// zostają te same, zmienia się tylko to, czego trzyma się kamera:
//   LOT (zwykły stan)   — własnego okrętu: za rufą, w horyzoncie sterów, tak samo w zwykłym locie, w hipercruise i w skoku;
//   WALKA               — linii między okrętem a wrogami: z boku, oba końce w kadrze, strzały lecą przez ekran;
//   DOWODZENIE (Alt)    — pola bitwy: dawna kamera 40° z północą u góry i kadrem bitwy (`kadrBitwy.js`). Prawy przycisk ją obraca i tak zostaje.
// W ringu, na torze i w doku prowadzi kamera ringu (`stocznia/kadrRingu.js`, reżyser): tam na widok z boku nie ma miejsca.
//
// KOLEJNOŚĆ W KLATCE. `krokKamery` liczy kamerę gry (ring albo 40°), moduł planety obraca ją do horyzontu, a `klatka` (wołana z kadru skoku, hak
// `poKamerze` napędu) bierze ten wynik jako jedno ze źródeł i pokazuje właściwe. Zmiana źródła to zawsze płynne przejście między dwoma ŻYWYMI pozami,
// więc skręcający okręt nie zatrzymuje obrazu. Kto wybiera czynność: `decyzja` z wejścia `we`, które wypełnia klej `kadr/modul.js`.
//
// POZA: azymut i kąt od pionu [°] w horyzoncie sterów (`cam.bazaLotu`, bez planety osie świata), przesunięcie celu od okrętu [m] w tych samych
// osiach, odległość oka [m], pole widzenia [°]. Ostatnio pokazana poza wraca do `k.az / kat / ofs`: od niej rusza wolna kamera i kadr ringu.
// ============================================================
import { KAMERA_GRY, bazaWolnej, kwaternionBazy, przelaczTryb, zastosujKadr } from '../kamera.js';
import { zerujRezysera } from '../stocznia/rezyserRingu.js';
import { KRES } from '../../game/planeta21/uklad.js';

const { min, max, abs, sqrt, sin, cos, tan, atan2, exp, log } = Math, DEG = Math.PI / 180;
const gladko = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));
const lagodnie = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * x * (x * (6 * x - 15) + 10));      // przejście kamery: rusza i staje bez szarpnięcia
const krotko = (x) => x - 360 * Math.round(x / 360);
const ogr = (x, a, b) => (x < a ? a : x > b ? b : x);

/** Źródła pozy: kamera gry (ring, 40°), za rufą, z boku, wolna (prawy przycisk). */
export const GRA = 0, LOT = 1, BOK = 2, WOLNA = 3;
export const NAZWY = Object.freeze(['gra', 'lot', 'walka', 'wolna']);

export const KAMERY = {
  // --- za rufą
  dystans: 2.45,          // odległość oka w długościach okrętu (kółko ją mnoży)
  najblizej: 0.42, najdalej: 7,
  nad: 0.085,             // o tyle wysokości kadru okręt stoi poniżej środka: nad pasem walki, z miejscem na to, co przed nim
  wPustce: 14,            // [°] oko nad płaszczyzną okrętu, gdy nie ma horyzontu
  wZawisie: 34,           // [°] nisko i wolno oko idzie wyżej, żeby było widać miejsce lądowania
  zawisV: 220, zawisH: 9000,   // [m/s], [m nad gruntem] od tylu zaczyna się podnosić
  tauLot: 0.24, tauHiper: 0.14, // [s] tak kamera goni dziób
  obrotMax: 75,           // [°/s] uderzony, koziołkujący okręt nie kręci obrazem szybciej
  // --- z boku
  fov: 36, poziomoMax: 82, // [°] pole widzenia w pionie, najwyżej tyle w poziomie (ekran 32:9)
  kat: 74, katNaWroga: 4, katMin: 54,   // [°] od pionu przy jednym wrogu, o tyle wyżej na każdego następnego, najwyżej do `katMin`
  bokX: 0.055, bokGora: 0.09, bokDol: 0.79,   // margines boków, góry i dolna granica (gdy interfejs nie poda swojej)
  srodekY: 0.44,          // tu na wysokości ekranu leży linia walki
  bliskoL: 2.3, dalekoL: 21,  // najwęższy i najszerszy kadr w długościach własnego okrętu
  obrotOmega: 2, obrotBokMax: 26,   // [1/s], [°/s] kadr idzie za linią walki
  odjazd: 3, dojazd: 1.3, przesuw: 2.6,  // [1/s] sprężyny odległości i środka
  kolkoMin: 0.4, kolkoMax: 3,
  // --- wybór czynności
  trzymaj: 2.5,           // [s] po strzale albo trafieniu tyle jeszcze wolno zacząć walkę (cel bywa rozpoznany chwilę później)
  poWalce: 4,             // [s] kadr zostaje na wraku, zanim wróci za rufę
  wejscie: 16000, wejscieL: 6, wyjscie: 1.55,   // [m] i długości okrętu: do tylu walka mieści się czytelnie w kadrze z boku; kończy się dopiero dalej (× `wyjscie`)
  zasieg: 1.3,            // × najdalsza broń gracza: dalej nie ma jeszcze walki
  // --- przejścia i grunt
  czasMin: 0.9, czasMax: 2.1, stopniNaS: 88, powrot: 0.6,   // `powrot` — po rozglądaniu kadr wraca o tyle szybciej
  zapasGruntu: 40, zapasD: 0.03   // [m] + część odległości: tak wysoko nad gruntem trzyma się oko
};

const nowaPoza = () => ({ az: 0, kat: KAMERA_GRY.tiltDeg, x: 0, y: 0, z: 0, D: 1, fov: KAMERA_GRY.fov });
const przepisz = (a, b) => { b.az = a.az; b.kat = a.kat; b.x = a.x; b.y = a.y; b.z = a.z; b.D = a.D; b.fov = a.fov; };
const MAKS = 16;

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
// sprężyna krytyczna na buforze [x, v]: ten sam ruch przy każdej liczbie klatek
function sprezyna(s, i, cel, omega, h) {
  const x0 = s[i] - cel, e = exp(-omega * h), k = s[i + 1] + omega * x0;
  s[i] = cel + (x0 + k * h) * e; s[i + 1] = (s[i + 1] - k * omega * h) * e;
}

const _v = [0, 0, 0], _w = [0, 0, 0], _o = [0, 0, 0], _os = new Float64Array(2), _oko = [0, 0, 0];

export class KameraCzynnosci {
  constructor() {
    this.wl = true;
    /** Alt: dowodzenie. `walka` ustawia `decyzja`, `rozglada` — prawy przycisk trzymany w locie albo w walce. */
    this.dowodzi = false; this.walka = false; this.rozglada = false;
    this.poWalce = 0;
    this.zrodlo = GRA; this.od = GRA; this.t = 1; this.czas = 1; this.dAz = 0; this.jest = false; this.wRingu = false;
    this.P = [nowaPoza(), nowaPoza(), nowaPoza(), nowaPoza()];
    this.stara = nowaPoza(); this.poza = nowaPoza();
    this.mnoz = 1; this.fovW = KAMERA_GRY.fov; this.swoja = false;
    this.lot = { jest: false, az: 0, kat: 76, kurs: new Float64Array([0, 1, 0]), log: 0, logCel: 0, ped: 0, dop: 0, nisko: 0, ramie: 1, sklon: KAMERY.wPustce, px: NaN, py: NaN, pz: NaN };
    this.bok = { jest: false, az: 0, kat: KAMERY.kat, log: 0, logCel: 0, s: new Float64Array(6), n: 0, zasloniety: 0,
      q: new Float64Array(3 * MAKS), r: new Float64Array(MAKS), X: new Float64Array(MAKS), V: new Float64Array(MAKS), E: new Float64Array(MAKS), HX: new Float64Array(MAKS), HY: new Float64Array(MAKS),
      D: 0, a: 0, b: 0, px: 0, py: 0, pz: 0 };
    this.podnies = 0; this.nadGruntem = Infinity;
    /**
     * Wejście od kleju (obiekt trwały). `cele` — punkty kadru względem gracza (`utworzWejscieKadru`: [0] to gracz) albo null, `odl` — odległość do najbliższego
     * celu, `zasieg` — najdalsza broń gracza, `namiar` — namierzony wróg, `strzal` / `trafienie` — sekundy od strzału gracza z ręki i od trafienia w niego,
     * `blokada` — skok albo hipercruise, `dowodzenie` — otwarte wezwania, `wymiary` — długość, szerokość i wysokość kadłuba, `h` i `nad` — wysokość nad planetą
     * i nad gruntem, `v` — prędkość, `slonce` — kierunek w świecie, `dol` — [px] góra pasa walki, `poza` — okręt stoi poza murem ringu, `wMurach` — między murami,
     * `grunt(x, y, z)` — metry nad gruntem w punkcie sceny, `wolne(x, y, z)` — metry do ściany ringu (punkt fizyki, tylko przy ringu), `obserwator` — widok z ziemi (Y).
     */
    this.we = { cele: null, odl: Infinity, zasieg: 0, namiar: false, strzal: Infinity, trafienie: Infinity, blokada: false, dowodzenie: false, zyje: true, wMurach: false,
      wymiary: new Float64Array([1700, 600, 370]), h: NaN, nad: Infinity, v: 0, slonce: new Float64Array(2), dol: 0, poza: false, grunt: null, wolne: null, obserwator: false };
  }

  /** Prowadzi widok z góry (Alt albo otwarte wezwania), poza ringiem. */
  get dowodzenie() { return this.wl && (this.dowodzi || this.we.dowodzenie) && !this.wRingu; }

  zeruj() {
    this.walka = false; this.poWalce = 0; this.lot.jest = this.bok.jest = false; this.bok.logCel = this.bok.log = 0; this.podnies = 0;
  }

  /** Która czynność: raz na klatkę, przed `krokKamery` (czas gry: w pauzie nic się nie zmienia). */
  decyzja(dt) {
    const T = KAMERY, W = this.we, dal = min(max(T.wejscie, T.wejscieL * W.wymiary[0]), T.zasieg * max(12000, W.zasieg)), blisko = !!W.cele && W.cele.n > 1 && W.odl <= dal * (this.walka ? T.wyjscie : 1);
    if (W.blokada || !W.zyje && !this.walka) { this.walka = false; this.poWalce = 0; return; }
    if (!this.walka) {
      if (blisko && (W.namiar || W.strzal < T.trzymaj || W.trafienie < T.trzymaj)) { this.walka = true; this.poWalce = 0; this.bok.jest = false; this.bok.logCel = this.bok.log = 0; }
      return;
    }
    if (blisko) this.poWalce = 0; else if ((this.poWalce += dt) > T.poWalce) this.walka = false;
  }

  /** Prowadzi kamera ringu, toru albo doku? */
  _ring(k, c) {
    const r = k.ring; if (!r) return false;
    if (r.start || c.naObwodzie) return true;
    const D = r.rezyser, P = r.tor?.poklad;
    if (r.obsluga?.waga || r.tor?.prowadzi || P && (P.prowadzi || P.naPlatformie || P.g > 0)) return true;
    const jest = r.tryb !== 'auto' ? this.we.wMurach : D && D.tryb !== 'wylaczony' ? D.M.wRingu : r.sila > 0;
    return jest && !k.bitwa.blokada && !(this.walka && this.we.poza);
  }

  // ---- mysz i klawisz
  /** Alt: z góry i z powrotem. W ringu jak dotąd wolna kamera z bieżącej pozy. */
  alt(k) {
    if (k.tryb === 'wolna' && !this.rozglada) { this.dowodzi = false; if (this.wRingu) przelaczTryb(k, 'zablokowana'); else this._zwolnij(k); }
    else if (this.wRingu) { przelaczTryb(k); this.swoja = true; }
    else this.dowodzi = !this.dowodzi;
  }
  _zwolnij(k) { k.tryb = 'zablokowana'; k.powrotT = -1; k.zoomCel = min(k.zoomCel, k.zoomMax); }
  /** Prawy przycisk przeciągnięty: kamera rusza z tego, co widać. W dowodzeniu obrót zostaje, gdzie indziej trwa do puszczenia. */
  zacznijObrot(k) {
    if (!this.wl || k.tryb === 'wolna') return;
    this.rozglada = !(this.zrodlo === GRA && this.dowodzi && !this.wRingu); this.swoja = true;
    przelaczTryb(k, 'wolna');
  }
  koniecObrotu(k) {
    if (!this.rozglada) return;
    this.rozglada = false;
    if (k.tryb !== 'wolna') return;
    if (this.wRingu) przelaczTryb(k, 'zablokowana'); else this._zwolnij(k);
  }
  /** Kółko zmienia odległość tej kamery, na którą się patrzy. false — zoom gry (dowodzenie, ring, wolna). */
  kolko(k, dy) {
    if (!this.wl || !this.jest) return false;
    const T = KAMERY, d = dy * KAMERA_GRY.kolko;
    if (k.tryb === 'wolna') { if (this.rozglada) this.mnoz = ogr(this.mnoz * exp(d), 0.05, 20); return this.rozglada; }
    if (this.zrodlo === LOT) this.lot.logCel = ogr(this.lot.logCel + d, log(T.najblizej), log(T.najdalej));
    else if (this.zrodlo === BOK) this.bok.logCel = ogr(this.bok.logCel + d, log(T.kolkoMin), log(T.kolkoMax));
    else return false;
    return true;
  }

  /**
   * Jak daleko na promieniu kursora leży punkt celu, gdy pod kursorem nie ma okrętu ani gruntu. o, d — promień, p — środek własnego okrętu, wszystko w jednym
   * układzie. Z góry to miejsce na poziomie okrętu, jak dotąd. Zza rufy i z boku o głębi decyduje najbliższy kursorowi wróg: strzał z poprawką leci na jego
   * odległość, a nie w punkt tuż przy własnym okręcie. Nad horyzontem punkt leży na granicy zasięgu.
   */
  glebiaKursora(k, o, d, p) {
    const c = k.cam, f = c.przod, Q = this.we.cele, dal = max(3 * c.odleglosc, c.odleglosc + 1.3 * max(9000, this.we.zasieg));
    if (this.jest && Q && (this.zrodlo === LOT || this.zrodlo === BOK)) {
      let naj = this.zrodlo === BOK ? -1 : 0.94, j = 0;
      for (let i = 1; i < Q.n; i++) {
        const x = p[0] + Q.px[i] - o[0], y = p[1] + Q.py[i] - o[1], z = p[2] + Q.pz[i] - o[2], l = sqrt(x * x + y * y + z * z) || 1, w = (x * d[0] + y * d[1] + z * d[2]) / l;
        if (w > naj && x * f[0] + y * f[1] + z * f[2] > c.near) { naj = w; j = i; }
      }
      if (j) {
        // z boku płaszczyzna przechodzi przez oba okręty, zza rufy przez wroga
        const ex = Q.px[j], ey = Q.py[j], ez = Q.pz[j]; let nx = f[0], ny = f[1], nz = f[2], s = 1;
        if (this.zrodlo === BOK) { const e = (nx * ex + ny * ey + nz * ez) / (ex * ex + ey * ey + ez * ez || 1); nx -= e * ex; ny -= e * ey; nz -= e * ez; s = 0; }
        const m = nx * d[0] + ny * d[1] + nz * d[2], t = (nx * (p[0] + s * ex - o[0]) + ny * (p[1] + s * ey - o[1]) + nz * (p[2] + s * ez - o[2])) / m;
        if (m > 0.05 && t > 0 && t < dal) return t;
      }
    }
    const b = c.bazaLotu, nx = b ? b[6] : 0, ny = b ? b[7] : 0, nz = b ? b[8] : 1, m = nx * d[0] + ny * d[1] + nz * d[2];
    const t = abs(m) > 1e-4 ? (nx * (p[0] - o[0]) + ny * (p[1] - o[1]) + nz * (p[2] - o[2])) / m : -1;
    return t > 0 && t < dal ? t : dal;
  }
  /** Kursor jest tuż przy wrogu (5°): nad planetą celuje się wtedy w niego z poprawką, a nie w ziemię za nim. */
  przyWrogu(o, d, p) {
    const Q = this.we.cele; if (!this.jest || !Q || this.zrodlo !== LOT && this.zrodlo !== BOK) return false;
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
    const nowa = !F.jest || skok && !W.blokada;
    lokalnie(m, R[0], R[3], R[6], _v);
    // Kurs kamery pamiętamy w świecie: obok bieguna lokalna północ potrafi obrócić się o pół obrotu w klatkę mimo prostego lotu.
    if (!nowa) { lokalnie(m, F.kurs[0], F.kurs[1], F.kurs[2], _w); if (_w[0] * _w[0] + _w[1] * _w[1] > 1e-8) F.az = atan2(-_w[0], _w[1]) / DEG; }
    const poziom = sqrt(_v[0] * _v[0] + _v[1] * _v[1]);
    let az = poziom > 1e-4 ? atan2(-_v[0], _v[1]) / DEG : nowa ? k.az : F.az, kat;
    // nisko i wolno: oko wyżej nad okrętem, żeby było widać, na czym siada
    const nisko = W.nad < T.zawisH ? gladko(1 - W.v / T.zawisV) * gladko(1 - W.nad / T.zawisH) : 0;
    F.nisko += (nisko - F.nisko) * (nowa ? 1 : 1 - exp(-dt / 1.1));
    const nadP = F.sklon += (this._sklon(c, W.h, h) - F.sklon) * (nowa ? 1 : 1 - exp(-dt / 0.5)); kat = ogr(90 - (nadP + (T.wZawisie - nadP) * F.nisko * (nadP < T.wZawisie ? 1 : 0)) + atan2(_v[2], poziom) / DEG, 3, 155);
    if (!W.zyje && !nowa) { az = F.az; kat = F.kat; }      // wrak koziołkuje, obraz stoi
    if (nowa) { F.az = az; F.kat = kat; F.jest = true; }
    const a = 1 - exp(-dt / (h ? T.tauHiper : T.tauLot)), krok = T.obrotMax * dt;
    F.az += ogr(krotko(az - F.az) * a, -krok, krok); F.kat += ogr((kat - F.kat) * a, -krok, krok);
    _w[0] = -sin(F.az * DEG); _w[1] = cos(F.az * DEG); _w[2] = 0; doSwiata(m, _w); F.kurs[0] = _w[0]; F.kurs[1] = _w[1]; F.kurs[2] = _w[2];
    // pęd: hipercruise odsuwa oko i poszerza kadr z prędkością, dopalacz robi to samo delikatnie
    F.ped += ((h ? sqrt(min(1, h.speed / max(1, h.vmax))) : 0) - F.ped) * (1 - exp(-dt / 0.32)); if (F.ped < 1e-4) F.ped = 0;
    F.dop += ((h || W.blokada ? 0 : gladko((W.v - 560) / 560)) - F.dop) * (1 - exp(-dt / 0.6)); if (F.dop < 1e-4) F.dop = 0;
    F.log += (F.logCel - F.log) * (1 - exp(-dt * KAMERA_GRY.zoomOmega));
    P.az = F.az; P.kat = F.kat; P.D = T.dystans * L * exp(F.log) * (1 + 0.48 * F.ped + 0.1 * F.dop); P.fov = KAMERA_GRY.fov + 4 * F.ped + 2 * F.dop;
    // tuż za bramą albo przy murze ringu ramię skraca się, żeby oko nie weszło w strop ani w ścianę
    const cel = W.wolne ? this._ramie(m, p, P) : 1; F.ramie += (cel - F.ramie) * (nowa ? 1 : 1 - exp(-dt / (cel < F.ramie ? 0.25 : 1.1))); P.D *= F.ramie;
    P.x = P.y = 0; P.z = T.nad * 2 * P.D * tan(P.fov * DEG / 2);
  }
  /** Jaka część ramienia za rufą jest wolna od ścian ringu (0,25…1). */
  _ramie(m, p, P) {
    const az = P.az * DEG, s = sin(P.kat * DEG), c = cos(P.kat * DEG);
    for (let f = 1; f > 0.25; f -= 0.125) {
      const D = P.D * f; _o[0] = sin(az) * s * D; _o[1] = -cos(az) * s * D; _o[2] = c * D; doSwiata(m, _o);
      if (this.we.wolne(p[0] + _o[0], p[1] + _o[1], p[2] + _o[2]) > 60 + 0.1 * D) return f;
    }
    return 0.25;
  }
  /** Ile stopni nad poziomem stoi oko: nad planetą tyle, żeby horyzont leżał ok. 30% od góry kadru. */
  _sklon(c, hW, hiper) {
    const T = KAMERY, H = hiper && Number.isFinite(hiper.h) ? hiper.h : hW;
    if (!c.promienLotu || !Number.isFinite(H)) return T.wPustce;
    const R = c.promienLotu, kat = Math.acos(R / (R + max(0, H))) / DEG, nad = Math.atan(0.4 * tan(KAMERA_GRY.fov * DEG / 2)) / DEG;
    return T.wPustce + (min(36, kat + nad) - T.wPustce) * (1 - gladko((H - KRES) / 90000));
  }

  /** Oś, wzdłuż której rozciąga się walka: kąt na płaszczyźnie horyzontu [rad] → `_os[0]`, wyrazistość 0…1 → `_os[1]`. */
  _osWalki() {
    const B = this.bok, n = B.n, q = B.q; let s = 0, mx = 0, my = 0, xx = 0, yy = 0, xy = 0;
    for (let i = 0; i < n; i++) { const w = i ? 1 : n - 1; s += w; mx += w * q[3 * i]; my += w * q[3 * i + 1]; }
    mx /= s; my /= s;
    for (let i = 0; i < n; i++) { const w = i ? 1 : n - 1, x = q[3 * i] - mx, y = q[3 * i + 1] - my; xx += w * x * x; yy += w * y * y; xy += w * x * y; }
    const r = sqrt((xx - yy) * (xx - yy) / 4 + xy * xy), l1 = (xx + yy) / 2 + r, l2 = max(0, (xx + yy) / 2 - r);
    _os[0] = 0.5 * atan2(2 * xy, xx - yy); _os[1] = l1 > 1 ? 1 - sqrt(l2 / l1) : 0;
  }
  /**
   * Najbliższe oko, przy którym cała walka mieści się w kadrze: dla azymutu `az` i kąta `kat` [°] liczy odległość i środek → `B.D`, `B.a` (w prawo), `B.b` (w górę).
   * Wszystkie warunki brzegów są liniowe w odległości, więc wynik jest dokładny, bez szukania.
   */
  _zmiesc(az, kat, fov, W, H, yaw) {
    const T = KAMERY, B = this.bok, w = this.we, D = w.wymiary, n = B.n, { q, X, V, E, HX, HY } = B, F = H / 2 / tan(fov * DEG / 2);
    const ca = cos(az * DEG), sa = sin(az * DEG), c = cos(kat * DEG), s = sin(kat * DEG);
    let sr = 0;
    for (let i = 0; i < n; i++) {
      const x = q[3 * i], y = q[3 * i + 1], z = q[3 * i + 2], y1 = y * ca - x * sa;
      X[i] = x * ca + y * sa; V[i] = y1 * c + z * s; E[i] = y1 * s - z * c; sr += V[i] / n;
      if (i) { HX[i] = B.r[i]; HY[i] = 0.55 * B.r[i]; }
      else { const f = yaw - az * DEG, a = abs(cos(f)), b = abs(sin(f)); HX[0] = (a * D[0] + b * D[1]) / 2; HY[0] = (D[2] * s + (b * D[0] + a * D[1]) * c) / 2; }
    }
    const xr = W * (0.5 - T.bokX), yg = H * (0.5 - T.bokGora), yd = (w.dol > H * 0.55 ? w.dol - 0.012 * H : H * T.bokDol) - H / 2;
    let d = max(T.bliskoL * D[0] * F / W, 0.66 * D[0] * F / H);
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
      const x = ((X[i] + HX[i] - X[j] + HX[j]) * F - xr * (E[i] + E[j])) / (2 * xr), v = ((V[i] + HY[i] - V[j] + HY[j]) * F - yg * E[i] - yd * E[j]) / (yg + yd);
      if (x > d) d = x; if (v > d) d = v;
    }
    const dal = max(T.dalekoL * D[0], 9000) * F / W, za = d > dal; if (za) d = dal;
    let a0 = -1e12, a1 = 1e12, b0 = -1e12, b1 = 1e12;
    for (let i = 0; i < n; i++) {
      const g = (d + E[i]) / F;
      a0 = max(a0, X[i] + HX[i] - xr * g); a1 = min(a1, X[i] - HX[i] + xr * g); b0 = max(b0, V[i] + HY[i] - yg * g); b1 = min(b1, V[i] - HY[i] + yd * g);
    }
    let a = (a0 + a1) / 2, b = sr - (0.5 - T.srodekY) * H * d / F; b = b0 <= b1 ? ogr(b, b0, b1) : (b0 + b1) / 2;
    if (za) { const g = (d + E[0]) / F; a = ogr(a, X[0] + HX[0] - xr * g, X[0] - HX[0] + xr * g); b = ogr(b, V[0] + HY[0] - yg * g, V[0] - HY[0] + yd * g); }      // cel za daleko: zostaje własny okręt, wroga wskazuje grot
    B.D = d; B.a = a; B.b = b;
  }
  /** Metry od oka do ściany ringu dla policzonego kadru. */
  _wolneOko(m, pos, az, kat) {
    const f = this.we.wolne; if (!f) return 1e9;
    const B = this.bok, ca = cos(az * DEG), sa = sin(az * DEG), c = cos(kat * DEG), s = sin(kat * DEG);
    _o[0] = B.a * ca - B.b * sa * c + B.D * sa * s; _o[1] = B.a * sa + B.b * ca * c - B.D * ca * s; _o[2] = B.b * s + B.D * c;
    doSwiata(m, _o); return f(pos[0] + _o[0], pos[1] + _o[1], pos[2] + _o[2]);
  }
  /** Z boku: linia walki leży w poprzek ekranu. Po stronie Słońca, chyba że stoi tam ściana; w trakcie walki kamera nie przechodzi na drugą stronę. */
  _pozaBoku(k, c, rama, dt) {
    const T = KAMERY, B = this.bok, w = this.we, P = this.P[BOK], m = c.bazaLotu, W = k.viewW, H = k.viewH, Q = w.cele, s = B.s;
    if (Q && Q.n > 1) {
      B.n = min(MAKS, Q.n);
      for (let i = 0; i < B.n; i++) { lokalnie(m, Q.px[i], Q.py[i], Q.pz[i], _v); B.q[3 * i] = _v[0]; B.q[3 * i + 1] = _v[1]; B.q[3 * i + 2] = _v[2]; B.r[i] = Q.pr[i]; }
    } else if (!B.jest) return;
    else { lokalnie(m, rama.pos[0] - B.px, rama.pos[1] - B.py, rama.pos[2] - B.pz, _v); for (let i = 1; i < B.n; i++) for (let j = 0; j < 3; j++) B.q[3 * i + j] -= _v[j]; }      // wrak zostaje w miejscu, gracz leci dalej
    B.px = rama.pos[0]; B.py = rama.pos[1]; B.pz = rama.pos[2];
    const fov = min(T.fov, 2 * Math.atan(tan(T.poziomoMax * DEG / 2) * H / W) / DEG), katCel = max(T.katMin, T.kat - T.katNaWroga * max(0, B.n - 2));
    const R = rama.R; lokalnie(m, R[0], R[3], R[6], _v); const yaw = atan2(_v[1], _v[0]);
    this._osWalki();
    if (!B.jest) {
      B.kat = katCel; lokalnie(m, w.slonce[0], w.slonce[1], 0, _w); let naj = Infinity, az0 = 0;
      for (let i = 0; i < 2; i++) {
        const az = _os[0] / DEG + 180 * i; this._zmiesc(az, B.kat, fov, W, H, yaw);
        // wektor od kadru ku oku: (sin az, −cos az); po stronie Słońca okręty są oświetlone
        const jasno = _w[0] * sin(az * DEG) - _w[1] * cos(az * DEG), ocena = abs(krotko(az - this.poza.az)) / 90 - 0.9 * jasno + (this._wolneOko(m, rama.pos, az, B.kat) < 200 ? 9 : 0);
        if (ocena < naj) { naj = ocena; az0 = az; }
      }
      B.az = az0; this._zmiesc(B.az, B.kat, fov, W, H, yaw);
      s[0] = log(B.D); s[2] = B.a / B.D; s[4] = B.b / B.D; s[1] = s[3] = s[5] = 0; B.jest = true; B.zasloniety = 0;
    } else {
      // Kadr idzie za linią walki. Gdy okręty stoją ze wszystkich stron, oś jest nijaka i kadr czeka.
      const cel = _os[0] / DEG, d = krotko(2 * (cel - B.az)) / 2, krok = T.obrotBokMax * dt;
      if (Q && Q.n > 1) B.az += ogr(d * (1 - exp(-T.obrotOmega * dt)) * gladko((_os[1] - 0.12) / 0.3), -krok, krok);
      if (w.wolne && this._wolneOko(m, rama.pos, B.az, B.kat) < 150) B.zasloniety = min(1, B.zasloniety + dt / 1.2); else B.zasloniety = max(0, B.zasloniety - dt / 3);
      B.kat += (katCel - 34 * B.zasloniety - B.kat) * (1 - exp(-1.6 * dt));      // za ścianą ringu kadr unosi się nad nią
      this._zmiesc(B.az, B.kat, fov, W, H, yaw);
      if (dt > 0) { const lD = log(B.D); sprezyna(s, 0, lD, lD > s[0] ? T.odjazd : T.dojazd, dt); sprezyna(s, 2, B.a / B.D, T.przesuw, dt); sprezyna(s, 4, B.b / B.D, T.przesuw, dt); }
    }
    B.log += (B.logCel - B.log) * (1 - exp(-dt * KAMERA_GRY.zoomOmega));
    const D = exp(s[0] + B.log), a = s[2] * exp(s[0]), b = s[4] * exp(s[0]), ca = cos(B.az * DEG), sa = sin(B.az * DEG), ck = cos(B.kat * DEG), sk = sin(B.kat * DEG);
    P.az = B.az; P.kat = B.kat; P.D = D; P.fov = fov; P.x = a * ca - b * sa * ck; P.y = a * sa + b * ca * ck; P.z = b * sk;
  }

  /** Zmiana źródła: od tej klatki pokazujemy mieszankę dwóch poz, aż nowa zostanie sama. `stop` — dotychczasowe źródło przestaje żyć, więc rusza się od obrazu z ekranu. */
  _przejdz(cel, stop) {
    const zamroz = stop || this.t < 1 || this.zrodlo === WOLNA; if (zamroz) przepisz(this.poza, this.stara);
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
    const W = this.we;
    if (!this.wl || W.obserwator || !rama) { this.jest = false; return false; }
    const G = this.P[GRA]; G.az = k.az; G.kat = k.kat; G.x = k.ofs[0]; G.y = k.ofs[1]; G.z = k.ofs[2]; G.D = c.odleglosc; G.fov = c.fov;
    this._pozaLotu(k, c, rama, hiper, dt);
    if (this.walka || this.zrodlo === BOK || this.t < 1 && this.od === BOK) this._pozaBoku(k, c, rama, dt); else this.bok.jest = false;
    let ring = this.wRingu, stop = false;
    if (k.tryb !== 'wolna') {
      ring = this._ring(k, c);
      if (this.wRingu && !ring && k.ring?.rezyser) { zerujRezysera(k.ring.rezyser); stop = true; }      // przy powrocie w ring rusza od kadru z ekranu, nie od północy
      this.wRingu = ring;
    }
    const cel = k.tryb === 'wolna' ? WOLNA : ring || this.dowodzenie ? GRA : this.walka && this.bok.jest ? BOK : LOT;
    if (cel === WOLNA) {
      if (this.zrodlo !== WOLNA) { this.mnoz = this.swoja && this.jest ? this.poza.D / c.odleglosc : 1; this.fovW = this.swoja && this.jest ? this.poza.fov : KAMERA_GRY.fov; this.zrodlo = WOLNA; this.t = 1; }
      const Q = this.P[WOLNA]; przepisz(G, Q); Q.D = c.odleglosc * this.mnoz; Q.fov = this.fovW; this.jest = true; przepisz(Q, this.poza);
      if (this.mnoz === 1 && this.fovW === KAMERA_GRY.fov) return true;
      this._pokaz(k, c, Q, rama, u, kule, dt); return true;
    }
    this.swoja = false;
    if (!this.jest) { this.jest = true; this.t = 1; } else if (cel !== this.zrodlo) { if (this.zrodlo === WOLNA && ring && k.powrotT >= 0) this.t = 1; else this._przejdz(cel, stop); }
    this.zrodlo = cel;
    const N = this.P[cel], Q = this.poza;
    if (this.t < 1) {
      this.t = min(1, this.t + dt / this.czas);
      const S = this.od < 0 ? this.stara : this.P[this.od], g = lagodnie(this.t);
      this.dAz += krotko(N.az - S.az - this.dAz);
      Q.az = S.az + this.dAz * g; Q.kat = S.kat + (N.kat - S.kat) * g; Q.x = S.x + (N.x - S.x) * g; Q.y = S.y + (N.y - S.y) * g; Q.z = S.z + (N.z - S.z) * g;
      Q.D = exp(log(S.D) + (log(N.D) - log(S.D)) * g); Q.fov = S.fov + (N.fov - S.fov) * g;
    } else {
      przepisz(N, Q);
      if (cel === GRA) { if (!ring) k.katPoza = null; this.podnies = 0; return false; }
    }
    this._pokaz(k, c, Q, rama, u, kule, dt);
    if (cel !== GRA) k.katPoza = Q.kat; else if (!ring) k.katPoza = null;      // wejście w ring rusza z tego pochylenia
    return true;
  }

  /** Poza → pola kamery klatki i stan `k` (od niego rusza wolna kamera, ring i następna klatka). */
  _pokaz(k, c, Q, rama, u, kule, dt) {
    const T = KAMERY, m = c.bazaLotu, W = this.we, p = rama.pos;
    let kat = Q.kat;
    if (W.grunt && W.nad < 40000) {
      // Oko nie wchodzi w ziemię: nad stokiem i przy zadartym dziobie patrzy bardziej z góry.
      const zapas = T.zapasGruntu + T.zapasD * Q.D; let kp = kat - this.podnies, brak = 0;
      for (let i = 0; i < 3; i++) { this._oko(m, Q, kp, p, u); const A = W.grunt(_oko[0], _oko[1], _oko[2]); this.nadGruntem = A; if (A >= zapas) break; const d = min(40, (zapas - A) / Q.D / DEG * 1.15 + 0.2); kp -= d; brak += d; if (kp < 8) { kp = 8; break; } }
      if (brak > 0) this.podnies = kat - kp;
      else if (this.podnies > 0) { this.podnies = max(0, this.podnies - max(1.5, this.podnies * 0.9) * dt); }
      kat -= this.podnies;
    } else { this.podnies = 0; this.nadGruntem = Infinity; }
    k.az = Q.az; k.kat = kat; k.ofs[0] = Q.x; k.ofs[1] = Q.y; k.ofs[2] = Q.z;
    bazaWolnej(Q.az, kat, c); doSwiata(m, c.przod); doSwiata(m, c.prawo); doSwiata(m, c.gora); kwaternionBazy(c, c.quaternion);
    _w[0] = Q.x; _w[1] = Q.y; _w[2] = Q.z; doSwiata(m, _w);
    c.fov = Q.fov; c.odleglosc = Q.D; c.pxNaJednostke = c.zoom = c.viewH / (2 * Q.D * tan(Q.fov * DEG / 2));
    const wx = c.wstrzasPx[0] / c.pxNaJednostke, wy = c.wstrzasPx[1] / c.pxNaJednostke;      // kop strzału i wstrząs trafienia w osiach tej kamery
    c.cel[0] = u.X + p[0] + _w[0]; c.cel[1] = u.Y + p[1] + _w[1]; c.cel[2] = p[2] + _w[2];
    for (let i = 0; i < 3; i++) c.cel[i] += c.wstrzas[i] = c.prawo[i] * wx + c.gora[i] * wy;
    c.position.x = c.cel[0] - c.przod[0] * Q.D; c.position.y = c.cel[1] - c.przod[1] * Q.D; c.position.z = c.cel[2] - c.przod[2] * Q.D;
    zastosujKadr(c, null, kule);
    if (this.nadGruntem < 5 * c.near) c.near = max(12, this.nadGruntem * 0.2);      // nisko nad gruntem bliska płaszczyzna nie może wycinać dziury w dole kadru
  }
  _oko(m, Q, kat, p, u) {
    const az = Q.az * DEG, s = sin(kat * DEG);
    _oko[0] = Q.x + sin(az) * s * Q.D; _oko[1] = Q.y - cos(az) * s * Q.D; _oko[2] = Q.z + cos(kat * DEG) * Q.D; doSwiata(m, _oko);
    _oko[0] += u.X + p[0]; _oko[1] += u.Y + p[1]; _oko[2] += p[2];
  }

  /** Stan dla narzędzi (`__gra.kadr.czynnosc()`). */
  stan() {
    const r = (x) => +x.toFixed(2), Q = this.poza;
    return { czynnosc: this.dowodzi ? 'dowodzenie' : this.walka ? 'walka' : 'lot', kamera: NAZWY[this.zrodlo], przejscie: r(this.t), ring: this.wRingu, rozglada: this.rozglada, az: r(Q.az), kat: r(Q.kat), D: Math.round(Q.D), fov: r(Q.fov),
      podnies: r(this.podnies), bok: this.bok.jest ? { az: r(this.bok.az), n: this.bok.n, D: Math.round(this.bok.D), zasloniety: r(this.bok.zasloniety) } : null };
  }
}
