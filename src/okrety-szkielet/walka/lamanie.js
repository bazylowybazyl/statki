// ŁAMANIE OKRĘTÓW BRONIĄ (użytkownik 2026-12-27: „w starej grze 2D miałem bardzo dobry feel łamania statków w pół”; superlaser
// przez środek ma rozciąć okręt, salwa ciężkich dział rozwalić). Moduł czysty: bez three i DOM. Wariant sceny
// `ScenaSzkieletu.lamanie`: 'jak2d' (gra, przełącznik F2) | 'dawne' (domyślnie w Node: testy, dema).
//
// KRATER: ciężki pocisk robi dziurę na miarę rany. W stożku od punktu trafienia giną WSZYSTKIE belki i odlatują wszystkie
// płyty, jak `killRadius` starej gry (Yamato 72 j. przy 850 obrażeniach — w starej grze 60, tu kadłub ma grubość — szyna 27 j. przy 500). Bez tego pocisk
// przegryzał belki po kolei i stawał na pierwszej głównej. Lekka broń i rakiety działają po dawnemu.
// PRZEKRÓJ: kadłub 3D ma kilka pokładów, więc po kraterach zostaje parę belek po drugiej burcie i trzyma całość. Wzdłuż osi okrętu
// liczymy nośność żywych belek w kolejnych przekrojach; ten, który stracił ponad połowę, pęka do końca.
// ROZJAZD: część, która odpadła po broni, dostaje pęd i obrót (kadłub przeciwny pęd). Bez tego połówki stały w miejscu i cięcia nie było
// widać. Wrak złamany bronią dryfuje bez wygaszania ruchu (`Przekroje.polamany`).
// ŚMIERĆ: okręt zniszczony w walce łamie się w najsłabszych miejscach, a reaktor przecięty już po śmierci i tak wybucha.
// DZIURA: płyta na brzegu krateru zostaje z wyciętym kawałkiem (`plyty/dziury.js`), odlatują tylko te całe w środku.
import { POZA_FLOAT } from '../plyty/plyty.js';
import { PRZYCZYNA } from '../plyty/mocowania.js';
import { DziuryPlyt } from '../plyty/dziury.js';
import { rozwin } from '../plyty/luk.js';
import { hpBelki } from '../plyty/bronBelki.js';
import { odcinekOdcinek } from '../wnetrznosci/wnetrznosci.js';
import { RODZAJ } from './bronie.js';

export const LAMANIE = Object.freeze({
  /** Najmniejsze obrażenia pocisku z kraterem i najkrótsze przeładowanie (seria drobnych pocisków nie kopie kraterów). */
  obrazenia: 150, przeladowanie: 1,
  /** Kategoria → [promień j., obrażenia wzorcowe, głębokość w promieniach (karta z `structuralPenetration` podaje własną)]. */
  krater: Object.freeze({ plasma: Object.freeze([72, 850, 2]), rail: Object.freeze([27, 500, 7]), armata: Object.freeze([25, 150, 2]) }),
  /** Impuls ciągłej wiązki (Orbis): promień przy 2310 obrażeniach całej serii, głębokość — ten udział głębokości z karty. */
  wiazka: Object.freeze([20, 2310, 0.25]),
  /** Dno stożka: udział promienia wejścia. */
  dno: 0.5,
  /** Kratery liczone w jednym kroku całej sceny; reszta salwy czeka w kolejce (64 trafienia naraz to ~20 ms). */
  naKrok: 5, kolejka: 256,
  /** Nadgryziona płyta: tyle wytrzymałości najwyżej jej zostaje (dok ją naprawia, pasek kadłuba liczy). */
  hpNadgryzionej: 0.45,
  /** Płyty płycej niż ten udział promienia tnie jedna kula, żeby brzeg dziury nie skakał na szwach. */
  powierzchnia: 0.7,
  /** Odlot płyt z krateru [j./s]: najmniej, rozrzut. */
  odlot: Object.freeze([50, 110]),
  /** Przekroje co [j.], próg nośności, przy którym przekrój pęka; twarde okręty (twardość ≥ 2) wytrzymują więcej. */
  przekroj: 20, prog: 0.5, progTwardych: 0.4,
  /** Najmniejszy udział węzłów okrętu po każdej stronie pęknięcia i odstęp pęknięć w przekrojach. */
  czesc: 0.06, odstepPekniec: 3,
  /** Rozjazd części [j./s] i obrót [rad/s] dla okrętu długości `dlugosc` j.; większy odjeżdża szybciej, a obraca się wolniej. */
  rozjazd: 60, obrot: Object.freeze([0.16, 0.32]), dlugosc: 624, skalaMaks: 2.5,
  /** Śmierć: pierwsze pęknięcie po [s], następne co [s]; ile pęknięć — jedno na tyle długości okrętu [j.], najwyżej 3. */
  smierc: Object.freeze([0.35, 0.8]), naPekniecie: 1200
});

const _pamiec = new Map();
/** Krater broni [promień, głębokość] albo null. Twardość okrętu zmniejsza go osobno (`Lamanie.trafienie`). */
export function kraterBroni(B) {
  if (!B || !B.id) return null;
  let k = _pamiec.get(B.id);
  if (k !== undefined) return k;
  k = null;
  const T = LAMANIE, w = T.krater[B.kategoria];
  if (B.rodzaj === RODZAJ.WIAZKA && B.salwa > 1 && B.glebokoscPrzebicia > 0) {
    k = [T.wiazka[0] * Math.sqrt(B.obrazenia * B.salwa / T.wiazka[1]), B.glebokoscPrzebicia * T.wiazka[2]];
  } else if (w && B.rodzaj === RODZAJ.POCISK && !B.pd && B.obrazenia >= T.obrazenia && B.przeladowanie > T.przeladowanie) {
    const r = w[0] * Math.sqrt(B.obrazenia / w[1]);
    k = [r, B.glebokoscPrzebicia || r * w[2]];
  }
  _pamiec.set(B.id, k);
  return k;
}

const D = new Float64Array(2), WPIS = 8, _s = new Float64Array(3), _u = new Float64Array(3);
/** Rekord nowej dziury w migawce: okręt, płyta, numer kuli, środek w P0 (3), promień. */
export const ZD_DZIURY = 7;

/** Nośność przekrojów okrętu: S0 — cały kadłub, S — żywe belki ciała głównego, nW — węzły ciała głównego przed przekrojem. */
class Przekroje {
  constructor(ok) {
    const sz = ok.sz, P0 = ok.model.P0, ob = ok.d.obrys, n = Math.max(4, Math.min(400, Math.floor((ob.x1 - ob.x0) / LAMANIE.przekroj)));
    this.x0 = ob.x0; this.dx = (ob.x1 - ob.x0) / n; this.n = n;
    this.S0 = new Float64Array(n + 1); this.S = new Float64Array(n + 1); this.nW = new Int32Array(n + 1); this.pekl = new Uint8Array(n + 1);
    this.hp = new Float32Array(sz.a.length); this.od = new Int16Array(sz.a.length); this.do = new Int16Array(sz.a.length); this.wezel = new Int16Array(sz.n);
    for (let k = 0; k < sz.n; k++) this.wezel[k] = Math.max(0, Math.min(n, Math.ceil((P0[k * 3] - this.x0) / this.dx)));
    for (let e = 0; e < sz.a.length; e++) {
      const a = this.wezel[sz.a[e]], b = this.wezel[sz.b[e]];
      this.od[e] = Math.min(a, b); this.do[e] = Math.max(a, b);              // przecina przekroje od … do − 1
      if (sz.niewid && sz.niewid[e]) continue;
      this.hp[e] = hpBelki(sz, e, ok.d.twardosc || 1);
      for (let k = this.od[e]; k < this.do[e]; k++) this.S0[k] += this.hp[e];
    }
    this.brudne = false; this.najslabszy = 1;
    this.ciala = ok.model.bodies.length; this.polamany = false; this.pekniec = 0; this.nastepne = 0;
    this.skala = Math.max(1, Math.min(LAMANIE.skalaMaks, Math.sqrt((ob.x1 - ob.x0) / LAMANIE.dlugosc)));
  }

  /** Najsłabszy przekrój ciała głównego, który dzieli je na dwie znaczące części, albo −1; jego nośność w `najslabszy`. */
  znajdz(ok) {
    const { S, S0, nW, hp, n } = this, sz = ok.sz, m = ok.model, hpTab = ok.hpBelek;
    S.fill(0); nW.fill(0);
    for (let e = 0; e < hp.length; e++) {
      if (!hp[e] || ok.zerw[e] || m.indeksCiala(sz.a[e]) !== 0) continue;
      const h = hpTab && hpTab[e] === hpTab[e] ? hpTab[e] : hp[e];
      for (let k = this.od[e]; k < this.do[e]; k++) S[k] += h;
    }
    let wsz = 0;
    for (let k = 0; k < sz.n; k++) if (m.indeksCiala(k) === 0) { nW[this.wezel[k]]++; wsz++; }
    const min = Math.max(4, LAMANIE.czesc * sz.n);
    let naj = -1, q = 2;
    for (let k = 0, przed = 0; k < n; k++) {
      przed += nW[k];                                                         // węzły z tej strony przekroju k
      if (this.pekl[k] || !(S0[k] > 0) || przed < min || wsz - przed < min) continue;
      const w = S[k] / S0[k];
      if (w < q) { q = w; naj = k; }
    }
    this.najslabszy = naj < 0 ? 1 : q;
    return naj;
  }
}

export class Lamanie {
  constructor(sc) {
    this.sc = sc;
    this.q = new Float64Array(LAMANIE.kolejka * WPIS); this.qOk = new Array(LAMANIE.kolejka).fill(null);
    this.od = 0; this.n = 0;
    this.dziury = [];
    this.licz = { dziury: 0, kratery: 0, belki: 0, plyty: 0, pekniecia: 0 };
  }

  reset() { this.qOk.fill(null); this.od = this.n = 0; }

  migawka() {
    if (!this.dziury.length) return null;
    const d = Float64Array.from(this.dziury);
    this.dziury.length = 0;
    return d;
  }

  /** Kula (x, y, z), r w ramie M wobec płyty o: 0 — nie sięga, 1 — wycięty kawałek, 2 — cała w środku albo bez miejsca na kolejną dziurę. */
  _wytnij(ok, o, x, y, z, r) {
    const st = ok.stan, P = st.poza, b = o * POZA_FLOAT, A = ok.d.glb.trafienia.aabb, i = o * 6;
    const dx = x - P[b + 3], dy = y - P[b + 7], dz = z - P[b + 11];
    _s[0] = P[b] * dx + P[b + 4] * dy + P[b + 8] * dz; _s[1] = P[b + 1] * dx + P[b + 5] * dy + P[b + 9] * dz; _s[2] = P[b + 2] * dx + P[b + 6] * dy + P[b + 10] * dz;
    let blisko = 0, daleko = 0;
    for (let q = 0; q < 3; q++) {
      const v = _s[q], a = A[i + q] - v, c = v - A[i + 3 + q], n = Math.max(0, a, c), f = Math.max(-a, -c, Math.abs(a), Math.abs(c));
      blisko += n * n; daleko += f * f;
    }
    if (blisko >= r * r) return 0;
    if (st.M.typ[o] !== 0) return -1;                       // osprzęt odpada w całości, gdy ma środek w kraterze
    if (daleko <= r * r) return 2;
    rozwin(P, b, _s[0], _s[1], _s[2], _u);
    const k = (st.dziury || (st.dziury = new DziuryPlyt(st.n))).dodaj(o, _u[0], _u[1], _u[2], r);
    if (k === -2) return st.M.rozmiar[o] < 3 * r ? 2 : 1;      // duża płyta z kompletem dziur zostaje, mała już się nie trzyma
    if (k >= 0) {
      st.hp[o] = Math.min(st.hp[o], LAMANIE.hpNadgryzionej * st.hpMax[o]);
      this.dziury.push(ok.id, o, k, _u[0], _u[1], _u[2], r); this.licz.dziury++;
    }
    return 1;
  }

  /** Płyty w wiązce superbroni (odcinek → B, promień r w ramie M): całe w środku wyparowują, brzegowe dostają dziurę. → ile zniknęło */
  wiazka(ok, x, y, z, B, r) {
    const st = ok.stan, C = st.M.srodek, P = st.poza, dx = B[0] - x, dy = B[1] - y, dz = B[2] - z, l2 = dx * dx + dy * dy + dz * dz || 1;
    let np = 0;
    for (let o = 0; o < st.n; o++) {
      if (st.stan[o] !== 0) continue;
      const b = o * POZA_FLOAT, u = C[o * 3], v = C[o * 3 + 1], w = C[o * 3 + 2];
      const px = P[b] * u + P[b + 1] * v + P[b + 2] * w + P[b + 3] - x, py = P[b + 4] * u + P[b + 5] * v + P[b + 6] * w + P[b + 7] - y, pz = P[b + 8] * u + P[b + 9] * v + P[b + 10] * w + P[b + 11] - z;
      const t = Math.max(0, Math.min(1, (px * dx + py * dy + pz * dz) / l2)), ex = px - dx * t, ey = py - dy * t, ez = pz - dz * t;
      let jak = this._wytnij(ok, o, x + dx * t, y + dy * t, z + dz * t, r);
      // płyta dłuższa od wiązki: rozcięcie z kilku kul wzdłuż osi, nie jedna dziura pośrodku
      const m = jak === 1 ? Math.min(2, Math.floor(0.5 * st.M.rozmiar[o] / r)) : 0;
      for (let k = -m; k <= m && jak === 1; k++) {
        const q = t + k * r / Math.sqrt(l2);
        if (k && q > 0 && q < 1 && this._wytnij(ok, o, x + dx * q, y + dy * q, z + dz * q, r) === 2) jak = 2;
      }
      if (jak === 2 || (jak === -1 && ex * ex + ey * ey + ez * ez <= r * r)) { st.hp[o] = 0; st.ukryj(o); np++; }
    }
    if (np) { ok.wymusBelki = ok.liniaBrudna = ok.brylyBrudne = true; if (ok.wn) ok.wn.kadlubBrudny = true; }
    return np;
  }

  /** Trafienie w kadłub (rama M okrętu): krater do kolejki. */
  trafienie(ok, traf, bron, d) {
    const k = kraterBroni(bron);
    if (!k || this.n === LAMANIE.kolejka) return;
    const i = (this.od + this.n++) % LAMANIE.kolejka, j = i * WPIS, q = this.q, tw = Math.cbrt(Math.max(1, ok.d.twardosc || 1));
    this.qOk[i] = ok;
    q[j] = traf.x; q[j + 1] = traf.y; q[j + 2] = traf.z; q[j + 3] = d[0]; q[j + 4] = d[1]; q[j + 5] = d[2];
    q[j + 6] = k[0] / tw; q[j + 7] = k[1] / tw;
  }

  krok() {
    for (let k = 0; k < LAMANIE.naKrok && this.n; k++) {
      const i = this.od, ok = this.qOk[i];
      this.qOk[i] = null; this.od = (i + 1) % LAMANIE.kolejka; this.n--;
      if (this.sc.okrety.includes(ok)) this._krater(ok, i * WPIS);
    }
    for (const ok of this.sc.okrety) {
      const p = ok.przekroje;
      if (p === null) continue;
      if (ok.model.bodies.length !== p.ciala) this._rozsun(ok, p);
      if (p.pekniec > 0 && this.sc.czas >= p.nastepne) {
        const k = p.znajdz(ok);
        p.pekniec--; p.nastepne = this.sc.czas + LAMANIE.smierc[1];
        if (k >= 0) this._peknij(ok, k);
      } else if (p.brudne) this._sprawdz(ok);
    }
  }

  /** Okręt zginął w walce: łamie się w najsłabszych miejscach. Już przełamany ma o jedno pęknięcie mniej. */
  smierc(ok) {
    this.oslabiony(ok);
    const p = ok.przekroje, L = p.n * p.dx;
    p.pekniec = Math.max(1, Math.min(3, Math.round(L / LAMANIE.naPekniecie))) - (p.polamany ? 1 : 0);
    p.nastepne = this.sc.czas + LAMANIE.smierc[0];
  }

  /** Nowe części: przeciwne impulsy w środkach masy do prędkości rozjazdu i obrót w losowej osi w poprzek (pęd całości bez zmian). */
  _rozsun(ok, p) {
    const m = ok.model, B = m.bodies, a = B[0], od = p.ciala, los = ok.stan;
    p.ciala = B.length;
    if (a.dead || !(a.mass > 0)) return;
    for (let i = Math.max(1, od); i < B.length; i++) {
      const b = B[i];
      if (b.dead || !(b.mass > 0) || b.activeNodes < 2) continue;
      const duza = b.activeNodes >= LAMANIE.czesc * m.n;
      p.polamany = p.polamany || duza || ok.zniszczony;
      let x = b.pos.x - a.pos.x, y = b.pos.y - a.pos.y, z = b.pos.z - a.pos.z;
      const l = Math.sqrt(x * x + y * y + z * z) || 1;
      x /= l; y /= l; z /= l;
      const v = (b.vel.x - a.vel.x) * x + (b.vel.y - a.vel.y) * y + (b.vel.z - a.vel.z) * z;
      const cel = LAMANIE.rozjazd * p.skala * (duza ? 1 : 1 + 0.8 * los.los());
      if (v < cel) {
        const j = (cel - v) / (1 / a.mass + 1 / b.mass), ja = j / a.mass, jb = j / b.mass;
        a.vel.x -= x * ja; a.vel.y -= y * ja; a.vel.z -= z * ja;
        b.vel.x += x * jb; b.vel.y += y * jb; b.vel.z += z * jb;
      }
      // oś obrotu w poprzek kierunku rozjazdu
      let u = los.los() - 0.5, w = los.los() - 0.5, q = los.los() - 0.5;
      const s = u * x + w * y + q * z; u -= s * x; w -= s * y; q -= s * z;
      const [o0, o1] = LAMANIE.obrot, k = (o0 + (o1 - o0) * los.los()) * (duza ? 1 : 3) / p.skala / (Math.sqrt(u * u + w * w + q * q) || 1);
      const ka = k * Math.min(1, b.mass / a.mass);
      b.angVel.x += u * k; b.angVel.y += w * k; b.angVel.z += q * k;
      a.angVel.x -= u * ka; a.angVel.y -= w * ka; a.angVel.z -= q * ka;
      m.D.wake(a, m.D.config.wakeHoldFrames); m.D.wake(b, m.D.config.wakeHoldFrames);
    }
  }

  /** Uszkodzenie bronią (krater, wiązka superbroni): przekroje do sprawdzenia w tym kroku. */
  oslabiony(ok) { (ok.przekroje || (ok.przekroje = new Przekroje(ok))).brudne = true; }

  _sprawdz(ok) {
    const p = ok.przekroje, k = p.znajdz(ok);
    p.brudne = false;
    if (k >= 0 && p.najslabszy < ((ok.d.twardosc || 1) >= 2 ? LAMANIE.progTwardych : LAMANIE.prog)) this._peknij(ok, k);
  }

  /** Dorywa wszystkie belki przekroju k, także niewidoczne stężenia płyt. Belki mają różne długości, więc brzeg jest poszarpany. */
  _peknij(ok, k) {
    const p = ok.przekroje, maska = ok.maskaCiecia, m = ok.model, o = LAMANIE.odstepPekniec;
    for (let i = Math.max(0, k - o); i <= Math.min(p.n, k + o); i++) p.pekl[i] = 1;
    let nb = 0;
    for (let e = 0; e < maska.length; e++) if (!ok.zerw[e] && p.od[e] <= k && k < p.do[e] && m.indeksCiala(ok.sz.a[e]) === 0) { maska[e] = 1; nb++; }
    this.licz.pekniecia++;
    this._zerwij(ok, nb);
    ok.wymusBelki = ok.liniaBrudna = ok.brylyBrudne = true;
    if (ok.wn) ok.wn.kadlubBrudny = true;
  }

  /** Zrywa belki z maski okrętu i ją czyści. */
  _zerwij(ok, nb) {
    if (!nb) return;
    const maska = ok.maskaCiecia;
    ok.model.zerwijBelkiMaska(maska);
    for (let e = 0; e < maska.length; e++) if (maska[e]) { maska[e] = 0; ok.zerw[e] = 1; }
  }

  _krater(ok, j) {
    const q = this.q, x = q[j], y = q[j + 1], z = q[j + 2], dx = q[j + 3], dy = q[j + 4], dz = q[j + 5], r = q[j + 6], L = q[j + 7];
    const m = ok.model, X = ok.X, sz = ok.sz, maska = ok.maskaCiecia, st = ok.stan, M = st.M, P = st.poza, C = M.srodek, Rm = m.ramaM.R;
    const bx = x + dx * L, by = y + dy * L, bz = z + dz * L, zw = 1 - LAMANIE.dno;
    let nb = 0, np = 0;
    for (let e = 0; e < sz.a.length; e++) {
      if (ok.zerw[e] || (sz.niewid && sz.niewid[e])) continue;      // stężenia płyt pękają z płytą
      const a = 3 * sz.a[e], b = 3 * sz.b[e];
      odcinekOdcinek(X[a], X[a + 1], X[a + 2], X[b], X[b + 1], X[b + 2], x, y, z, bx, by, bz, D);
      const w = r * (1 - zw * D[1]);
      if (!(D[0] <= w * w)) continue;
      maska[e] = 1; nb++;
    }
    this._zerwij(ok, nb);
    const [v0, dv] = LAMANIE.odlot;
    for (let o = 0; o < st.n; o++) {
      if (st.stan[o] !== 0) continue;
      const b = o * POZA_FLOAT, u = C[o * 3], v = C[o * 3 + 1], w = C[o * 3 + 2];
      const px = P[b] * u + P[b + 1] * v + P[b + 2] * w + P[b + 3] - x;
      const py = P[b + 4] * u + P[b + 5] * v + P[b + 6] * w + P[b + 7] - y;
      const pz = P[b + 8] * u + P[b + 9] * v + P[b + 10] * w + P[b + 11] - z;
      const s = px * dx + py * dy + pz * dz, t = s < LAMANIE.powierzchnia * r ? 0 : s > L ? 1 : s / L, rr = r * (1 - zw * t);
      const ex = px - dx * L * t, ey = py - dy * L * t, ez = pz - dz * L * t, e2 = ex * ex + ey * ey + ez * ez;
      const jak = this._wytnij(ok, o, x + dx * L * t, y + dy * L * t, z + dz * L * t, rr);
      if (jak === 0 || jak === 1 || (jak === -1 && e2 > rr * rr)) continue;
      // płyta leci od osi dziury i z powrotem ku strzelcowi: wzdłuż pocisku wpadałaby w głąb okrętu
      const l = Math.sqrt(e2) || 1, k = v0 + dv * st.los(), kx = (ex / l - 0.7 * dx) * k, ky = (ey / l - 0.7 * dy) * k, kz = (ez / l - 0.7 * dz) * k;
      st.hp[o] = 0;
      if (st.oderwij(m, o, PRZYCZYNA.BRON, Rm[0] * kx + Rm[1] * ky + Rm[2] * kz, Rm[3] * kx + Rm[4] * ky + Rm[5] * kz, Rm[6] * kx + Rm[7] * ky + Rm[8] * kz, this.sc.czas)) np++;
    }
    this.licz.kratery++; this.licz.belki += nb; this.licz.plyty += np;
    if (!nb && !np) return;
    this.oslabiony(ok);
    ok.wymusBelki = ok.liniaBrudna = ok.brylyBrudne = true;
    if (ok.wn) ok.wn.kadlubBrudny = true;
  }
}
