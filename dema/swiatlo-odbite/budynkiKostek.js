// BUDYNKI DO SIATKI KOSTEK: osobne partie z samymi budynkami, które leżą w układanym poziomie siatki. Obraz gry odrzuca budynki za kamerą,
// a siatka potrzebuje też tych, których nie widać, więc bierze je z pełnej listy partii (`P.zrodlo` w `dema/budowa-miasta/budynki3D.js`).
//
// AGENT: kostek z samego modelu, wspólnych dla wszystkich jego egzemplarzy, nie da się użyć bez straty: okna, szyldy i ich barwy materiał losuje
// z ziarna budynku, więc wspólne kostki rzucałyby na ulicę światło nie z tych okien, które widać. Dlatego rysuje się prawdziwy materiał.
import * as THREE from 'three/webgpu';
import { WOKSELE } from './siatka.js';

const POLA = ['iBmA', 'iBmB', 'iBmC'];

/**
 * @param {{ partie: Map }} budynki uchwyt budynków strony budowy
 * Zwraca { grupa, ustaw(p, blisko, wszystkie), stats }. Grupa jest ukryta; odsłania ją rysunek do siatki.
 */
export function utworzBudynkiKostek(budynki) {
  const grupa = new THREE.Group(), kopie = new Map(), stats = { budynkow: 0, wszystkich: 0, partii: 0 };
  grupa.name = 'światło odbite: budynki do kostek'; grupa.visible = false;

  /** Kopia partii `Z` z własnymi rekordami na `n` budynków. Geometria i materiał są te same, więc karta nie buduje niczego od nowa. */
  function kopia(klucz, Z, n) {
    const ig0 = Z.pa.mesh.geometry, rek = Z.pa.rek;
    let K = kopie.get(klucz);
    if (!K || K.zrodlo !== ig0 || K.cap < n) {
      if (K) grupa.remove(K.mesh);
      const cap = Math.max(8, Math.ceil(n * 1.5)), ig = new THREE.InstancedBufferGeometry(), dane = new Float32Array(cap * rek), bufor = new THREE.InstancedInterleavedBuffer(dane, rek, 1);
      for (const [k, a] of Object.entries(ig0.attributes)) ig.setAttribute(k, POLA.includes(k) ? new THREE.InterleavedBufferAttribute(bufor, a.itemSize, a.offset) : a);
      ig.setIndex(ig0.index); ig.instanceCount = 0;
      const mesh = new THREE.Mesh(ig, Z.pa.mesh.material);
      mesh.name = `kostki: ${Z.pa.mesh.name}`; mesh.frustumCulled = false; mesh.castShadow = false; mesh.receiveShadow = Z.pa.mesh.receiveShadow; mesh.userData = Z.pa.mesh.userData;
      grupa.add(mesh);
      kopie.set(klucz, K = { mesh, ig, dane, bufor, cap, zrodlo: ig0 });
    }
    K.mesh.material = Z.pa.mesh.material;
    K.ig.setDrawRange(ig0.drawRange.start, ig0.drawRange.count);      // przy nowym szkle ściany kończą się przed szybami
    return K;
  }
  /** Promień rzutu modelu od jego początku, z zapasem na budynek wygięty po łuku ulicy. */
  function promien(P) {
    if (P.geo.boundingBox === null) P.geo.computeBoundingBox();
    const b = P.geo.boundingBox;
    return Math.hypot(Math.max(-b.min.x, b.max.x), Math.max(-b.min.y, b.max.y)) * 1.3 + 2;
  }
  /** Wybiera budynki dla poziomu `p` = [x0, y0, z0, bok]; `blisko` — modele z bliska zamiast brył dalekich; `wszystkie` — bez wybierania. */
  function ustaw(p, blisko, wszystkie = false) {
    const szer = WOKSELE.BOK * p[3];
    stats.budynkow = stats.wszystkich = stats.partii = 0;
    for (const K of kopie.values()) K.mesh.visible = false;
    for (const [nazwa, P] of budynki.partie) {
      const n = P.nZr || 0, d = P.zrodlo, rek = P.pa.rek;
      if (!n || !d) continue;
      const Z = blisko && P.bliska ? P.bliska : P, r = promien(P);
      if (Z.pa.rek !== rek) throw new Error(`budynki do kostek: ${nazwa} ma rekord ${Z.pa.rek}, a lista ${rek}`);
      const w = (o) => wszystkie || d[o] > p[0] - r && d[o] < p[0] + szer + r && d[o + 1] > p[1] - r && d[o + 1] < p[1] + szer + r;
      let ile = 0;
      for (let i = 0; i < n; i++) if (w(i * rek)) ile++;
      stats.wszystkich += n;
      if (!ile) continue;
      const K = kopia(nazwa + (Z === P ? '' : ' (z bliska)'), Z, ile);
      let k = 0;
      for (let i = 0; i < n; i++) { const o = i * rek; if (w(o)) { K.dane.set(d.subarray(o, o + rek), k * rek); k++; } }
      K.bufor.needsUpdate = true; K.ig.instanceCount = k; K.mesh.visible = true;
      stats.budynkow += k; stats.partii++;
    }
  }
  return { grupa, ustaw, stats };
}

/**
 * Szyby i para budynku to osobne siatki na rekordach jego partii. Gdy partia rośnie, miasto podmienia im bufor w tej samej geometrii (`synchSiatke` w
 * `dema/budowa-miasta/budynki3D.js`), a three r183 tego nie widzi, bo `InterleavedBufferAttribute` nie ma numeru: rysuje ze starego, za małego bufora i karta
 * odrzuca całą klatkę („Instance range … requires a larger buffer”). Zwrócona funkcja, wołana przed rysunkiem, daje takiej siatce nową geometrię.
 * AGENT: do usunięcia, gdy miasto zrobi to u siebie.
 */
export function utworzOdswiezanieSzyb(budynki) {
  const bufory = new WeakMap();
  return () => {
    for (const P of budynki.partie.values()) for (const pa of [P.pa, P.bliska?.pa, P.tuz?.pa]) for (const S of [pa?.szyby, pa?.para]) {
      if (!S || bufory.get(S) === S.bufor) continue;
      const g = new THREE.InstancedBufferGeometry();
      for (const [k, a] of Object.entries(S.ig.attributes)) g.setAttribute(k, a);
      g.setIndex(S.ig.index); g.setDrawRange(S.ig.drawRange.start, S.ig.drawRange.count); g.instanceCount = S.ig.instanceCount;
      S.ig = S.mesh.geometry = g; bufory.set(S, S.bufor);
    }
  };
}
