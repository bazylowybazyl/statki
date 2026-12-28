// Wieże Iron Skulla są całymi obiektami w GLB kadłuba. Przy ładowaniu odzyskujemy
// układ węzła, oddzielamy stalowe lufy od maski i zachowujemy trzy malowania obudowy.
import { Color } from 'three/webgpu';
import { SHIP3D_MAT as M, SHIP3D_MAT_COUNT } from '../ships3d/meshBuilder3D.js';
import { WeaponGlbPart } from '../ships3d/weapons/weaponGlb.js';
import { PALETA_WIEZ_TN } from '../ships3d/weapons/wiezeTN.js';
import { PALETA_WIEZ_OLIMPA } from '../ships3d/weapons/wiezeMarsa.js';
import { wiezeModelu } from '../../okrety-szkielet/walka/gniazda.js';

// Numery malowań wg sufiksu nazwy węzła (001, 002, …). Pierwsza wieża danego
// malowania daje wspólną siatkę. Wymiary tulei w jednostkach lokalnych GLB.
const WIEZE = {
  pirateRipper: { lakier: [0, 1, 2, 1], od: 60, promien: 10.6, odrzut: 14, powrot: 0.48,
    farby: ['piratCzerwonyCiemny', 'piratBialy', 'piratPancerzJasny'] },
  pirateFang: { lakier: [0, 0, 1, 1, 2, 0, 0, 2], od: 16, promien: 3.16, odrzut: 4, powrot: 0.21,
    farby: ['piratBialy', 'piratCzerwonyCiemny', 'piratPancerzJasny'] }
};

// W palecie materiału wież farby pirackie stoją za farbami wież Terra Novy i „Olimpa” (wieze3D.js).
const POCZATEK_FARB = SHIP3D_MAT_COUNT + PALETA_WIEZ_TN.length + PALETA_WIEZ_OLIMPA.length;

export function paletaPiracka(d) {
  return d?.glb.partie.map(({ material }) => {
    const p = material.pbrMetallicRoughness;
    return { color: new Color().fromArray(p.baseColorFactor), metal: p.metallicFactor ?? 1,
      rough: p.roughnessFactor ?? 1, seams: 0, emissive: 0, power: 0 };
  });
}

function czesc() {
  return { position: [], normal: [], mat: [], index: [], numery: new Map() };
}

function geometria(c) {
  const n = c.mat.length;
  return new WeaponGlbPart({
    position: Float32Array.from(c.position), normal: Float32Array.from(c.normal), mat: Float32Array.from(c.mat),
    index: Uint16Array.from(c.index), uv: new Float32Array(2 * n), ao: new Float32Array(n).fill(1),
    vertexCount: n, triangleCount: c.index.length / 3
  });
}

// Zasięg tulei obejmuje pierścienie i hamulec wylotowy. Maska jest z blachy pancernej.
function nrLufy(v, m, opis) {
  if (v.x < opis.od - 0.001) return -1;
  const z = v.z - m.trunnion[1];
  for (let k = 0; k < m.barrels.length; k++) {
    const y = v.y - m.barrels[k][0];
    if (y * y + z * z <= (opis.promien + 0.001) ** 2) return k;
  }
  return -1;
}

function wierzcholek(p, i, w) {
  // Zdejmujemy też obrót mocowania. Dawcą wspólnej obudowy może być dolna wieża.
  const j = i * 3, x = p.pos[j] - w.p[0], y = (p.pos[j + 1] - w.p[1]) * w.gora;
  const ny = p.nor[j + 1] * w.gora;
  const c = Math.cos(w.yaw0), s = Math.sin(w.yaw0);
  return { x: (c * x + s * y) / w.skala, y: (c * y - s * x) / w.skala, z: (p.pos[j + 2] - w.p[2]) * w.gora / w.skala,
    nx: c * p.nor[j] + s * ny, ny: c * ny - s * p.nor[j], nz: p.nor[j + 2] * w.gora };
}

export function wiezaPiracka(d, model) {
  const opis = WIEZE[model.family];
  if (!d || !opis) return null;
  const wariant = new Uint8Array(d.M.n), zrodla = [], obudowy = [], lufa = czesc();
  for (const w of wiezeModelu(d)) {
    if (w.rodzina !== model.family) continue;
    const nr = opis.lakier[Number(w.nazwa.slice(-3)) - 1];
    wariant[w.o] = nr;
    if (obudowy[nr]) continue;
    obudowy[nr] = czesc();
    zrodla[w.o] = w;
  }
  if (!obudowy.length) return null;
  for (let mat = 0; mat < d.glb.partie.length; mat++) {
    // „stal” to nity na masce. Same lufy są ze „stalCiemna”, szczeliny hamulców z „maszynownia”.
    const p = d.glb.partie[mat], idx = p.idxP0, stal = /^(stalCiemna|maszynownia)$/.test(p.material.name);
    const punkty = new Map();
    for (let t = 0; t < idx.length; t += 3) {
      const o = p.obj[idx[t]], w = zrodla[o];
      if (!w) continue;
      const nr = wariant[o];
      for (let j = t; j < t + 3; j++) {
        const i = idx[j];
        if (punkty.has(i)) continue;
        const v = wierzcholek(p, i, w);
        v.lufa = stal ? nrLufy(v, model, opis) : -1;
        punkty.set(i, v);
      }
      const k = punkty.get(idx[t]).lufa;
      const ruchoma = k >= 0 && punkty.get(idx[t + 1]).lufa === k && punkty.get(idx[t + 2]).lufa === k;
      // Jedna geometria na wszystkie lufy obu burt i wszystkich malowań danej rodziny.
      if (ruchoma && (k !== 0 || nr !== 0)) continue;
      const cel = ruchoma ? lufa : obudowy[nr];
      for (let j = t; j < t + 3; j++) {
        const i = idx[j], v = punkty.get(i);
        let a = cel.numery.get(v);
        if (a === undefined) {
          a = cel.mat.length;
          cel.numery.set(v, a);
          if (ruchoma) cel.position.push(v.x - model.trunnion[0], v.y - model.barrels[k][0], v.z - model.trunnion[1]);
          else cel.position.push(v.x, v.y, v.z);
          cel.normal.push(v.nx, v.ny, v.nz);
          cel.mat.push(POCZATEK_FARB + mat);
        }
        cel.index.push(a);
      }
    }
  }
  return { ...model, source: 'glb', wariant, odrzut: opis.odrzut, powrot: opis.powrot,
    parts: { obudowy: obudowy.map(geometria), barrel: geometria(lufa) } };
}

// Z daleka pozostaje sylwetka budowniczego z farbą tej samej barbety.
export function dalekaPiracka(d, model, bliska) {
  const slot = nazwa => POCZATEK_FARB + d.glb.partie.findIndex(p => p.material.name === nazwa);
  const stal = slot('stalCiemna'), dach = slot('piratBialy');
  const obudowy = WIEZE[model.family].farby.map((farba, nr) => {
    const g = model.parts.housing.build(), pas = slot(farba);
    for (let i = 0; i < g.mat.length; i++) {
      g.mat[i] = g.mat[i] === M.PANEL || nr === 2 ? pas : g.mat[i] === M.BRIGHT ? dach : stal;
    }
    g.ao = new Float32Array(g.vertexCount).fill(1);
    return new WeaponGlbPart(g);
  });
  return { ...bliska, lod: 1, source: 'builder', parts: { ...model.parts, obudowy } };
}

// Po strzale lufa szybko cofa się w tuleję, potem hamuje przy powrocie do przodu.
export function odrzutLufy(m, czas) {
  if (czas <= 0 || czas >= m.powrot) return 0;
  const u = czas / m.powrot;
  return m.odrzut * (u < 0.13 ? 1 - (1 - u / 0.13) ** 2 : ((1 - u) / 0.87) ** 2);
}
