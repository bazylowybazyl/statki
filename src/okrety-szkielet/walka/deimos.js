// Osiowe działa szynowe Marsa w stałych szynach dziobu: bateria Deimos supercapitalu (8 luf, 4 pary) i działo Grot
// niszczyciela M-07 (jedna lufa w korycie akceleratora). Strzał tylko w stożku od osi dziobu (`kat`), wspólny stan
// i rozkazy (`BateriaDeimosa`, `ok.deimos`). Wyloty w układzie modelu przed odjęciem środka masy.
import { MASTER_WEAPONS } from '../../data/weapons.js';
import { shipPowerOn } from '../../game/shipPower.js';
import { wrogie } from '../ai/strony.js';
import { DT } from '../stale.js';
import { blokadaNapedu, WALKA } from './walka.js';

const K = MASTER_WEAPONS.mars_deimos;
export const DEIMOS = Object.freeze({ nazwa: 'DEIMOS', karta: K, zasieg: K.baseRange * 2, kat: 8 * Math.PI / 180 });
// Pary od burt ku osi; lufa nieparzysta — lustro w osi Y.
const PARY = [
  [754.1191, 36.0671, -13.9206], [754.1191, 36.0671, -27.2085],
  [759.1811, 25.3103, -20.2482], [765.5087, 13.2879, -20.2482]
];
const G = MASTER_WEAPONS.mars_grot;

/**
 * Działa osiowe na model: część GLB (mocowanie), karta, zasięg, połowa kąta stożka, lufy (x, y, z modelu), środek osi,
 * odrzut [j./s na lufę wzdłuż osi dziobu].
 */
export const DZIALA_OSIOWE = Object.freeze({
  'supercapital-mars': Object.freeze({ ...DEIMOS, cos: Math.cos(DEIMOS.kat), czesc: 'czesc__bron-deimos-001', odrzut: 2.25, os: Object.freeze([758.23, 0, -20.41]),
    lufy: Object.freeze(Array.from({ length: K.barrels }, (_, i) => { const l = PARY[i >> 1]; return Object.freeze([l[0], i & 1 ? -l[1] : l[1], l[2]]); })) }),
  // M-07: wylot akceleratora w przesłonie dziobu (x 160, oś koryta z 6,6).
  'niszczyciel-mars': Object.freeze({ nazwa: 'GROT', karta: G, zasieg: G.baseRange * 2, kat: 6 * Math.PI / 180, cos: Math.cos(6 * Math.PI / 180),
    czesc: 'czesc__bron-grot-001', odrzut: 4, os: Object.freeze([150, 0, 6.6]), lufy: Object.freeze([Object.freeze([161, 0, 6.6])]) })
});

const cfgOkretu = (ok) => ok.deimos?.cfg || DZIALA_OSIOWE['supercapital-mars'];

export function wylotDeimosa(ok, i, p) {
  const c = ok.d.com, l = cfgOkretu(ok).lufy[i];
  return ok.model.zRamy(l[0] - c[0], l[1] - c[1], l[2] - c[2], p);
}

export function osDeimosa(ok, p) {
  const c = ok.d.com, o = cfgOkretu(ok).os;
  return ok.model.zRamy(o[0] - c[0], o[1] - c[1], o[2] - c[2], p);
}

export function wSektorzeDeimosa(ok, p, c, d) {
  const R = ok.model.ramaM.R, cfg = cfgOkretu(ok);
  return d > 1 && (c[0]-p[0])*R[0] + (c[1]-p[1])*R[3] + (c[2]-p[2])*R[6] >= d * cfg.cos;
}

/** Bateria osiowa okrętu albo null (model bez działa osiowego). */
export function bateriaOsiowa(ok) {
  const cfg = DZIALA_OSIOWE[ok.d.klucz];
  return cfg ? new BateriaDeimosa(ok, cfg) : null;
}

export class BateriaDeimosa {
  constructor(ok, cfg = DZIALA_OSIOWE['supercapital-mars']) {
    this.cfg = cfg;
    this.o = ok.d.M.nazwa.indexOf(cfg.czesc);
    this.stan = { rodzaj: 'deimos', faza: '', wynik: '', nr: 0, u: 0, deimos: 0, strzal: 0, pary: 0,
      celId: -1, ax: 0, ay: 0, az: 0, cx: 0, cy: 0, cz: 0 };
    this.c = new Float64Array(3);
    this.p = new Float64Array(3);
    this.lokalny = new Float64Array(3);
    this.cel = null;
    this.brud = false;
    this.czas = 0;
    this.oplacone = 0;                 // energia za ładowanie, które jeszcze nie wystrzeliło (`zasoby.js`)
    this.zasoby = ok.walka?.zasoby || null;
  }

  _wynik(wynik) {
    this.brud = true;
    const s = this.stan;
    s.nr++; s.wynik = wynik;
    if (wynik !== 'ok' && wynik !== 'zajeta') {
      s.faza = ''; s.u = 0; this.cel = null;
      if (this.oplacone > 0) this.zasoby?.zwroc(this.oplacone);
      this.oplacone = 0;
    }
    return wynik;
  }

  /** Energia za całą serię. `czeka` — działo NPC: reszta jego broni ma jej tę energię zostawić. */
  _energia(sc, ok, czeka) {
    const Z = this.zasoby = sc.walka.nastawy.zasoby ? ok.walka?.zasoby || null : null, k = this.cfg.karta.energyCost;
    if (Z && !Z.bierzWprost(k, czeka)) return false;
    this.oplacone = Z ? k : 0;
    return true;
  }

  _sprawdz(sc, ok) {
    const s = this.stan, p = this.p, c = this.c;
    if (this.o < 0 || !shipPowerOn(ok) || !sc.walka.mocowanieZyje(ok, this) ||
        (ok === sc.gracz ? ok.zniszczony || blokadaNapedu(sc.naped) : !ok.dzialajacy || !ok.ai?.wl)) return 'blokada';
    if (this.cel) {
      if (sc.walka.okretId(s.celId) !== this.cel) return 'utrata';
      if (ok !== sc.gracz && (!wrogie(ok.strona, this.cel.strona) ||
        (this.cel === sc.gracz ? this.cel.zniszczony || blokadaNapedu(sc.naped) : !this.cel.dzialajacy) || ok.walka.cel.tryb !== 2 ||
        ok.walka.cel.celId !== s.celId)) return 'utrata';
      this.cel.model.zRamyT(this.lokalny, 0, c);
    }
    osDeimosa(ok, p);
    const x = c[0]-p[0], y = c[1]-p[1], z = c[2]-p[2], d = Math.sqrt(x*x+y*y+z*z);
    if (d > this.cfg.zasieg) return 'zasieg';
    if (!wSektorzeDeimosa(ok, p, c, d)) return 'os';
    s.ax = p[0]; s.ay = p[1]; s.az = p[2];
    s.cx = c[0]; s.cy = c[1]; s.cz = c[2];
    return '';
  }

  _zacznij() {
    const s = this.stan;
    s.faza = 'ladowanie'; s.pary = s.u = this.czas = 0;
    return this._wynik('ok');
  }

  uruchom(sc, ok, rodzaj, cel) {
    const s = this.stan;
    if (rodzaj === 'anuluj') return s.faza === 'ladowanie' && this._wynik('anulowano');
    if (s.faza) return this._wynik('zajeta');
    if (rodzaj !== 'deimos') return this._wynik('blokada');
    if (s.deimos) return this._wynik('czekaj');
    const t = cel?.okret != null ? sc.walka.okretId(cel.okret) : null;
    const q = t ? cel.lokalny : cel?.punkt;
    if (t === ok || (!t && cel?.okret != null) || !q || !Number.isFinite(q[0]) ||
      !Number.isFinite(q[1]) || !Number.isFinite(q[2])) return this._wynik('cel');
    this.cel = t; s.celId = t ? t.id : -1;
    const v = t ? this.lokalny : this.c;
    v[0] = q[0]; v[1] = q[1]; v[2] = q[2];
    const blad = this._sprawdz(sc, ok) || (this._energia(sc, ok, false) ? '' : 'energia');
    return blad ? this._wynik(blad) : this._zacznij();
  }

  krok(sc, ok) {
    const s = this.stan;
    if (s.deimos) {
      s.deimos = s.deimos <= DT + 1e-8 ? 0 : s.deimos - DT;
      this.brud = true;
    }
    if (!s.faza) {
      // AI używa tego samego punktu na pancerzu co pozostałe wieże.
      if (ok === sc.gracz || s.deimos || !ok.ai?.wl || ok.walka.cel.tryb !== 2) return;
      const a = ok.walka.cel, t = sc.walka.okretId(a.celId);
      if (!t) return;
      this.cel = t; s.celId = t.id;
      this.lokalny[0] = a.x; this.lokalny[1] = a.y; this.lokalny[2] = a.z;
      if (!this._sprawdz(sc, ok) && this._energia(sc, ok, true)) this._zacznij();
      else this.cel = null;
      return;
    }
    this.brud = true;
    const blad = this._sprawdz(sc, ok);
    if (blad) { this._wynik(blad); return; }
    this.czas += DT;
    const K = this.cfg.karta;
    s.u = Math.min(1, this.czas / K.chargeTime);
    if (this.czas + 1e-8 < K.chargeTime + s.pary * K.burstDelay) return;
    // Obie lufy potrzebują własnego miejsca w puli. Nie wypuszczamy połowy pary.
    if (sc.walka.n + K.barrelsPerShot > WALKA.maksPociskow) { this._wynik('blokada'); return; }
    const p = this.p, c = this.c;
    let n = 0;
    for (let i = 0; i < K.barrelsPerShot; i++) {
      const l = K.barrelsPerShot * s.pary + i;
      wylotDeimosa(ok, l, p);
      const x = c[0]-p[0], y = c[1]-p[1], z = c[2]-p[2], d = Math.sqrt(x*x+y*y+z*z);
      if (d > 0 && sc.walka.strzalDeimosa(ok, l, p[0], p[1], p[2], x/d, y/d, z/d)) n++;
    }
    if (!n) { this._wynik('blokada'); return; }
    if (!s.pary) s.deimos = K.cooldown;
    this.oplacone = 0;
    s.strzal++; s.pary++;
    // Symetryczna para działa w osi wzdłużnej, bez momentu skręcającego.
    const v = ok.model.bodies[0].vel, R = ok.model.ramaM.R, dv = n * this.cfg.odrzut;
    v.x -= R[0]*dv; v.y -= R[3]*dv; v.z -= R[6]*dv;
    s.faza = s.pary === K.burstCount ? '' : 'strzal';
    if (!s.faza) { this.cel = null; s.u = 0; }
  }
}
