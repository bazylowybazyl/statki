// PLUSK — woda wzbita przez pocisk, rakietę, wiązkę albo kadłub nad planetą z lotem do gruntu (użytkownik 2026-12-22: „efekty
// ‘szkla’ swietnie pasuja jako efekty wody”). Kształt z dema tarczy `dema/tarcza-wyglad/szklo/`, ale to woda: kurtyna leci
// i opada swobodnie, na wargach ma pianę, barwę bierze z wody planety i nie świeci.
//
// Miejsca żyją w ramie PLANETY (podwójna precyzja), co klatkę przechodzą do ruchomych osi terenu pod okiem — tych samych, w których
// rysuje się tafla. Pula stała, bez alokacji w klatce; bez czynnych miejsc siatki są zgaszone, a shader terenu omija jeden warunek.
// Moduł nie zna stanu gry: miejsca dodaje klej strony (`src/gra/planeta21/pluski.js`).
import { Matrix4, Vector2, Vector3 } from 'three/webgpu';
import { instancedArray, uniform } from 'three/tsl';
import { WARIANT_INSTANCJI } from '../rozgrzewka.js';
import { fxRandom } from '../fx/fxRandom.js';
import { brylyPlusku, MIEJSCE_F } from './bryly.js';
import { MAKS_SLADOW, taflaPlusku } from './tafla.js';

export const DUZE = 40, DROBNE = 88, MAKS = DUZE + DROBNE;
/** Promień leja, od którego miejsce dostaje gęstą siatkę i pełną liczbę kropel. */
export const PROG_DUZEGO = 24;
/** Mnożnik ciążenia w obrazie: przy prawdziwym (1) słup 300 m wisi kilkanaście sekund i salwa rozmazuje się w jedną chmurę. */
export const TEMPO = 1.9;

/**
 * Rzut z oporem powietrza kd [1/s]: prędkość, przy której woda sięga H, i połowa czasu do powrotu na lustro. Woda startuje
 * gwałtownie i długo opada — bez oporu ten sam słup wznosiłby się dostojnie jak fontanna.
 */
export function rzut(H, g, kd, out) {
  if (!(H > 0.5)) { out.V = 0; out.lot = 0.1; return out; }
  let V = Math.sqrt(2 * g * H) + kd * H;
  for (let i = 0; i < 6; i++) V = Math.max(1, V - (V / kd - g / (kd * kd) * Math.log(1 + V * kd / g) - H) * (g + V * kd) / V);
  const a = V * kd / g + 1;
  let T = a / kd;
  for (let i = 0; i < 12; i++) T = a * (1 - Math.exp(-kd * T)) / kd;
  out.V = V; out.lot = T / 2;
  return out;
}
const _rzut = { V: 0, lot: 0 };
const DALEKO = 45000;      // [m] od oka — dalej plusk jest mniejszy od piksela
/** Woda Planety 21 z `woda.js` (planeta z profilem podaje własną). */
const WODA = { plytka: [0.006, 0.193, 0.185], glebia: [0.002, 0.018, 0.057], rzeka: [[0.014, 0.152, 0.137], [0.012, 0.056, 0.067]], dno: [1, 0.86, 0.62] };

const nowe = () => ({ zyje: false, x: 0, y: 0, z: 0, nx: 0, ny: 0, nz: 1, kx: 0, ky: 0, kz: 0, px: 0, py: 0, pz: 0, ox: 0, oy: 0, oz: 0, t0: 0, T: 1, r: 1, r1: 1, Hk: 0, Hs: 0, Vk: 0, Vs: 0, lotK: 1, lotS: 1, opor: 0.45, ziarno: 0, krycie: 1, palce: 9,
  opoznienie: 0, rozwarcie: 0, slodka: 0, dno: 0, para: 0, piana: 1, sila: 1, fala: 0, Tf: 0, odl: 0 });

export class Plusk {
  /** `core` — Core3D; `planeta` — { x, y (gra), R, g }; `profil` — barwy wody planety (`pole.profil?.woda`). */
  constructor(core, planeta, profil = null) {
    this.k = planeta;
    this.g = Math.max(3, planeta.g) * TEMPO;
    this.dane = new Float32Array(MAKS * MIEJSCE_F);
    this.bufor = instancedArray(this.dane, 'vec4').setName('pluskMiejsca').toReadOnly();
    this.U = { slonce: uniform(new Vector3(0, 0, 1)), oko: uniform(new Vector3()), swiatlo: uniform(1), wiatr: uniform(new Vector2(2.6, 1.1)), pxK: uniform(0.001) };
    const p = { ...WODA, ...(profil || {}) }, dno = profil?.dno ? profil.dno : WODA.dno;
    const barwy = { plytka: p.plytka, glebia: p.glebia, rzeka: p.rzeka[0], dno };
    this.bryly = brylyPlusku({ bufor: this.bufor, U: this.U, barwy, duze: DUZE, drobne: DROBNE, maks: MAKS });
    this.tafla = taflaPlusku();
    this.lista = Array.from({ length: MAKS }, nowe);         // [0, DUZE) duże, dalej drobne
    this.slady = Array.from({ length: MAKS_SLADOW }, nowe);
    this._kol = [[], []];
    this.doTeren = new Matrix4();
    this._v = new Vector3(); this._w = new Vector3();
    this.czas = 0; this.czynne = 0;
    this.swieci = false;
    this.taflaWl = true;       // narzędzia: false — bez śladu w tafli, sama woda w powietrzu
    this.widoczny = true;      // pomiar kosztu gasi obraz, miejsca żyją dalej
    this.stat = { dodane: 0, scalone: 0, duze: 0, drobne: 0, slady: 0 };
    this.siatki = [...this.bryly.duze, ...this.bryly.drobne];
    for (const s of this.siatki) { s.matrixAutoUpdate = false; core.scene.add(s); }
    core.warmup.add({ name: 'plusk wody', objects: () => this.siatki, layer: 0, phase: 'loading', variant: WARIANT_INSTANCJI });
  }

  /**
   * Nowe miejsce. `o`: punkt na wodzie x, y, z (rama planety), pion nx, ny, nz, pochylenie korony kx, ky, kz (≤ 1, styczne), r — promień
   * leja [m]; opcjonalnie przechył słupa px, py, pz (styczny, droga w bok na metr w górę), Hk (korona), Hs (słup), rozwarcie, palce, opoznienie, wydłużenie ox, oy, oz, slodka, dno, para, piana, sila,
   * krycie, opor [1/s], fala (czy zostawia ślad w tafli). Blisko młodego, podobnego miejsca — wzmacnia je zamiast dokładać drugie.
   */
  dodaj(o, czas) {
    const duze = o.r >= PROG_DUZEGO, od = duze ? 0 : DUZE, doKogo = duze ? DUZE : MAKS, L = this.lista;
    let wolne = null, ofiara = null, najm = Infinity;
    for (let i = od; i < doKogo; i++) {
      const m = L[i];
      if (!m.zyje) { if (!wolne) wolne = m; continue; }
      const wiek = czas - m.t0;
      if (wiek >= 0 && wiek < 0.14 && !o.osobno) {
        const dx = m.x - o.x, dy = m.y - o.y, dz = m.z - o.z, z = 1.1 * Math.max(m.r, o.r);
        if (dx * dx + dy * dy + dz * dz < z * z) {
          // Salwa w jedno miejsce: szerzej i wyżej, ale nie bez końca (najwyżej 1,55 największego pojedynczego).
          m.r1 = Math.max(m.r1, o.r);
          const wsp = Math.min(1.55 * m.r1 / m.r, Math.sqrt(1 + 0.35 * (o.r / m.r) ** 2));
          m.r *= wsp; m.Hs *= Math.sqrt(wsp); m.Hk *= Math.sqrt(wsp);
          this._lot(m);
          this.stat.scalone++;
          return m;
        }
      }
      const zostalo = (m.T - wiek) * m.r;
      if (zostalo < najm) { najm = zostalo; ofiara = m; }
    }
    const m = wolne || ofiara;
    this._zapisz(m, o, czas);
    this.stat.dodane++; this.czynne++;
    if (o.fala !== 0) this._slad(m, czas);
    return m;
  }

  _zapisz(m, o, czas) {
    m.zyje = true; m.t0 = czas;
    m.x = o.x; m.y = o.y; m.z = o.z; m.nx = o.nx; m.ny = o.ny; m.nz = o.nz;
    m.kx = o.kx || 0; m.ky = o.ky || 0; m.kz = o.kz || 0; m.px = o.px || 0; m.py = o.py || 0; m.pz = o.pz || 0; m.ox = o.ox || 0; m.oy = o.oy || 0; m.oz = o.oz || 0;
    m.r = m.r1 = o.r; m.Hk = o.Hk ?? 1.6 * o.r; m.Hs = o.Hs ?? 4.4 * o.r;
    m.ziarno = 0.3 + 5.4 * fxRandom.next(); m.palce = o.palce ?? Math.round((o.r >= PROG_DUZEGO ? 11 : 6) + 6 * fxRandom.next());
    m.krycie = o.krycie ?? 1; m.opoznienie = o.opoznienie ?? 0.05; m.rozwarcie = o.rozwarcie ?? 0.07;
    m.slodka = o.slodka || 0; m.dno = o.dno || 0; m.para = o.para || 0; m.piana = o.piana ?? 1; m.sila = o.sila ?? 1; m.fala = o.fala ?? 1;
    m.opor = o.opor || 0.45;
    this._lot(m);
    m.Tf = 9 + 0.22 * m.r;
  }
  _lot(m) {
    const a = rzut(m.Hk, this.g, m.opor, _rzut); m.Vk = a.V; m.lotK = a.lot;
    const b = rzut(m.Hs, this.g, m.opor, _rzut); m.Vs = b.V; m.lotS = b.lot;
    m.T = m.opoznienie + 2.7 * Math.max(m.lotK, m.lotS) * (1 + 0.5 * m.para);
  }

  /** Ślad w tafli żyje dłużej niż woda w powietrzu; przy pełnej puli ustępuje najsłabszy. */
  _slad(m, czas) {
    let gdzie = null, najm = Infinity;
    for (const s of this.slady) {
      const w = s.zyje ? s.r * (1 - (czas - s.t0) / s.Tf) : -1;
      if (w < najm) { najm = w; gdzie = s; }
    }
    if (najm > m.r) return;
    for (const k in gdzie) gdzie[k] = m[k];
  }

  czysc() {
    for (const m of this.lista) m.zyje = false;
    for (const s of this.slady) s.zyje = false;
    this.czynne = 0;
    this.zgas();
  }
  zgas() {
    this.swieci = false;
    for (const s of this.siatki) s.visible = false;
    this.tafla.ile.value = 0;
    this.stat.duze = this.stat.drobne = this.stat.slady = 0;
  }

  /** Kierunek z ramy planety do osi terenu (xy). */
  _os(x, y, z, out) { return out.set(x, y, z).transformDirection(this.doTeren); }

  /**
   * Klatka: `czas` — zegar obrazu lotu, `teren` — grupa planety (pozycja i obrót osi pod okiem), `oko` — kamera, `slonce` — kierunek
   * do Słońca w scenie, `wysPx` — wysokość bufora [px].
   */
  klatka(czas, teren, oko, slonce, wysPx) {
    if (czas < this.czas - 0.5) this.czysc();            // reset zegara
    this.czas = czas;
    if (!this.czynne || !this.widoczny) { if (this.swieci) this.zgas(); return; }
    this.swieci = true;
    const k = this.k, D = this.doTeren, p = teren.position, v = this._v, w = this._w, U = this.U;
    D.makeRotationFromQuaternion(teren.quaternion).setPosition(p.x - k.x, p.y + k.y, p.z).invert();
    const okoX = v.set(oko.position.x - k.x, oko.position.y + k.y, oko.position.z).applyMatrix4(D).x, okoY = v.y, okoZ = v.z;
    U.oko.value.set(okoX, okoY, okoZ);
    U.slonce.value.copy(slonce).transformDirection(D);
    const dzien = Math.min(1, Math.max(0, (U.slonce.value.z + 0.17) / 0.59));
    U.swiatlo.value = 0.05 + 0.95 * dzien * dzien * (3 - 2 * dzien);
    U.pxK.value = 2 * Math.tan(oko.fov * Math.PI / 360) / Math.max(1, wysPx);
    let zywe = 0;
    for (let g = 0; g < 2; g++) {
      const K = this._kol[g], od = g ? DUZE : 0, doKogo = g ? MAKS : DUZE;
      K.length = 0;
      for (let i = od; i < doKogo; i++) {
        const m = this.lista[i];
        if (!m.zyje) continue;
        if (czas - m.t0 >= m.T) { m.zyje = false; continue; }
        zywe++;
        if (czas < m.t0) continue;
        v.set(m.x, m.y, m.z).applyMatrix4(D);
        m.odl = (v.x - okoX) ** 2 + (v.y - okoY) ** 2 + (v.z - okoZ) ** 2;
        if (m.odl > DALEKO * DALEKO) continue;
        let j = K.length; K.push(m);
        while (j > 0 && K[j - 1].odl < m.odl) { K[j] = K[j - 1]; j--; }
        K[j] = m;
      }
      for (let i = 0; i < K.length; i++) this._pisz(K[i], (g ? MAKS - 1 - i : i) * MIEJSCE_F, czas);
      const S = g ? this.bryly.drobne : this.bryly.duze, ile = g ? this.bryly.naMiejsce.drobne : this.bryly.naMiejsce.duze;
      for (let q = 0; q < S.length; q++) {
        const s = S[q];
        s.visible = K.length > 0;
        s.geometry.instanceCount = K.length * ile[q];
        if (s.visible) { s.matrix.compose(p, teren.quaternion, s.scale); s.matrixWorld.copy(s.matrix); }
      }
    }
    this.stat.duze = this._kol[0].length; this.stat.drobne = this._kol[1].length;
    if (this.stat.duze + this.stat.drobne) this.bufor.value.needsUpdate = true;
    // Ślady w tafli i koło, które je obejmuje.
    const T = this.tafla, A = T.dane.array;
    let n = 0, sx = 0, sy = 0;
    for (const s of this.slady) {
      if (!s.zyje) continue;
      const t = czas - s.t0;
      if (t >= s.Tf) { s.zyje = false; continue; }
      zywe++;
      v.set(s.x, s.y, s.z).applyMatrix4(D);
      if (t < 0 || v.x * v.x + v.y * v.y > DALEKO * DALEKO) continue;
      w.set(s.ox, s.oy, s.oz); const L = w.length();
      if (L > 0) w.transformDirection(D).multiplyScalar(L);
      const H = Math.max(s.Hk, s.Hs), Tw = Math.max(s.lotK, s.lotS), wys = H * Math.max(0, 1 - ((t - Tw) / Tw) ** 2);
      const o = n * T.PO, koniec = 1 - t / s.Tf;
      A[o].set(v.x, v.y, s.r, t); A[o + 1].set(w.x, w.y, s.sila, wys);
      A[o + 2].set(s.ziarno, this.g, s.piana * Math.min(1, 1.35 * koniec), Math.min(1, 4 * koniec));
      sx += v.x; sy += v.y; n++;
    }
    this.stat.slady = n;
    T.ile.value = this.taflaWl ? n : 0;
    if (n) {
      sx /= n; sy /= n;
      let r = 0;
      const nisko = Math.max(0.12, U.slonce.value.z);
      for (let i = 0; i < n; i++) {
        const a = A[i * T.PO], b = A[i * T.PO + 1];
        r = Math.max(r, Math.sqrt((a.x - sx) ** 2 + (a.y - sy) ** 2) + Math.max(9 * a.z, b.w / nisko) + Math.sqrt(b.x * b.x + b.y * b.y));
      }
      T.zakres.value.set(sx, sy, r * r, 0);
      T.oko.value.set(okoX, okoY, okoZ, U.pxK.value);
    }
    this.czynne = zywe;
  }

  _pisz(m, o, czas) {
    const D = this.dane, v = this._v;
    v.set(m.x, m.y, m.z).applyMatrix4(this.doTeren);
    D[o] = v.x; D[o + 1] = v.y; D[o + 2] = v.z; D[o + 3] = czas - m.t0;
    D[o + 4] = m.r; D[o + 5] = m.Hk; D[o + 6] = m.Hs; D[o + 7] = this.g;
    const kl = Math.sqrt(m.kx * m.kx + m.ky * m.ky + m.kz * m.kz);
    if (kl > 1e-4) { this._os(m.kx, m.ky, m.kz, v); D[o + 8] = v.x * kl; D[o + 9] = v.y * kl; } else D[o + 8] = D[o + 9] = 0;
    D[o + 10] = m.ziarno; D[o + 11] = m.krycie;
    D[o + 12] = m.palce; D[o + 13] = m.opoznienie; D[o + 14] = m.rozwarcie; D[o + 15] = m.slodka;
    const ol = Math.sqrt(m.ox * m.ox + m.oy * m.oy + m.oz * m.oz);
    if (ol > 1e-3) { this._os(m.ox, m.oy, m.oz, v); D[o + 16] = v.x * ol; D[o + 17] = v.y * ol; } else D[o + 16] = D[o + 17] = 0;
    D[o + 18] = m.dno; D[o + 19] = m.para;
    D[o + 20] = m.Vk; D[o + 21] = m.Vs; D[o + 22] = m.opor; D[o + 23] = m.lotK; D[o + 24] = m.lotS; D[o + 25] = m.sila;
    const pl = Math.sqrt(m.px * m.px + m.py * m.py + m.pz * m.pz);
    if (pl > 1e-4) { this._os(m.px, m.py, m.pz, v); D[o + 26] = v.x * pl; D[o + 27] = v.y * pl; } else D[o + 26] = D[o + 27] = 0;
  }
}
