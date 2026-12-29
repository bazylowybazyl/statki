// CO SŁYCHAĆ Z BLACHY I SZKŁA (czyste: bez three, DOM i dźwięku). Czyta lustro kroku: oderwane płyty (`stan.zdarzenia`), stłuczone szyby
// (`stan.rozbicia`), wyrwy i otwory (`wnetrznosci.zdKroku`), ślizg po gruncie. Zderzenia dostaje z `kolizje/modul.js` po odczuciach, te same co dotąd.
// Do odbiorcy idą punkty układu fizyki:   zagraj(brzmienie, x, y, z, ton, siła)   trwa(pętla, x, y, z, moc, tempo)
// Dźwięki, które przychodzą później (szkło się sypie, metal osiada, płyta obija się o kadłub), czekają na czas gry, więc pauza je zatrzymuje.
import { TYP_WN, ZD_WN } from '../../okrety-szkielet/wnetrznosci/wnetrznosci.js';
import { BLACHA, OBIJA, ODERWANA, OSIADA, POKLAD, SZKLO_SYPIE, SZYBA, SZYBY } from '../../audio/blachy3d.js';
import { TARAN, UDERZENIE, ZGNIOT } from '../../audio/kolizje3d.js';

export const BLACHY = Object.freeze({
  /** siła uderzenia (z odczuć, 0…1), od której blacha gra średnio i mocno */
  srednio: .5, mocno: .78,
  /** [j.] rozmiar oderwanej płyty: od tylu średnia, od tylu duża */
  srednia: 26, duza: 60,
  /** tyle płyt i szyb z jednego okrętu w jednym kroku ma własny dźwięk; reszta wzmacnia (mikser i tak łączy najbliższe) */
  naKrok: 5,
  /** od tylu szyb naraz pęka cały rząd */
  rzad: 6,
  /** [s] ile syczy wyrwa i jak szybko cichnie */
  syk: 7, zanik: 2.6,
  /** [m/s] ślizg po gruncie: od tylu słychać i przy tylu najgłośniej */
  grunt: 3, gruntMaks: 90
});
const POZNIEJ = 24, SYKI = 12;

export class SluchBlach {
  constructor(odbiorca, los = Math.random) {
    this.odb = odbiorca; this.los = los; this.czas = 0;
    this.pozniej = Array.from({ length: POZNIEJ }, () => ({ t: -1, b: null, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, od: 0, ton: 1, sila: 0 }));
    this.syki = Array.from({ length: SYKI }, () => ({ ok: null, x: 0, y: 0, z: 0, t0: 0, r: 0, i: -1, p: 0 })); this._w = [0, 0, 0]; this.stat = { plyty: 0, szyby: 0, wyrwy: 0, uderzenia: 0 };
  }
  reset() { for (const q of this.pozniej) q.t = -1; for (const s of this.syki) s.ok = null; }

  _potem(b, za, x, y, z, vx, vy, vz, ton, sila) {
    let q = null; for (const p of this.pozniej) { if (p.t < 0) { q = p; break; } if (!q || p.sila < q.sila) q = p; }
    if (q.t >= 0 && q.sila >= sila) return;
    q.b = b; q.od = this.czas; q.t = this.czas + za; q.x = x; q.y = y; q.z = z; q.vx = vx; q.vy = vy; q.vz = vz; q.ton = ton; q.sila = sila;
  }

  /** To samo zdarzenie, które gra dotychczasowe uderzenie: blacha dokłada się pod nie. `v` — prędkość okrętu, żeby późniejszy dźwięk nie został w tyle. */
  zderzenie(b, x, y, z, ton, sila, vx = 0, vy = 0, vz = 0) {
    // nagrania słabe i średnie są już cichsze od mocnych, więc siła dokłada tylko resztę w obrębie stopnia
    const Q = BLACHY, k = sila >= Q.mocno ? 2 : sila >= Q.srednio ? 1 : 0, s = k === 2 ? .8 + .2 * (sila - Q.mocno) / (1 - Q.mocno) : k === 1 ? .8 + .2 * (sila - Q.srednio) / (Q.mocno - Q.srednio) : .55 + .45 * sila / Q.srednio;
    if (b === ZGNIOT) { this.odb.zagraj(POKLAD[k], x, y, z, ton, s); return; }
    if (b !== UDERZENIE && b !== TARAN) return;
    this.stat.uderzenia++; this.odb.zagraj(BLACHA[b === TARAN ? 2 : k], x, y, z, ton, b === TARAN ? Math.max(.8, sila) : s);
    if (b === TARAN) this._potem(POKLAD[2], .09 + .06 * this.los(), x, y, z, vx, vy, vz, ton * .9, .8 * sila);
    if (sila > .45) this._potem(OSIADA, .8 + .5 * this.los(), x, y, z, vx, vy, vz, ton, .8 * sila);
  }

  krok(fiz) {
    const t = this.czas = fiz.czas, L = fiz.okrety, Q = BLACHY; if (L) for (let i = 0; i < L.length; i++) this._okret(L[i]);
    const Z = fiz.wnetrznosci?.zdKroku; if (Z) for (let o = 0; o + ZD_WN <= Z.length; o += ZD_WN) if (Z[o] === TYP_WN.WYRWA || Z[o] === TYP_WN.OTWOR) this._syk(L, Z, o);
    for (const q of this.pozniej) if (q.t >= 0 && t >= q.t) { const d = t - q.od; q.t = -1; this.odb.zagraj(q.b, q.x + q.vx * d, q.y + q.vy * d, q.z + q.vz * d, q.ton, q.sila); }
    const a = fiz.atmosfera, g = fiz.gracz; if (a?.naGruncie && g && a.v > Q.grunt) { const p = g.model.bodies[0].pos; this.odb.trwa('grunt', p.x, p.y, p.z, .35 + .65 * Math.min(1, a.v / Q.gruntMaks), .8 + .4 * Math.min(1, a.v / Q.gruntMaks)); }
  }

  /** Oderwane płyty i stłuczone szyby jednego okrętu w tym kroku. */
  _okret(ok) {
    const S = ok.stan, Q = BLACHY, Z = S?.zdarzenia, R = S?.rozbicia, rozm = ok.d?.M?.rozmiar;
    if (Z?.length) {
      this.stat.plyty += Z.length; const co = Math.max(1, Math.ceil(Z.length / Q.naKrok));
      for (let i = 0; i < Z.length; i += co) {
        const z = Z[i], r = rozm?.[z.o] ?? Q.srednia, k = r >= Q.duza ? 2 : r >= Q.srednia ? 1 : 0, sila = Math.min(1, (.45 + .2 * k) * (1 + .12 * (co - 1)));
        this.odb.zagraj(ODERWANA[k], z.x, z.y, z.z, .94 + .12 * this.los(), sila);
        if (i === 0) this._potem(OBIJA[k], .35 + .5 * this.los(), z.x, z.y, z.z, z.vx || 0, z.vy || 0, z.vz || 0, .94 + .12 * this.los(), .8 * sila);
      }
    }
    if (!R?.length) return;
    let n = 0; for (let i = 0; i < R.length; i++) if (R[i].szklo) n++;
    if (!n) return;
    this.stat.szyby += n; const co = Math.max(1, Math.ceil(n / Q.naKrok)), v = ok.model?.bodies?.[0]?.vel; let k = 0;
    for (let i = 0; i < R.length; i++) {
      const z = R[i]; if (!z.szklo) continue; const nr = k++; if (nr % co) continue;
      this.odb.zagraj(SZYBA, z.x, z.y, z.z, .92 + .16 * this.los(), Math.min(1, .6 + .06 * n));
      if (nr === 0) { if (n >= Q.rzad) this.odb.zagraj(SZYBY, z.x, z.y, z.z, 1, Math.min(1, .5 + .02 * n)); for (const b of SZKLO_SYPIE) this._potem(b, .18 + .3 * this.los(), z.x, z.y, z.z, v?.x || 0, v?.y || 0, v?.z || 0, 1, Math.min(1, .5 + .05 * n)); }
    }
  }

  /** Wyrwa albo otwór: syk jedzie z kadłubem. */
  _syk(L, Z, o) {
    const ok = L?.find((q) => q.id === Z[o + 1]); if (!ok) return; this.stat.wyrwy++;
    let s = null; for (const q of this.syki) { if (!q.ok || this.czas - q.t0 > BLACHY.syk) { s = q; break; } if (!s || q.t0 < s.t0) s = q; }
    const p = ok.model.doRamy(Z[o + 2], Z[o + 3], Z[o + 4], this._w); s.ok = ok; s.x = p[0]; s.y = p[1]; s.z = p[2]; s.t0 = this.czas; s.r = Z[o + 8]; s.i = Z[o] === TYP_WN.OTWOR ? Z[o + 13] : -1; s.p = Z[o] === TYP_WN.OTWOR ? Z[o + 12] : 1;
  }

  /** Co klatkę: dwa najgłośniejsze syki. `oko` — kamera w układzie fizyki. */
  klatka(fiz, oko) {
    let a = null, b = null, ga = 0, gb = 0;
    for (const s of this.syki) {
      if (!s.ok) continue; const w = this.czas - s.t0; if (w > BLACHY.syk || w < 0 || fiz.okrety.indexOf(s.ok) < 0) { s.ok = null; continue; }
      const c = s.i >= 0 && s.ok.cisnienia ? Math.min(s.p, s.ok.cisnienia[s.i]) : s.p * Math.exp(-w / BLACHY.zanik); if (!(c > .02)) continue;
      const p = s.ok.model.zRamy(s.x, s.y, s.z, this._w), dx = p[0] - oko.x, dy = p[1] - oko.y, dz = p[2] - oko.z; s.wx = p[0]; s.wy = p[1]; s.wz = p[2]; s.moc = Math.sqrt(c) * Math.min(1, .35 + s.r / 45);
      const g = s.moc / (600 + Math.sqrt(dx * dx + dy * dy + dz * dz)); if (g > ga) { b = a; gb = ga; a = s; ga = g; } else if (g > gb) { b = s; gb = g; }
    }
    if (a) this.odb.trwa('syk1', a.wx, a.wy, a.wz, a.moc, .8 + .4 * a.moc); if (b) this.odb.trwa('syk2', b.wx, b.wy, b.wz, b.moc, .72 + .4 * b.moc);
  }
}
