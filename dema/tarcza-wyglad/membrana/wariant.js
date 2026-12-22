// dema/tarcza-wyglad/membrana/wariant.js — WARIANT „DRGAJĄCA MEMBRANA”: pole jest napiętą błoną. Trafienie pobudza jej mody własne,
// a pył zbiera się na liniach węzłowych (figury Chladniego). Stan drgań liczy strona (`stan.js`), obraz jeden graf TSL (`graf.js`).
import * as THREE from 'three/webgpu';
import { siatkaPola } from '../pole.js';
import { binPunktu } from '../../../src/okrety-szkielet/tarcze/ksztalt.js';
import { StanMembrany, SLOTY, SLOWA, KLASY } from './stan.js';
import { utworzGraf } from './graf.js';
import { utworzPyl } from './pyl.js';

export function utworz(ctx) {
  const { K } = ctx, stan = new StanMembrany(K, ctx.los), g = utworzGraf({ K, barwa: ctx.barwa }), { U, M } = g;
  const siatkaS = new THREE.Mesh(siatkaPola(K, 128), g.mS), siatkaD = new THREE.Mesh(siatkaPola(K, 72), g.mD);
  const pyl = utworzPyl({ K, graf: g });
  siatkaS.name = 'membrana'; siatkaD.name = 'membrana (DIST)'; siatkaS.renderOrder = 2;
  // teksel atlasu ścian (z pasem) → bin rdzenia
  const zBinu = new Int32Array(6 * M * M), u = [0, 0, 0];
  for (let f = 0, k = 0; f < 6; f++) for (let j = 0; j < M; j++) for (let i = 0; i < M; i++, k++) {
    const a = f >> 1; u[a] = f & 1 ? -1 : 1; u[(a + 1) % 3] = -1 + (i - 0.5) * 2 / K.N; u[(a + 2) % 3] = -1 + (j - 0.5) * 2 / K.N;
    zBinu[k] = binPunktu(K, K.c[0] + u[0] * K.e[0], K.c[1] + u[1] * K.e[1], K.c[2] + u[2] * K.e[2]);
  }
  function wgrajBiny() {
    if (!stan.zmianaTex) return;
    stan.zmianaTex = false;
    const D = g.dane, C = stan.cieplo, Z = stan.dziura;
    for (let k = 0; k < zBinu.length; k++) { const b = zBinu[k]; D[k * 2] = Z[b] * 255; D[k * 2 + 1] = Math.min(1, C[b] / 1.5) * 255; }
    g.texB.needsUpdate = true;
  }
  let slabe = 0, czas = 0;
  /** Grająca błona oświetla kadłub pod sobą: figury ciężkich trafień i rakiet (lekkie mają sam błysk). */
  function oswietl(czerw) {
    for (let i = 0, n = 0; i < stan.s.length && n < 6; i++) {
      const f = stan.s[i], k = KLASY[f.klasa], j = f.klasa ? Math.min(1.2, f.e) * k.moc * (0.85 + 0.15 * Math.cos(f.omega * f.wiek)) * Math.min(1, f.wiek * 6) : 0;
      if (j < 0.04) continue;
      n++; ctx.swiatlo(f.x, f.y, f.z, (0.22 + 0.78 * czerw) * j, (0.42 - 0.24 * czerw) * j, (1 - 0.9 * czerw) * j, f.R * 1.3);
    }
  }
  const V2 = new THREE.Vector2();
  return {
    instancje: true, siatki: [siatkaS, pyl.siatka], siatkiDist: [siatkaD],
    trafienie(t) {
      const f = stan.trafienie(t, slabe), k = t.klasa, seria = 1 / (1 + 0.25 * f.serie), c = slabe > 0.02 ? 0.35 : 1;
      ctx.blysk(t.x, t.y, t.z, 1, 0.55 + 0.25 * c, 0.3 + 0.45 * c, (k === 0 ? 1.0 : k === 1 ? 3.8 : 8) * seria, KLASY[k].R * (k === 0 ? 1.6 : 1.5), k === 0 ? 0.1 : k === 1 ? 0.22 : 0.42);
    },
    pekniecie(p) {
      stan.pekniecie(p);
      ctx.blysk(p.x, p.y, p.z, 1, 0.62, 0.34, 9, 1100, 0.55);
    },
    czysc() { stan.czysc(); wgrajBiny(); siatkaS.visible = siatkaD.visible = false; pyl.ustaw(0); },
    klatka(dt, S) {
      slabe = S.slabe; czas = S.czas;
      const zywy = stan.krok(dt, S);
      wgrajBiny();
      siatkaS.visible = siatkaD.visible = zywy;
      if (!zywy) { pyl.ustaw(0); return false; }
      U.nS.value = stan.zapisz(g.stan); U.nU.value = stan.zapiszUderzenia(g.stan, SLOTY * SLOWA); pyl.ustaw(U.nU.value);
      U.czas.value = S.czas % 3600; U.slabe.value = S.slabe; U.czerw.value = Math.min(1, S.slabe * 3.4); oswietl(U.czerw.value); stan.zapiszCalePole(U);
      const cam = ctx.Core3D.cameraPersp, b = ctx.renderer.getDrawingBufferSize(V2);
      U.px.value = 2 * Math.tan((cam?.isPerspectiveCamera ? cam.fov : 50) * Math.PI / 360) / Math.max(1, b.y);
      return true;
    },
    stat: () => ({ czas, figury: stan.nS, uderzenia: stan.nUz, cieplo: +stan.cieploMax.toFixed(2), biny: stan.dziur })
  };
}
