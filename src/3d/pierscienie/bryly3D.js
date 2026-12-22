// ============================================================
// BRYŁY LODU — obraz. Miejsca i wielkości z czystego generatora (`src/game/pierscienie/bryly.js`, ten sam co zderzenia),
// geometria, kształty i materiał z banku skał pasa asteroid: drugiego silnika skał nie ma.
//
// Pięć klas wielkości, każda z własnym zasięgiem i własnymi koszykami LOD. Klasa trzyma komórki wokół oka i przepisuje
// koszyki, gdy oko przesunie się o ułamek jej zasięgu albo kamera się obróci, więc praca CPU jest stała przy każdej prędkości.
// POJAWIANIE SIĘ: bryła rośnie od zera między `ROSNIE` a końcem zasięgu swojej klasy (shader, co klatkę), a dysk w tej
// samej odległości oddaje jej miejsce. Nic nie wyskakuje i nic nie zależy od tego, kiedy koszyk się przebudował.
// ============================================================
import * as THREE from 'three/webgpu';
import { attribute, float, length, smoothstep, uniform } from 'three/tsl';
import { RockNodeMaterial, createRockShared, TYPE_ROW } from '../asteroids/rockMaterial.js';
import { LodBuckets, ROCK_INSTANCE_FLOATS, V3_CULL_MARGIN } from '../asteroids/rockLayers.js';
import { pickRockLod } from '../asteroids/rockBank.js';
import { KLASY, POL_BRYLY, brylyKomorki, kluczKomorki, ziarnoKomorki } from '../../game/pierscienie/bryly.js';
import { profilPlanety, doDysku } from '../../game/pierscienie/uklad.js';
import { tauW, zTablicy } from '../../game/pierscienie/profil.js';
import { pickShape } from '../../game/asteroidRockKinds.js';

const F = ROCK_INSTANCE_FLOATS;
/** Od tej części zasięgu bryła maleje, na końcu znika. */
export const ROSNIE = 0.62;
/** Przebudowa koszyków: ruch oka w ułamku zasięgu klasy i obrót osi widoku. Zapas bryły widoku jest od nich większy. */
const RUCH = 0.02, OBROT = Math.cos(2.2 * Math.PI / 180);
const POJEMNOSC = [[4096, 3072, 1024, 512, 192, 64], [9216, 4096, 1024, 384, 128, 48], [9216, 4096, 1024, 384, 96, 32], [9216, 4096, 1024, 256, 64, 24], [9216, 3072, 512, 128, 32, 16]];
const LOD_ICE = 5, LOD_CIEMNY = 15;

class MaterialLodu extends RockNodeMaterial {
  static get type() { return 'MaterialLodu'; }
  constructor(shared) {
    super({ shared, backdrop: false });
    this.name = 'PierscienieBryly';
    // oko względem początku klasy i zasięg klasy: wartości rysowanej siatki, jeden graf dla wszystkich klas
    this.L.eye3D = uniform(new THREE.Vector3()).onObjectUpdate(({ object }) => object.userData.oko);
    const zasieg = uniform(1).onObjectUpdate(({ object }) => object.userData.zasieg);
    const odl = length(attribute('iPos', 'vec4').xyz.sub(this.L.eye3D)).div(zasieg);
    this.positionNode = this._buildVertex(true, null, float(1.0).sub(smoothstep(ROSNIE, 1.0, odl)));
  }
}

export class BrylyPierscieni {
  /** `belt` — pas asteroid gry po `initGpu` (bank kształtów i szum). */
  constructor(belt) {
    const S = this.S = createRockShared(belt.bank, belt.shared.noise);
    S.opposition.value = 1;
    S.sunOcc.value = 1;
    // Lód pierścieni nie jest niebieski: domieszka związków organicznych daje kremową biel (barwa jak pas B na dysku).
    const T = S.typeData.array, ust = (typ, k, r, g, b) => { const v = T[typ * 8 + TYPE_ROW[k]]; v.x = r; v.y = g; v.z = b; };
    ust(LOD_ICE, 'base', 0.60, 0.52, 0.42); ust(LOD_ICE, 'base2', 0.40, 0.325, 0.245); ust(LOD_ICE, 'a', 0.30, 0.33, 0.36);
    ust(LOD_ICE, 'b', 0.20, 0.15, 0.105); ust(LOD_ICE, 'c', 0.55, 0.62, 0.70); ust(LOD_ICE, 'd', 0.72, 0.66, 0.57);
    ust(LOD_CIEMNY, 'base', 0.20, 0.17, 0.14); ust(LOD_CIEMNY, 'base2', 0.115, 0.095, 0.078); ust(LOD_CIEMNY, 'a', 0.24, 0.21, 0.18);
    S.ambientTop.value.set(0.16, 0.145, 0.12); S.ambientBounce.value.set(0.12, 0.105, 0.085);
    this.mat = new MaterialLodu(S);
    this.mat.L.view3D.value = 1; this.mat.L.camZ.value = 0; this.mat.L.minPx.value = 0.35;
    this.grupa = new THREE.Group(); this.grupa.name = 'PierscienieBryly';
    this.klasy = KLASY.map((K, k) => {
      const b = new LodBuckets({ bank: belt.bank, material: this.mat, renderOrder: 1, name: `Pierscienie_k${k}`, capacities: POJEMNOSC[k], maxLod: 5, layer: 0 });
      const oko = new THREE.Vector3();
      for (const L of b.lods) { L.mesh.userData.oko = oko; L.mesh.userData.zasieg = K.zasieg; }
      this.grupa.add(b.group);
      return { K, k, b, oko, komorki: new Map(), lista: [], ox: NaN, oy: 0, oz: 0, fx: 0, fy: 0, fz: 0, ci: NaN, cj: NaN, brudna: true, bufor: new Float32Array(K.miejsc * POL_BRYLY) };
    });
    this.P = null; this.zbite = null; this.wersja = -1; this.czas = 0;
    this.stan = { narysowane: 0, trojkaty: 0, komorki: 0, zgubione: 0, przebudowy: 0 };
    this._d = [0, 0, 0];
  }

  /** Najwięcej budowanych komórek na klatkę (przy skoku kamery pierwsze klatki dobierają resztę). */
  static KOMOREK_NA_KLATKE = 40;

  _komorka(w, i, j) {
    const { K, k, bufor: o } = w, P = this.P, prof = profilPlanety(P.id), n = brylyKomorki(P, prof, k, i, j, o);
    const c = { i, j, n, dane: null, cx: 0, cy: 0, cz: 0 };
    // środek komórki w scenie (double)
    const u = (i + 0.5) * K.bok, v = (j + 0.5) * K.bok;
    c.cx = P.x + u * P.e1[0] + v * P.e2[0]; c.cy = P.y + u * P.e1[1] + v * P.e2[1]; c.cz = u * P.e1[2] + v * P.e2[2];
    if (!n) return c;
    const D = c.dane = new Float32Array(n * F), zb = this.zbite?.get(kluczKomorki(k, i, j));
    let m = 0, t = ziarnoKomorki(P.ziarno ^ 0x51ed27, k, i, j);
    const los = () => { t = (t + 0x6d2b79f5) | 0; let r = Math.imul(t ^ (t >>> 15), 1 | t); r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r; return ((r ^ (r >>> 14)) >>> 0) / 4294967296; };
    for (let q = 0; q < n; q++) {
      const s = q * POL_BRYLY, a = o[s + 3], l1 = o[s + 5], l2 = o[s + 6], l3 = o[s + 7];
      const du = o[s] - K.bok / 2, dv = o[s + 1] - K.bok / 2, h = o[s + 2];
      const g1 = los(), g2 = los(), g3 = los(), g4 = los();
      if (zb && zb.has(o[s + 4])) continue;
      const x = m++ * F;
      D[x] = du * P.e1[0] + dv * P.e2[0] + h * P.n[0]; D[x + 1] = du * P.e1[1] + dv * P.e2[1] + h * P.n[1]; D[x + 2] = du * P.e1[2] + dv * P.e2[2] + h * P.n[2];
      D[x + 3] = a;
      // równomierny losowy obrót (Shoemake)
      const s1 = Math.sqrt(1 - l1), s2 = Math.sqrt(l1), t1 = 6.2831853 * l2, t2 = 6.2831853 * l3;
      D[x + 4] = s1 * Math.sin(t1); D[x + 5] = s1 * Math.cos(t1); D[x + 6] = s2 * Math.sin(t2); D[x + 7] = s2 * Math.cos(t2);
      const os = 2 * g1 - 1, or = Math.sqrt(1 - os * os), ok = 6.2831853 * g2;
      D[x + 8] = or * Math.cos(ok); D[x + 9] = or * Math.sin(ok); D[x + 10] = os;
      D[x + 11] = (0.02 + 0.10 * g3) * Math.min(1, 14 / a) * (g4 < 0.5 ? -1 : 1);
      // promień bryły w profilu: ciemne pasma (C, przerwa Cassiniego) mają więcej brudnego lodu
      const uu = u + du, vv = v + dv, r = Math.sqrt(uu * uu + vv * vv) / P.R, jasn = zTablicy(prof, this._jasnosc(prof), r);
      const typ = g3 * 0.62 + 0.38 * l1 > jasn * 1.75 ? LOD_CIEMNY : LOD_ICE;
      D[x + 12] = pickShape(LOD_ICE, a * 2, l2, l3); D[x + 13] = typ; D[x + 14] = g4; D[x + 15] = g1 * 6.28;
      D[x + 16] = 0.84 + 0.3 * g2; D[x + 17] = 0.84 + 0.3 * g4; D[x + 18] = 0.84 + 0.3 * l1;
      // Słońce przez warstwę nad bryłą i cień planety; sąsiednie bryły rozpraszają resztę, więc nie robi się czarno
      const nad = 0.5 - 0.5 * Math.sign(P.mu0) * h / P.pol, prz = Math.exp(-tauW(prof, r) * Math.max(0, nad) / Math.max(0.05, Math.abs(P.mu0)));
      D[x + 19] = (0.3 + 0.7 * prz) * this._slonce(uu, vv);
    }
    c.n = m;
    return c;
  }
  _jasnosc(prof) {
    if (!prof.jasnosc) { prof.jasnosc = new Float32Array(prof.n); for (let i = 0; i < prof.n; i++) prof.jasnosc[i] = prof.barwa[i * 3 + 1]; }
    return prof.jasnosc;
  }
  /** Ile Słońca zostawia planeta w punkcie dysku (ten sam półcień co w shaderze dysku). */
  _slonce(u, v) {
    const P = this.P, x = u / P.R, y = v / P.R, s = x * P.Ld[0] + y * P.Ld[1];
    if (s > 0) return 1;
    const q = Math.sqrt(Math.max(0, x * x + y * y - s * s)), pol = -s * P.kat + 0.006, t = Math.min(1, Math.max(0, (q - 1 + pol) / (2 * pol)));
    return t * t * (3 - 2 * t);
  }

  /**
   * Klatka: P — pierścienie najbliższe oku (z polami Ld, kat) albo null, cam — kamera gry (position, przod, prawo, gora, fov),
   * wPx — wysokość bufora, dt — czas gry. zbite: Map kluczKomorki → Set numerów, wersja — numer zmiany tej mapy.
   */
  klatka(P, cam, szer, wys, dt, zbite = null, wersja = 0) {
    this.czas += dt; this.S.time.value = this.czas % 100000;
    if (P !== this.P) { this.P = P; for (const w of this.klasy) { w.komorki.clear(); w.brudna = true; w.ci = NaN; } }
    if (wersja !== this.wersja) { this.wersja = wersja; this.zbite = zbite; for (const w of this.klasy) { w.komorki.clear(); w.brudna = true; w.ci = NaN; } }
    if (!P) { this.grupa.visible = false; return; }
    const e = cam.position, d = doDysku(P, e.x, e.y, e.z, this._d), f = cam.przod, h = Math.max(0, Math.abs(d[2]) - P.pol);
    const tV = Math.tan(cam.fov * Math.PI / 360), tH = tV * szer / wys, ogn = wys / 2 / tV;
    const L = this.mat.L; L.pxScale.value = ogn; L.fwd3D.value.set(f[0], f[1], f[2]);
    this.S.sunDir.value.set(P.L[0], P.L[1], P.L[2]);
    this._w = { ex: e.x, ey: e.y, ez: e.z, f, r: cam.prawo, g: cam.gora, tH: tH * V3_CULL_MARGIN, tV: tV * V3_CULL_MARGIN, ogn };
    const st = this.stan; st.narysowane = st.trojkaty = st.komorki = st.zgubione = 0;
    let widac = false, budzet = BrylyPierscieni.KOMOREK_NA_KLATKE;
    for (const w of this.klasy) {
      const zas = w.K.zasieg;
      if (h > zas) { if (w.b.group.visible) { w.b.group.visible = false; w.komorki.clear(); w.ci = NaN; w.brudna = true; } continue; }
      budzet = this._komorkiWokol(w, d, budzet);
      const mx = e.x - w.ox, my = e.y - w.oy, mz = e.z - w.oz;
      if (w.brudna || !(mx * mx + my * my + mz * mz < (RUCH * zas) ** 2) || f[0] * w.fx + f[1] * w.fy + f[2] * w.fz < OBROT) this._koszyki(w);
      w.oko.set(e.x - w.ox, e.y - w.oy, e.z - w.oz);
      w.b.group.visible = true; widac = true;
      for (const l of w.b.lods) st.narysowane += l.count;
      st.komorki += w.komorki.size; st.zgubione += w.b.dropped; st.trojkaty += w.b._result.tris;
    }
    this.grupa.visible = widac;
    this.grupa.updateMatrixWorld();
  }

  _komorkiWokol(w, d, budzet) {
    const s = w.K.bok, ci = Math.floor(d[0] / s), cj = Math.floor(d[1] / s);
    if (ci !== w.ci || cj !== w.cj) {
      w.ci = ci; w.cj = cj; w.braki = true;
      for (const [kl, c] of w.komorki) if (Math.abs(c.i - ci) > 7 || Math.abs(c.j - cj) > 7) w.komorki.delete(kl);
    }
    if (!w.braki) return budzet;
    // pierścieniami od oka: bliskie komórki najpierw
    for (let q = 0; q <= 5; q++) for (let i = ci - q; i <= ci + q; i++) for (let j = cj - q; j <= cj + q; j++) {
      if (Math.max(Math.abs(i - ci), Math.abs(j - cj)) !== q) continue;
      const kl = kluczKomorki(w.k, i, j);
      if (w.komorki.has(kl)) continue;
      if (budzet <= 0) return 0;
      const c = this._komorka(w, i, j);
      w.komorki.set(kl, c);
      if (c.n) { budzet--; w.brudna = true; }
    }
    w.braki = false;
    return budzet;
  }

  _koszyki(w) {
    const v = this._w, { b, K } = w, f = v.f, r = v.r, g = v.g, zas2 = (K.zasieg * (1 + RUCH)) ** 2;
    w.ox = v.ex; w.oy = v.ey; w.oz = v.ez; w.fx = f[0]; w.fy = f[1]; w.fz = f[2]; w.brudna = false;
    this.stan.przebudowy++;
    const kH = Math.sqrt(1 + v.tH * v.tH), kV = Math.sqrt(1 + v.tV * v.tV), rk = K.bok * 0.7072 + this.P.pol + K.a1;
    b.begin();
    for (const c of w.komorki.values()) {
      if (!c.n) continue;
      const ox = c.cx - v.ex, oy = c.cy - v.ey, oz = c.cz - v.ez, gl = ox * f[0] + oy * f[1] + oz * f[2];
      if (gl < -rk || Math.abs(ox * r[0] + oy * r[1] + oz * r[2]) - gl * v.tH > rk * kH || Math.abs(ox * g[0] + oy * g[1] + oz * g[2]) - gl * v.tV > rk * kV) continue;
      const D = c.dane;
      for (let q = 0, x = 0; q < c.n; q++, x += F) {
        const px = D[x] + ox, py = D[x + 1] + oy, pz = D[x + 2] + oz, a = D[x + 3], ra = a * 1.5;
        if (px * px + py * py + pz * pz > zas2) continue;
        const dep = px * f[0] + py * f[1] + pz * f[2];
        if (dep < -ra || Math.abs(px * r[0] + py * r[1] + pz * r[2]) - dep * v.tH > ra * kH || Math.abs(px * g[0] + py * g[1] + pz * g[2]) - dep * v.tV > ra * kV) continue;
        const rPx = a * v.ogn / Math.max(dep, 1);
        if (rPx < 0.35) continue;
        const lod = pickRockLod(rPx), o = b.slot(lod);
        if (o < 0) continue;
        const B = b.lods[lod].data;
        B[o] = px; B[o + 1] = py; B[o + 2] = pz;
        for (let z = 3; z < F; z++) B[o + z] = D[x + z];
      }
    }
    w.b._result = b.commit() || b._result;
    b.group.position.set(w.ox, w.oy, w.oz);
  }

  siatki() { return this.klasy.flatMap((w) => w.b.lods.map((l) => l.mesh)); }
}
