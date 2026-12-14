// ============================================================
// NOWA GRA — OBRAZ „WNĘTRZNOŚCI” OKRĘTU (strona): zdarzenia kroku rdzenia (`src/okrety-szkielet/wnetrznosci/` — migawka,
// lustro `fiz.wnetrznosci.zdKroku`) → wybuchy na GAZIE gry (`src/3d/explosions/` + `src/3d/gas/`: kula ognia, strumienie
// gazu z miejsca wybuchu, żar, odłamki, DYM, który się rozchodzi i znika — „dym, co był wcześniej, jak statek ginął”).
//
//  - RDZEŃ (wybuch reaktora): duży wybuch w komorze (profil `capital`, rozmiar z długości kadłuba), po chwili drugi wzdłuż
//    osi kadłuba (`cut` — strumienie gazu z rozerwanego środka) i dwa mniejsze wtórne w płytach obok;
//  - ŚMIERĆ przez rozpad konstrukcji: dym zgniotu w środku (`crush` — dużo dymu, słaby błysk) i 3–4 mniejsze wybuchy
//    wtórne w różnych miejscach kadłuba przez ~2 s.
// Punkty wtórnych są w RAMIE M okrętu (płyty modelu) i jadą z nim (wrak dryfuje) — świat liczony w chwili wybuchu z lustra.
// Wysokość: opcja `z` fabryki (kamery 3D — domena gazu, źródła, żar, błysk na prawdziwym z). Czas: kroki fizyki (`fiz.czas`
// — pauza = sekwencja stoi), losowość `fxRandom`. Obraz nie zmienia wyniku gry.
// WeaponFx: fabryka podpina hak `muzzleGas` (gaz z lufy armat i Yamato) — gra go nie miała, zdejmujemy go (wygląd i koszt
// walki bez zmian; włączenie gazu z luf to osobna decyzja).
// ============================================================
import { Core3D } from '../../3d/core3d.js';
import { WeaponFx } from '../../3d/weapons/weaponFx.js';
import { createExplosionFactory } from '../../3d/explosions/explosionFx.js';
import { fxRandom } from '../../3d/fx/fxRandom.js';
import { TYP_WN, ZD_WN } from '../../okrety-szkielet/wnetrznosci/wnetrznosci.js';
import { POZA_FLOAT } from '../../okrety-szkielet/plyty/plyty.js';
import { fizykaNaGre, predkoscNaGre } from '../uklad.js';

/** Strojenie sekwencji (rozmiar = ułamek długości kadłuba; jednostka `size` fabryki — kula ognia R = size × profil.fire). */
export const OBRAZ_WNETRZNOSCI = {
  rdzen: { size: 0.17, sizeMax: 240, cut: 0.1, cutPo: 0.28, wtorne: 2, wtorneSize: 0.05, wtorneOd: 0.5, wtorneDo: 1.6 },
  smierc: { crush: 0.09, crushMax: 150, wtorne: [3, 4], size: [0.04, 0.07], od: 0.15, do: 2.2 },
  maksKolejki: 64
};

export class ObrazWnetrznosci {
  constructor(ctx) {
    this.ctx = ctx;
    this.wybuch = null;
    // kolejka wybuchów opóźnionych: okręt (id), punkt w ramie M, chwila fizyki, profil, rozmiar, oś (rama M)
    const N = OBRAZ_WNETRZNOSCI.maksKolejki;
    this.qN = 0; this.qId = new Int32Array(N); this.qT = new Float64Array(N); this.qP = new Float64Array(N * 3);
    this.qProf = new Array(N).fill(''); this.qS = new Float32Array(N); this.qOs = new Uint8Array(N);
    this._g = [0, 0]; this._v = [0, 0]; this._p = [0, 0, 0]; this._o = { x: 0, y: 0, size: 1, profile: 'capital', vx: 0, vy: 0, z: 0, axisX: 0, axisY: 0 };
    this._m = [0, 0, 0];
    this.stat = { zdarzenia: 0, rdzen: 0, smierc: 0, silnik: 0, wybuchy: 0, odrzucone: 0, blad: null };
  }

  start() {
    try {
      const pierwotny = WeaponFx.muzzleGas;
      this.wybuch = createExplosionFactory(Core3D, { weaponFx: WeaponFx.available ? WeaponFx : null });
      WeaponFx.muzzleGas = pierwotny ?? null;
    } catch (e) { this.stat.blad = String(e?.stack || e); this.ctx.zglos?.(`wnętrzności: wybuchy — ${this.stat.blad}`); }
    return !!this.wybuch;
  }

  /** Wybuch w punkcie ramy M okrętu `ok` (lustro): świat z ramy tej chwili, nośnik = prędkość ciała głównego. */
  _wybuchM(ok, lx, ly, lz, profil, size, os = false) {
    if (!this.wybuch) return false;
    const m = ok.model, p = m.zRamy(lx, ly, lz, this._p), g = fizykaNaGre(this.ctx.u, p[0], p[1], this._g);
    const b = ok.model.bodies[0], v = predkoscNaGre(b.vel.x, b.vel.y, this._v), o = this._o;
    o.x = g[0]; o.y = g[1]; o.size = size; o.profile = profil; o.vx = v[0]; o.vy = v[1];
    o.z = p[2]; o.axisX = 0; o.axisY = 0;
    if (os) { const R = m.ramaM.R; o.axisX = R[0]; o.axisY = -R[3]; }   // oś kadłuba w układzie gry (y w dół)
    let ok2 = false;
    try { ok2 = this.wybuch(o); } catch (e) { this.stat.blad = String(e?.stack || e); }
    this.stat.wybuchy++;
    return ok2;
  }

  _kolejka(ok, t, lx, ly, lz, profil, size, os = false) {
    if (this.qN >= OBRAZ_WNETRZNOSCI.maksKolejki) { this.stat.odrzucone++; return; }
    const i = this.qN++;
    this.qId[i] = ok.id; this.qT[i] = t; this.qP[i * 3] = lx; this.qP[i * 3 + 1] = ly; this.qP[i * 3 + 2] = lz;
    this.qProf[i] = profil; this.qS[i] = size; this.qOs[i] = os ? 1 : 0;
  }

  /** Losowa przypięta płyta okrętu (środek w ramie M — z pozy płyty) → out; false — brak. */
  _punktKadluba(ok, out) {
    const st = ok.stan, M = st.M, P = st.poza;
    for (let k = 0; k < 12; k++) {
      const o = Math.floor(fxRandom.next() * st.n);
      if (st.stan[o] !== 0) continue;
      const b = o * POZA_FLOAT, sx = M.srodek[o * 3], sy = M.srodek[o * 3 + 1], sz = M.srodek[o * 3 + 2];
      out[0] = P[b] * sx + P[b + 1] * sy + P[b + 2] * sz + P[b + 3];
      out[1] = P[b + 4] * sx + P[b + 5] * sy + P[b + 6] * sz + P[b + 7];
      out[2] = P[b + 8] * sx + P[b + 9] * sy + P[b + 10] * sz + P[b + 11];
      return true;
    }
    return false;
  }

  /** Po kroku fizyki: zdarzenia rdzenia tego kroku → sekwencje; kolejka wybuchów do chwili kroku. */
  poKroku() {
    const fiz = this.ctx.fiz, W = fiz.wnetrznosci, Z = W?.zdKroku;
    const t = fiz.czas;
    if (Z && Z.length) {
      for (let k = 0; k + ZD_WN <= Z.length; k += ZD_WN) this._zdarzenie(Z, k, t);
    }
    if (W) W.zdKroku = null;
    // opóźnione wybuchy
    let i = 0;
    while (i < this.qN) {
      if (this.qT[i] > t) { i++; continue; }
      const ok = this._okret(this.qId[i]);
      if (ok) this._wybuchM(ok, this.qP[i * 3], this.qP[i * 3 + 1], this.qP[i * 3 + 2], this.qProf[i], this.qS[i], !!this.qOs[i]);
      const j = --this.qN;
      if (i !== j) { this.qId[i] = this.qId[j]; this.qT[i] = this.qT[j]; for (let q = 0; q < 3; q++) this.qP[i * 3 + q] = this.qP[j * 3 + q]; this.qProf[i] = this.qProf[j]; this.qS[i] = this.qS[j]; this.qOs[i] = this.qOs[j]; }
    }
  }

  _okret(id) { const L = this.ctx.fiz.okrety; for (let i = 0; i < L.length; i++) if (L[i].id === id) return L[i]; return null; }

  _zdarzenie(Z, o, t) {
    const typ = Z[o], ok = this._okret(Z[o + 1]);
    this.stat.zdarzenia++;
    if (!ok) return;
    const ob = ok.d.obrys, L = Math.max(100, ob.x1 - ob.x0), C = OBRAZ_WNETRZNOSCI;
    if (typ === TYP_WN.RDZEN) {
      this.stat.rdzen++;
      // punkt zdarzenia (świat) → rama M lustra
      const p = ok.model.doRamy(Z[o + 2], Z[o + 3], Z[o + 4], this._m);
      const R = C.rdzen;
      this._wybuchM(ok, p[0], p[1], p[2], 'capital', Math.min(R.sizeMax, R.size * L));
      this._kolejka(ok, t + R.cutPo, p[0], p[1], p[2], 'cut', R.cut * L, true);
      const q = this._p;
      for (let k = 0; k < R.wtorne; k++) {
        if (!this._punktKadluba(ok, q)) break;
        this._kolejka(ok, t + R.wtorneOd + fxRandom.next() * (R.wtorneDo - R.wtorneOd), q[0], q[1], q[2], 'escort', R.wtorneSize * L);
      }
    } else if (typ === TYP_WN.SMIERC) {
      this.stat.smierc++;
      const S = C.smierc;
      // dym zgniotu w środku (ciało główne)
      const b = ok.model.bodies[0], p = ok.model.doRamy(b.pos.x, b.pos.y, b.pos.z, this._m);
      this._wybuchM(ok, p[0], p[1], p[2], 'crush', Math.min(S.crushMax, S.crush * L));
      const n = S.wtorne[0] + Math.floor(fxRandom.next() * (S.wtorne[1] - S.wtorne[0] + 1)), q = this._p;
      for (let k = 0; k < n; k++) {
        if (!this._punktKadluba(ok, q)) break;
        const s = (S.size[0] + fxRandom.next() * (S.size[1] - S.size[0])) * L;
        this._kolejka(ok, t + S.od + (k + fxRandom.next()) / n * (S.do - S.od), q[0], q[1], q[2], k === 0 ? 'cruiser' : 'escort', s);
      }
    } else if (typ === TYP_WN.SILNIK) {
      this.stat.silnik++;
    }
  }

  /** Statystyki (hak narzędzi): liczniki zdarzeń, kolejka, stan reżysera wybuchów. */
  stats() {
    const s = this.wybuch?.system?.stats;
    return { ...this.stat, kolejka: this.qN, wybuchyGaz: s ? { domeny: s.domains ?? null, spawnMs: s.spawnMs ?? null } : null };
  }
}
