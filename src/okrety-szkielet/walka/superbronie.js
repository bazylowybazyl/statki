// Superbronie Atlasa. Rozkaz ustala cel w ramie okrętu albo punkt świata.
// Hexlance po wystrzale leci swobodnie. Gungnir prowadzi rzaz na jednym celu.
// Energia (`zasoby.js`) schodzi na początku ładowania. Ładowanie przerwane przed strzałem ją oddaje.
import { MASTER_WEAPONS } from '../../data/weapons.js';
import { shipPowerOn } from '../../game/shipPower.js';
import { DT } from '../stale.js';
import { POZA_FLOAT } from '../plyty/plyty.js';
import { odcinekOdcinek } from '../wnetrznosci/wnetrznosci.js';
import { wejscieOdcinka } from '../tarcze/ksztalt.js';
import { KLASA_TARCZY, POSTAWA_TARCZ } from '../tarcze/tarcza.js';
import { RODZAJ } from './bronie.js';
import { blokadaNapedu } from './walka.js';
import { DEIMOS, osDeimosa } from './deimos.js';

const H = MASTER_WEAPONS.hexlance_siege, G = MASTER_WEAPONS.death_ray;
const ROZLOT = 64;  // j./s prędkości względnej od rozprężenia plazmy w rzazie
export const SUPERBRON = Object.freeze({
  deimos: DEIMOS,
  hexlance: Object.freeze({ nazwa: 'HEXLANCE', karta: H, zasieg: H.baseRange * 2, promien: 38 }),
  gungnir: Object.freeze({ nazwa: 'GUNGNIR', karta: G, zasieg: G.baseRange * 2, promien: G.deathRay.cutHalfWidth })
});
export const POL_CIECIA = 360;
const tmp = new Float64Array(3), A = new Float64Array(3), B = new Float64Array(3), D = new Float64Array(2);

export function emiter(g, p) {
  if (g.deimos) return osDeimosa(g, p);
  // Górny pokład, przed mostkiem. Wspólny punkt dla podglądu, ładowania i strzału.
  const ob = g.d.obrys;
  return g.model.zRamy(ob.x1 * 0.62, 0, ob.z1 + 6, p);
}

// 0 = od dołu do góry. ±1 = w poprzek osi strzału z wyborem strony przez celownik.
export function odcinekCiecia(p, c, poziom, od, doP) {
  const x = c[0] - p[0], y = c[1] - p[1], r = Math.sqrt(x*x + y*y);
  const k = poziom * POL_CIECIA / (r || 1);
  const dx = r ? -y*k : poziom * POL_CIECIA, dy = x*k, dz = poziom ? 0 : POL_CIECIA;
  od[0] = c[0] - dx; od[1] = c[1] - dy; od[2] = c[2] - dz;
  doP[0] = c[0] + dx; doP[1] = c[1] + dy; doP[2] = c[2] + dz;
}

function stanPoczatkowy() {
  return { rodzaj: '', faza: '', u: 0, celId: -1, poziom: 0, nr: 0, wynik: '', strzal: 0,
    hexlance: 0, gungnir: 0, ax: 0, ay: 0, az: 0, bx: 0, by: 0, bz: 0,
    cx: 0, cy: 0, cz: 0, ix: 0, iy: 0, iz: 0, kontakt: -1, belki: 0, plyty: 0, tarcze: 0 };
}

export class Superbronie {
  constructor(sc) {
    this.sc = sc;
    this.lokalny = new Float64Array(3);
    this.p = new Float64Array(3); this.c = new Float64Array(3);
    this.od = new Float64Array(3); this.doP = new Float64Array(3);
    this.reset();
  }

  reset() {
    this.stan = stanPoczatkowy();
    this.doWyslania = false;
    this.czas = 0; this.vx = this.vy = this.vz = 0;
    this.oplacone = 0;
    this.liczbaCial = 0;
    this.cel = null;
  }

  migawka() {
    if (!this.doWyslania) return null;
    this.doWyslania = false;
    return { ...this.stan };
  }

  _wynik(kod) {
    this.doWyslania = true;
    this.stan.nr++; this.stan.wynik = kod;
    return kod;
  }

  _oddaj() {
    if (this.oplacone > 0) this.sc.gracz?.walka?.zasoby.zwroc(this.oplacone);
    this.oplacone = 0;
  }

  _zablokowana() {
    const g = this.sc.gracz;
    return !g || g.d.klucz !== 'atlas' || g.zniszczony || blokadaNapedu(this.sc.naped) || !shipPowerOn(g);
  }

  _punkt() {
    if (this.cel) {
      if (this.sc.walka.okretId(this.stan.celId) !== this.cel) return false;
      this.cel.model.zRamyT(this.lokalny, 0, this.c);
    }
    emiter(this.sc.gracz, this.p);
    const x = this.c[0] - this.p[0], y = this.c[1] - this.p[1], z = this.c[2] - this.p[2];
    this.d = Math.sqrt(x*x + y*y + z*z);
    return this.d > 1 && this.d <= SUPERBRON[this.stan.rodzaj].zasieg;
  }

  uruchom(rodzaj, cel, poziom = 0) {
    const g = this.sc.gracz;
    if (g?.deimos) return g.deimos.uruchom(this.sc, g, rodzaj, cel);
    const s = this.stan;
    if (rodzaj === 'anuluj') {
      if (s.faza !== 'ladowanie') return false;
      s.faza = ''; this.cel = null;
      this._oddaj();
      return this._wynik('anulowano');
    }
    if (rodzaj !== 'hexlance' && rodzaj !== 'gungnir') return this._wynik('cel');
    if (s.faza) return this._wynik('zajeta');
    if (this._zablokowana()) return this._wynik('blokada');
    if (s[rodzaj] > 0) return this._wynik('czekaj');
    const ok = cel?.okret != null ? this.sc.walka.okretId(cel.okret) : null;
    if (ok === this.sc.gracz || (!ok && (rodzaj === 'gungnir' || cel?.okret != null))) return this._wynik('cel');
    const q = ok ? cel.lokalny : cel?.punkt;
    if (!q || !Number.isFinite(q[0]) || !Number.isFinite(q[1]) || !Number.isFinite(q[2])) return this._wynik('cel');
    this.cel = ok;
    s.rodzaj = rodzaj; s.celId = ok ? ok.id : -1;
    s.poziom = poziom === 1 || poziom === -1 ? poziom : 0;
    const v = ok ? this.lokalny : this.c;
    v[0] = q[0]; v[1] = q[1]; v[2] = q[2];
    if (!this._punkt()) { this.cel = null; return this._wynik('zasieg'); }
    const Z = this.sc.walka.nastawy.zasoby ? g.walka?.zasoby : null, koszt = SUPERBRON[rodzaj].karta.energyCost;
    if (Z && !Z.bierzWprost(koszt)) { this.cel = null; return this._wynik('energia'); }
    this.oplacone = Z ? koszt : 0;
    s.belki = s.plyty = s.tarcze = 0; s.kontakt = -1;
    s.faza = 'ladowanie'; s.u = this.czas = 0;
    this._poza();
    return this._wynik('ok');
  }

  _poza() {
    const s = this.stan, p = this.p, c = this.c;
    s.ax = p[0]; s.ay = p[1]; s.az = p[2];
    s.cx = s.bx = c[0]; s.cy = s.by = c[1]; s.cz = s.bz = c[2];
  }

  krok() {
    const okrety = this.sc.okrety;
    for (let i = 0; i < okrety.length; i++) okrety[i].deimos?.krok(this.sc, okrety[i]);
    const s = this.stan;
    if (!s.faza && !s.hexlance && !s.gungnir) return;
    this.doWyslania = true;
    s.hexlance = s.hexlance <= DT + 1e-8 ? 0 : s.hexlance - DT;
    s.gungnir = s.gungnir <= DT + 1e-8 ? 0 : s.gungnir - DT;
    if (!s.faza) return;
    this.czas += DT;
    if (s.kontakt >= 0) s.kontakt += DT;
    // Silnik dzieli szkielet w kroku po zerwaniu belek, także po ostatnim odcinku.
    if (s.rodzaj === 'gungnir' && s.belki && this.cel && this.cel.model.bodies.length > this.liczbaCial
      && this.sc.walka.okretId(s.celId) === this.cel) this._rozsun(this.cel);
    if (s.faza === 'zanik') {
      this.cel = null;
      s.u = Math.min(1, this.czas / (s.rodzaj === 'gungnir' ? G.deathRay.fade : 0.18));
      if (s.u >= 1) s.faza = '';
      return;
    }
    const laser = s.rodzaj === 'gungnir', karta = SUPERBRON[s.rodzaj].karta;
    if (s.faza === 'ladowanie' || laser) {
      if (this._zablokowana() || !this._punkt()) {
        s.faza = ''; this.cel = null;
        this._oddaj();
        this._wynik(this._zablokowana() ? 'blokada' : 'utrata');
        return;
      }
      this._poza();
    }
    if (s.faza === 'ladowanie') {
      s.u = Math.min(1, this.czas / karta.chargeTime);
      if (this.czas + 1e-8 < karta.chargeTime) return;
      s.faza = 'strzal'; s.u = this.czas = 0; s.strzal++;
      this.oplacone = 0;
      s[s.rodzaj] = karta.cooldown;
      if (laser) this.liczbaCial = this.cel.model.bodies.length;
      else {
        const v = this.sc.gracz.model.bodies[0].vel, k = H.baseSpeed / this.d;
        this.vx = (s.bx - s.ax) * k + v.x;
        this.vy = (s.by - s.ay) * k + v.y;
        this.vz = (s.bz - s.az) * k + v.z;
        s.bx = s.ax; s.by = s.ay; s.bz = s.az;
        this.cel = null;
      }
    }
    if (laser) this._laser();
    else this._hex();
    if (s.u >= 1) { s.faza = 'zanik'; this.czas = s.u = 0; }
  }

  // Dwa przeciwne impulsy w środkach masy. Zostawiamy całkowity pęd i obrót
  // bez zmian. Części oderwane przed strzałem zachowują własną prędkość.
  _rozsun(ok) {
    const m = ok.model, B = m.bodies, a = B[0], n = ok.X.length / 3;
    const od = this.liczbaCial;
    this.liczbaCial = B.length;
    if (a.dead || a.static || a.anchored || !(a.mass > 0)) return;
    let ka = 0;
    while (ka < n && m.indeksCiala(ka) !== 0) ka++;
    if (ka === n) return;
    for (let i = od; i < B.length; i++) {
      const b = B[i];
      if (b.dead || b.static || b.anchored || !(b.mass > 0)) continue;
      let kb = 0;
      while (kb < n && m.indeksCiala(kb) !== i) kb++;
      if (kb === n) continue;
      const x = b.pos.x-a.pos.x, y = b.pos.y-a.pos.y, z = b.pos.z-a.pos.z;
      const k = ROZLOT / ((1/a.mass + 1/b.mass) * (Math.sqrt(x*x+y*y+z*z) || 1));
      m.impuls(ka, a.pos.x, a.pos.y, a.pos.z, -x*k, -y*k, -z*k);
      m.impuls(kb, b.pos.x, b.pos.y, b.pos.z, x*k, y*k, z*k);
    }
  }

  _hex() {
    const s = this.stan, t = SUPERBRON.hexlance.zasieg / H.baseSpeed;
    const dt = t - this.czas < DT + 1e-8 ? t - this.czas : DT, x = s.bx, y = s.by, z = s.bz;
    s.bx += this.vx * dt; s.by += this.vy * dt; s.bz += this.vz * dt;
    s.u = Math.min(1, (this.czas + dt) / t);
    const okrety = this.sc.okrety;
    for (let i = 0; i < okrety.length; i++) {
      const ok = okrety[i];
      if (ok === this.sc.gracz) continue;
      this._tnij(ok, x, y, z, s.bx, s.by, s.bz, SUPERBRON.hexlance.promien);
    }
  }

  _laser() {
    const s = this.stan;
    odcinekCiecia(this.p, this.c, s.poziom, this.od, this.doP);
    s.u = Math.min(1, this.czas / G.deathRay.sustain);
    const x = this.od[0] + (this.doP[0] - this.od[0]) * s.u - s.ax;
    const y = this.od[1] + (this.doP[1] - this.od[1]) * s.u - s.ay;
    const z = this.od[2] + (this.doP[2] - this.od[2]) * s.u - s.az;
    const l = Math.sqrt(x*x + y*y + z*z) || 1;
    const k = Math.min(SUPERBRON.gungnir.zasieg, l + this.cel.d.promien * 2) / l;
    s.bx = s.ax + x*k; s.by = s.ay + y*k; s.bz = s.az + z*k;
    this._tnij(this.cel, s.ax, s.ay, s.az, s.bx, s.by, s.bz, SUPERBRON.gungnir.promien);
  }

  _tnij(ok, ax, ay, az, bx, by, bz, r) {
    const s = this.stan, m = ok.model, T = ok.tarcza, pole = T?.blokuje();
    const bb = ok.walka?.obrys, zapas = r + Math.max(pole ? T.K.odstep : 0, ok.stan.odgiecia.zapas);
    if (bb && (Math.max(ax,bx) < bb[0]-zapas || Math.min(ax,bx) > bb[3]+zapas ||
      Math.max(ay,by) < bb[1]-zapas || Math.min(ay,by) > bb[4]+zapas ||
      Math.max(az,bz) < bb[2]-zapas || Math.min(az,bz) > bb[5]+zapas)) return;
    if (s.rodzaj === 'hexlance' && ok.walka?.poprz.ok) ok.walka.doPoprzedniejRamy(ax, ay, az, A);
    else m.doRamy(ax, ay, az, A);
    m.doRamy(bx, by, bz, B);
    const x = A[0], y = A[1], z = A[2], dx = B[0]-x, dy = B[1]-y, dz = B[2]-z;
    const dl2 = dx*dx + dy*dy + dz*dz;
    if (!(dl2 > 0)) return;
    let traf = 2;
    if (pole) {
      const t = wejscieOdcinka(T.K, x, y, z, B[0], B[1], B[2]);
      if (t >= 0) {
        const lx = x + dx*t, ly = y + dy*t, lz = z + dz*t;
        m.zRamy(lx, ly, lz, tmp);
        const dmg = Math.max(SUPERBRON[s.rodzaj].karta.baseDamage, (T.val + 1) / (T.postawa ? POSTAWA_TARCZ.przyjmuje : 1));
        this.sc.walka.trafTarcze(ok, lx, ly, lz, dmg, KLASA_TARCZY.special,
          s.rodzaj === 'gungnir' ? RODZAJ.WIAZKA : RODZAJ.POCISK, -1, tmp[0], tmp[1], tmp[2], this.sc.gracz.id);
        s.tarcze++; traf = t;
      }
    }
    // Kapsuła odcinka w ramie M. Test całych belek chwyta też długie przęsła,
    // których oba węzły leżą po przeciwnych stronach rzazu.
    const X = ok.X, sz = ok.sz, maska = ok.maskaCiecia, r2 = r*r;
    let nb = 0, np = 0;
    for (let e = 0; e < sz.a.length; e++) {
      if (ok.zerw[e] || sz.niewid?.[e]) continue;
      const i = 3*sz.a[e], j = 3*sz.b[e];
      odcinekOdcinek(X[i], X[i+1], X[i+2], X[j], X[j+1], X[j+2], x, y, z, B[0], B[1], B[2], D);
      if (!(D[0] <= r2)) continue;
      maska[e] = 1; nb++; traf = Math.min(traf, D[1]);
    }
    if (nb) {
      m.zerwijBelkiMaska(maska);
      const R = m.ramaM.R;
      for (let e = 0; e < maska.length; e++) if (maska[e]) {
        maska[e] = 0; ok.zerw[e] = 1;
        const a = sz.a[e], b = sz.b[e], i = a*3, j = b*3;
        const u = X[i]-X[j], v = X[i+1]-X[j+1], w = X[i+2]-X[j+2];
        const k = 18 / (Math.sqrt(u*u + v*v + w*w) || 1);
        const vx = (R[0]*u + R[1]*v + R[2]*w)*k, vy = (R[3]*u + R[4]*v + R[5]*w)*k, vz = (R[6]*u + R[7]*v + R[8]*w)*k;
        m.pchnij(a, vx, vy, vz); m.pchnij(b, -vx, -vy, -vz);
      }
    }
    const st = ok.stan, C = st.M.srodek, P = st.poza;
    for (let o = 0; o < st.n; o++) {
      if (st.stan[o] !== 0) continue;
      const j = o*POZA_FLOAT, i = o*3, u = C[i], v = C[i+1], w = C[i+2];
      const px = P[j]*u + P[j+1]*v + P[j+2]*w + P[j+3] - x;
      const py = P[j+4]*u + P[j+5]*v + P[j+6]*w + P[j+7] - y;
      const pz = P[j+8]*u + P[j+9]*v + P[j+10]*w + P[j+11] - z;
      const t = Math.max(0, Math.min(1, (px*dx + py*dy + pz*dz) / dl2));
      if ((px - dx*t)**2 + (py - dy*t)**2 + (pz - dz*t)**2 <= r2) {
        st.hp[o] = 0; st.ukryj(o); np++; traf = Math.min(traf, t);
      }
    }
    if (nb || np) {
      s.belki += nb; s.plyty += np;
      ok.wymusBelki = ok.liniaBrudna = ok.brylyBrudne = true;
      if (ok.wn) ok.wn.kadlubBrudny = true;
      ok.ostatniStyk = this.sc.czas;
    }
    if (traf <= 1) {
      s.ix = ax + (bx-ax)*traf; s.iy = ay + (by-ay)*traf; s.iz = az + (bz-az)*traf; s.kontakt = 0;
    }
  }
}
