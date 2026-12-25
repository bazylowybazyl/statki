import * as THREE from 'three/webgpu';
import { storage, texture, vec2 } from 'three/tsl';
import { requestFrame } from '../../harmonogram.js';
import { Partia } from './partia.js';
import { Podszycie } from './podszycie.js';
import { geometriaDrzewa } from './drzewa.js';
import { scalZakresy } from '../../zakresyWysylki.js';
import { DOM, GRUNT, ROZMIAR, PROGI, DRZEWA } from './kwartaly.js';
import { materialMiasta, cienZabudowy } from './material.js';
import { dachyTN } from './cienie.js';
import katalog from './katalog.json' with { type: 'json' };
import { POCZATKI, TROJKATY, wczytajModele } from './modele.js';
import { rezerwacje } from './teren.js';

// Przed pokazaniem ringu odczytujemy dokładnie tę mapę A, z której korzystają
// wierzchołki. Mapa CPU kolizji (rzadsza, także jej odbiorcy) pozostaje bez zmian.
export async function budujMiasto({ layout, maps, landmarks, domes, k7, uniforms, aktywne }) {
  const biblioteka = wczytajModele();
  while (!maps.ready && aktywne()) {
    maps.step();
    if (!maps.ready) await new Promise(requestFrame);
  }
  if (!aktywne()) { (await biblioteka).atlas.dispose(); return null; }
  const { w, h } = maps.current.size;
  const [raw, modele] = await Promise.all([maps.wysokosciPodlogi(), biblioteka]);
  const dachy = dachyTN(modele.dane, POCZATKI[1], TROJKATY[1] * 3, katalog);
  const worker = new Worker(new URL('./miasto.worker.js', import.meta.url), { type: 'module' });
  try {
    const plan = new Promise((resolve, reject) => {
      worker.onmessage = e => resolve(e.data);
      worker.onerror = e => reject(new Error('Plan Terra Novy — ' + e.message));
      worker.postMessage({ w, h, raw, dachy, L: layout.circumference, W: layout.floor.length, sektory: layout.sectors,
        zajete: rezerwacje(layout, landmarks, domes, k7) }, [raw.buffer, dachy.buffer]);
    });
    const p = await plan;
    if (!aktywne()) { modele.atlas.dispose(); return null; }
    return new MiastoTerraNovy(layout, uniforms, p, modele);
  } finally { worker.terminate(); }
}

function geometriaDomu(i) {
  const n = TROJKATY[i] * 3;
  const geo = new THREE.BufferGeometry(), adresy = new Float32Array(n * 3);
  for (let k = 0; k < n; k++) {
    adresy[k * 3] = POCZATKI[i] + k;
    adresy[k * 3 + 1] = n;
  }
  geo.setAttribute('position', new THREE.BufferAttribute(adresy, 3));
  return geo;
}

export class MiastoTerraNovy {
  constructor(layout, uniforms, p, biblioteka) {
    this.group = new THREE.Group();
    this.group.name = 'Terra Nova';
    this.layout = layout;
    this.mapa = new THREE.DataTexture(p.mapa, p.w, p.h);
    this.mapa.wrapS = THREE.RepeatWrapping;
    this.mapa.magFilter = THREE.LinearFilter;
    this.mapa.minFilter = THREE.LinearMipmapLinearFilter;
    this.mapa.generateMipmaps = true;
    this.mapa.needsUpdate = true;
    this.wezel = texture(this.mapa, vec2(0));
    const pola = p.cienie;
    this.cienie = new THREE.DataArrayTexture(pola.dane, pola.szer, pola.wys, pola.pasy);
    this.cienie.format = THREE.RedFormat;
    this.cienie.minFilter = this.cienie.magFilter = THREE.LinearFilter;
    this.cienie.needsUpdate = true;
    const wysokosc = texture(this.cienie, vec2(0));
    this.cien = (uv, kierunek, gora, h, wymiary) => cienZabudowy(wysokosc, pola.pasy, uv, kierunek, gora, h, wymiary);
    this.atlas = biblioteka.atlas;
    const a = new THREE.StorageBufferAttribute(biblioteka.dane, 4);
    this.modele = storage(a, 'vec4', a.count).toReadOnly().setName('tn2');
    const limity = [48000, 15000, 2600, 110000, 45000, 4700];
    const n = limity.reduce((s, limit, i) => s + limit * (i < 3 ? DOM : GRUNT), 0);
    const bufor = this.bufor = new THREE.StorageBufferAttribute(n / 4, 4);
    this.instancje = storage(bufor, 'vec4', bufor.count).toReadOnly().setName('tnInstancje');
    this.podszycie = new Podszycie(layout.circumference, this.instancje);
    const parametry = { u: uniforms, cienNa: this.cien, modele: this.modele, atlas: this.atlas, instancje: this.instancje, podszycie: this.podszycie };
    const dom = materialMiasta({ ...parametry, dom: true }), grunt = materialMiasta(parametry);
    const drzewa = materialMiasta({ ...parametry, drzewa: true });
    const sloty = new Uint32Array(p.stat.domy + p.stat.grunt + p.stat.drzewa);
    let od = 0;
    this.partie = [];
    const dodaj = (nazwa, g, m, krok) => {
      const limit = limity[this.partie.length];
      this.partie.push(new Partia(nazwa, g, m, krok, limit, bufor, od, sloty));
      od += krok * limit;
    };
    dodaj('bryly', geometriaDomu(0), dom, DOM);
    dodaj('tarasy', geometriaDomu(1), dom, DOM);
    dodaj('detal', geometriaDomu(2), dom, DOM);
    dodaj('grunt', new THREE.BoxGeometry().translate(0, 0, 0.5), grunt, GRUNT);
    dodaj('drzewa', geometriaDrzewa(false), drzewa, GRUNT);
    dodaj('korony', geometriaDrzewa(true), drzewa, GRUNT);
    this.meshes = this.partie.map(b => b.mesh);
    this.group.add(...this.meshes);
    const gpu = pola.dane.byteLength + biblioteka.dane.byteLength + (p.mapa.byteLength + this.atlas.image.width * this.atlas.image.height * 4) * 4 / 3;
    this.stats = { ...p.stat, gpuB: Math.ceil(gpu) + bufor.array.byteLength, widoczne: 0, lod: limity.map(() => 0), pominiete: 0 };
    this.stats.bajtyCPU += sloty.byteLength;
    this.stats.gpuB += this.podszycie.a.array.byteLength;
    for (const b of this.partie) {
      this.stats.bajtyCPU += b.numery.byteLength;
      const g = b.mesh.geometry;
      for (const k in g.attributes) this.stats.gpuB += g.attributes[k].array.byteLength;
      this.stats.gpuB += g.index?.array.byteLength || 0;
    }
    this.K = p.K;
    this.N = p.N;
    this.pasy = [];
    this.okno = new Float64Array(28).fill(Infinity);
    let offset = 0, numer = 0;
    for (let i = 0; i < p.K; i++) {
      const pas = [], kat = (i + 0.5) * 2 * Math.PI / p.K;
      const cos = Math.cos(kat), sin = Math.sin(kat);
      this.pasy.push(pas);
      for (let j = 0; j < p.N; j++) {
        const ind = (i * p.N + j) * (p.ilePasm + 1);
        const gora = p.indeks[ind];
        if (!gora) continue;
        const r = layout.radii.floorMid + gora / 2;
        const center = new THREE.Vector3(cos * r, sin * r, layout.z.botIn + (j + 0.5) * p.W / p.N);
        const kula = new THREE.Sphere(center, Math.sqrt(390 ** 2 + (gora / 2) ** 2) + 145);
        const dane = new Array(p.ilePasm);
        for (let k = 0; k < p.ilePasm; k++) {
          const n = p.indeks[ind + k + 1];
          if (n) {
            dane[k] = p.dane.subarray(offset, offset + n);
            dane[k].numer = numer;
            dane[k].partia = null;
            dane[k].zostaje = false;
            numer += n / (k < ROZMIAR.length ? DOM : GRUNT);
            offset += n;
          }
        }
        pas.push({ kula, dane, korony: false, progi: 0.93 + 0.14 * ((i * 13 + j * 7) % 17) / 16, lod: new Int8Array(4).fill(-1) });
      }
    }
  }

  setHide(arcs) {
    this.ukryte = arcs;
    this.okno.fill(Infinity);
  }

  update(oko, katPiksela, frustum) {
    const px = 1 / Math.max(1e-6, katPiksela);
    const ostatnie = this.okno;
    const R = this.layout.radii.floorMid, K = this.K;
    const ro = Math.sqrt(oko.x * oko.x + oko.y * oko.y);
    // Zapas kuli to 145 m. Przy dachu reagujemy na każdy duży ruch.
    // W locie wzdłuż wstęgi dopiero po 2,5% wysokości, najwyżej po 76 m.
    // Sprawdzamy faktyczną odległość od ostatniego wyboru, niezależnie od osi.
    const zapas = Math.min(76, Math.max(12, (ro - R) * 0.025));
    const dx = oko.x - ostatnie[0], dy = oko.y - ostatnie[1], dz = oko.z - ostatnie[2];
    let zmiana = dx * dx + dy * dy + dz * dz > zapas * zapas
      || Math.abs(px - ostatnie[3]) > 0.005 * px;
    for (let i = 0; i < 6 && !zmiana; i++) {
      const f = frustum.planes[i], k = 4 + 4 * i;
      if (Math.abs(f.normal.x - ostatnie[k]) + Math.abs(f.normal.y - ostatnie[k + 1])
          + Math.abs(f.normal.z - ostatnie[k + 2]) > 0.003 || Math.abs(f.constant - ostatnie[k + 3]) > 105) zmiana = true;
    }
    if (!zmiana) return;
    ostatnie[0] = oko.x; ostatnie[1] = oko.y; ostatnie[2] = oko.z; ostatnie[3] = px;
    for (let i = 0; i < 6; i++) {
      const f = frustum.planes[i], k = 4 + 4 * i;
      ostatnie[k] = f.normal.x; ostatnie[k + 1] = f.normal.y;
      ostatnie[k + 2] = f.normal.z; ostatnie[k + 3] = f.constant;
    }
    const a = Math.atan2(oko.y, oko.x) / (Math.PI * 2);
    const bazowy = Math.floor(a * K) + K;
    // Styczne do walca od strony oka i szczytu najwyższej wieży.
    const doHoryzontu = Math.acos(Math.min(1, R / Math.max(1, ro))) + Math.acos(R / (R + this.layout.wallHeight));
    const ile = Math.min(Math.ceil(K * doHoryzontu / Math.PI) + 4, K);
    const partie = this.partie;
    for (let i = 0; i < partie.length; i++) partie[i].zacznij();
    for (let k = 0; k < ile; k++) {
      const i = (bazowy + (k & 1 ? -(k + 1) / 2 : k / 2)) % K;
      const pas = this.pasy[i];
      if (this.ukryte) {
        const theta = (i + 0.5) * 2 * Math.PI / K;
        let ukryty = false;
        for (let j = 0; j < this.ukryte.length; j++) {
          const a = this.ukryte[j];
          if (theta >= a.theta0 && theta <= a.theta1) { ukryty = true; break; }
        }
        if (ukryty) continue;
      }
      for (let j = 0; j < pas.length; j++) {
        const p = pas[j];
        if (!frustum.intersectsSphere(p.kula)) continue;
        const d = oko.distanceTo(p.kula.center);
        const skala = px / Math.max(d, 70);
        const serie = p.dane;
        for (let q = 0; q < ROZMIAR.length; q++) {
          if (!serie[q]) continue;
          const bok = ROZMIAR[q] * skala * p.progi;
          const poprzedni = p.lod[q];
          const lod = bok > (poprzedni === 2 ? 72 : 87) ? 2 : bok > (poprzedni >= 1 ? 17 : 20) ? 1
            : bok > (poprzedni >= 0 ? 2.45 : 2.8) ? 0 : -1;
          p.lod[q] = lod;
          if (lod >= 0) {
            let l = lod;
            while (l >= 0 && !partie[l].dopisz(serie[q])) l--;
            if (l < 0) partie[0].pominiete += serie[q].length / DOM;
          }
        }
        const rozdzielczosc = skala * p.progi;
        p.korony = rozdzielczosc > (p.korony ? 1.12 : 1.32);
        for (let q = 0; q < PROGI.length && PROGI[q] <= rozdzielczosc; q++) {
          const grunt = serie[ROZMIAR.length + q], drzewa = serie[DRZEWA + q];
          if (grunt && !partie[3].dopisz(grunt)) partie[3].pominiete += grunt.length / GRUNT;
          if (drzewa && !(p.korony && partie[5].dopisz(drzewa)) && !partie[4].dopisz(drzewa)) partie[4].pominiete += drzewa.length / GRUNT;
        }
      }
    }
    const poprzednio = partie[5].n;
    for (let i = 0; i < partie.length; i++) partie[i].zwolnij();
    this.stats.pominiete = 0;
    for (let i = 0; i < partie.length; i++) {
      this.stats.lod[i] = partie[i].zakoncz();
      this.stats.pominiete += partie[i].pominiete;
    }
    this.podszycie.aktualizuj(partie[5], poprzednio);
    if (scalZakresy(this.bufor, 2048)) this.bufor.needsUpdate = true;
    this.stats.widoczne = this.stats.lod[0] + this.stats.lod[1] + this.stats.lod[2];
  }

  dispose() {
    for (const m of this.meshes) m.geometry.dispose();
    this.meshes[0].material.dispose();
    this.meshes[3].material.dispose();
    this.meshes[4].material.dispose();
    this.instancje.dispose();
    this.podszycie.indeks.dispose();
    this.modele.dispose();
    this.atlas.dispose();
    this.mapa.dispose();
    this.cienie.dispose();
  }
}
