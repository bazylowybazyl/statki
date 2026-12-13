// Budowa miasta — GRUNT W KAWAŁKACH: siatka kawałka 1 km = dane dróg (`gruntMiasta` z planu ręcznego city buildera)
// + płyty i wypełnienia stref leżących w tym kawałku (`gruntStrefy`). Po poleceniu przebudowują się tylko kawałki
// brudne (drogi zmienione w nich albo strefa dodana / usunięta); nowa geometria ma ten sam układ atrybutów — bez
// nowego pipeline'u. Jeden materiał gruntu (`gruntMiasta3D.js`).
import * as THREE from 'three/webgpu';
import { scalKawalki } from '../../src/game/cityBuilder/miastoBudowy.js';

export function utworzGrunt({ material }) {
  const grupa = new THREE.Group();
  grupa.name = 'budowa: grunt';
  const drogi = new Map();          // 'ix,iy' → [kawałki dróg]
  const strefy = new Map();         // klucz strefy → [kawałki]
  const strefyKawalka = new Map();  // 'ix,iy' → Set(klucz)
  const siatki = new Map();         // 'warstwa|ix,iy' → Mesh
  const liczby = { przebudowy: 0, kawalki: 0, trojkaty: 0, ostatniaMs: 0 };

  const kl = (k) => `${k.ix},${k.iy}`;

  /** Dane dróg dla kawałków `klucze` (pozostałe kawałki z wyniku `gruntMiasta` — pomijane: w oknie bywają niepełne). */
  function ustawDrogi(kawalki, klucze) {
    const zb = new Set(klucze);
    for (const k of klucze) drogi.set(k, []);
    for (const k of kawalki) { const key = kl(k); if (zb.has(key)) drogi.get(key).push(k); }
  }

  /** Kawałki strefy (null — usunięcie). Zwraca klucze kawałków, które trzeba przebudować. */
  function ustawStrefe(klucz, kawalki) {
    const brudne = new Set();
    const stare = strefy.get(klucz);
    if (stare) for (const k of stare) { const key = kl(k); brudne.add(key); strefyKawalka.get(key)?.delete(klucz); }
    if (kawalki && kawalki.length) {
      strefy.set(klucz, kawalki);
      for (const k of kawalki) {
        const key = kl(k);
        brudne.add(key);
        if (!strefyKawalka.has(key)) strefyKawalka.set(key, new Set());
        strefyKawalka.get(key).add(klucz);
      }
    } else strefy.delete(klucz);
    return [...brudne];
  }

  function geometria(k) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(k.pozycje, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(k.normalne, 3));
    g.setAttribute('pow', new THREE.BufferAttribute(k.pow, 4));
    g.setAttribute('noc', new THREE.BufferAttribute(k.noc, 4));
    g.setIndex(new THREE.BufferAttribute(k.indeksy, 1));
    g.computeBoundingSphere();
    g.computeBoundingBox();
    return g;
  }

  /** Przebudowa siatek kawałków `klucze` (obie warstwy). */
  function przebuduj(klucze) {
    const t0 = performance.now();
    for (const key of new Set(klucze)) {
      const lista = [...(drogi.get(key) || [])];
      for (const s of strefyKawalka.get(key) || []) for (const k of strefy.get(s) || []) if (kl(k) === key) lista.push(k);
      const scalone = scalKawalki(lista);
      const warstwy = new Set(['grunt', 'estakady']);
      for (const k of scalone) {
        warstwy.delete(k.warstwa);
        const sk = `${k.warstwa}|${key}`;
        let m = siatki.get(sk);
        const g = geometria(k);
        if (m) { m.geometry.dispose(); m.geometry = g; m.visible = true; }
        else {
          m = new THREE.Mesh(g, material);
          m.name = `grunt ${sk}`;
          m.position.set(k.ox, k.oy, 0);
          m.receiveShadow = true;
          m.castShadow = k.warstwa === 'estakady';
          m.matrixAutoUpdate = false;
          m.updateMatrix();
          m.updateMatrixWorld(true);
          grupa.add(m);
          siatki.set(sk, m);
        }
      }
      for (const w of warstwy) { const m = siatki.get(`${w}|${key}`); if (m) m.visible = false; }
      liczby.kawalki++;
    }
    liczby.przebudowy++;
    liczby.ostatniaMs = +(performance.now() - t0).toFixed(1);
    let tr = 0;
    for (const m of siatki.values()) if (m.visible && m.geometry.index) tr += m.geometry.index.count / 3;
    liczby.trojkaty = tr;
  }

  return {
    grupa, ustawDrogi, ustawStrefe, przebuduj, siatki,
    get rewizja() { return liczby.przebudowy; },
    stats: () => ({ ...liczby, siatki: siatki.size, strefy: strefy.size })
  };
}
