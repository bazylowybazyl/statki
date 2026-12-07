// Wypełnienia między budynkami — OBRAZ PROPÓW (strona złożonego miasta, `dema/miasto-razem.html`; plan i nawierzchnie:
// `src/game/cityPlan/wypelnienia.js`). Propy zestawu z generatora w Blenderze (`dema/propy-miasta`, styl neon: drzewa,
// urządzenia placów zabaw, ławki, latarnie z pierścieniem, fontanny, altany, ludzie) jako partie instancji: Mesh +
// `InstancedBufferGeometry` na węzeł `prop__*` (pułapka 24), rekord `REKORD` w jednym `InstancedInterleavedBuffer`
// (pułapka 42), JEDEN materiał propów (`dema/propy-miasta/material.js`, graf raz) — bez lamp analitycznych (nocą
// świecą oprawy, grunt pod miejscami dostaje plamę światła z warstwy gruntu).
//
// OKNO wokół kamery: strona podaje środek widocznego gruntu, pół przekątnej kadru [m] i zoom [px/m]; partie wypełniają
// się propami w kole okna (kratka `komorka` m, klucze posortowane — zakres wiersza wyszukiwaniem binarnym) tylko przy
// wyjściu kadru z okna, dużej zmianie zoomu albo zmianie pasma szczegółu. Prop rysuje się od zoomu, przy którym ma
// ≥ `pikselMin` px (rzut albo wysokość w pochylonym kadrze); drzewa poniżej `zoomLodDrzew` — bryła korony (20 trójkątów,
// materiał liści) zamiast modelu (~470 trójkątów).
import * as THREE from 'three/webgpu';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { REKORD, utworzMaterial, utworzUniformy, wczytajTabele } from '../propy-miasta/material.js';

/** Nastawy obrazu. */
export const WYPELNIENIA_OBRAZ = Object.freeze({
  pikselMin: 3,          // prop od zoomu, przy którym jego rozmiar ≥ tyle px
  zoomLodDrzew: 1.0,     // [px/m] poniżej — drzewa jako bryła korony
  rMaks: 7000,           // najdalszy promień okna [m]
  zapas: 1.3,            // okno = pół przekątnej kadru × zapas
  komorka: 200,          // kratka przestrzenna [m]
  idLisci: 14            // id materiału liści zestawu (bryła korony)
});

/** Zestaw propów stylu: { manifest, geometrie: Map(nazwa węzła → geometria w układzie Blendera, +Z góra) }. */
export async function wczytajZestawPropow(styl = 'neon', uwaga = () => {}) {
  const baza = `/dema/propy-miasta/modele/propy-${styl}`;
  const odp = await fetch(`${baza}.json`);
  if (!odp.ok) throw new Error(`brak ${baza}.json (HTTP ${odp.status})`);
  const manifest = await odp.json();
  const gltf = await new GLTFLoader().loadAsync(`${baza}.glb`);
  const geometrie = new Map();
  gltf.scene.updateMatrixWorld(true);
  gltf.scene.traverse((o) => {
    if (!o.isMesh) return;
    const g = o.geometry.clone();
    g.applyMatrix4(o.matrixWorld);
    g.rotateX(Math.PI / 2);                      // glTF (+Y góra) → układ Blendera (+Z góra), jak strona propów
    if (!g.getAttribute('color')) uwaga(`propy ${styl}: ${o.name} bez COLOR_0`);
    if (!g.getAttribute('uv')) g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(g.getAttribute('position').count * 2), 2));
    geometrie.set(o.name, g);
  });
  return { manifest, geometrie };
}

/** Bryła korony drzewa (dwudziestościan, normalne płaskie) w obrysie korony z manifestu; COLOR_0 = liście. */
function brylaKorony(wpis, idLisci) {
  const g = new THREE.IcosahedronGeometry(1, 0);
  const mn = wpis.rzut?.min || [-2.5, -2.5], mx = wpis.rzut?.max || [2.5, 2.5], h = wpis.wysokosc || 7;
  const rz = h * 0.34;
  g.scale(((mx[0] - mn[0]) / 2) * 0.92, ((mx[1] - mn[1]) / 2) * 0.92, rz);
  g.translate((mn[0] + mx[0]) / 2, (mn[1] + mx[1]) / 2, h - rz);
  const n = g.getAttribute('position').count;
  const c = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) { c[i * 4] = 0.5; c[i * 4 + 1] = idLisci / 15; }
  g.setAttribute('color', new THREE.Float32BufferAttribute(c, 4));
  if (!g.getAttribute('uv')) g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(n * 2), 2));
  return g;
}

const odcienZZiarna = (z) => { const h = Math.sin(z * 12.9898 + 78.233) * 43758.5453; return (h - Math.floor(h)) * 2 - 1; };

/**
 * Propy wypełnień: `propy` — lista z `wypelnieniaMiasta` ({ rodzina, wariant, x, y, z, kat, skala, ziarno }),
 * `zestaw` — `wczytajZestawPropow`. Zwraca { grupa, U, material, partie, ustawWidok, wymusInstancje, ustawNoc, czas,
 * stats }.
 */
export function utworzPropyWypelnien({ propy, zestaw, uwaga = () => {}, N = WYPELNIENIA_OBRAZ }) {
  const { manifest, geometrie } = zestaw;
  const U = utworzUniformy();
  wczytajTabele(U, manifest);
  U.uLiczbaLamp.value = 0;
  const material = utworzMaterial(U);
  material.name = 'propy wypełnień (partia)';
  const grupa = new THREE.Group();
  grupa.name = 'wypełnienia: propy';

  // rodzina → warianty (rosnąco); wariant 0 = pierwszy
  const rodziny = new Map();
  for (const p of manifest.propy || []) {
    if (!p?.nazwa || !p.rodzina || !geometrie.has(p.nazwa)) continue;
    if (!rodziny.has(p.rodzina)) rodziny.set(p.rodzina, []);
    rodziny.get(p.rodzina).push(p);
  }
  for (const t of rodziny.values()) t.sort((a, b) => (a.wariant || 0) - (b.wariant || 0));
  const wpisPropa = (rodzina, wariant) => {
    const t = rodziny.get(rodzina);
    if (!t) return null;
    if (!wariant) return t[0];
    return t.find((q) => q.wariant === wariant) || t[(wariant - 1) % t.length];
  };

  // — partie: węzeł → egzemplarze (posortowane po kluczu kratki)
  const OFF = 32768, K = N.komorka;
  const klucz = (x, y) => (Math.floor(y / K) + OFF) * 65536 + (Math.floor(x / K) + OFF);
  const wgWezla = new Map();
  const brak = new Set();
  for (const p of propy) {
    const w = wpisPropa(p.rodzina, p.wariant);
    if (!w) { brak.add(p.rodzina); continue; }
    if (!wgWezla.has(w.nazwa)) wgWezla.set(w.nazwa, { wpis: w, lista: [] });
    wgWezla.get(w.nazwa).lista.push(p);
  }
  for (const r of brak) uwaga(`wypełnienia: w zestawie propów brak rodziny „${r}”`);

  const partie = [];
  const utworzPartie = (nazwa, baza, egz, minZoom, lod) => {
    const n = egz.length;
    const ig = new THREE.InstancedBufferGeometry();
    for (const k of ['position', 'normal', 'color', 'uv']) if (baza.getAttribute(k)) ig.setAttribute(k, baza.getAttribute(k));
    if (baza.index) ig.setIndex(baza.index);
    const cap = Math.max(2, n);
    const dane = new Float32Array(cap * REKORD);
    const bufor = new THREE.InstancedInterleavedBuffer(dane, REKORD, 1);
    ig.setAttribute('iA', new THREE.InterleavedBufferAttribute(bufor, 4, 0));
    ig.setAttribute('iB', new THREE.InterleavedBufferAttribute(bufor, 4, 4));
    ig.setAttribute('iC', new THREE.InterleavedBufferAttribute(bufor, 4, 8));
    ig.instanceCount = 0;
    const mesh = new THREE.Mesh(ig, material);
    mesh.name = `wypełnienia: ${nazwa}`;
    mesh.frustumCulled = false;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    grupa.add(mesh);
    // egzemplarze posortowane po kluczu kratki: klucze + pola (x, y, z, kąt, skala, ziarno)
    const ord = egz.map((p, i) => [klucz(p.x, p.y), i]).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    const klucze = new Float64Array(n), X = new Float32Array(n), Y = new Float32Array(n), Z = new Float32Array(n);
    const KAT = new Float32Array(n), SK = new Float32Array(n), ZI = new Float32Array(n);
    ord.forEach(([k, i], j) => {
      const p = egz[i];
      klucze[j] = k; X[j] = p.x; Y[j] = p.y; Z[j] = p.z || 0; KAT[j] = p.kat || 0; SK[j] = p.skala || 1; ZI[j] = p.ziarno || 0;
    });
    const trojkatyBazy = (baza.index ? baza.index.count : baza.getAttribute('position').count) / 3;
    const pa = { nazwa, mesh, ig, dane, bufor, cap, n: 0, liczba: n, klucze, X, Y, Z, KAT, SK, ZI, minZoom, lod, trojkatyBazy };
    partie.push(pa);
    return pa;
  };
  for (const [nazwa, { wpis, lista }] of [...wgWezla].sort((a, b) => (a[0] < b[0] ? -1 : 1))) {
    const r = wpis.rzut?.r || 1, h = wpis.wysokosc || 1;
    const minZoom = N.pikselMin / Math.max(2 * r, 0.64 * h, 0.5);
    const drzewo = wpis.rodzina === 'drzewo';
    utworzPartie(nazwa, geometrie.get(nazwa), lista, minZoom, drzewo ? 'pelny' : null);
    if (drzewo) utworzPartie(`${nazwa} (korona)`, brylaKorony(wpis, N.idLisci), lista, minZoom, 'korona');
  }

  // — okno
  const okno = { x: NaN, y: NaN, R: 0, pasmo: -1, wypelnienia: 0, ms: 0 };
  const progi = [...new Set([...partie.map((p) => p.minZoom), N.zoomLodDrzew])].sort((a, b) => a - b);
  const pasmo = (zoom) => { let k = 0; while (k < progi.length && zoom >= progi[k]) k++; return k; };
  const dolny = (tab, v) => { let a = 0, b = tab.length; while (a < b) { const m = (a + b) >> 1; if (tab[m] < v) a = m + 1; else b = m; } return a; };
  function wypelnij(cx, cy, R, zoom) {
    const t0 = performance.now();
    okno.x = cx; okno.y = cy; okno.R = R; okno.pasmo = pasmo(zoom); okno.zoom = zoom;
    const R2 = R * R;
    const i0 = Math.floor((cx - R) / K) + OFF, i1 = Math.floor((cx + R) / K) + OFF;
    const j0 = Math.floor((cy - R) / K) + OFF, j1 = Math.floor((cy + R) / K) + OFF;
    for (const pa of partie) {
      let n = 0;
      const widac = zoom >= pa.minZoom && (pa.lod === null || (pa.lod === 'pelny') === (zoom >= N.zoomLodDrzew));
      if (widac) {
        const d = pa.dane;
        for (let j = j0; j <= j1; j++) {
          const a = dolny(pa.klucze, j * 65536 + i0), b = dolny(pa.klucze, j * 65536 + i1 + 1);
          for (let k = a; k < b; k++) {
            const dx = pa.X[k] - cx, dy = pa.Y[k] - cy;
            if (dx * dx + dy * dy > R2) continue;
            const o = n * REKORD, s = pa.SK[k];
            d[o] = pa.X[k]; d[o + 1] = pa.Y[k]; d[o + 2] = pa.Z[k]; d[o + 3] = pa.KAT[k];
            d[o + 4] = s; d[o + 5] = s; d[o + 6] = s; d[o + 7] = pa.ZI[k];
            d[o + 8] = 1; d[o + 9] = odcienZZiarna(pa.ZI[k]); d[o + 10] = 0; d[o + 11] = 0;
            n++;
          }
        }
      }
      pa.n = n;
      pa.ig.instanceCount = n;
      if (n) {
        pa.bufor.clearUpdateRanges();
        pa.bufor.addUpdateRange(0, n * REKORD);
        pa.bufor.needsUpdate = true;
      }
    }
    okno.wypelnienia++;
    okno.ms = performance.now() - t0;
  }

  /**
   * Kadr: środek widocznego gruntu (cx, cy), pół przekątnej kadru `rv` [m], zoom [px/m]. Okno przelicza się, gdy kadr
   * wyjdzie z koła okna, okno jest ponad 2,2 × za duże albo zmieni się pasmo szczegółu. Zwraca true po przeliczeniu.
   */
  function ustawWidok(cx, cy, rv, zoom) {
    const R = Math.min(N.rMaks, rv * N.zapas + 40);
    const p = pasmo(zoom);
    const poza = !Number.isFinite(okno.x) || Math.hypot(cx - okno.x, cy - okno.y) + Math.min(rv, N.rMaks) > okno.R;
    if (!poza && p === okno.pasmo && okno.R <= 2.2 * R) return false;
    wypelnij(cx, cy, R, zoom);
    return true;
  }

  /** Rozgrzewka: każda partia z licznikiem ≥ 2 (pipeline z instancjami, pass sceny i cienia); zwraca przywrócenie. */
  function wymusInstancje() {
    const przywroc = partie.map((pa) => { const c = pa.ig.instanceCount; pa.ig.instanceCount = Math.max(2, c); return () => { pa.ig.instanceCount = c; }; });
    return () => { for (const f of przywroc) f(); };
  }

  function stats() {
    let instancje = 0, trojkaty = 0, rysunki = 0;
    for (const pa of partie) { instancje += pa.n; trojkaty += pa.n * pa.trojkatyBazy; if (pa.n) rysunki++; }
    return {
      partie: partie.length, propy: propy.length, okno: { x: Math.round(okno.x), y: Math.round(okno.y), R: Math.round(okno.R), pasmo: okno.pasmo, wypelnienia: okno.wypelnienia, ms: +okno.ms.toFixed(2) },
      instancje, trojkaty: Math.round(trojkaty), rysunki, brak: [...brak]
    };
  }

  return {
    grupa, U, material, partie, ustawWidok, wymusInstancje, stats,
    ustawNoc: (noc) => { U.uNoc.value = noc ? 1 : 0; },
    czas: (t) => { U.uCzas.value = t; }
  };
}
