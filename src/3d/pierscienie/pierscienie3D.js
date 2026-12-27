// ============================================================
// PIERŚCIENIE PLANET — obraz w Core3D: dysk każdej planety z pierścieniami i bryły wokół oka. Strona (moduł gry
// `src/gra/pierscienie/`) podaje listę pierścieni raz i kamerę co klatkę; moduł nie czyta stanu gry.
//
// KOLEJNOŚĆ w passie gry: część dysku za planetą → powłoka atmosfery planety (`RYSUJ_POWLOKE`) → część dysku przed planetą →
// reszta przezroczystych (strugi, wybuchy). Dysk przed płomieniami silników przykryłby je mgłą, bo nie piszą głębi.
// ============================================================
import * as THREE from 'three/webgpu';
import { Core3D } from '../core3d.js';
import { WARIANT_INSTANCJI } from '../rozgrzewka.js';
import { BLISKI_BRZEG, materialDysku, uniformyDysku, OKRES_SZUMU } from './dysk.tsl.js';
import { silaLukow, teksturaLukow, teksturyProfilu, szumZiarna } from './tekstury.js';
import { BrylyPierscieni } from './bryly3D.js';
import { Rozbicia } from './rozbicia3D.js';
import { PIERSCIENIE } from '../../data/pierscienie.js';
import { doDysku } from '../../game/pierscienie/uklad.js';
import { RYSUJ_ZA, RYSUJ_PRZED } from './kolejnosc.js';
import { dolaczDoCiala } from '../glebiaCial.js';

/** Strojenie na żywo (hak narzędzi). `blisko` — od i do jakiej odległości od oka dysk narasta [m],
 * `mgla` — ile z niego zostaje przy oku, `otwarcie` — od jakiej wysokości nad warstwą dysk zaczyna i kończy ustępować bryłom [m]. */
export const DYSK_TUNE = { jasnosc: 1.2, ziarno: 0.8, odPlanety: 0.05, blisko: [13000, 52000], mgla: 0.03, otwarcie: [3000, 17000], zwin: [250000, 600000] };
const PLASTRY = 5, R_SLONCA = 7000000;
// miejsca plastrów: środki równych porcji rozkładu brył (suma trzech losowań), więc każdy niesie tyle samo materii
const MIEJSCA = [-0.43, -0.177, 0, 0.177, 0.43];

function siatkaDysku(P) {
  const seg = 720, k = 1 / Math.cos(Math.PI / seg), poz = [], idx = [], r = [P.od / P.R * 0.999, 1.7, 2, P.dokad / P.R * k * 1.0005];
  for (let i = 0; i <= seg; i++) { const a = i / seg * Math.PI * 2; for (const q of r) poz.push(Math.cos(a) * q, Math.sin(a) * q, 0); }
  const n = r.length;
  for (let i = 0; i < seg; i++) for (let j = 0; j < n - 1; j++) { const a = i * n + j; idx.push(a, a + 1, a + n, a + 1, a + n + 1, a + n); }
  return [poz, idx];
}
const SEG_BLISKO = 72, KROK_BLISKO = 1.55, OD_BLISKO = 40;
// przy dysku: siatka wokół rzutu oka, gęsta w środku, więc wierzchołki przy oku mają małe liczby
function siatkaBliska() {
  const seg = SEG_BLISKO, r = [0], poz = [0, 0, 0], idx = [];
  for (let q = OD_BLISKO; q < 7.5e7; q *= KROK_BLISKO) r.push(q);
  for (let j = 1; j < r.length; j++) for (let i = 0; i < seg; i++) { const a = i / seg * Math.PI * 2; poz.push(Math.cos(a) * r[j], Math.sin(a) * r[j], 0); }
  for (let i = 0; i < seg; i++) idx.push(0, 1 + i, 1 + (i + 1) % seg);
  for (let j = 1; j < r.length - 1; j++) for (let i = 0; i < seg; i++) { const a = 1 + (j - 1) * seg + i, b = 1 + (j - 1) * seg + (i + 1) % seg; idx.push(a, a + seg, b, b, a + seg, b + seg); }
  return [poz, idx];
}
function geometria([poz, idx], plastry) {
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(poz), 3)); g.setIndex(idx);
  g.setAttribute('iPlaster', new THREE.InterleavedBufferAttribute(plastry, 2, 0));
  g.instanceCount = 1; g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e9);
  return g;
}

class Dysk {
  constructor(P) {
    this.P = P;
    const w = PIERSCIENIE[P.id], t = teksturyProfilu(P.id);
    P.kat = Math.asin(Math.min(1, R_SLONCA / P.odlSlonca));
    P.Ld = [P.L[0] * P.e1[0] + P.L[1] * P.e1[1], P.L[0] * P.e2[0] + P.L[1] * P.e2[1], P.mu0];
    this.plastry = new THREE.InstancedInterleavedBuffer(new Float32Array(PLASTRY * 2), 2, 1);
    this.grupa = new THREE.Group(); this.grupa.name = `Pierscienie:${P.id}`;
    this.grupa.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(...P.e1), new THREE.Vector3(...P.e2), new THREE.Vector3(...P.n)));
    this.daleka = geometria(siatkaDysku(P), this.plastry); this.bliska = geometria(siatkaBliska(), this.plastry);
    this.siatki = [-1, 1].map((strona) => {
      const u = uniformyDysku();
      u.dyProfil.value = t.profil; u.dyPyl.value = t.pyl; u.dyLuki.value = teksturaLukow(w);
      if (w.luki.length) u.uDyLuki.value.set(...w.lukiPas.map((km) => (km - w.od) / (w.dokad - w.od)), silaLukow(w), 0);
      u.uDySlonce.value.set(P.Ld[0], P.Ld[1], P.Ld[2], P.kat);
      u.uDySiatka.value.w = strona;
      u.uDyWyglad.value.set(DYSK_TUNE.jasnosc, w.przodem, DYSK_TUNE.ziarno, DYSK_TUNE.odPlanety);
      const m = new THREE.Mesh(this.daleka, materialDysku(szumZiarna(), u));
      m.name = strona < 0 ? 'PierscienieZa' : 'PierscieniePrzed'; m.frustumCulled = false; m.renderOrder = strona < 0 ? RYSUJ_ZA : RYSUJ_PRZED; m.layers.set(0);
      this.grupa.add(m);
      return m;
    });
    dolaczDoCiala(P.id, this.siatki);   // z daleka dysk ma głębię swojej planety
    this._d = [0, 0, 0]; this._ile = 0; this._klucz = '';
  }
  klatka(oko) {
    const P = this.P, d = doDysku(P, oko.x, oko.y, oko.z, this._d), h = Math.abs(d[2]), r0 = Math.sqrt(d[0] * d[0] + d[1] * d[1]);
    const T = DYSK_TUNE, z = Math.min(1, Math.max(0, (T.zwin[1] - h) / (T.zwin[1] - T.zwin[0]))), pol = P.pol * z * z * (3 - 2 * z), N = pol > 0 ? PLASTRY : 1;
    const bliska = h < 2e6 && r0 < P.dokad * 1.4, geo = bliska ? this.bliska : this.daleka;
    // plastry od najdalszego od oka: po obu stronach oka mieszają się od tyłu do przodu
    if (N > 1) {
      const kol = MIEJSCA.map((m, i) => i).sort((a, b) => Math.abs(MIEJSCA[b] * pol - d[2]) - Math.abs(MIEJSCA[a] * pol - d[2])), klucz = kol.join();
      if (klucz !== this._klucz) {
        this._klucz = klucz;
        kol.forEach((i, q) => { this.plastry.array[q * 2] = MIEJSCA[i]; this.plastry.array[q * 2 + 1] = P.mu0 > 0 ? PLASTRY - 1 - i : i; });
        this.plastry.needsUpdate = true;
      }
    } else if (this._klucz !== '1') { this._klucz = '1'; this.plastry.array[0] = 0; this.plastry.array[1] = 0; this.plastry.needsUpdate = true; }
    this.daleka.instanceCount = this.bliska.instanceCount = N;
    const o = Math.min(1, Math.max(0, (T.otwarcie[1] - h + P.pol) / (T.otwarcie[1] - T.otwarcie[0]))), otw = o * o * (3 - 2 * o);
    // DZIURA POD OKIEM: plastry w środku roju zaczynają się kilka kilometrów dalej, a pół ekranu patrzy właśnie w to puste miejsce
    if (bliska) {
      const m = 1 + (T.mgla - 1) * otw, brzeg = BLISKI_BRZEG[0] + (60 - BLISKI_BRZEG[0]) * m, pion = h + pol * MIEJSCA[PLASTRY - 1], r = Math.sqrt(Math.max(0, brzeg * brzeg - pion * pion));
      const j = r > OD_BLISKO ? 1 + Math.floor(Math.log(r / OD_BLISKO) / Math.log(KROK_BLISKO)) : 0;
      this.bliska.setDrawRange(j ? SEG_BLISKO * 3 + (j - 1) * SEG_BLISKO * 6 : 0, Infinity);
    }
    const u0 = (r0 - P.od) / (P.dokad - P.od), mod = (x) => ((x % OKRES_SZUMU) + OKRES_SZUMU) % OKRES_SZUMU;
    // początek siatki: rzut oka na dysk albo środek planety (double w macierzy obiektu)
    const gu = bliska ? d[0] : 0, gv = bliska ? d[1] : 0;
    this.grupa.position.set(P.x + gu * P.e1[0] + gv * P.e2[0], P.y + gu * P.e1[1] + gv * P.e2[1], gu * P.e1[2] + gv * P.e2[2]);
    for (const m of this.siatki) {
      m.geometry = geo;
      const u = m.material.uniforms, s = u.uDySiatka.value;
      u.uDyOko.value.set(d[0], d[1], d[2], r0); u.uDyZakres.value.set(P.od, P.dokad, P.R, u0);
      s.x = bliska ? 1 : P.R; s.y = bliska ? 0 : -d[0]; s.z = bliska ? 0 : -d[1];
      u.uDyWarstwa.value.set(pol, N, T.blisko[0], T.blisko[1]);
      u.uDyWyglad.value.x = T.jasnosc; u.uDyWyglad.value.z = T.ziarno; u.uDyWyglad.value.w = T.odPlanety;
      u.uDySzum.value.set(mod(d[0]), mod(d[1]), 1 + (T.mgla - 1) * otw, pol / P.pol);
    }
    this.grupa.updateMatrixWorld();
    return h + Math.max(0, r0 - P.dokad, P.od - r0);
  }
}

export const Pierscienie3D = {
  dyski: [], bryly: null, rozbicia: null, tune: DYSK_TUNE, _gotowe: false, _cam: null, _dt: 0,
  stan() { return { dyski: this.dyski.length, gotowe: this._gotowe, bryly: this.bryly ? { ...this.bryly.stan } : null }; },

  /** lista — pierścienie w świecie (`pierscienieSwiata`), belt — pas asteroid gry (bank kształtów). Raz, przed rozgrzewką. */
  init(lista, belt) {
    if (this.dyski.length || !lista.length) return;
    lista.forEach((P, ip) => { P.ip = ip; });
    this.dyski = lista.map((P) => new Dysk(P));
    for (const D of this.dyski) { D.grupa.visible = false; Core3D.scene.add(D.grupa); }
    if (belt?.ready && belt.bank) { this.bryly = new BrylyPierscieni(belt); this.bryly.grupa.visible = false; Core3D.scene.add(this.bryly.grupa);
      this.rozbicia = new Rozbicia(belt.bank, this.bryly.mat, szumZiarna()); Core3D.scene.add(this.rozbicia.grupa); }
    Core3D.addFxStep({ name: 'pierscienie', update: () => this._krok() });
    const obiekty = () => {
      const o = [];
      for (const D of this.dyski) for (const g of [D.daleka, D.bliska]) for (const m of D.siatki) { const k = new THREE.Mesh(g, m.material); k.name = m.name; k.frustumCulled = false; o.push(k); }
      if (this.bryly) o.push(...this.bryly.siatki(), ...this.rozbicia.siatki());
      return o;
    };
    const w = Core3D.warmup?.add?.({ name: 'pierścienie planet', objects: obiekty, layer: 0, ortho: false, phase: 'loading', variant: WARIANT_INSTANCJI });
    const gotowe = () => { this._gotowe = true; };
    if (w?.promise?.then) w.promise.then(gotowe, gotowe); else gotowe();
  },

  /** Kamera klatki (kontrakt `t.cam`) i czas gry. */
  klatka(cam, dt) { this._cam = cam; this._dt += dt; },

  /** Zdarzenia brył z rdzenia (układ fizyki) i początek fizyki w scenie. */
  zdarzenia(lista, X, Y) {
    if (!this.bryly) return;
    for (const z of lista) {
      if (z.rodzaj === 'rozbicie') this.bryly.zgas(z.ip, z.k, z.i, z.j, z.m);
      if (z.rodzaj !== 'styk' || z.predkosc > 60) this.rozbicia.dodaj(z, X, Y);
    }
  },
  /** Reset sceny. */
  odNowa() { this.bryly?.wszystkieCale(); this.rozbicia?.wyczysc(); },

  _krok() {
    const c = this._cam;
    if (!c || !this._gotowe) return;
    let blisko = null, odl = Infinity;
    for (const D of this.dyski) { const o = D.klatka(c.position); D.grupa.visible = true; if (o < odl) { odl = o; blisko = D.P; } }
    const t = Core3D.composerTarget;
    if (this.bryly) this.bryly.klatka(odl < 70000 ? blisko : null, c, t.width, t.height, this._dt);
    if (this.rozbicia) this.rozbicia.klatka(c.position, t.height / 2 / Math.tan(c.fov * Math.PI / 360), this._dt);
    this._dt = 0;
  }
};
