// TRAVEL TO W RINGU TERRA NOVY (czysty moduł rdzenia: bez three, DOM i okna; liczy go worker). `NapedRingu` to zwykły automat napędu, który zna jeszcze
// miejsca w ringu: stację kolei, miasto rozrywki i dok. Każdy inny cel idzie przez `NapedGracza` bez zmian.
//
// Okręt przy ringu leci do nich drogą z `drogaRingu.js`, prowadzony kinematycznie tak jak na torze i w doku (`prowadz` z `tor.js`: ciało dostaje prędkość
// i obrót, nigdy samą pozycję). Z daleka zwykły skok kończy się w punkcie wlotu nad ringiem, a stamtąd prowadzi już ta sama droga. Bardzo długa droga
// po ringu też idzie skokiem: wylot, skok obok planety, wlot.
//
// PRZERWANIE (Enter, CapsLock, O) nie zostawia okrętu w ścianie: zegar drogi zwalnia do zera, więc okręt hamuje na tej samej, wolnej drodze, a nad
// dachem kanału dolatuje jeszcze do miejsca pod gołym niebem.
import { resetLotu } from '../lotPlanetarny.js';
import { wyrownajKadlub } from '../obrotKadluba.js';
import { shipPowerOn } from '../../game/shipPower.js';
import { NapedGracza, NAPED } from './automat.js';
import { PRZELOT, czasObrotu, dachKanalu, miejsceNaDrodze, miejsceWlotu, naRing, planujPrzelot, ponadRing, utworzRingLotu, wPrzerwie, zRingu } from './drogaRingu.js';
import { dojedz } from './kolejkaToru.js';
import { prowadz, przestawiony } from './tor.js';
import { trasaPodrozy } from './trasa.js';

const DEG = Math.PI / 180, zawin = (a) => Math.atan2(Math.sin(a), Math.cos(a)), granica = (x, m) => (x < -m ? -m : x > m ? m : x);
const gladko = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));

export const PROWADZENIE = Object.freeze({
  kat: 30, vKat: 26, aKat: 22,       // [°, °/s, °/s²] dziób w górę i w dół
  przechyl: 22, przechylZa: .5, vPrzechyl: 40, aPrzechyl: 50,      // [°] pochylenie w skręcie, na każdy rad/s
  stop: 11000, najkrocej: 1.3,       // [m/s², s] hamowanie po przerwaniu
  napis: 2500,                       // [m/s] od tylu przyrządy pokazują hipercruise
  stery: 700                         // [m/s] wolniej stery gracza przejmują okręt
});

const ETAPY = Object.freeze({ wylot: 'wylot pod otwarte niebo', wznosi: 'wznoszenie nad ring', nad: 'przelot nad ringiem', schodzi: 'zejście do celu', kanalem: 'lot kanałem', staje: 'zatrzymanie' });

/** Automat napędu gracza razem z miejscami w ringu. Bez danych ringu i dla każdego innego celu to dokładnie `NapedGracza`. */
export class NapedRingu extends NapedGracza {
  constructor(o) {
    super(o);
    this.ring = null;
    this.przelot = null;      // trwa prowadzenie po drodze nad ringiem
    this._doRingu = null;     // cel w ringu, do którego okręt jest dopiero w drodze skokiem
    this._reka = 0;
  }

  /** 'ring' (dane z `daneRingu` albo null) — gdzie stoi ring; reszta jak w automacie. */
  rozkaz(nazwa, ...a) {
    if (nazwa === 'ring') { if (this.przelot) this.przerwij('ring zniknął'); this.ring = a[0] ? utworzRingLotu(a[0]) : null; return !!this.ring; }
    return super.rozkaz(nazwa, ...a);
  }
  ustawCel(c) { const w = super.ustawCel(c); if (this.cel && c?.ring) this.cel.ring = true; return w; }
  resetuj() { super.resetuj(); this.przelot = this._doRingu = null; }
  zajety() { return !!this.przelot || super.zajety(); }
  _prowadzi() { return !!this.przelot || super._prowadzi(); }

  przelaczWarp() { return this.przelot ? this.przerwij('wyjście ręczne') : super.przelaczWarp(); }
  przelaczHiper() { return this.przelot ? this.przerwij('wyjście ręczne') : super.przelaczHiper(); }
  przerwij(powod = 'przerwane') {
    const P = this.przelot;
    if (!P) { this._doRingu = null; return super.przerwij(powod); }
    this._startPodrozy = false; this._zadanie = null; P.przerwany = powod;
    return this._zglos(`TRAVEL TO: ${powod}`);
  }

  _zacznijPodroz(s) {
    const c = this.cel, R = this.ring;
    this._doRingu = null;
    if (!c?.ring || !R) return super._zacznijPodroz(s);
    const m = naRing(R, s.x, s.y, s.z, _m), q = naRing(R, c.x, c.y, c.z, {}), cel = { s: q.s, b: q.b, z: c.z, psi: zawin(c.kurs - q.kurs0) };
    const droga = Math.abs(zawin((q.s - m.s) / R.r)) * R.r, blisko = Math.abs(m.b) < PRZELOT.przyRingu && Math.abs(m.z) < PRZELOT.przyRingu;
    this.licz.podroze++;
    if (blisko && droga < PRZELOT.dalej) return this._naDroge(c, cel, null);
    if (blisko) {      // na drugi koniec ringu: najpierw w górę i w bok, dalej skokiem
      const W = PRZELOT.wlot, psi = Math.PI / 2;
      return this._naDroge(c, { s: m.s + 20000 * (Math.sin((q.s - m.s) / R.r) >= 0 ? 1 : -1), b: W.b, z: Math.max(W.z, m.z), psi, dojazd: 20000 }, cel);
    }
    this._skokiem(s, c, cel);
  }

  /** Prowadzenie od miejsca okrętu do `cel` (miejsce w ringu); `potem` — dalej skokiem do tego miejsca. */
  _naDroge(c, cel, potem) {
    const w = zRingu(this.ring, cel.s, cel.b, cel.z, {}), stara = this.podroz;
    this.przelot = nowyPrzelot(c, cel, potem);
    this.podroz = { cel: { x: c.x, y: c.y, z: c.z, nazwa: c.nazwa, id: c.id, kurs: c.kurs }, kula: null, trasa: [{ x: w.x, y: w.y, z: cel.z }], i: 0, etap: ETAPY.wznosi, rodzaj: 'ring',
      t0: stara?.t0 ?? this.czas, start: stara?.start ?? null, dystans: stara?.dystans ?? 0, skoki: stara?.skoki ?? 0, ostatni: true };
  }

  /** Zwykła podróż do punktu wlotu nad ringiem. */
  _skokiem(s, c, cel) {
    const w = miejsceWlotu(cel), p = zRingu(this.ring, w.s, w.b, w.z, {}), t0 = this.podroz?.t0;
    this._doRingu = { c, cel };
    this.cel = { ...c, x: p.x, y: p.y, z: w.z, kurs: undefined };
    super._zacznijPodroz(s);
    this.cel = c; this.licz.podroze--;
    if (t0 !== undefined) this.podroz.t0 = t0;
  }

  // Do ringu trasa omija go w całości, bo punkt wlotu leży tuż za jego nabrzeżami.
  _trasaDo(s, cel) {
    const R = this.ring;
    if (!this._doRingu) return super._trasaDo(s, cel);
    const K = this.kule.map((k) => (k.id === R.planeta ? { ...k, rOmin: Math.max(k.rOmin, R.zew), ringZew: 0 } : k)), w = ponadRing(R, s.x, s.y, s.z);
    return w ? [w, ...trasaPodrozy(w, cel, K, this.przeszkody)] : trasaPodrozy({ x: s.x, y: s.y, z: s.z }, cel, K, this.przeszkody);
  }

  _koniecPodrozy(ok, powod = '') {
    const D = this._doRingu;
    if (ok && D && this.podroz) { this._doRingu = null; this._naDroge(D.c, D.cel, null); return; }
    this._doRingu = null;
    super._koniecPodrozy(ok, powod);
  }

  krok(stan, reka, dt) {
    const n = klawisze(reka), nowy = n & ~this._reka;
    this._reka = n;
    if (!this.przelot) {
      const o = super.krok(stan, reka, dt), p = this.podroz;
      // koniec rampy wyjścia przy ringu: zamiast ślizgu i hamowania w próżni okręt od razu schodzi na dół
      if (this._doRingu && p && p.i === p.trasa.length - 1 && p.etap !== 'obrot' && !super.zajety()) {
        const q = p.trasa[p.i], dx = q.x - stan.x, dy = q.y - stan.y, dz = q.z - stan.z;
        if (dx * dx + dy * dy + dz * dz < PRZELOT.przyRingu ** 2) { this._koniecPodrozy(true); this.warp.slide = false; }
      }
      return o;
    }
    const P = this.przelot, o = this.wyj, r = this.warp.exitRamp;
    this.czas += dt; this._stan = stan;
    if (this.komunikat && this.czas - this.komunikat.t > NAPED.komunikatS) this.komunikat = null;
    if (r) { r.age += dt; if (r.age > r.tHalt + NAPED.rampaPoZatrzymaniu) this.warp.exitRamp = null; }
    if (this._zadanie) { this._zadanie = null; P.przerwany ??= 'przerwane'; }
    this._startPodrozy = false;
    if (nowy && P.jest && P.v < PROWADZENIE.stery) P.oddaj = 'stery ręczne';
    o.stery = null; o.kinematyka = o.duch = true;
    return o;
  }

  migawka() {
    const m = super.migawka(), P = this.przelot;
    if (!P) { if (m.podroz?.ring) m.podroz.ring = null; return m; }
    const h = m.hiper, szybko = P.v > PROWADZENIE.napis;
    m.tryb = szybko ? 'hiper' : 'bojowy'; h.speed = P.v; h.vmax = P.vMaks; h.vcap = P.vMaks;
    m.podroz.etap = P.etap; m.podroz.ring = P.obraz;
    m.duch = true;
    return m;
  }

  /** Koniec prowadzenia: `ok` — okręt stoi u celu. */
  _koniecPrzelotu(ok, powod = '') {
    const P = this.przelot, s = this._stan, p = this.podroz, D = P.potem;
    this.przelot = null; this.wyj.kinematyka = this.wyj.duch = false;
    if (ok && D) { this.licz.podroze++; this._skokiem(s, P.c, D); return; }
    if (p) p.dystans += P.plan?.dlugosc ?? 0;
    super._koniecPodrozy(ok, powod);
  }
}

const _m = {}, KLAWISZE = Object.freeze(['naprzod', 'wstecz', 'lewo', 'prawo', 'bokL', 'bokP', 'gora', 'dol', 'dziobGora', 'dziobDol', 'beczkaL', 'beczkaP']);
function klawisze(w) { let n = 0; if (w) for (let i = 0; i < KLAWISZE.length; i++) if (w[KLAWISZE[i]]) n |= 1 << i; return n; }

function nowyPrzelot(c, cel, potem) {
  return { c, cel3: cel, potem, plan: null, t: 0, tempo: 1, vTempo: 0, v: 0, vMaks: 0, jest: false, przerwany: null, oddaj: null, etap: ETAPY.wznosi,
    // obrót względem kierunku lotu po ringu, pochylenie, przechył
    psi: 0, vpsi: 0, kat: 0, vkat: 0, fi: 0, vfi: 0, m: { p: [0, 0, 0], v: [0, 0, 0] }, bylo: null,
    // dla kamery strony: 1 — okręt jest nad ringiem i kadr idzie za rufą, `koniec` — ile sekund drogi zostało
    obraz: { postep: 0, zostalo: 0, wylot: false },
    cel: { x: 0, y: 0, z: 0, kurs: 0, kat: 0, przechyl: 0 }, p: [0, 0, 0], q: { x: 0, y: 0, z: 0, w: 1 },
    wyj: { kinematyka: true, duch: true, stery: null, tor: true, lot: true, vx: 0, vy: 0, vz: 0, omega: 0, wx: 0, wy: 0, kat: 0, dysze: { pion: 0, bok: 0, obrot: 0 } } };
}

/** Prowadzenie zaczyna się w prawdziwym miejscu, z prawdziwą prędkością i obrotem okrętu. */
function przejmij(n, P, g) {
  const R = n.ring, r = g.model.ramaM, M = r.R, c = g.d.com, b = g.model.bodies[0], ob = g.d.obrys, m = _m;
  const x = r.o[0] - M[0] * c[0] - M[1] * c[1] - M[2] * c[2], y = r.o[1] - M[3] * c[0] - M[4] * c[1] - M[5] * c[2], z = r.o[2] - M[6] * c[0] - M[7] * c[1] - M[8] * c[2];
  naRing(R, x, y, z, m);
  const k = m.kurs0, ck = Math.cos(k), sk = Math.sin(k), v = b.vel, kurs = Math.atan2(M[3], M[0]);      // oś s = (cos k, sin k), oś b = (−sin k, cos k): kosmos po lewej
  P.psi = zawin(kurs - k); P.kat = Math.asin(granica(M[6], 1)); P.fi = Math.atan2(M[7], M[8]);
  const o = b.angVel, cn = Math.cos(kurs), sn = Math.sin(kurs);
  P.vfi = (o.x * cn + o.y * sn) / Math.max(.2, Math.cos(P.kat)); P.vkat = o.x * sn - o.y * cn; P.vpsi = o.z - P.vfi * Math.sin(P.kat);
  P.plan = planujPrzelot(R, { s: m.s, b: m.b, z, psi: P.psi, vs: v.x * ck + v.y * sk, vb: v.y * ck - v.x * sk, vz: v.z }, P.cel3, Math.max(300, (ob.x1 - ob.x0) / 2 + Math.abs(c[0])));
  // największa prędkość drogi: skala prędkościomierza
  const A = P.plan; P.t = 0; P.vMaks = 700;
  for (let i = 0; i <= 60; i++) { miejsceNaDrodze(A, A.T * i / 60, P.m); const w = P.m.v; P.vMaks = Math.max(P.vMaks, Math.sqrt(w[0] * w[0] + w[1] * w[1] + w[2] * w[2])); }
  P.jest = true;
}

/** Czy tu można się zatrzymać i oddać stery: nad okrętem i pod nim nie ma dachu, w który by wleciał, wracając do płaszczyzny. */
function dobreMiejsce(R, P) {
  const A = P.plan, [s, b, z] = P.m.p;
  if (P.t <= A.tWylot || A.kanalem || A.wDoku) return true;
  return z < 1200 || !(Math.abs(b) < 700 && dachKanalu(R, s, A.pol + 300)) && !(wPrzerwie(R, s) && z < 2500);
}

/**
 * Krok prowadzenia przed lotem gracza (`wpiecie.js`, zamiast wyjścia automatu). Zwraca prowadzenie tego samego kształtu co tor i dok albo null, gdy
 * stery wróciły do gracza.
 */
export function krokPrzelotu(sc, n, dt) {
  const P = n.przelot, g = sc.gracz, b = g.model.bodies[0], T = PROWADZENIE, R = n.ring;
  if (!R || !shipPowerOn(g) || P.jest && przestawiony(P, g)) { n._koniecPrzelotu(false, 'przerwane'); return null; }
  if (!P.jest) {
    przejmij(n, P, g);
    resetLotu(sc.planeta21); wyrownajKadlub(sc.lot); sc.lot.obrotZ = 0; sc.powrotPlaszczyzny = false;
  }
  if (P.oddaj) { n._koniecPrzelotu(false, P.oddaj); return null; }
  const A = P.plan, m = P.m;
  // po przerwaniu zwalnia sam zegar drogi, więc okręt hamuje dokładnie na niej
  if (P.przerwany) {
    const naj = Math.max(T.najkrocej, P.v / T.stop), cel = dobreMiejsce(R, P) ? 0 : Math.min(1, 1800 / Math.max(1800, P.v / Math.max(.05, P.tempo)));
    dojedz(P, 'tempo', 'vTempo', cel, 1.6 / naj, 5 / naj, dt, .002);
    if (P.tempo < 0) P.tempo = 0;
  }
  const dtau = dt * P.tempo;
  P.t = Math.min(A.T, P.t + dtau);
  miejsceNaDrodze(A, P.t, m);
  const s = m.p[0], bok = m.p[1], z = m.p[2], vs = m.v[0], vb = m.v[1], vz = m.v[2], vPoz = Math.sqrt(vs * vs + vb * vb), v = Math.sqrt(vPoz * vPoz + vz * vz) * P.tempo, zostalo = A.T - P.t;
  P.v = v;
  // DZIÓB: w wylocie zostaje albo patrzy, dokąd okręt leci, na drodze idzie za prędkością, na końcu ustawia się do celu
  let psi = P.psi, ustaw = false;
  if (P.t >= A.tCel) { psi = A.cel.psi; ustaw = true; }
  else if (P.t < A.tWylot) { if (A.wylot > 3500 && vPoz > 200) { const w = Math.atan2(vb, vs); if (A.wylot > 9500 || Math.abs(zawin(w - P.psi)) < 1.75) psi = w; } }
  else { const naKurs = A.kier > 0 ? 0 : Math.PI, w = gladko((vPoz - 350) / 900); psi = w > 0 ? naKurs + zawin(Math.atan2(vb, vs) - naKurs) * w : naKurs; }
  if (P.przerwany && P.tempo < .5) psi = P.psi;
  const blad = P.psi + zawin(psi - P.psi);
  dojedz(P, 'psi', 'vpsi', blad, PRZELOT.obrot * DEG, PRZELOT.aObrot * DEG, dt, 1e-5);
  const wPoziomie = P.przerwany || zostalo < 3.4 || P.t < A.tWylot, wznosi = Math.atan2(vz, Math.max(1, vPoz)), katCel = wPoziomie ? 0 : granica(wznosi, T.kat * DEG) * gladko((v - 250) / 1300);
  dojedz(P, 'kat', 'vkat', katCel, T.vKat * DEG, T.aKat * DEG, dt, 1e-5);
  dojedz(P, 'fi', 'vfi', ustaw && zostalo < 2.5 || P.przerwany ? 0 : granica(-P.vpsi * T.przechylZa, T.przechyl * DEG), T.vPrzechyl * DEG, T.aPrzechyl * DEG, dt, 1e-5);

  const c = zRingu(R, s, bok, z, P.cel);
  c.kurs += P.psi; c.kat = P.kat; c.przechyl = P.fi;
  P.etap = P.przerwany ? ETAPY.staje : A.kanalem || A.wDoku ? ETAPY.kanalem : P.t < A.tWylot ? ETAPY.wylot : z > .82 * A.H ? ETAPY.nad : P.t < .5 * A.T ? ETAPY.wznosi : ETAPY.schodzi;
  P.obraz.postep = P.t / A.T; P.obraz.zostalo = zostalo; P.obraz.wylot = P.t < A.tWylot || A.kanalem || A.wDoku;
  dysze(P, vs * P.tempo, vb * P.tempo, vz * P.tempo, dt);

  const prosto = Math.abs(zawin(P.psi - A.cel.psi)) < .004 && Math.abs(P.kat) + Math.abs(P.fi) < .004;
  if (P.t >= A.T && prosto || P.przerwany && P.tempo < .001 && Math.abs(P.kat) + Math.abs(P.fi) < .02) {
    if (P.czeka) { sc.lot.vz = 0; n._koniecPrzelotu(P.t >= A.T, P.przerwany ?? ''); return n.przelot ? P.wyj : null; }
    P.czeka = true;      // jeszcze jeden krok: ciało staje dokładnie w miejscu, z zerową prędkością
  }
  prowadz(sc, P, dt);
  P.wyj.lot = true;
  return P.wyj;
}

/** Dysze manewrowe w obrazie: udziały −1…1 z przyspieszeń prowadzenia, w osiach kadłuba. */
function dysze(P, vs, vb, vz, dt) {
  const d = P.wyj.dysze, q = P.bylo;
  if (!q) { P.bylo = [vs, vb, vz, P.vpsi]; return; }
  const as = (vs - q[0]) / dt, ab = (vb - q[1]) / dt, bok = ab * Math.cos(P.psi) - as * Math.sin(P.psi);
  d.pion = granica((vz - q[2]) / dt / 300, 1); d.bok = granica(bok / 300, 1); d.obrot = granica((P.vpsi - q[3]) / dt / (PRZELOT.aObrot * DEG), 1);
  q[0] = vs; q[1] = vb; q[2] = vz; q[3] = P.vpsi;
}
