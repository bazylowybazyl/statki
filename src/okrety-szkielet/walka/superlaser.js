// SUPERLASER superkapitału Marsa „Olimp” (użytkownik 2026-12-02: superlasery mają tylko okręty Marsa). Działo jest częścią
// kadłuba, więc celuje się całym okrętem: strzał tylko w wąskim stożku od osi dziobu, jak Deimos (`deimos.js`, wspólny rozkaz
// i stan, `ok.superlaser`).
// WIĄZKA stoi `sustain` s i prowadzi punkt celu, dopóki jest w stożku. Tarcza ją zatrzymuje i traci HP co `impuls` s. Bez tarczy
// wiązka wierci się w okręt: w jej kapsule giną belki i płyty do głębokości, która rośnie o `wiercenie` j./s (w twardym kadłubie
// superkapitału dwa razy wolniej). Przewiercony na wylot okręt przepuszcza ją do następnego. Pełna tarcza superkapitału wytrzymuje
// jeden strzał, a do reaktora na jego osi trzeba dwóch.
import { MASTER_WEAPONS } from '../../data/weapons.js';
import { DT } from '../stale.js';
import { wejscieOdcinka } from '../tarcze/ksztalt.js';
import { KLASA_TARCZY } from '../tarcze/tarcza.js';
import { RODZAJ } from './bronie.js';
import { BateriaDeimosa, osDeimosa } from './deimos.js';
import { plytyWKapsule, tnijKadlub } from './ciecie.js';
import { TYP_RZAZU } from './rzaz.js';

const K = MASTER_WEAPONS.mars_superlaser, L = K.superlaser;
/** Wylot siedzi w pancernej gardzieli: tyle razy mocniejszy od zwykłego stanowiska, więc działo milknie dopiero z rozbitym dziobem. */
const PANCERZ_WYLOTU = 4;
export const SUPERLASER = Object.freeze({ nazwa: 'SUPERLASER', karta: K, zasieg: K.baseRange * 2, kat: 5 * Math.PI / 180, promien: L.promien });

/** Działo na model: część z wylotem, wylot (`os`, jednostki gry, układ modelu), cewki lufy dla obrazu (x pierwszej i ostatniej, ile). */
export const SUPERLASERY = Object.freeze({
  'olimp-mars': Object.freeze({ ...SUPERLASER, cos: Math.cos(SUPERLASER.kat), czesc: 'czesc__bron-marssuperlaser-001',
    os: Object.freeze([2560, 0, 0]), cewki: Object.freeze({ x0: 238, x1: 2210, ile: 18, r: 84 }) })
});

export function superlaserOkretu(ok) {
  const cfg = SUPERLASERY[ok.d.klucz];
  return cfg ? new Superlaser(ok, cfg) : null;
}

const A = new Float64Array(3), B = new Float64Array(3), W = new Float64Array(3), _w = new Float64Array(3);
/** Okręty przecięte wiązką w tym kroku, od najbliższego (`d` — odległość od wylotu). */
const _tor = Array.from({ length: 16 }, () => ({ ok: null, d: 0, pole: false }));
let _n = 0;

export class Superlaser extends BateriaDeimosa {
  constructor(ok, cfg) {
    super(ok, cfg, 'superlaser');
    // pola obrazu jak w superbroniach Atlasa: koniec wiązki, ostatnie trafienie i jego wiek, trafiona tarcza
    Object.assign(this.stan, { bx: 0, by: 0, bz: 0, ix: 0, iy: 0, iz: 0, kontakt: -1, pole: 0, belki: 0, plyty: 0 });
    this.kier = new Float64Array([1, 0, 0]);       // kierunek wiązki w ramie okrętu
    this.d = new Float64Array(3);                  // i w świecie
    this.wypal = new Map();                        // id okrętu → { od, do, czas }: gdzie wiązka weszła, gdzie wyjdzie, jak długo wierci
    this.doImpulsu = 0;
    if (this.o >= 0) { ok.stan.hpMax[this.o] *= PANCERZ_WYLOTU; ok.stan.hp[this.o] *= PANCERZ_WYLOTU; }
  }

  /** Własny ani neutralny okręt nie może stać na drodze do celu. */
  _wolno(sc, ok) {
    const p = this.p, c = this.c, ex = c[0] - p[0], ey = c[1] - p[1], ez = c[2] - p[2], e2 = ex * ex + ey * ey + ez * ez || 1;
    for (const o of sc.okrety) {
      if (o === ok || o === this.cel || (o.strona !== ok.strona && o.strona !== 'neutralny')) continue;
      const q = o.model.bodies[0].pos, u = Math.max(0, Math.min(1, ((q.x - p[0]) * ex + (q.y - p[1]) * ey + (q.z - p[2]) * ez) / e2));
      const r = this.cfg.promien + o.d.promien;
      if ((p[0] + ex * u - q.x) ** 2 + (p[1] + ey * u - q.y) ** 2 + (p[2] + ez * u - q.z) ** 2 < r * r) return false;
    }
    return true;
  }

  /**
   * Wieże biją w punkt nawet półtora kilometra od środka superkapitału, poza stożkiem dziobu. Pilot NPC celuje superlaserem tam, gdzie
   * akurat patrzy dziób: w najbliższe temu miejsce na osi kadłuba celu. Potem `mozg.js` trzyma dziób na tym punkcie do końca strzału.
   */
  _punkt(ok, t) {
    const p = osDeimosa(ok, this.p, this.cfg), R = ok.model.ramaM.R, o = t.d.obrys, m = t.model;
    m.doRamy(p[0], p[1], p[2], A); m.doRamy(p[0] + R[0], p[1] + R[3], p[2] + R[6], B);
    const vx = B[0] - A[0], vy = B[1] - A[1], vz = B[2] - A[2], w = vy * vy + vz * vz;
    const u = w > 1e-6 ? Math.max(0, -(A[1] * vy + A[2] * vz) / w) : 0;
    this.lokalny[0] = Math.max(0.7 * o.x0, Math.min(0.7 * o.x1, A[0] + u * vx)); this.lokalny[1] = this.lokalny[2] = 0;
  }

  krok(sc, ok) {
    const s = this.stan;
    this._stygnie();
    if (!s.faza) { this._npc(sc, ok); return; }
    this.brud = true;
    this.czas += DT;
    if (s.kontakt >= 0) s.kontakt += DT;
    if (s.faza === 'ladowanie') {
      const blad = this._sprawdz(sc, ok);
      if (blad) { this._wynik(blad); return; }
      s.u = Math.min(1, this.czas / K.chargeTime);
      if (this.czas + 1e-8 < K.chargeTime) return;
      s.faza = 'strzal'; s.u = this.czas = 0; s.strzal++; s.superlaser = K.cooldown;
      s.kontakt = -1; s.belki = s.plyty = 0;
      this.oplacone = 0; this.doImpulsu = 0; this.wypal.clear();
    }
    this._kierunek(sc, ok);
    if (s.faza === 'strzal') {
      s.u = Math.min(1, this.czas / L.sustain);
      if (this._zablokowane(sc, ok)) s.u = 1;
      else this._pal(sc, ok);
      if (s.u >= 1) { s.faza = 'zanik'; s.u = this.czas = 0; this.cel = null; }
      return;
    }
    s.u = Math.min(1, this.czas / L.fade);
    if (s.u >= 1) { s.faza = ''; s.u = 0; }
  }

  /** Kierunek ku punktowi celu, nie dalej od osi niż stożek. Bez celu wiązka zostaje tam, gdzie była względem okrętu. */
  _kierunek(sc, ok) {
    const s = this.stan, R = ok.model.ramaM.R, p = this.p, c = this.c, k = this.kier, d = this.d;
    osDeimosa(ok, p, this.cfg);
    if (this.cel && sc.walka.okretId(s.celId) !== this.cel) this.cel = null;
    if (this.cel) this.cel.model.zRamyT(this.lokalny, 0, c);
    if (this.cel || s.celId < 0) {
      const x = c[0] - p[0], y = c[1] - p[1], z = c[2] - p[2];
      let a = R[0] * x + R[3] * y + R[6] * z, b = R[1] * x + R[4] * y + R[7] * z, e = R[2] * x + R[5] * y + R[8] * z;
      const l = Math.sqrt(a * a + b * b + e * e) || 1; a /= l; b /= l; e /= l;
      if (a < this.cfg.cos) { const q = Math.sin(this.cfg.kat) / (Math.sqrt(b * b + e * e) || 1); a = this.cfg.cos; b *= q; e *= q; }
      k[0] = a; k[1] = b; k[2] = e;
    }
    for (let i = 0; i < 3; i++) d[i] = R[3 * i] * k[0] + R[3 * i + 1] * k[1] + R[3 * i + 2] * k[2];
    s.ax = p[0]; s.ay = p[1]; s.az = p[2];
    s.cx = c[0]; s.cy = c[1]; s.cz = c[2];
    if (s.faza !== 'strzal') this._koniec(Math.sqrt((s.bx - p[0]) ** 2 + (s.by - p[1]) ** 2 + (s.bz - p[2]) ** 2));
  }

  _koniec(l) {
    const s = this.stan, p = this.p, d = this.d;
    s.bx = p[0] + d[0] * l; s.by = p[1] + d[1] * l; s.bz = p[2] + d[2] * l;
  }

  /** Okręty na drodze wiązki → `_tor`. */
  _namierz(sc, ok) {
    const p = this.p, d = this.d, zas = this.cfg.zasieg, r = this.cfg.promien;
    _n = 0;
    W[0] = p[0] + d[0] * zas; W[1] = p[1] + d[1] * zas; W[2] = p[2] + d[2] * zas;
    for (const o of sc.okrety) {
      if (o === ok || o.model.bodies[0].dead || _n === _tor.length) continue;
      const q = o.model.bodies[0].pos, x = q.x - p[0], y = q.y - p[1], z = q.z - p[2];
      const u = Math.max(0, Math.min(zas, x * d[0] + y * d[1] + z * d[2])), R = o.d.promien + r + 60;
      if ((x - d[0] * u) ** 2 + (y - d[1] * u) ** 2 + (z - d[2] * u) ** 2 > R * R) continue;
      const m = o.model, T = o.tarcza, pole = !!T && T.blokuje();
      m.doRamy(p[0], p[1], p[2], A); m.doRamy(W[0], W[1], W[2], B);
      let t = pole ? wejscieOdcinka(T.K, A[0], A[1], A[2], B[0], B[1], B[2]) : -1;
      if (t < 0) { plytyWKapsule(o, A[0], A[1], A[2], B, r, _w); t = _w[0]; if (t > 1) { if (!this.wypal.has(o.id)) continue; t = u / zas; } }
      const w = _tor[_n++]; w.ok = o; w.d = t * zas; w.pole = pole && t >= 0 && wejscieOdcinka(T.K, A[0], A[1], A[2], B[0], B[1], B[2]) >= 0;
    }
    // kilka wpisów: wstawianie wystarcza
    for (let i = 1; i < _n; i++) for (let j = i; j > 0 && _tor[j].d < _tor[j - 1].d; j--) { const q = _tor[j]; _tor[j] = _tor[j - 1]; _tor[j - 1] = q; }
  }

  _pal(sc, ok) {
    const s = this.stan, p = this.p, d = this.d, zas = this.cfg.zasieg, r = this.cfg.promien;
    this.doImpulsu -= DT;
    const impuls = this.doImpulsu <= 1e-8;
    if (impuls) this.doImpulsu += L.impuls;
    this._namierz(sc, ok);
    let koniec = zas, trafil = null;
    s.pole = 0;
    for (let i = 0; i < _n; i++) {
      const { ok: o, d: gdzie, pole } = _tor[i], m = o.model;
      _tor[i].ok = null;
      if (koniec < zas) continue;
      if (pole) {
        koniec = gdzie; trafil = o; s.pole = 1;
        if (impuls) {
          W[0] = p[0] + d[0] * gdzie; W[1] = p[1] + d[1] * gdzie; W[2] = p[2] + d[2] * gdzie;
          m.doRamy(W[0], W[1], W[2], A);
          sc.walka.trafTarcze(o, A[0], A[1], A[2], K.baseDamage, KLASA_TARCZY.special, RODZAJ.WIAZKA, -1, W[0], W[1], W[2], ok.id);
        }
        continue;
      }
      let w = this.wypal.get(o.id);
      if (!w) {
        // wyjście z drugiej strony: ostatnia płyta w kapsule w chwili wejścia
        m.doRamy(p[0], p[1], p[2], A); m.doRamy(p[0] + d[0] * zas, p[1] + d[1] * zas, p[2] + d[2] * zas, B);
        plytyWKapsule(o, A[0], A[1], A[2], B, r, _w);
        this.wypal.set(o.id, w = { od: gdzie, do: Math.max(gdzie, _w[1] * zas) + r, czas: 0, v: L.wiercenie / Math.sqrt(Math.max(1, o.d.twardosc || 1)) });
      }
      w.czas += DT;
      const glebiej = w.od + w.v * w.czas;
      if (impuls) {
        m.doRamy(p[0], p[1], p[2], A); m.doRamy(p[0] + d[0] * glebiej, p[1] + d[1] * glebiej, p[2] + d[2] * glebiej, B);
        if (sc.lamanie === 'jak2d' && !w.rzaz) {
          // tunel: wiązka wchodzi `w.od` od wylotu i wierci `w.v` j./s
          const x = B[0] - A[0], y = B[1] - A[1], z = B[2] - A[2], l = Math.sqrt(x * x + y * y + z * z) || 1, N = [x / l, y / l, z / l], S = [N[0] / w.v, N[1] / w.v, N[2] / w.v], h = Math.sqrt(N[0] * N[0] + N[1] * N[1]);
          w.rzaz = true;
          sc.lam.rzaz(o, 1e6 * (ok.id + 1) + s.strzal, { typ: TYP_RZAZU.TUNEL, N, P: h > 1e-3 ? [N[1] / h, -N[0] / h, 0] : [1, 0, 0], C: Array.from(A), S,
            s0: sc.czas - w.od / w.v - S[0] * A[0] - S[1] * A[1] - S[2] * A[2], r });
        }
        tnijKadlub(o, A[0], A[1], A[2], B, r, sc.czas, _w, sc.lamanie === 'jak2d' ? sc.lam : null);
        s.belki += _w[0]; s.plyty += _w[1];
        if (_w[0] && sc.lamanie === 'jak2d') sc.lam.nacietyWiazka(o, A[0], A[1], A[2], B);
      }
      if (!trafil) { trafil = o; s.ix = p[0] + d[0] * w.od; s.iy = p[1] + d[1] * w.od; s.iz = p[2] + d[2] * w.od; }
      if (glebiej < w.do) koniec = Math.min(zas, glebiej);
    }
    this._koniec(koniec);
    if (s.pole) { s.ix = s.bx; s.iy = s.by; s.iz = s.bz; }
    s.kontakt = trafil ? 0 : s.kontakt;
  }
}
