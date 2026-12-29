// Propy miasta — pokaz „podwórko osiedla z propami” (WebGPU, TSL). Samodzielna strona dema: własny WebGPURenderer,
// modele z generatora w Blenderze (dema/propy-miasta/README.md — umowa plików), rozstawienie PRZEPISEM z ziarna
// (dema/propy-miasta/przepis.js), jeden graf materiału (dema/propy-miasta/material.js) dla propów, ścian, posadzki i stref.
//
// ŚWIAT: układ Blendera / manifestów — 1 j. = 1 m, +Z góra, x wschód, y północ, początek = środek podwórka.
// Konwersja z glTF (+Y góra, Z_gltf = −Y_blender) jest JEDNA: każda geometria z pliku obraca się raz o +90° wokół X
// (`rotateX`), dalej wszystko (przepis, lampy, kamera, cień) liczy się w układzie Blendera.
//
// Rysunki: jedna siatka (Mesh + InstancedBufferGeometry) na węzeł `prop__*` z egzemplarzami przepisu, cztery ściany
// podwórka (strona chowa te, za którymi stoi kamera), posadzka, grunt i dwie partie stref (prostopadłościany i walce).
//
// Adres:
//   ?ziarno=<liczba>      układ podwórka (domyślnie 1; „Inny układ” / U — następne ziarno)
//   ?pora=dzien|noc       (N, przycisk)
//   ?widok=izo|ulica      niski rzut izometryczny z zewnątrz (1) albo poziom oczu 1,7 m w podwórku (2)
//   ?kam=x,y,z,tx,ty,tz   kamera i cel (układ Blendera) — zrzuty; &fov=<°> (domyślnie 32)
//   ?czysto=1             bez panelu
// Sterowanie: ciągnięcie — orbita, prawy przycisk / Shift — przesuw, kółko — zoom, F — widok startowy, 1 izo, 2 ulica.
// Hak narzędzi: window.__propy = { gotowe: Promise, stats(), ustawWidok(v), klatki(n) }.
import * as THREE from 'three/webgpu';
import '../src/3d/three/zgodnosc.js';
import {
  Fn, add, dot, float, fog, fract, max, normalWorldGeometry, normalize, pass, rangeFogFactor, screenCoordinate, texture, uniform, vec2,
  vec3, vec4
} from 'three/tsl';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { bloom } from 'three/addons/tsl/display/BloomNode.js';
import { acesGry, linearDoSrgb } from '../src/3d/tsl/kolorGry.js';
import { compileAsyncNaCelu } from '../src/3d/rozgrzewka.js';
import { przepis } from './propy-miasta/przepis.js';
import {
  MAKS_LAMP, POW, REKORD, nieboKierunku, utworzMaterial, utworzUniformy, wczytajTabele, wpiszLampy
} from './propy-miasta/material.js';

const $ = (id) => document.getElementById(id);
const params = new URLSearchParams(location.search);
const DEG = Math.PI / 180;
const STYL = 'neon';
const ogranicz = (v, a, b) => (v < a ? a : v > b ? b : v);

/** Światło i obraz. Słońce: `az` — azymut kierunku DO słońca od +X przeciwnie do zegara, `el` — wysokość. */
const NASTAWY = Object.freeze({
  slonce: { az: 300, el: 48, barwa: [1.0, 0.9, 0.76], moc: 2.7 },
  ksiezyc: { az: 120, el: 55, barwa: [0.55, 0.66, 1.0], moc: 0.16 },
  mgla: { dzien: [0.62, 0.66, 0.70], noc: [0.022, 0.02, 0.024], od: 160, do: 1600 },
  mapaCienia: 4096,
  bloom: { sila: 0.45, promien: 0.35, prog: 0.9 },
  fov: 32,
  izo: { az: 225, el: 26, szer: 50 },
  ulica: { oczy: 1.7 }
});

const S = {
  ziarno: Math.max(0, Math.floor(Number(params.get('ziarno')) || 1)),
  pora: params.get('pora') === 'noc' ? 'noc' : 'dzien',
  widok: params.get('widok') === 'ulica' ? 'ulica' : 'izo',
  klatki: 0, czekajacy: [], bledy: [], uwagi: [], odsloniete: false, pipelineSync: 0, pipelineSyncNazwy: [],
  pominieteRysunki: 0, czasCpuMs: 0, czasKlatkiMs: 0, ostatnia: 0, uklad: null, lampy: { kandydaci: 0, wpisane: 0, zepsute: 0 }
};

let gotoweOk, gotoweZle;
const hak = window.__propy = {
  gotowe: new Promise((ok, zle) => { gotoweOk = ok; gotoweZle = zle; }),
  stats: () => ({ bledy: S.bledy.slice(), uwagi: S.uwagi.slice() }),
  ustawWidok: () => false,
  klatki: () => Promise.resolve(false)
};
hak.gotowe.catch(() => {});

const bledyEl = $('errors');
function zglos(t) {
  t = String(t);
  if (S.bledy.length < 40) S.bledy.push(t);
  bledyEl.style.display = 'block';
  if (bledyEl.textContent.length < 6000) bledyEl.textContent += `${t}\n`;
  console.error(t);
}
const uwaga = (t) => { if (S.uwagi.length < 60 && !S.uwagi.includes(t)) S.uwagi.push(t); };
window.addEventListener('error', (e) => zglos(`JS: ${e.message} @ ${e.filename}:${e.lineno}`));
window.addEventListener('unhandledrejection', (e) => zglos(`Promise: ${e.reason?.stack || e.reason}`));
const kurtynaTekst = (t) => { $('kurtyna-tekst').textContent = t; };
if (params.get('czysto') === '1') document.body.classList.add('czysto');

// ------------------------------------------------------------------------------------------------ dane

async function wczytaj(nazwa) {
  const baza = `/dema/propy-miasta/modele/${nazwa}`;
  const odp = await fetch(`${baza}.json`);
  if (!odp.ok) throw new Error(`brak ${baza}.json (HTTP ${odp.status})`);
  const manifest = await odp.json();
  const gltf = await new GLTFLoader().loadAsync(`${baza}.glb`);
  const geometrie = new Map();
  gltf.scene.updateMatrixWorld(true);
  gltf.scene.traverse((o) => {
    if (!o.isMesh) return;
    const g = o.geometry.clone();
    g.applyMatrix4(o.matrixWorld);              // węzły stoją w początku — zwykle jednostkowa
    g.rotateX(Math.PI / 2);                     // glTF (+Y góra) → układ Blendera (+Z góra): JEDYNA konwersja osi
    if (!g.getAttribute('color')) uwaga(`${nazwa}: ${o.name} bez COLOR_0`);
    if (!g.getAttribute('uv')) g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(g.getAttribute('position').count * 2), 2));
    geometrie.set(o.name, g);
  });
  return { manifest, geometrie };
}

/** Prosta geometria strefy / posadzki z atrybutem `color` (R = 0,5, reszta 0 — bez światła; rodzaj z rekordu). */
function zKolorem(g) {
  const n = g.getAttribute('position').count;
  const c = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) c[i * 4] = 0.5;
  g.setAttribute('color', new THREE.Float32BufferAttribute(c, 4));
  return g;
}

// ------------------------------------------------------------------------------------------------ partie

/** Partia: siatka z InstancedBufferGeometry na geometrii bazowej, rekord w InstancedInterleavedBuffer. */
function utworzPartie(baza, cap, material, nazwa) {
  const ig = new THREE.InstancedBufferGeometry();
  for (const k of ['position', 'normal', 'color', 'uv']) ig.setAttribute(k, baza.getAttribute(k));
  ig.setIndex(baza.index);
  const pa = { nazwa, ig, mesh: null, cap: 0, n: 0, dane: null, bufor: null, trojkatyBazy: (baza.index ? baza.index.count : baza.getAttribute('position').count) / 3 };
  zapewnijPojemnosc(pa, cap);
  const mesh = new THREE.Mesh(ig, material);
  mesh.name = nazwa;
  mesh.frustumCulled = false;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  pa.mesh = mesh;
  return pa;
}
function zapewnijPojemnosc(pa, cap) {
  if (pa.cap >= cap) return;
  pa.cap = Math.max(cap, 8);
  pa.dane = new Float32Array(pa.cap * REKORD);
  pa.bufor = new THREE.InstancedInterleavedBuffer(pa.dane, REKORD, 1);
  pa.ig.setAttribute('iA', new THREE.InterleavedBufferAttribute(pa.bufor, 4, 0));
  pa.ig.setAttribute('iB', new THREE.InterleavedBufferAttribute(pa.bufor, 4, 4));
  pa.ig.setAttribute('iC', new THREE.InterleavedBufferAttribute(pa.bufor, 4, 8));
}
/** Rekord instancji `i`: pozycja, kąt, skala (sx, sy, sz), ziarno, moc, odcień, rodzaj powierzchni, kształt. */
function zapisz(pa, i, x, y, z, kat, sx, sy, sz, ziarno, moc, odcien, rodzaj, ksztalt) {
  const d = pa.dane, o = i * REKORD;
  d[o] = x; d[o + 1] = y; d[o + 2] = z; d[o + 3] = kat;
  d[o + 4] = sx; d[o + 5] = sy; d[o + 6] = sz; d[o + 7] = ziarno;
  d[o + 8] = moc; d[o + 9] = odcien; d[o + 10] = rodzaj; d[o + 11] = ksztalt;
}
const odcienZZiarna = (z) => { const h = Math.sin(z * 12.9898 + 78.233) * 43758.5453; return (h - Math.floor(h)) * 2 - 1; };

// ------------------------------------------------------------------------------------------------ lampy

/**
 * Lampy sceny w świecie: lampy propów (× egzemplarze, × moc egzemplarza) + lampy podwórka. Ponad `MAKS_LAMP` —
 * wybór zachłanny: wynik = moc · min(1, odległość do najbliższej już wybranej / (0,5 · zasięg)) — mocne lampy idą
 * pierwsze, a słabe blisko wybranych ustępują tym, które oświetlają puste miejsca (równe pokrycie podwórka).
 */
function lampySceny(uklad, wgNazwy, lampyPodworka) {
  const wszystkie = [];
  let zepsute = 0;
  for (const e of uklad.egzemplarze) {
    const p = wgNazwy.get(e.prop);
    if (!p || !Array.isArray(p.lampy) || !p.lampy.length) continue;
    if (e.moc < 1) zepsute++;
    const c = Math.cos(e.kat), s = Math.sin(e.kat);
    for (const l of p.lampy) {
      if (!Array.isArray(l.p) || !Array.isArray(l.barwa)) continue;
      const moc = (Number.isFinite(l.moc) ? l.moc : 10) * e.moc;
      if (moc <= 0) continue;
      const lx = l.p[0] * e.skala, ly = l.p[1] * e.skala, lz = l.p[2] * e.skala;
      wszystkie.push({
        p: [e.x + lx * c - ly * s, e.y + lx * s + ly * c, e.z + lz], barwa: l.barwa, moc,
        zasieg: (Number.isFinite(l.zasieg) ? l.zasieg : 8) * e.skala, zrodlo: e.rodzina
      });
    }
  }
  for (const l of lampyPodworka || []) {
    if (Array.isArray(l.p) && Array.isArray(l.barwa)) wszystkie.push({ p: l.p, barwa: l.barwa, moc: Number.isFinite(l.moc) ? l.moc : 10, zasieg: Number.isFinite(l.zasieg) ? l.zasieg : 8, zrodlo: 'podworko' });
  }
  let wybrane = wszystkie;
  if (wszystkie.length > MAKS_LAMP) {
    wybrane = [];
    const reszta = wszystkie.slice();
    while (wybrane.length < MAKS_LAMP && reszta.length) {
      let best = -1, bestW = -Infinity;
      for (let i = 0; i < reszta.length; i++) {
        const l = reszta[i];
        let dMin = Infinity;
        for (const w of wybrane) { const dx = w.p[0] - l.p[0], dy = w.p[1] - l.p[1], dz = w.p[2] - l.p[2]; dMin = Math.min(dMin, Math.sqrt(dx * dx + dy * dy + dz * dz)); }
        const wynik = l.moc * Math.min(1, dMin / (0.5 * l.zasieg));
        if (wynik > bestW) { bestW = wynik; best = i; }
      }
      wybrane.push(reszta[best]);
      reszta.splice(best, 1);
    }
  }
  return { wszystkie, wybrane, zepsute };
}

// ------------------------------------------------------------------------------------------------ główna

async function main() {
  if (!('gpu' in navigator)) { kurtynaTekst('Demo wymaga przeglądarki z WebGPU.'); throw new Error('WebGPU niedostępne'); }
  const adapter = await navigator.gpu.requestAdapter().catch(() => null);
  if (!adapter) { kurtynaTekst('Demo wymaga przeglądarki z WebGPU.'); throw new Error('Brak adaptera WebGPU'); }
  const requiredLimits = {};
  for (const k of ['maxBufferSize', 'maxTextureDimension2D', 'maxVertexAttributes', 'maxStorageBufferBindingSize']) {
    if (Number.isFinite(adapter.limits[k])) requiredLimits[k] = adapter.limits[k];
  }
  const renderer = new THREE.WebGPURenderer({ antialias: false, alpha: false, requiredLimits });
  let dpr = ogranicz(window.devicePixelRatio || 1, 0.5, 2);
  renderer.setPixelRatio(dpr);
  renderer.setSize(innerWidth, innerHeight);
  renderer.toneMapping = THREE.NoToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  $('root').appendChild(renderer.domElement);
  await renderer.init();
  if (renderer.backend.isWebGPUBackend !== true) throw new Error('WebGPURenderer przełączył się na WebGL2');
  const device = renderer.backend.device;
  device.addEventListener('uncapturederror', (e) => zglos(`WebGPU: ${e.error?.message || e.error}`));

  // osłona: rysunek z pipeline'em „w budowie” czeka (jak w Core3D); licznik pipeline'ów tworzonych w klatce po odsłonięciu
  {
    const backend = renderer.backend;
    const draw = backend.draw;
    const nazwa = (ro) => `${ro?.material?.name || ro?.material?.type || '?'} @ ${ro?.object?.name || ro?.object?.type || '?'}`;
    backend.draw = function rysujGdyGotowy(renderObject, info) {
      const data = this.get(renderObject.pipeline);
      if (data.pipeline === undefined && data.error !== true) { S.pominieteRysunki++; return undefined; }
      return draw.call(this, renderObject, info);
    };
    const pu = backend.pipelineUtils;
    if (pu && typeof pu.createRenderPipeline === 'function') {
      const orig = pu.createRenderPipeline;
      pu.createRenderPipeline = function (ro, promises) {
        if (!promises && S.odsloniete) { S.pipelineSync++; if (S.pipelineSyncNazwy.length < 12) S.pipelineSyncNazwy.push(nazwa(ro)); }
        return orig.call(this, ro, promises);
      };
    }
  }

  // — dane
  kurtynaTekst('modele…');
  const [propy, podworko] = await Promise.all([wczytaj(`propy-${STYL}`), wczytaj(`podworko-${STYL}`)]);
  const mp = propy.manifest, mpod = podworko.manifest;
  const wgNazwy = new Map((mp.propy || []).map((p) => [p.nazwa, p]));
  for (const p of mp.propy || []) if (!propy.geometrie.has(p.nazwa)) uwaga(`manifest: ${p.nazwa} bez węzła w GLB`);
  const hx = mpod.wymiary.hx, hy = mpod.wymiary.hy;

  // — scena: słońce z cieniem (jedyne światło three; księżyc to to samo światło nocą), niebo, mgiełka
  const scena = new THREE.Scene();
  const U = utworzUniformy();
  U.uPodworko.value.set(hx, hy);
  wczytajTabele(U, mp, mpod.okna && Number.isFinite(mpod.okna.udzial) ? mpod.okna.udzial : 0.55);
  const material = utworzMaterial(U);

  const slonce = new THREE.DirectionalLight(0xffffff, 1);
  slonce.name = 'słońce';
  slonce.castShadow = true;
  slonce.shadow.mapSize.set(NASTAWY.mapaCienia, NASTAWY.mapaCienia);
  slonce.shadow.autoUpdate = false;
  slonce.shadow.needsUpdate = true;
  {
    // bryła cienia: podwórko ze ścianami (pół-przekątna + grubość ścian), teksel ~2,5 cm
    const R = Math.hypot(hx, hy) + 6;
    const c = slonce.shadow.camera;
    c.left = -R; c.right = R; c.top = R; c.bottom = -R; c.near = 1; c.far = 4 * R + 40;
    c.updateProjectionMatrix();
    const teksel = (2 * R) / NASTAWY.mapaCienia;
    slonce.shadow.bias = -0.6 * teksel / (c.far - c.near);
    slonce.shadow.normalBias = teksel * 2.2;
    // filtr cienia: siatka 4 × 4 próbek co 1 teksel, każda z porównaniem dwuliniowym sprzętu (mapa ma filtr liniowy przy
    // PCF) — razem filtr namiotowy ~5 tekseli (±6 cm): gładka krawędź bez schodków, bez szumu obrotu próbek; wbudowany
    // PCFSoft r183 ma stałe 3 teksele i na zbliżeniach (cień daszka, latarni na ścianie) dawał schodki
    const k = 1 / NASTAWY.mapaCienia;
    slonce.shadow.filterNode = Fn(({ depthTexture, shadowCoord }) => {
      const probki = [];
      for (let j = 0; j < 4; j++) {
        for (let i = 0; i < 4; i++) {
          probki.push(texture(depthTexture, shadowCoord.xy.add(vec2((i - 1.5) * k, (j - 1.5) * k))).compare(shadowCoord.z));
        }
      }
      return add(...probki).mul(1 / 16);
    });
    slonce.userData.R = R;
  }
  scena.add(slonce, slonce.target);
  function ustawKierunekSwiatla(az, el) {
    const R = slonce.userData.R;
    const ce = Math.cos(el * DEG);
    const k = new THREE.Vector3(Math.cos(az * DEG) * ce, Math.sin(az * DEG) * ce, Math.sin(el * DEG));
    slonce.position.set(k.x * 2 * R, k.y * 2 * R, 4 + k.z * 2 * R);
    slonce.target.position.set(0, 0, 4);
    slonce.updateMatrixWorld(); slonce.target.updateMatrixWorld();
    slonce.shadow.needsUpdate = true;
  }
  scena.backgroundNode = Fn(() => vec4(nieboKierunku(normalize(normalWorldGeometry), U.uNoc), 1.0))();
  const uMgla = uniform(new THREE.Color().setRGB(...NASTAWY.mgla.dzien));
  scena.fogNode = fog(uMgla, rangeFogFactor(float(NASTAWY.mgla.od), float(NASTAWY.mgla.do)));

  // — siatki
  // pojemność partii z przepisu dla kilkunastu ziaren × 1,5 — bufor instancji powstaje RAZ (podmiana atrybutu po
  // pierwszym rysunku nie dochodzi do wiązań GPU; „Inny układ” tylko przepisuje dane)
  const pojemnosc = new Map();
  for (let z = 0; z < 16; z++) {
    const ile = new Map();
    for (const e of przepis(S.ziarno + z, mp, mpod).egzemplarze) ile.set(e.prop, (ile.get(e.prop) || 0) + 1);
    for (const [k, v] of ile) pojemnosc.set(k, Math.max(pojemnosc.get(k) || 0, v));
  }
  const partie = new Map();                 // nazwa węzła → partia
  for (const p of mp.propy || []) {
    const g = propy.geometrie.get(p.nazwa);
    if (!g) continue;
    const pa = utworzPartie(g, Math.ceil((pojemnosc.get(p.nazwa) || 4) * 1.5) + 4, material, p.nazwa);
    partie.set(p.nazwa, pa);
    scena.add(pa.mesh);
  }
  const sciany = [];
  for (const sc of mpod.sciany || []) {
    const g = podworko.geometrie.get(sc.wezel);
    if (!g) { uwaga(`podwórko: brak węzła ${sc.wezel}`); continue; }
    const pa = utworzPartie(g, 1, material, sc.wezel);
    zapisz(pa, 0, 0, 0, 0, 0, 1, 1, 1, 0.37 + sciany.length * 0.17, 1, 0, POW.model, 0);
    pa.n = 1; pa.ig.instanceCount = 1; pa.bufor.needsUpdate = true;
    sciany.push({ ...sc, pa });
    scena.add(pa.mesh);
  }
  const posadzka = utworzPartie(zKolorem(new THREE.PlaneGeometry(1, 1)), 2, material, 'posadzka i grunt');
  posadzka.mesh.castShadow = false;
  zapisz(posadzka, 0, 0, 0, 0, 0, 2 * hx + 2, 2 * hy + 2, 1, 0.5, 1, 0, POW.posadzka, 0);
  zapisz(posadzka, 1, 0, 0, -0.03, 0, 6000, 6000, 1, 0.5, 1, 0, POW.grunt, 0);
  posadzka.n = 2; posadzka.ig.instanceCount = 2; posadzka.bufor.needsUpdate = true;
  scena.add(posadzka.mesh);
  const gBryla = zKolorem(new THREE.BoxGeometry(1, 1, 1).translate(0, 0, 0.5));
  const gWalec = zKolorem(new THREE.CylinderGeometry(0.5, 0.5, 1, 64, 1).rotateX(Math.PI / 2).translate(0, 0, 0.5));
  const strefyProst = utworzPartie(gBryla, 32, material, 'strefy (prostokąty)');
  const strefyKolo = utworzPartie(gWalec, 16, material, 'strefy (koła)');
  for (const pa of [strefyProst, strefyKolo]) { pa.mesh.castShadow = false; scena.add(pa.mesh); }
  /** Rekordy partii propa; prop przypięty do ukrytej ściany dostaje skalę 0 (szyld, kinkiet, tunel nie wiszą w powietrzu). */
  const ukryteSciany = new Set();
  function zapiszPartie(pa) {
    pa.lista.forEach((e, i) => {
      const s = e.sciana && ukryteSciany.has(e.sciana) ? 0 : e.skala;
      zapisz(pa, i, e.x, e.y, e.z, e.kat, s, s, s, e.ziarno, e.moc, odcienZZiarna(e.ziarno), POW.model, 0);
    });
    pa.bufor.needsUpdate = true;
  }
  const RODZAJ_STREFY = { trawnik: POW.trawnik, plac_zabaw: POW.plac_zabaw, sciezka: POW.sciezka, plac: POW.plac, tech: POW.tech };

  // — układ z przepisu
  function zbudujUklad(ziarno) {
    const u = przepis(ziarno, mp, mpod);
    const wg = new Map();
    for (const e of u.egzemplarze) {
      if (!partie.has(e.prop)) continue;
      if (!wg.has(e.prop)) wg.set(e.prop, []);
      wg.get(e.prop).push(e);
    }
    for (const [nazwa, pa] of partie) {
      let lista = wg.get(nazwa) || [];
      if (lista.length > pa.cap) { uwaga(`${nazwa}: ${lista.length} egzemplarzy ponad pojemność ${pa.cap} — reszta pominięta`); lista = lista.slice(0, pa.cap); }
      pa.lista = lista;
      zapiszPartie(pa);
      pa.n = lista.length;
      pa.ig.instanceCount = pa.n;
      pa.mesh.visible = pa.n > 0;
      pa.bufor.needsUpdate = true;
    }
    const prost = u.strefy.filter((s) => s.ksztalt !== 'kolo'), kola = u.strefy.filter((s) => s.ksztalt === 'kolo');
    for (const [pa, wszystkie, ks] of [[strefyProst, prost, 0], [strefyKolo, kola, 1]]) {
      const lista = wszystkie.slice(0, pa.cap);
      lista.forEach((s, i) => zapisz(pa, i, s.x, s.y, 0, s.kat || 0, s.sx, s.sy, s.h, 0.3 + i * 0.07, 1, 0, RODZAJ_STREFY[s.typ] ?? POW.sciezka, ks));
      pa.n = lista.length; pa.ig.instanceCount = pa.n; pa.mesh.visible = pa.n > 0; pa.bufor.needsUpdate = true;
    }
    const l = lampySceny(u, wgNazwy, mpod.lampy);
    S.lampy = { kandydaci: l.wszystkie.length, wpisane: wpiszLampy(U, l.wybrane), zepsute: l.zepsute };
    if (l.wszystkie.length > MAKS_LAMP) uwaga(`lamp ${l.wszystkie.length} — wpisane ${MAKS_LAMP} (wybór: moc i pokrycie)`);
    for (const t of u.uwagi) uwaga(`przepis: ${t}`);
    S.uklad = u;
    S.ziarno = ziarno;
    slonce.shadow.needsUpdate = true;
  }
  zbudujUklad(S.ziarno);

  // ------------------------------------------------------------------------------------------------ kamera

  const kamera = new THREE.PerspectiveCamera(Number(params.get('fov')) || NASTAWY.fov, innerWidth / innerHeight, 0.25, 5000);
  kamera.up.set(0, 0, 1);
  const K = { cel: new THREE.Vector3(), az: NASTAWY.izo.az, el: NASTAWY.izo.el, dist: 60 };
  function ustawKamere() {
    const ce = Math.cos(K.el * DEG);
    kamera.position.set(K.cel.x + Math.cos(K.az * DEG) * ce * K.dist, K.cel.y + Math.sin(K.az * DEG) * ce * K.dist, K.cel.z + Math.sin(K.el * DEG) * K.dist);
    kamera.lookAt(K.cel);
    kamera.updateMatrixWorld();
    // ściany, za którymi stoi kamera (po zewnętrznej stronie lica), są ukryte; z wnętrza widać wszystkie
    let zmiana = false;
    for (const sc of sciany) {
      const d = (kamera.position.x - sc.srodek[0]) * sc.normalna[0] + (kamera.position.y - sc.srodek[1]) * sc.normalna[1];
      sc.pa.mesh.visible = d > -0.05;
      if (sc.pa.mesh.visible === ukryteSciany.has(sc.nazwa)) {
        zmiana = true;
        if (sc.pa.mesh.visible) ukryteSciany.delete(sc.nazwa); else ukryteSciany.add(sc.nazwa);
      }
    }
    if (zmiana) {
      for (const pa of partie.values()) if (pa.lista && pa.lista.some((e) => e.sciana)) zapiszPartie(pa);
      slonce.shadow.needsUpdate = true;
    }
  }
  function ustawZPar(x, y, z, tx, ty, tz) {
    K.cel.set(tx, ty, tz);
    const dx = x - tx, dy = y - ty, dz = z - tz;
    K.dist = Math.max(0.5, Math.hypot(dx, dy, dz));
    K.az = Math.atan2(dy, dx) / DEG;
    K.el = Math.asin(ogranicz(dz / K.dist, -1, 1)) / DEG;
  }
  const odlDlaSzerokosci = (szer) => {
    const tv = Math.tan((kamera.fov * DEG) / 2);
    return (szer / 2) / (tv * kamera.aspect);
  };
  function widokIzo() {
    ustawFov(fovDomyslny);
    const m = S.uklad.miejsca;
    const c = m.fontanna || m.plac_zabaw || m.srodek || { x: 0, y: 0 };
    // cel między ciekawą ćwiartką a środkiem — w kadrze plac i kawałek osi
    K.cel.set(c.x * 0.75, c.y * 0.75, 0.8);
    K.az = NASTAWY.izo.az; K.el = NASTAWY.izo.el;
    K.dist = odlDlaSzerokosci(NASTAWY.izo.szer);
  }
  const fovDomyslny = Number(params.get('fov')) || NASTAWY.fov;
  function ustawFov(f) { if (kamera.fov !== f) { kamera.fov = f; kamera.updateProjectionMatrix(); } }
  /** Poziom ulicy: oczy 1,7 m w alejce przy fontannie, po skosie na fontannę i ścianę z wejściem (miejsce z przepisu). */
  function widokUlica() {
    const u = S.uklad.miejsca.ulica;
    if (u) { ustawFov(params.get('fov') ? fovDomyslny : u.fov || 57); ustawZPar(u.x, u.y, NASTAWY.ulica.oczy, u.tx, u.ty, u.tz); return; }
    const b = S.uklad.miejsca.brama || { x: 0, y: -hy + 3, kat: Math.PI / 2 };
    ustawFov(57);
    ustawZPar(b.x - 3, b.y + 1.5, NASTAWY.ulica.oczy, b.x + Math.cos(b.kat) * 24 + 4, b.y + Math.sin(b.kat) * 24, 1.5);
  }
  /** Zbliżenia: kamera kilka–kilkanaście metrów od celu, nisko. */
  function widokBlisko(co) {
    const m = S.uklad.miejsca;
    if (co === 'wejscie' && m.wejscie) {
      const w = m.wejscie, n = [Math.cos(w.kat), Math.sin(w.kat)], t = [-n[1], n[0]];
      ustawZPar(w.x + n[0] * 10 + t[0] * 5, w.y + n[1] * 10 + t[1] * 5, 2.6, w.x + n[0] * 1.2, w.y + n[1] * 1.2, 2.6);
      return true;
    }
    ustawFov(fovDomyslny);
    if (co === 'transport' && m.transport) {
      // narożnik transportu z bliska: lądowisko z dronem, stacja, sortownia, wywietrzniki; tunel dostaw, gdy blisko
      const l = m.ladowisko || m.transport;
      const t = { x: (m.transport.x + l.x) / 2, y: (m.transport.y + l.y) / 2 }, tu = m.tunel;
      const zTunelem = tu && Math.hypot(tu.x - t.x, tu.y - t.y) < 26;
      const cx = zTunelem ? t.x * 0.75 + tu.x * 0.25 : t.x, cy = zTunelem ? t.y * 0.75 + tu.y * 0.25 : t.y;
      const az = Math.atan2(-cy, -cx) - 0.35;                      // od strony środka podwórka, trochę z boku
      ustawZPar(cx + Math.cos(az) * 15, cy + Math.sin(az) * 15, 9, cx, cy, 0.8);
      return true;
    }
    const c = co === 'plac-zabaw' ? m.plac_zabaw : co === 'fontanna' ? m.fontanna : m[co];
    if (!c) return false;
    const az = Math.atan2(-c.y, -c.x) + Math.PI + 0.6;        // od strony środka podwórka, trochę z boku
    const d = co === 'plac-zabaw' ? 15 : 12;
    ustawZPar(c.x + Math.cos(az) * d, c.y + Math.sin(az) * d, co === 'plac-zabaw' ? 5.5 : 3.8, c.x, c.y, 1.0);
    return true;
  }
  function widokStartowy() {
    if (S.widok === 'ulica') widokUlica(); else widokIzo();
  }
  {
    const kam = (params.get('kam') || '').split(',').map(Number);
    if (kam.length === 6 && kam.every(Number.isFinite)) ustawZPar(...kam);
    else widokStartowy();
  }
  ustawKamere();

  // ------------------------------------------------------------------------------------------------ post

  const pipeline = new THREE.RenderPipeline(renderer);
  const scenePass = pass(scena, kamera, { samples: 4 });
  const kolor = scenePass.getTextureNode('output');
  const blask = bloom(kolor, NASTAWY.bloom.sila, NASTAWY.bloom.promien, NASTAWY.bloom.prog);
  const uEksp = uniform(1);
  const liniowo = max(kolor.rgb.add(blask.rgb), vec3(0.0)).mul(uEksp);
  const ign = fract(float(52.9829189).mul(fract(dot(screenCoordinate.xy, vec2(0.06711056, 0.00583715)))));
  pipeline.outputNode = vec4(linearDoSrgb(acesGry(liniowo)).add(ign.sub(0.5).div(255.0)), 1.0);
  pipeline.outputColorTransform = false;

  // ------------------------------------------------------------------------------------------------ pora

  function ustawPore(pora) {
    S.pora = pora === 'noc' ? 'noc' : 'dzien';
    const noc = S.pora === 'noc';
    U.uNoc.value = noc ? 1 : 0;
    const L = noc ? NASTAWY.ksiezyc : NASTAWY.slonce;
    slonce.color.setRGB(...L.barwa);
    slonce.intensity = L.moc;
    ustawKierunekSwiatla(L.az, L.el);
    uMgla.value.setRGB(...(noc ? NASTAWY.mgla.noc : NASTAWY.mgla.dzien));
    $('p-pora').textContent = noc ? 'Dzień' : 'Noc';
  }
  ustawPore(S.pora);

  function ustawWidok(v = {}) {
    if (Number.isFinite(v.ziarno) && v.ziarno !== S.ziarno) zbudujUklad(Math.max(0, Math.floor(v.ziarno)));
    if (v.pora) ustawPore(v.pora);
    if (Array.isArray(v.kam) && v.kam.length === 6 && v.kam.every(Number.isFinite)) { ustawFov(fovDomyslny); ustawZPar(...v.kam); }
    else if (v.blisko) { if (!widokBlisko(v.blisko)) uwaga(`widok blisko: brak miejsca „${v.blisko}”`); }
    else if (v.widok) { S.widok = v.widok === 'ulica' ? 'ulica' : 'izo'; widokStartowy(); }
    if (Number.isFinite(v.fov)) ustawFov(ogranicz(v.fov, 5, 90));      // jawny FOV wygrywa z FOV widoku
    ustawKamere();
    return true;
  }
  function innyUklad() {
    zbudujUklad(S.ziarno + 1);
    const p = new URLSearchParams(location.search);
    p.set('ziarno', String(S.ziarno));
    history.replaceState(null, '', `${location.pathname}?${p.toString()}`);
  }

  // ------------------------------------------------------------------------------------------------ wejście

  $('p-pora').addEventListener('click', (e) => { ustawPore(S.pora === 'noc' ? 'dzien' : 'noc'); e.currentTarget.blur(); });
  $('p-uklad').addEventListener('click', (e) => { innyUklad(); e.currentTarget.blur(); });
  window.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.altKey || e.metaKey || e.repeat) return;
    if (e.code === 'KeyN') ustawPore(S.pora === 'noc' ? 'dzien' : 'noc');
    else if (e.code === 'KeyU') innyUklad();
    else if (e.code === 'KeyF') { widokStartowy(); ustawKamere(); }
    else if (e.code === 'Digit1') ustawWidok({ widok: 'izo' });
    else if (e.code === 'Digit2') ustawWidok({ widok: 'ulica' });
  });
  const kanwa = renderer.domElement;
  kanwa.addEventListener('contextmenu', (e) => e.preventDefault());
  let ciag = null;
  kanwa.addEventListener('pointerdown', (e) => {
    ciag = { x: e.clientX, y: e.clientY, id: e.pointerId, przesuw: e.button === 2 || e.button === 1 || e.shiftKey };
    kanwa.setPointerCapture(e.pointerId);
    kanwa.classList.add('ciagnie');
  });
  kanwa.addEventListener('pointermove', (e) => {
    if (!ciag || e.pointerId !== ciag.id) return;
    const dx = e.clientX - ciag.x, dy = e.clientY - ciag.y;
    ciag.x = e.clientX; ciag.y = e.clientY;
    if (ciag.przesuw || e.shiftKey) {
      // przesuw w płaszczyźnie poziomej: px → m na odległości celu
      const m = (2 * Math.tan((kamera.fov * DEG) / 2) * K.dist) / innerHeight;
      const a = K.az * DEG;
      const prawo = [Math.sin(a), -Math.cos(a)], przod = [-Math.cos(a), -Math.sin(a)];
      K.cel.x += (-dx * prawo[0] + dy * przod[0]) * m;
      K.cel.y += (-dx * prawo[1] + dy * przod[1]) * m;
    } else {
      K.az -= dx * 0.3;
      K.el = ogranicz(K.el + dy * 0.25, -5, 88);
    }
    ustawKamere();
  });
  const koniec = (e) => { if (ciag && e.pointerId === ciag.id) { ciag = null; kanwa.classList.remove('ciagnie'); } };
  kanwa.addEventListener('pointerup', koniec);
  kanwa.addEventListener('pointercancel', koniec);
  kanwa.addEventListener('wheel', (e) => {
    e.preventDefault();
    K.dist = ogranicz(K.dist * Math.exp(e.deltaY * 0.0012), 1.5, 600);
    ustawKamere();
  }, { passive: false });
  window.addEventListener('resize', () => {
    dpr = ogranicz(window.devicePixelRatio || 1, 0.5, 2);
    renderer.setPixelRatio(dpr);
    renderer.setSize(innerWidth, innerHeight);
    kamera.aspect = innerWidth / innerHeight;
    kamera.updateProjectionMatrix();
  });

  // ------------------------------------------------------------------------------------------------ klatka

  const t0 = performance.now();
  function klatka(teraz) {
    try {
      const dt = S.ostatnia > 0 ? teraz - S.ostatnia : 16.7;
      S.ostatnia = teraz;
      S.czasKlatkiMs = S.czasKlatkiMs > 0 ? S.czasKlatkiMs * 0.92 + dt * 0.08 : dt;
      U.uCzas.value = (teraz - t0) / 1000;
      const c0 = performance.now();
      pipeline.render();
      const c = performance.now() - c0;
      S.czasCpuMs = S.czasCpuMs > 0 ? S.czasCpuMs * 0.9 + c * 0.1 : c;
      S.klatki++;
      S.rysunki = renderer.info.render.drawCalls;
      S.trojkatyKlatki = renderer.info.render.triangles;
      const cz = S.czekajacy;
      for (let i = cz.length - 1; i >= 0; i--) {
        if (--cz[i].n > 0) continue;
        const ok = cz[i].ok;
        cz.splice(i, 1);
        device.queue.onSubmittedWorkDone().then(ok, ok);
      }
    } catch (e) {
      zglos(`Klatka: ${e?.stack || e}`);
      renderer.setAnimationLoop(null);
    }
  }
  const czekajKlatek = (n = 1) => new Promise((ok) => { S.czekajacy.push({ n: Math.max(1, n | 0), ok: () => ok(true) }); });

  // ------------------------------------------------------------------------------------------------ rozgrzewka

  kurtynaTekst('kompilacja shaderów…');
  const tR = performance.now();
  // wszystkie siatki (także ściany za kamerą i propy bez egzemplarzy w tym układzie) kompilują się teraz — inny układ
  // albo obrót kamery nie zbuduje pipeline'u w klatce
  const przywroc = [];
  scena.traverse((o) => {
    if (!o.isMesh) return;
    const v = o.visible, c = o.geometry.instanceCount;
    o.visible = true;
    if (o.geometry.isInstancedBufferGeometry && !(c > 0)) o.geometry.instanceCount = 1;
    przywroc.push(() => { o.visible = v; o.geometry.instanceCount = c; });
  });
  scena.updateMatrixWorld(true);
  if (renderer.info.calls === 0) renderer.info.calls = 1;          // pułapka 45
  {
    const poprzedni = renderer.getRenderTarget();
    try {
      renderer.setRenderTarget(scenePass.renderTarget);
      await compileAsyncNaCelu(renderer, scena, kamera);
    } finally {
      renderer.setRenderTarget(poprzedni);
    }
  }
  renderer.setAnimationLoop(klatka);
  // klatki pod kurtyną z odsłoniętymi siatkami: pass mapy cienia i quad postu budują pipeline'y przy pierwszym rysunku
  slonce.shadow.needsUpdate = true;
  await czekajKlatek(3);
  for (const f of przywroc) f();
  ustawKamere();
  slonce.shadow.needsUpdate = true;
  await czekajKlatek(2);
  const czasRozgrzewkiMs = Math.round(performance.now() - tR);

  // ------------------------------------------------------------------------------------------------ hak

  hak.ustawWidok = (v) => { const r = ustawWidok(v); slonce.shadow.needsUpdate = true; return r; };
  hak.klatki = (n = 1) => czekajKlatek(n);
  hak.stats = () => {
    const instancje = {};
    let trojkaty = 0, rysunkiPartii = 0;
    for (const [nazwa, pa] of partie) { if (pa.n) { instancje[nazwa] = pa.n; trojkaty += pa.trojkatyBazy * pa.n; rysunkiPartii++; } }
    for (const pa of [...sciany.map((s) => s.pa), posadzka, strefyProst, strefyKolo]) { if (pa.mesh.visible && pa.n) { trojkaty += pa.trojkatyBazy * pa.n; rysunkiPartii++; } }
    return {
      ziarno: S.ziarno, pora: S.pora, widok: S.widok,
      instancje, instancjiRazem: Object.values(instancje).reduce((a, b) => a + b, 0),
      propyBezEgzemplarzy: [...partie.keys()].filter((k) => !partie.get(k).n),
      strefy: S.uklad.strefy.length, przydzial: S.uklad.przydzial, miejsca: S.uklad.miejsca,
      trojkatySceny: Math.round(trojkaty), siatkiZInstancjami: rysunkiPartii,
      klatka: { numer: S.klatki, rysunki: S.rysunki, trojkaty: S.trojkatyKlatki, renderCpuMs: +S.czasCpuMs.toFixed(2), odstepMs: +S.czasKlatkiMs.toFixed(2) },
      lampy: S.lampy, kamera: { poz: kamera.position.toArray().map((v) => +v.toFixed(2)), cel: K.cel.toArray().map((v) => +v.toFixed(2)), fov: kamera.fov },
      scianyWidoczne: sciany.filter((s) => s.pa.mesh.visible).map((s) => s.nazwa),
      czasRozgrzewkiMs, pipelineSync: S.pipelineSync, pipelineSyncNazwy: S.pipelineSyncNazwy.slice(), pominieteRysunki: S.pominieteRysunki,
      bledy: S.bledy.slice(), uwagi: S.uwagi.slice(), okno: { szer: innerWidth, wys: innerHeight, dpr }
    };
  };
  hak.wnetrze = { renderer, scena, kamera, U, partie, sciany, slonce, K, uEksp };

  S.odsloniete = true;
  $('kurtyna').classList.add('gotowe');
  gotoweOk(true);
}

main().catch((e) => { zglos(`Start: ${e?.stack || e}`); kurtynaTekst(`Błąd: ${e?.message || e}`); gotoweZle(e); });
