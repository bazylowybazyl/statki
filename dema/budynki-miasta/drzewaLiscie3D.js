// DRZEWA Z KARTEK Z TEKSTURĄ LIŚCI — drzewa miasta (strona budowy) i próba `dema/drzewa-proba.html`.
// Technika jak w grach z ładnymi drzewami: pień i grubsze gałęzie lekką siatką, korona z kartek z teksturą kępy liści
// (wycięta alfa, alpha-to-coverage przy MSAA), normalna wygięta od środka korony (miękkie cieniowanie), ciemniejsze wnętrze
// korony, przeświecanie liści pod słońce; z daleka obrazek drzewa wypieczony z 8 kierunków × 3 wysokości (impostor).
// Zestaw: `dema/budynki-miasta/drzewa-liscie/` (umowa `drzewa-liscie-1`, wypiek w Blenderze z dodatku Easy Tree —
// `.tmp/blender/drzewa-liscie/`): GLB z siatkami `drzewo__buk-liscie-<n>__lod<k>` (k = 0 / 1), `liscie.png` (atlas
// 8 kęp), `kora.png`, `impostory.png` + `impostory-n.png` (normalne), manifest JSON.
//
// DWA ZESTAWY w tym samym katalogu. `drzewa-liscie` — sam buk; czyta go też Planeta 21, więc zostaje bez zmian. `miasto` (umowa
// `drzewa-liscie-2`, `wczytajDrzewaMiasta`) — buk oraz topola, świerk, sosna i krzew z `scripts/blender/miasto-parki/drzewa.py`;
// `odmiany[].gatunek` mówi, które drzewa lasu rysuje odmiana (`KSZTALT_GATUNKU`).
//
// PARTIE: JEDNA siatka na poziom (lod0, lod1) dla WSZYSTKICH odmian + jedna siatka obrazków, więc nowy gatunek nie dokłada
// rysunku. Siatki odmian leżą w jednym buforze, egzemplarze są ułożone odmianami, a karta dostaje rekordy rysowania pośredniego
// (`setIndirect` z listą przesunięć: ile trójkątów od którego indeksu, ile egzemplarzy od którego). Bufor instancji: rekord
// 8 liczb: iA = (x, y, z, kąt), iB = (skala, odcień, ziarno, w); w = numer poziomu kartek 0 / 1 albo
// odmiana obrazka. Poziom wybiera CPU na egzemplarz z px/m w punkcie drzewa (kamera 3D — z odległości, rzut
// ortograficzny — zoom); w paśmie progu drzewo idzie do OBU list, a shader rozdziela piksele ditherem (próg z tych samych
// uniformów — bez przeskoku). Dwa materiały, graf każdego RAZ; wszystko rozgrzewa strona (`wymusInstancje`).
import * as THREE from 'three/webgpu';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import {
  Fn, abs, asin, atan, attribute, cameraPosition, cameraProjectionMatrix, cameraViewMatrix, cameraWorldMatrix, clamp, cos,
  cross, dFdx, dFdy, dot, float, floor, fract, fwidth, int, length, log2, max, min, mix, mod, normalLocal, normalViewGeometry,
  normalWorld, normalize, positionGeometry, positionView, positionWorld, screenCoordinate, sin, smoothstep, step, texture,
  uniform, uniformArray, uv, varying, vec2, vec3, vec4
} from 'three/tsl';
import { NIEBO } from '../propy-miasta/material.js';
import { PALETA_KORON, barwaKoron, uniformPaletyKoron } from '../../src/3d/miasto/barwyKoron.js';

/** Nastawy (px/m — skala w punkcie drzewa). */
export const DRZEWA_LISCIE = Object.freeze({
  lod0: 6.0,           // od tylu px/m — kartki pełne (~1260 trójkątów)
  lod1: 2.6,           // od tylu — kartki uproszczone (~156); niżej obrazek (2 trójkąty)
  pasmo: 0.18,         // pół szerokości pasma przejścia (ułamek progu) — dither między poziomami
  // rzut gry (ortho, kąt stały 50° nad horyzontem = klatka obrazka wypieczona dokładnie pod tym kątem): obrazek do
  // 7 px/m (drzewo 15 m ≈ 105 px przy klatce 128 px), kartki uproszczone do 10, wyżej pełne
  lod0Orto: 10.0, lod1Orto: 7.0,
  minPx: 3,            // drzewo niższe na ekranie nie rysuje się wcale (krzew 1,8 m znika poniżej 1,7 px/m, buk poniżej 0,2)
  wiatr: 1.0,
  nocKorony: 2.4,      // jak `LASY_OBRAZ.nocKorony` (korony w świetle księżyca jaśniejsze niż sama łuna)
  zapasCienia: 18      // [m] — promień kuli drzewa przy obcinaniu do kadru powiększony (cień drzew tuż za kadrem)
});

const REKORD = 8;

/** Średnia barwa atlasu liści (liniowo) — mnożnik barwy korony = barwa docelowa / średnia. */
const SR_ATLASU = Object.freeze([0.117, 0.217, 0.024]);
/**
 * BARWY KORON („różnokolorowe”, prośba użytkownika 2026-12-12): paleta i plamy wspólne z barwą koron na gruncie
 * (`src/3d/miasto/barwyKoron.js`). Mnożnik liści = barwa z palety / średnia atlasu; `uBarwy` = 0 — sama zieleń (bez
 * nowego pipeline'u).
 */
export { PALETA_KORON };

/**
 * Kształt, którym rysuje się gatunek lasu (`lasy.js`): dąb i brzoza nie mają własnego modelu, więc są bukiem, a podszyt krzewem.
 * Gatunek, którego kształtu zestaw nie ma, też jest bukiem.
 */
export const KSZTALT_GATUNKU = Object.freeze({ dab: 'buk', buk: 'buk', brzoza: 'buk', topola: 'topola', swierk: 'swierk', sosna: 'sosna', krzew: 'krzew', podszyt: 'krzew' });

/** Drzewa miasta: zestaw `miasto` z wszystkimi gatunkami; bez jego plików (nie ma ich w gicie) — sam buk. */
export async function wczytajDrzewaMiasta(baza) {
  try { return await wczytajDrzewaLiscie(baza, 'miasto'); } catch (e) { console.warn(`drzewa miasta: ${e?.message || e} — zostaje sam buk`); return wczytajDrzewaLiscie(baza); }
}

/** Zestaw: { manifest, geometrie: Map(węzeł → geometria, +Z góra), tekstury }. */
export async function wczytajDrzewaLiscie(baza = '/dema/budynki-miasta/drzewa-liscie', nazwa = 'drzewa-liscie') {
  const odp = await fetch(`${baza}/${nazwa}.json`);
  if (!odp.ok) throw new Error(`brak ${baza}/${nazwa}.json (HTTP ${odp.status})`);
  const manifest = await odp.json();
  const gltf = await new GLTFLoader().loadAsync(`${baza}/${nazwa}.glb`);
  const geometrie = new Map();
  gltf.scene.updateMatrixWorld(true);
  gltf.scene.traverse((o) => {
    if (!o.isMesh) return;
    const g = o.geometry.clone();
    g.applyMatrix4(o.matrixWorld);
    g.rotateX(Math.PI / 2);          // glTF (+Y góra) → układ świata (+Z góra)
    geometrie.set(o.name, g);
    if (o.parent?.name) geometrie.set(o.parent.name, g);
  });
  const tl = new THREE.TextureLoader();
  const tex = async (plik, srgb = true, powtarzaj = false) => {
    const t = await tl.loadAsync(`${baza}/${plik}`);
    t.flipY = false;                 // uv jak glTF: v = 0 u góry obrazu
    t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.wrapS = t.wrapT = powtarzaj ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
    t.anisotropy = 8;
    t.needsUpdate = true;
    return t;
  };
  const tekstury = {
    liscie: await tex(manifest.atlas.plik),
    kora: await tex(manifest.kora.plik, true, true),
    imp: await tex(manifest.impostory.plik),
    impN: await tex(manifest.impostory.normalne, false)
  };
  return { manifest, geometrie, tekstury };
}

/** Pamięć tekstur na karcie [B] (RGBA8 z mipmapami). */
export function pamiecTekstur(t) {
  let s = 0;
  for (const x of Object.values(t)) { const im = x.image; if (im) s += im.width * im.height * 4 * (4 / 3); }
  return Math.round(s);
}

// ------------------------------------------------------------------------------------------------ uniformy i wspólne węzły

export function utworzUniformy() {
  return {
    uCzas: uniform(0), uWiatr: uniform(0), uNoc: uniform(0),
    // barwy koron: 1 — paleta (`PALETA_KORON`, w = udział narastająco), 0 — sama zieleń
    uBarwy: uniform(1), uPaleta: uniformPaletyKoron(), uLas21: uniform(0), uJasnosc21: uniform(new THREE.Vector2(...JASNOSC_21)),
    // zanik na skraju okna (strona budowy, kamera 3D): (cx, cy, 1 / półbok okna); z = 0 — bez zaniku
    uSkraj: uniform(new THREE.Vector3(0, 0, 0)),
    uKam: uniform(new THREE.Vector3()),      // kamera WIDOKU (próg poziomu taki sam w passie cienia)
    uOrto: uniform(0), uZoom: uniform(1), uPxK: uniform(1000),
    uProgi: uniform(new THREE.Vector4(DRZEWA_LISCIE.lod0, DRZEWA_LISCIE.lod1, DRZEWA_LISCIE.pasmo, 0)),
    uSlonceKier: uniform(new THREE.Vector3(0, 0, 1)), uSlonceBarwa: uniform(new THREE.Color(0, 0, 0)),
    // barwa liści: mnożnik tekstury (średnia atlasu liniowo 0,117 / 0,217 / 0,024 — bardziej żółta niż paleta lasu
    // 0,095 / 0,185 / 0,058; mnożnik zbliża średnią do palety, `wnetrze` niżej jej nie przyciemnia drugi raz) i kory
    uLiscie: uniform(new THREE.Color(0.97, 0.93, 2.5)),
    // światło nieba na liściach × (korona dostaje światło z całej czaszy, a cienie kartek w mapie cienia są gęste)
    uNieboLisci: uniform(1.7), uKora: uniform(new THREE.Color(0.42, 0.36, 0.31)),
    uPrzeswit: uniform(1.1)
  };
}

/** Udział poziomów (t0 — część pikseli na lod0, t1 — na lod0 + lod1) z px/m środka drzewa; węzły w etapie wierzchołków. */
function udzialy(U, srodek) {
  const d = length(srodek.sub(U.uKam));
  const pxm = mix(U.uPxK.div(max(d, 0.5)), U.uZoom, U.uOrto);
  const b = U.uProgi.z;
  const t0 = smoothstep(U.uProgi.x.mul(float(1).sub(b)), U.uProgi.x.mul(float(1).add(b)), pxm);
  const t1 = smoothstep(U.uProgi.y.mul(float(1).sub(b)), U.uProgi.y.mul(float(1).add(b)), pxm);
  return vec2(t0, t1);
}
/** Próg dithera piksela (IGN) — 0…1. */
const dither = () => fract(float(52.9829189).mul(fract(dot(screenCoordinate.xy, vec2(0.06711056, 0.00583715)))));
/** Punkt sceny w układzie egzemplarzy. Różnią się, gdy grupa drzew jedzie pod kamerą (miasto na planecie, `doMiasta`). */
const naMiasto = (U, p) => (U?.doMiasta ? U.doMiasta.mul(vec4(p, 1.0)).xyz : p);
/** Kierunek DO kamery w punkcie (perspektywa — z położenia, rzut ortograficzny — oś kamery; w passie cienia — kamera cienia). */
function doKamery(p, U = null) {
  const orto = cameraProjectionMatrix.element(3).w;
  const tyl = normalize(cameraWorldMatrix.element(2).xyz);
  return normalize(mix(normalize(naMiasto(U, cameraPosition).sub(p)), tyl, orto));
}
/** Światło nieba w emisji jak propy i `lasy3D` (te same stałe NIEBO), noc × nocKorony. */
function niebo(U, nW, albedo) {
  const N = (k) => mix(vec3(...NIEBO[k][0]), vec3(...NIEBO[k][1]), U.uNoc);
  const irr = mix(mix(N('otoczenieSciana'), N('otoczenieGora'), max(nW.z, 0.0)), N('otoczenieDol'), max(nW.z.negate(), 0.0));
  return albedo.mul(irr).mul(U.uNoc.mul(DRZEWA_LISCIE.nocKorony - 1).add(1.0));
}
/** Przeświecanie liści: pod słońce (patrząc ku niemu) i od tyłu kartki. */
function przeswit(U, nW, V, albedo, sila) {
  const L = U.uSlonceKier;
  const pod = max(dot(V.negate(), L), 0.0);
  const pod4 = pod.mul(pod).mul(pod).mul(pod);
  const tyl = max(dot(nW.negate(), L), 0.0);
  return albedo.mul(U.uSlonceBarwa).mul(pod4.mul(0.55).add(tyl.mul(0.22))).mul(sila).mul(U.uPrzeswit);
}
/**
 * DRZEWO BORU w polu odcienia rekordu: odcień + `ZNACZNIK_BORU` (odcień egzemplarza leży w −1…1) — strona budowy rysuje
 * drzewami z kartek także świerki i sosny lasu (`ustawRekordy`, źródło z `iglaste`); korona boru ma stałą ciemną, chłodną
 * zieleń `BARWA_BORU` (bez jesiennych barw palety).
 */
const ZNACZNIK_BORU = 4;
/** Zieleń boru: chłodna (świerkowa) i cieplejsza (sosnowa) — odcień na egzemplarz z ziarna. */
const BARWA_BORU = Object.freeze([[0.052, 0.118, 0.072], [0.075, 0.13, 0.06]]);
const borZOdcienia = (o) => step(ZNACZNIK_BORU / 2, o);
/**
 * MIASTO NA PLANECIE 21 (`uLas21` = 1, gdy moduł dostał `doMiasta`): drzewa parków i ulic stoją tuż przy jej lesie, więc biorą jego barwy —
 * ta sama średnia liścia i ten sam odcień z drzewa na drzewo co `dema/planeta-seamless/gestyLas.js` (`LISC`, `odcienDrzewa`, `barwaStanu`).
 * Dawna zieleń miasta miała trzy razy więcej niebieskiego i park wyglądał jak z innej gry (zmierzone na zrzucie 2026-12-28: B/G 0,27 wobec 0,10).
 * Światła obu scen się różnią, dlatego trzy liczby są dobrane na zrzutach z gry, z parkiem i lasem w jednym kadrze (o 9, 13, 18 i 23 średnia
 * jasność różni się od lasu o 6–18%): `JASNOSC_21` (liściaste, iglaste), `NIEBO_21` (światło nieba na liściach) i `SLONCE_21`, czyli o ile
 * ciemnieje liść w wysokim słońcu i nocą, bo las planety trzyma wtedy stałą jasność. Iglaste są tu ciemniejsze od liściastych, ale tak samo ciepłe.
 */
const LISC_21 = Object.freeze([0.118, 0.199, 0.031]), JASNOSC_21 = Object.freeze([1.3, 0.9]), NIEBO_21 = 3.9;
const SLONCE_21 = Object.freeze({ od: 0.5, do: 0.76, wysoko: 0.15, noc: 0.12 });
const BOR_21 = Object.freeze([[0.034, 0.078, 0.02], [0.05, 0.092, 0.021]]);
function las21(U, ziarno) {
  const los = (k) => fract(ziarno.mul(k)), stan = los(13.7).mul(0.5).add(0.3), wz = (b) => vec3(...b.map((c, i) => c / SR_ATLASU[i]));
  const odcien = mix(vec3(0.24, 0.37, 0.55), vec3(0.66, 0.63, 0.47), los(71.93)).mul(mix(vec3(0.72, 0.84, 1.0), vec3(1.2, 1.1, 0.86), stan));
  return { lisc: wz(LISC_21).mul(odcien).mul(U.uJasnosc21.x), bor: mix(wz(BOR_21[0]), wz(BOR_21[1]), los(3.71)).mul(U.uJasnosc21.y) };
}
/** Odcień egzemplarza (−1 … 1 → chłodna / ciepła zieleń) — jak `lasy3D`; znacznik boru zdjęty. */
const odcienLisci = (o) => mix(vec3(0.86, 1.0, 1.12), vec3(1.16, 1.05, 0.76), clamp(o.sub(borZOdcienia(o).mul(ZNACZNIK_BORU)).mul(0.5).add(0.5), 0.0, 1.0));

/**
 * Mnożnik barwy liści egzemplarza (etap wierzchołków → varying płaski): barwa z palety koron w miejscu drzewa (plamy
 * szumu + ziarno egzemplarza, `barwaKoron`) / średnia atlasu; `uBarwy` = 0 — dawna zieleń (`uLiscie`); drzewo boru
 * (znacznik w odcieniu) — `BARWA_BORU` zawsze. Na Planecie 21 (`uLas21`) — barwy jej lasu.
 */
function mnoznikLisci(U, x, y, ziarno, odcien) {
  const cel = barwaKoron(U.uPaleta, x, y, ziarno);
  const lisciaste = mix(vec3(U.uLiscie), cel.div(vec3(...SR_ATLASU)), U.uBarwy);
  const bor = mix(vec3(...BARWA_BORU[0].map((c, i) => c / SR_ATLASU[i])), vec3(...BARWA_BORU[1].map((c, i) => c / SR_ATLASU[i])), fract(ziarno.mul(3.71)));
  const L = las21(U, ziarno);
  return mix(mix(lisciaste, L.lisc, U.uLas21), mix(bor, L.bor, U.uLas21), borZOdcienia(odcien));
}
/** Zanik drzewa na skraju okna (1 w środku, 0 na brzegu kwadratu `uSkraj`; z = 0 — zawsze 1). */
const zanikSkraju = (U, xy) => {
  const o = abs(xy.sub(U.uSkraj.xy)).mul(U.uSkraj.z);
  return float(1.0).sub(smoothstep(0.79, 1.0, max(o.x, o.y)));
};

/**
 * Poziom mipmapy z MNIEJSZEJ pochodnej uv × rozmiar tekstury (jak dla kartki zwróconej do kamery), do 4.
 * AGENT: kartka widziana pod ostrym kątem ma jedną pochodną dużą — próbnik (i każda miara z większej pochodnej) brał dla
 * niej mipmapę całej kępy: rozmyta plama w uśrednionej barwie, a alfa ~0,3 po wzmocnieniu przechodziła próg — w koronie
 * wisiały „welony” (wyglądały jak półprzezroczyste; A/B: tak samo bez alpha-to-coverage i bez dithera). Próbka liści
 * idzie JAWNIE tym poziomem (`.level`), a alfa × (1 + k · poziom) — kartki z daleka nie „łysieją”.
 */
function poziomMip(u, w, h) {
  const t = u.mul(vec2(w, h));
  const d = min(length(dFdx(t)), length(dFdy(t)));
  return clamp(log2(max(d, 1.0)), 0.0, 4.0);
}

// ------------------------------------------------------------------------------------------------ materiał kartek

/**
 * Materiały lod0 / lod1 (grafy RAZ): `w` rekordu = poziom (0 / 1) — który przedział dithera jest jego. Zwraca
 * { m, mGl }: `m` — pełne cieniowanie, `mGl` — PRZEBIEG GŁĘBI (opcja `glebia`, domyślnie): ta sama pozycja i alfa (wycięcie,
 * dither poziomu, zanik z boku), bez barwy i światła; rysuje się pierwszy (renderOrder −10) i rzuca cień, a `m` bez
 * zapisu głębi z przesunięciem ku kamerze — cieniowanie liczy się w praktyce tylko dla widocznej warstwy liści, nie dla
 * każdej z kilkunastu nakładających się kartek (wycięta alfa wyłącza wczesny test głębi). `mGl` = null bez opcji.
 */
export function utworzMaterialKartek(U, tx, atlas, opcje = {}) {
  const O = { a2c: true, mipK: 0.22, ostrosc: 0, zBoku: true, glebia: true, dbgLod: false, dbgDither: true, dbgUv: false, cienWlasny: false, ...opcje };
  const iA = attribute('iA', 'vec4');
  const iB = attribute('iB', 'vec4');
  const kol = attribute('color', 'vec4');
  const n0 = attribute('normal', 'vec3');

  const obrot = (v, c, s) => vec3(v.x.mul(c).sub(v.y.mul(s)), v.x.mul(s).add(v.y.mul(c)), v.z);
  // pozycja bez wiatru (pass cienia: cień nie drga — mapa cienia nie musi się odświeżać co klatkę) i z wiatrem
  const pozycja = (zWiatrem) => Fn(() => {
    const c = cos(iA.w).toVar(), s = sin(iA.w).toVar();
    const sk = iB.x.mul(zanikSkraju(U, iA.xy)).toVar();
    const p = positionGeometry.mul(sk).toVar();
    normalLocal.assign(obrot(n0, c, s));
    if (!zWiatrem) return obrot(p, c, s).add(iA.xyz);
    const t = U.uCzas, w = U.uWiatr;
    const faza = iB.z.mul(6.2832);
    // kołysanie korony: zgięcie od podstawy (wysokość²), podmuch wędrujący po lesie; pień przy ziemi stoi
    const h = clamp(p.z.div(sk.mul(15.0)), 0.0, 1.3);
    const podmuch = sin(t.mul(0.37).add(iA.x.mul(0.012)).add(iA.y.mul(0.009))).mul(0.5).add(0.8);
    const amp = h.mul(h).mul(w).mul(0.3).mul(sk).mul(podmuch);
    const wx = sin(t.mul(1.1).add(faza)).mul(amp).add(amp.mul(0.5));
    const wy = sin(t.mul(0.83).add(faza.mul(1.7))).mul(amp).mul(0.45);
    // drżenie kartek (tylko liście): wzdłuż normalnej, waga COLOR_0.B (końce gałęzi), faza kartki COLOR_0.A
    const dr = sin(t.mul(5.3).add(kol.w.mul(6.2832)).add(dot(p, vec3(0.9, 1.3, 0.7)))).mul(kol.z).mul(kol.y).mul(w).mul(0.06).mul(sk);
    const pd = p.add(n0.mul(dr)).add(vec3(dr.mul(0.6), dr.mul(-0.4), 0.0));
    return obrot(pd, c, s).add(iA.xyz).add(vec3(wx, wy, 0.0));
  })();

  // poziom: udziały t0 / t1 z px/m środka drzewa (w etapie wierzchołków, stałe na egzemplarz)
  const vT = varying(udzialy(U, iA.xyz.add(vec3(0.0, 0.0, iB.x.mul(8.0)))), 'vDlT').setInterpolation('flat');
  const vB = varying(iB, 'vDlB').setInterpolation('flat');
  const vKol = varying(kol, 'vDlKol');
  const vMn = varying(mnoznikLisci(U, iA.x, iA.y, iB.z, iB.y), 'vDlMn').setInterpolation('flat');

  /** Piksel należy do tego poziomu (dither IGN): lod0 bierze d < t0, lod1 — t0 ≤ d < t1. */
  const mojPiksel = () => {
    const d = dither();
    return O.dbgDither ? mix(step(d, vT.x), step(vT.x, d).mul(step(d, vT.y)), vB.w) : float(1.0);
  };
  /** Alfa kartki: wycięcie z atlasu (poziom mipmapy z mniejszej pochodnej), zanik z boku; dither poziomu — w masce. */
  const alfaKartki = (u, mip, lisc) => {
    const pV = positionView.toVar();
    const nG = normalize(cross(dFdx(pV), dFdy(pV))).toVar();
    const rodzaj = step(0.5, vKol.y);
    // kartka widziana z boku (kąt < ~15°) — alfa gaśnie: zamiast „kreski” nic
    const orto = cameraProjectionMatrix.element(3).w;
    const V = normalize(mix(normalize(pV.negate()), vec3(0.0, 0.0, 1.0), orto));
    const zBoku = O.zBoku ? smoothstep(0.14, 0.42, abs(dot(nG, V))) : float(1.0);
    let aL = lisc.a.mul(mip.mul(O.mipK).add(1.0)).mul(zBoku);
    if (O.ostrosc > 0) aL = clamp(aL.sub(0.5).div(max(fwidth(aL).div(O.ostrosc), 1e-4)).add(0.5), 0.0, 1.0);
    const a = mix(float(1.0), aL, rodzaj);
    // dawny obraz (A/B): dither poziomu w alfie — także w passie cienia (wzór IGN w mapie cienia)
    return O.cienWlasny ? a.mul(mojPiksel()) : a;
  };
  // AGENT: dither poziomu siedzi w `maskNode` (tylko obraz), a pass cienia dostaje `maskShadowNode`: drzewo rzuca cień
  // JEDNĄ postacią wybraną na całe drzewo — lod0, gdy ma w kadrze choć trochę pikseli lod0 (t0 > 0), lod1, gdy t0 = 0
  // i t1 > 0, obrazek dopiero przy t1 = 0. Dawniej dither IGN liczył się też w pikselach mapy cienia: w paśmie przejścia
  // lod1 ↔ obrazki mapa miała wzór IGN (ukośne kreski), a kartki dostawały cień płaszczyzny własnego obrazka (połowa
  // korony z prostą granicą) — w kamerze swobodnej ciemny, kreskowany „pasek” przez las (zgłoszenie 2026-12-12). W rzucie
  // gry pasma nie ma (próg wspólny dla kadru). Kartki w cieniu kartek własnego drzewa — jak poza pasmem.
  const maskaObrazu = mojPiksel().greaterThan(0.5);
  const bezT0 = step(vT.x, 0.0);                       // 1, gdy t0 ≤ 0
  const maskaCienia = mix(bezT0.oneMinus(), bezT0.mul(step(vT.y, 0.0).oneMinus()), vB.w).greaterThan(0.5);
  const glebiaNode = Fn(() => {
    const u = uv().toVar();
    const mip = poziomMip(u, atlas.szer, atlas.wys).toVar();
    return vec4(0.0, 0.0, 0.0, alfaKartki(u, mip, texture(tx.liscie, u).level(mip)));
  })();

  const kolorNode = Fn(() => {
    const u = uv().toVar();
    // pochodne przed rozgałęzieniami (pułapka 15)
    const mip = poziomMip(u, atlas.szer, atlas.wys).toVar();
    const lisc = texture(tx.liscie, u).level(mip).toVar();
    const kora = texture(tx.kora, u);
    const rodzaj = step(0.5, vKol.y);
    const lod = vB.w;
    const alfa = alfaKartki(u, mip, lisc);
    const liscie = lisc.rgb.mul(vMn).mul(odcienLisci(vB.y));
    // ciemność wnętrza korony łagodnie (atlas ma już zacienienie kępy): 0,5 … 1 — tak samo w wypieku obrazków
    const barwa = mix(kora.rgb.mul(U.uKora), liscie, rodzaj).mul(mix(0.5, 1.0, vKol.x));
    if (O.dbgUv) return vec4(fract(u.mul(vec2(64.0, 32.0))).mul(0.6), mip.div(4.0), alfa);
    if (O.dbgLod) return vec4(mix(vec3(1.0, 0.1, 0.1), vec3(0.1, 1.0, 0.1), lod).mul(0.3), alfa);
    return vec4(barwa, alfa);
  })();

  const emisja = Fn(() => {
    const nW = normalize(normalWorld).toVar();
    const V = doKamery(positionWorld);
    const albedo = kolorNode.rgb;
    const lisc = step(0.5, vKol.y);
    return niebo(U, nW, albedo).mul(mix(float(1.0), U.uNieboLisci, lisc)).add(przeswit(U, nW, V, albedo, lisc.mul(vKol.x).mul(vKol.x)));
  })();

  // AGENT: materiał ROZPRASZAJĄCY (Lambert), nie PBR — wygięta normalna kartki bywa odwrócona od kamery (druga strona
  // korony), a Fresnel MeshStandard przy kącie ślizgowym dawał na takich kartkach pełne odbicie otoczenia: jasne
  // „szklane welony” w koronie (rozpoznanie: barwa diagnostyczna uv — płatów nie ma; bez A2C i bez dithera — są)
  const m = new THREE.MeshLambertNodeMaterial({ side: THREE.DoubleSide });
  m.name = 'drzewa z kartek (partia)';
  m.map = null; m.alphaMap = null;          // pułapka 17
  m.positionNode = pozycja(true);
  m.castShadowPositionNode = pozycja(false);
  m.colorNode = kolorNode;
  m.normalNode = normalViewGeometry;        // wygięta normalna z obu stron kartki (bez odwracania na tyle)
  m.emissiveNode = emisja;
  m.alphaTest = 0.5;
  m.alphaToCoverage = O.a2c;
  if (!O.cienWlasny) { m.maskNode = maskaObrazu; m.maskShadowNode = maskaCienia; }
  if (!O.glebia) return { m, mGl: null };
  // główny przebieg po przebiegu głębi: bez zapisu głębi, przesunięty ku kamerze (LessEqual wobec głębi z `mGl` przy
  // różnicy zaokrągleń dwóch programów wierzchołków)
  m.depthWrite = false;
  m.polygonOffset = true; m.polygonOffsetFactor = -1; m.polygonOffsetUnits = -2;
  const mGl = new THREE.MeshBasicNodeMaterial({ side: THREE.DoubleSide });
  mGl.name = 'drzewa z kartek: głębia (partia)';
  mGl.map = null; mGl.alphaMap = null;
  mGl.positionNode = m.positionNode;
  mGl.castShadowPositionNode = m.castShadowPositionNode;
  mGl.colorNode = glebiaNode;
  mGl.colorWrite = false;
  mGl.fog = false;
  mGl.alphaTest = 0.5;
  mGl.alphaToCoverage = O.a2c;
  if (!O.cienWlasny) { mGl.maskNode = maskaObrazu; mGl.maskShadowNode = maskaCienia; }
  return { m, mGl };
}

// ------------------------------------------------------------------------------------------------ materiał obrazków

/**
 * Materiał obrazków z daleka (graf RAZ): kwad zwrócony do kamery, klatka z kierunku patrzenia (4 klatki, wagi).
 * Opcja `cienWlasny` (tylko A/B, wspólna z kartkami) — dawny cień: dither poziomu w alfie (także w passie cienia)
 * i obrazek w cieniu własnego kwadu cienia (ukośne paski).
 */
export function utworzMaterialObrazkow(U, tx, man, opcje = {}) {
  const O = { cienWlasny: false, ...opcje };
  const imp = man.impostory;
  const NO = man.odmiany.length, NA = imp.azymuty, NE = imp.elewacje.length;
  const E0 = imp.elewacje[0], DE = imp.elewacje[1] - imp.elewacje[0];
  const uOdm = uniformArray(man.odmiany.map((o) => new THREE.Vector4(...o.srodekObrazka, o.bokObrazka)), 'vec4').setName('dlOdmiany');
  const iA = attribute('iA', 'vec4');
  const iB = attribute('iB', 'vec4');
  const q = positionGeometry;            // kwad ±0,5 w XY

  // skala egzemplarza z zanikiem na skraju okna; środek obrazka i kierunek do kamery — liczone osobno w każdym użyciu
  // (pułapka 36 / 39: bez wspólnych węzłów etapów)
  const skE = () => iB.x.mul(zanikSkraju(U, iA.xy));
  const srodek = () => {
    const o = uOdm.element(int(iB.w));
    const c = cos(iA.w), s = sin(iA.w);
    const sr = o.xyz.mul(skE());
    return iA.xyz.add(vec3(sr.x.mul(c).sub(sr.y.mul(s)), sr.x.mul(s).add(sr.y.mul(c)), sr.z));
  };
  const positionNode = Fn(() => {
    const o = uOdm.element(int(iB.w));
    const p = srodek().toVar();
    const k = doKamery(p, U).toVar();
    const f = k.negate();
    const prawo = normalize(cross(f, vec3(0.0, 0.0, 1.0)).add(vec3(1e-4, 0.0, 0.0))).toVar();
    const gora = cross(prawo, f);
    const bok = o.w.mul(skE());
    // wiatr: górna krawędź kołysze się jak korona (amplituda jak kartki przy h ≈ 1)
    const t = U.uCzas;
    const amp = U.uWiatr.mul(0.3).mul(skE()).mul(q.y.add(0.5)).mul(sin(t.mul(0.37).add(iA.x.mul(0.012)).add(iA.y.mul(0.009))).mul(0.5).add(0.8));
    const wx = sin(t.mul(1.1).add(iB.z.mul(6.2832))).mul(amp).add(amp.mul(0.5));
    normalLocal.assign(k);
    return p.add(prawo.mul(q.x.mul(bok))).add(gora.mul(q.y.mul(bok))).add(vec3(wx, 0.0, 0.0));
  })();

  // klatki: azymut i wysokość kierunku do kamery w układzie drzewa (etap wierzchołków, stałe na egzemplarz):
  // (kolumna k0, kolumna k1, wiersz j0, waga azymutu), waga wysokości osobno
  const elewacja = () => {
    const k = doKamery(srodek(), U);
    const el = asin(clamp(k.z, -1.0, 1.0)).mul(57.29578);
    return clamp(el.sub(E0).div(DE), 0.0, NE - 1.0001);
  };
  // (kolumna k0, kolumna k1, wiersz najbliższej wysokości, waga azymutu): mieszane są tylko dwa sąsiednie azymuty —
  // wysokość najbliższa (4 próbki zamiast 8; w rzucie gry kąt jest stały i równy klatce 50°)
  const vK = varying(Fn(() => {
    const k = doKamery(srodek(), U).toVar();
    const c = cos(iA.w), s = sin(iA.w);
    const lx = k.x.mul(c).add(k.y.mul(s)), ly = k.y.mul(c).sub(k.x.mul(s));
    const a = fract(atan(ly, lx).div(6.2831853)).mul(NA).toVar();
    const k0 = floor(a);
    const e = elewacja().toVar();
    return vec4(k0, mod(k0.add(1.0), NA), iB.w.mul(NE).add(floor(e.add(0.5))), a.sub(k0));
  })(), 'vImpK').setInterpolation('flat');
  const vT = varying(udzialy(U, iA.xyz.add(vec3(0.0, 0.0, iB.x.mul(8.0)))), 'vImpT').setInterpolation('flat');
  const vB = varying(iB, 'vImpB').setInterpolation('flat');
  const vKat = varying(iA.w, 'vImpKat').setInterpolation('flat');
  const vQ = varying(vec2(q.x.add(0.5), float(0.5).sub(q.y)), 'vImpQ');
  const vMn = varying(mnoznikLisci(U, iA.x, iA.y, iB.z, iB.y), 'vImpMn').setInterpolation('flat');

  const W = imp.szer, H = imp.wys;
  const uvK = (kk, ww) => vec2(kk.add(vQ.x).div(NA), ww.add(vQ.y).div(NO * NE));
  const kolorNode = Fn(() => {
    const mip = poziomMip(vec2(vQ.x.div(NA), vQ.y.div(NO * NE)), W, H).toVar();
    const fk = vK.w;
    const s0 = texture(tx.imp, uvK(vK.x, vK.z)).toVar(), s1 = texture(tx.imp, uvK(vK.y, vK.z)).toVar();
    const a0 = s0.a.mul(float(1).sub(fk)), a1 = s1.a.mul(fk);
    const alfa = a0.add(a1).toVar();
    const rgb = s0.rgb.mul(a0).add(s1.rgb.mul(a1)).div(max(alfa, 1e-4));
    const a = alfa.mul(mip.mul(0.22).add(1.0));
    // AGENT: wypiek obrazków zostawia korę w surowej barwie tekstury (× ciemność wnętrza), liście też surowe — mnożnik
    // liści (niebieski × 2,5) na korze dawał FIOLETOWE pnie. Kora / liść z zieloności piksela (liść: (G − B) / G ≈ 0,85,
    // kora ≈ 0,2): kora × `uKora` jak w kartkach, liście × barwa korony egzemplarza × odcień
    const zielen = rgb.y.sub(rgb.z).div(rgb.y.add(0.01));
    const lisc = smoothstep(0.3, 0.55, zielen);
    const barwa = rgb.mul(mix(vec3(U.uKora), vMn.mul(odcienLisci(vB.y)), lisc));
    // dither poziomu (piksel obrazka: d ≥ t1) — w masce obrazu; dawny obraz (A/B) — w alfie, także w passie cienia
    return vec4(barwa, O.cienWlasny ? a.mul(step(vT.y, dither())) : a);
  })();
  // normalna obrazka (układ drzewa) → świat (obrót egzemplarza)
  const nSwiat = Fn(() => {
    const nn = mix(texture(tx.impN, uvK(vK.x, vK.z)).rgb, texture(tx.impN, uvK(vK.y, vK.z)).rgb, vK.w);
    const nl = normalize(nn.mul(2.0).sub(1.0)).toVar();
    const c = cos(vKat), s = sin(vKat);
    return normalize(vec3(nl.x.mul(c).sub(nl.y.mul(s)), nl.x.mul(s).add(nl.y.mul(c)), nl.z));
  })().toVar('impNSw');

  const m = new THREE.MeshLambertNodeMaterial({ side: THREE.DoubleSide });
  m.name = 'drzewa z kartek: obrazki (partia)';
  m.map = null; m.alphaMap = null;
  m.positionNode = positionNode;
  if (!O.cienWlasny) {
    // dither poziomu tylko w obrazie; w passie cienia obrazek rzuca cień wyłącznie za drzewo bez kartek w kadrze (t1 = 0)
    // — w paśmie przejścia cień daje lod1 (wybór na całe drzewo, jak `maskaCienia` kartek)
    m.maskNode = step(vT.y, dither()).greaterThan(0.5);
    m.maskShadowNode = step(vT.y, 0.0).greaterThan(0.5);
    // AGENT: obrazek odbiera cień z punktu przesuniętego WZDŁUŻ promienia słońca do płaszczyzny własnego kwadu cienia.
    // W passie cienia kwad obraca się do słońca (`doKamery` — kamera cienia), w obrazie do kamery widoku: oba przechodzą
    // przez środek drzewa, więc część obrazka za płaszczyzną własnego kwadu cienia była w cieniu z PROSTĄ granicą — w lesie
    // tysiące równoległych ukośnych linii („paski” na koronach w kamerze swobodnej, zgłoszenie 2026-12-12). Przesunięcie
    // wzdłuż L nie zmienia miejsca odczytu mapy cienia, tylko porównywaną głębię: kwad cienia drzewa stoi prostopadle do L
    // (głębia stała), więc własny cień znika, cienie sąsiadów i grunt bez zmian. Kierunek z `ustawSlonce` (strona musi go
    // podawać — to samo słońce co światło z cieniem). Zapas 0,75 m — przesunięcie wiatru (kwad widoku i cienia gną się
    // w innych płaszczyznach). Dawny obraz (A/B): opcja `cienWlasny`.
    const vSr = varying(srodek(), 'vImpSr').setInterpolation('flat');
    m.receivedShadowPositionNode = Fn(() => {
      const L = normalize(U.uSlonceKier).toVar();
      const s = max(dot(vSr.sub(naMiasto(U, positionWorld)), L), 0.0).add(0.75);
      return positionWorld.add(L.mul(s));
    })();
  }
  m.colorNode = kolorNode;
  m.normalNode = normalize(cameraViewMatrix.mul(vec4(nSwiat, 0.0)).xyz);
  m.emissiveNode = Fn(() => {
    const V = doKamery(positionWorld);
    const albedo = kolorNode.rgb;
    return niebo(U, nSwiat, albedo).mul(U.uNieboLisci).add(przeswit(U, nSwiat, V, albedo, float(0.7)));
  })();
  m.alphaTest = 0.5;
  m.alphaToCoverage = true;
  return m;
}

// ------------------------------------------------------------------------------------------------ partie

/** Siatki odmian w jednej: { geo, zakresy: [{ od, ile }] } — który kawałek indeksu należy do której odmiany. */
function scalOdmiany(lista) {
  const geo = new THREE.BufferGeometry(), zakresy = [];
  for (const [a, k] of [['position', 3], ['normal', 3], ['uv', 2], ['color', 4]]) {
    const w = new Float32Array(lista.reduce((s, g) => s + g.getAttribute('position').count, 0) * k); let o = 0;
    for (const g of lista) { const b = g.getAttribute(a); for (let i = 0; i < b.count; i++) for (let q = 0; q < k; q++) w[o++] = b.getComponent(i, q); }
    geo.setAttribute(a, new THREE.BufferAttribute(w, k));
  }
  const idx = []; let baza = 0;
  for (const g of lista) {
    const n = g.getAttribute('position').count, od = idx.length;
    if (g.index) for (let i = 0; i < g.index.count; i++) idx.push(g.index.getX(i) + baza); else for (let i = 0; i < n; i++) idx.push(i + baza);
    zakresy.push({ od, ile: idx.length - od }); baza += n;
  }
  geo.setIndex(new THREE.BufferAttribute(baza > 65535 ? Uint32Array.from(idx) : Uint16Array.from(idx), 1));
  return { geo, zakresy };
}

/**
 * Partia: bufor instancji i siatka na geometrii modelu (+ siatka przebiegu głębi). Pojemność rośnie (`pojemnoscPartii`)
 * — nowy bufor, nowe geometrie i NOWE siatki na tym samym materiale i układzie atrybutów (ten sam pipeline). Z `zakresy` (siatki
 * odmian w jednej geometrii) rysuje się pośrednio: `ile[v]` egzemplarzy odmiany v leży w buforze od `od[v]`.
 */
function partia(geo, material, pojemnosc, nazwa, grupa, matGl = null, zakresy = null) {
  const pa = { geo, material, matGl, nazwa, grupa, mesh: null, meshGl: null, dane: null, bufor: null, cap: 0, n: 0, zakresy,
    posrednie: zakresy ? new THREE.IndirectStorageBufferAttribute(new Uint32Array(5 * zakresy.length), 5) : null,
    ile: zakresy ? new Uint32Array(zakresy.length) : null, od: zakresy ? new Uint32Array(zakresy.length) : null,
    trojkaty: (geo.index ? geo.index.count : geo.getAttribute('position').count) / 3 };
  pojemnoscPartii(pa, pojemnosc);
  return pa;
}
/**
 * Bufor instancji o pojemności ≥ n. AGENT: jak `lasy3D.pojemnosc` — podmiana atrybutów na tej samej siatce w three r183
 * nie wystarcza (obiekt renderu trzyma stary bufor), a starej geometrii nie zwalniamy (`dispose` niszczy też wspólne
 * bufory pozycji, normalnych i indeksu modelu).
 */
function pojemnoscPartii(pa, n) {
  if (pa.cap >= n) return false;
  let cap = Math.max(256, pa.cap);
  while (cap < n) cap *= 2;
  const dane = new Float32Array(cap * REKORD);
  if (pa.dane) dane.set(pa.dane.subarray(0, pa.n * REKORD));
  const bufor = new THREE.InstancedInterleavedBuffer(dane, REKORD, 1);
  const ig = new THREE.InstancedBufferGeometry();
  for (const a of ['position', 'normal', 'uv', 'color']) if (pa.geo.getAttribute(a)) ig.setAttribute(a, pa.geo.getAttribute(a));
  if (pa.geo.index) ig.setIndex(pa.geo.index);
  if (pa.posrednie) ig.setIndirect(pa.posrednie, adresy(pa));
  ig.setAttribute('iA', new THREE.InterleavedBufferAttribute(bufor, 4, 0));
  ig.setAttribute('iB', new THREE.InterleavedBufferAttribute(bufor, 4, 4));
  const stara = pa.mesh, staraGl = pa.meshGl;
  ig.instanceCount = stara ? stara.geometry.instanceCount : 0;
  const mesh = new THREE.Mesh(ig, pa.material);
  mesh.name = pa.nazwa;
  mesh.frustumCulled = false;
  mesh.castShadow = !pa.matGl;
  mesh.receiveShadow = true;
  mesh.matrixAutoUpdate = false;
  mesh.visible = stara ? stara.visible : false;
  if (stara) pa.grupa.remove(stara);
  pa.grupa.add(mesh);
  let meshGl = null;
  if (pa.matGl) {
    // ta sama geometria (licznik instancji wspólny); cień rzuca przebieg głębi (wycięta alfa), główna siatka nie
    meshGl = new THREE.Mesh(ig, pa.matGl);
    meshGl.name = `${pa.nazwa} (głębia)`;
    meshGl.frustumCulled = false; meshGl.castShadow = true; meshGl.receiveShadow = false; meshGl.matrixAutoUpdate = false;
    meshGl.renderOrder = -10;
    meshGl.visible = staraGl ? staraGl.visible : false;
    if (staraGl) pa.grupa.remove(staraGl);
    pa.grupa.add(meshGl);
  }
  Object.assign(pa, { mesh, meshGl, dane, bufor, cap });
  return true;
}
/** Przesunięcia [B] rekordów z niezerową liczbą egzemplarzy; bez nich zostaje pierwszy (rysuje zero sztuk). */
function adresy(pa) {
  const a = [];
  for (let v = 0; v < pa.zakresy.length; v++) if (pa.ile[v]) a.push(20 * v);
  return a.length ? a : [0];
}
function wyslij(pa) {
  if (pa.posrednie) {
    const R = pa.posrednie.array;
    for (let v = 0; v < pa.zakresy.length; v++) { R[5 * v] = pa.zakresy[v].ile; R[5 * v + 1] = pa.ile[v]; R[5 * v + 2] = pa.zakresy[v].od; R[5 * v + 3] = 0; R[5 * v + 4] = pa.od[v]; }
    pa.posrednie.needsUpdate = true; pa.mesh.geometry.indirectOffset = adresy(pa);
  }
  pa.mesh.geometry.instanceCount = pa.n;
  pa.mesh.visible = pa.n > 0;
  if (pa.meshGl) pa.meshGl.visible = pa.n > 0;
  if (pa.n) { pa.bufor.clearUpdateRanges(); pa.bufor.addUpdateRange(0, pa.n * REKORD); pa.bufor.needsUpdate = true; }
}

/** Kwad obrazka ±0,5 (XY), normalna +Z. */
function kwad() {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1], 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 1, 1, 1, 1, 0, 0, 0], 2));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  return g;
}

/**
 * Drzewa z kartek. `drzewa` — [{ x, y, z, kat, skala, wariant (0…), odcien (−1…1), ziarno (0…1) }] (lista początkowa;
 * w biegu `ustawDrzewa(lista)` albo `ustawRekordy(źródła)` — rekordy lasu `lasy3D`). Zwraca { grupa, U, N, materialy,
 * ustawWidok(kamera, wysPx, zoomOrto) → liczba drzew, które zmieniły postać rzucającą cień, ustawDrzewa, ustawRekordy,
 * czas(t), ustawNoc(b), ustawWiatr(b), ustawBarwy(b), ustawSlonce(kier, barwa, moc), wymusInstancje(), stats() }.
 */
export function utworzDrzewaLiscie({ zestaw, drzewa = [], N: N0 = DRZEWA_LISCIE, opcje = {}, doMiasta = null }) {
  const N = { ...N0 };
  const U = Object.assign(utworzUniformy(), { doMiasta });
  if (doMiasta) { U.uLas21.value = 1; U.uNieboLisci.value = NIEBO_21; }
  const man = zestaw.manifest;
  const { m: matK, mGl: matKGl } = utworzMaterialKartek(U, zestaw.tekstury, man.atlas, opcje);
  const matO = utworzMaterialObrazkow(U, zestaw.tekstury, man, opcje);
  const grupa = new THREE.Group();
  grupa.name = 'drzewa z kartek';
  const cap0 = Math.max(256, drzewa.length);
  const kartek = [0, 1].map((k) => {
    const { geo, zakresy } = scalOdmiany(man.odmiany.map((o) => {
      const g = zestaw.geometrie.get(o.lod[k].wezel);
      if (!g) throw new Error(`drzewa z kartek: brak ${o.lod[k].wezel}`);
      return g;
    }));
    return partia(geo, matK, cap0, `drzewa z kartek: lod${k}`, grupa, matKGl, zakresy);
  });
  const obrazki = partia(kwad(), matO, cap0, 'drzewa z kartek: obrazki', grupa);
  const wszystkie = [...kartek, obrazki];
  const NO = man.odmiany.length;
  /** Gatunek lasu → numery odmian jego kształtu. */
  const odmianyKsztaltu = new Map();
  man.odmiany.forEach((o, v) => { const g = o.gatunek || 'buk'; if (!odmianyKsztaltu.has(g)) odmianyKsztaltu.set(g, []); odmianyKsztaltu.get(g).push(v); });
  const odmianyGatunku = (g) => odmianyKsztaltu.get(KSZTALT_GATUNKU[g] || 'buk') || odmianyKsztaltu.get('buk') || [0];
  // wysokość odmiany × skala — promień kuli do obcinania
  const wys = man.odmiany.map((o) => o.wysokosc);
  const frustum = new THREE.Frustum(), mPV = new THREE.Matrix4(), kula = new THREE.Sphere();
  const stan = { instancje: [0, 0, 0], trojkaty: 0, rysunki: 0, ms: 0, wzrosty: 0, msRekordow: 0 };

  // — drzewa w tablicach typowanych (pojemność rośnie); `rzuca` — postać rzucająca cień przy ostatnim `ustawWidok`
  //   (0 lod0, 1 lod1, 2 obrazek, 3 poza kadrem)
  //   `co` — poziomy, na których drzewo jest w tej klatce (bit 0 lod0, bit 1 lod1, bit 2 obrazek)
  const D = { n: 0, cap: 0, x: null, y: null, z: null, kat: null, sk: null, odc: null, zia: null, war: null, rzuca: null, co: null };
  function pojemnoscDrzew(n) {
    if (D.x && D.cap >= n) return;
    let cap = Math.max(1024, D.cap);
    while (cap < n) cap *= 2;
    const F = (s) => { const a = new Float32Array(cap); if (s) a.set(s.subarray(0, D.n)); return a; };
    const war = new Uint8Array(cap), rzuca = new Uint8Array(cap).fill(3);
    if (D.war) { war.set(D.war.subarray(0, D.n)); rzuca.set(D.rzuca.subarray(0, D.n)); }
    Object.assign(D, { cap, x: F(D.x), y: F(D.y), z: F(D.z), kat: F(D.kat), sk: F(D.sk), odc: F(D.odc), zia: F(D.zia), war, rzuca, co: new Uint8Array(cap) });
  }
  /** Lista drzew od nowa (obiekty jak `drzewa` wyżej). */
  function ustawDrzewa(lista) {
    pojemnoscDrzew(lista.length);
    for (let i = 0; i < lista.length; i++) {
      const d = lista[i];
      D.x[i] = d.x; D.y[i] = d.y; D.z[i] = d.z || 0; D.kat[i] = d.kat || 0; D.sk[i] = d.skala || 1;
      D.odc[i] = d.odcien || 0; D.zia[i] = d.ziarno || 0; D.war[i] = Math.max(0, Math.min(NO - 1, d.wariant | 0));
    }
    D.n = lista.length;
    D.rzuca.fill(3, 0, D.n);
  }
  /**
   * Lista drzew od nowa z rekordów lasu (`lasy3D`, rekord 8 liczb: x, y, z, kąt, skala, odcień, ziarno, rzadka).
   * `zrodla` = [{ rek, n, gatunek — gatunek lasu (kształt z `KSZTALT_GATUNKU`), wysokosc — wysokość modelu pozycji źródła [m],
   * rzadka — mnożnik skali drzew z rzadka = 1 (przerzedzony las), iglaste — drzewo boru (korona w zieleni boru) }]. Odmiana
   * kształtu z ziarna, skala — ta sama
   * wysokość drzewa co w źródle (0,3…1,5 × odmiana; dolna granica to młode drzewko ok. 5 m).
   */
  function ustawRekordy(zrodla) {
    const t0 = performance.now();
    let n = 0;
    for (const z of zrodla) n += z.n;
    pojemnoscDrzew(n);
    let i = 0;
    for (const z of zrodla) {
      const r = z.rek, h = z.wysokosc, rz = z.rzadka || 1, bor = z.iglaste ? ZNACZNIK_BORU : 0, lista = odmianyGatunku(z.gatunek);
      for (let q = 0; q < z.n; q++, i++) {
        const o = q * REKORD, zi = r[o + 6];
        const v = lista[Math.min(lista.length - 1, Math.floor((((zi * 7.31 + 0.13) % 1) + 1) % 1 * lista.length))];
        const sk = Math.min(1.5, Math.max(0.3, (h * r[o + 4]) / wys[v])) * (r[o + 7] > 0.5 ? rz : 1);
        D.x[i] = r[o]; D.y[i] = r[o + 1]; D.z[i] = r[o + 2]; D.kat[i] = r[o + 3];
        D.sk[i] = sk; D.odc[i] = r[o + 5] + bor; D.zia[i] = zi; D.war[i] = v;
      }
    }
    D.n = n;
    D.rzuca.fill(3, 0, n);
    stan.msRekordow = performance.now() - t0;
  }
  ustawDrzewa(drzewa);

  /**
   * Przypisanie egzemplarzy do partii z kamery widoku. `wysPx` — wysokość obrazu [px]; `zoom` — px/m (rzut ortho).
   * Zwraca liczbę drzew, którym zmieniła się postać rzucająca cień (kartki / obrazek / poza kadrem) — strona odświeża
   * wtedy mapę cienia (cień kartek drzewa, które już jest obrazkiem, i odwrotnie, ciąłby koronę).
   */
  function ustawWidok(kam, wysPx, zoom = 1) {
    const t0 = performance.now();
    const orto = !!kam.isOrthographicCamera;
    kam.updateMatrixWorld();
    U.uKam.value.setFromMatrixPosition(kam.matrixWorld);
    U.uOrto.value = orto ? 1 : 0;
    U.uZoom.value = zoom;
    const pxK = orto ? 1 : wysPx / (2 * Math.tan((kam.fov * Math.PI) / 360));
    U.uPxK.value = pxK;
    mPV.multiplyMatrices(kam.projectionMatrix, kam.matrixWorldInverse);
    frustum.setFromProjectionMatrix(mPV, THREE.WebGPUCoordinateSystem);
    for (const pa of wszystkie) pa.n = 0;
    // pasmo dithera tylko w perspektywie: w rzucie ortho wszystkie drzewa mają ten sam px/m — w paśmie rysowałyby się
    // dwa poziomy naraz w całym kadrze (koszt ×2); tam poziom zmienia się dla całego kadru (jak dzisiejszy las)
    const k = U.uKam.value, b = orto ? 0.002 : N.pasmo;
    const P0 = orto ? N.lod0Orto : N.lod0, P1 = orto ? N.lod1Orto : N.lod1;
    U.uProgi.value.set(P0, P1, b, 0);
    const sm = (a0, a1, x) => { const t = Math.min(1, Math.max(0, (x - a0) / (a1 - a0))); return t * t * (3 - 2 * t); };
    const wpisz = (pa, k, i, w) => {
      const o = k * REKORD, A = pa.dane;
      A[o] = D.x[i]; A[o + 1] = D.y[i]; A[o + 2] = D.z[i]; A[o + 3] = D.kat[i];
      A[o + 4] = D.sk[i]; A[o + 5] = D.odc[i]; A[o + 6] = D.zia[i]; A[o + 7] = w;
    };
    const [L0, L1] = kartek;
    L0.ile.fill(0); L1.ile.fill(0);
    stan.instancje[0] = stan.instancje[1] = stan.instancje[2] = 0;
    let zmiany = 0;
    for (let i = 0; i < D.n; i++) {
      const sk = D.sk[i], v = D.war[i], x = D.x[i], y = D.y[i];
      const cz = D.z[i] + 8 * sk;
      kula.center.set(x, y, cz); kula.radius = wys[v] * 0.6 * sk + N.zapasCienia;
      let rz = 3, co = 0;
      if (frustum.intersectsSphere(kula)) {
        const odl = Math.sqrt((x - k.x) ** 2 + (y - k.y) ** 2 + (cz - k.z) ** 2);
        const pxm = orto ? zoom : pxK / Math.max(odl, 0.5);
        if (pxm * wys[v] * sk < N.minPx) { D.co[i] = 0; if (D.rzuca[i] !== 3) { D.rzuca[i] = 3; zmiany++; } continue; }
        // zapas 2% na różnicę float32 / float64 przy krawędziach pasma
        const t0_ = sm(P0 * (1 - b) * 0.98, P0 * (1 + b) * 1.02, pxm), t1_ = sm(P1 * (1 - b) * 0.98, P1 * (1 + b) * 1.02, pxm);
        if (t0_ > 0) { co = 1; L0.ile[v]++; L0.n++; }
        if (t0_ < 1 && t1_ > 0) { co |= 2; L1.ile[v]++; L1.n++; }
        if (t1_ < 1) { co |= 4; obrazki.n++; }
        rz = t0_ > 0 ? 0 : t1_ > 0 ? 1 : 2;
      }
      D.co[i] = co;
      if (D.rzuca[i] !== rz) { D.rzuca[i] = rz; zmiany++; }
    }
    // liczby są znane, więc egzemplarze idą od razu na miejsca swojej odmiany
    for (const pa of wszystkie) if (pojemnoscPartii(pa, pa.n)) stan.wzrosty++;
    for (const pa of kartek) { let od = 0; for (let v = 0; v < NO; v++) { pa.od[v] = od; od += pa.ile[v]; pa.ile[v] = 0; } }
    let ob = 0;
    for (let i = 0; i < D.n; i++) {
      const co = D.co[i], v = D.war[i];
      if (!co) continue;
      if (co & 1) wpisz(L0, L0.od[v] + L0.ile[v]++, i, 0);
      if (co & 2) wpisz(L1, L1.od[v] + L1.ile[v]++, i, 1);
      if (co & 4) wpisz(obrazki, ob++, i, v);
    }
    stan.instancje[0] = L0.n; stan.instancje[1] = L1.n; stan.instancje[2] = obrazki.n;
    stan.trojkaty = 2 * obrazki.n; stan.rysunki = 0;
    for (const pa of kartek) for (let v = 0; v < NO; v++) stan.trojkaty += pa.ile[v] * pa.zakresy[v].ile / 3;
    for (const pa of wszystkie) { wyslij(pa); if (pa.n) stan.rysunki += pa.meshGl ? 2 : 1; }
    stan.ms = performance.now() - t0;
    return zmiany;
  }

  /** Rozgrzewka: każda siatka widoczna z licznikiem ≥ 2; zwraca przywrócenie. */
  function wymusInstancje() {
    const przywroc = [];
    for (const pa of wszystkie) {
      const m = pa.mesh, mg = pa.meshGl, c = m.geometry.instanceCount, vis = m.visible;
      if (pa.n < 2) { pa.dane.fill(0, 0, 2 * REKORD); pa.dane[4] = pa.dane[REKORD + 4] = 1; pa.bufor.needsUpdate = true; }
      m.geometry.instanceCount = Math.max(2, c); m.visible = true;
      if (mg) mg.visible = true;
      przywroc.push(() => { m.geometry.instanceCount = c; m.visible = vis; if (mg) mg.visible = vis; });
    }
    return () => { for (const f of przywroc) f(); };
  }

  return {
    grupa, U, N, materialy: [matK, matO, matKGl].filter(Boolean), partie: wszystkie, ustawWidok, ustawDrzewa, ustawRekordy, wymusInstancje,
    liczba: () => D.n,
    czas: (t) => { U.uCzas.value = t; },
    ustawNoc: (b) => { U.uNoc.value = +b; },   // true / false albo zmrok 0…1
    ustawWiatr: (b) => { U.uWiatr.value = b ? N.wiatr : 0; },
    /** Barwy koron: true — paleta `PALETA_KORON`, false — sama zieleń (uniform, bez nowego pipeline'u). */
    ustawBarwy: (b) => { U.uBarwy.value = b ? 1 : 0; return !!b; },
    /**
     * Kierunek DO słońca (świat) i barwa × moc światła (przeświecanie liści, odbiór cienia przez obrazki). Zapas kuli
     * drzewa przy obcinaniu do kadru = długość cienia drzewa ~17 m przy tej wysokości słońca (18…160 m).
     */
    ustawSlonce: (kier, barwa, moc) => {
      U.uSlonceKier.value.copy(kier).normalize(); U.uSlonceBarwa.value.copy(barwa).multiplyScalar(moc);
      if (doMiasta) {                                        // jasność liści jak w lesie planety o tej porze (`las21`)
        const t = Math.min(1, Math.max(0, (U.uSlonceKier.value.z - SLONCE_21.od) / (SLONCE_21.do - SLONCE_21.od))), w = 1 - SLONCE_21.wysoko * t * t * (3 - 2 * t), n = 1 - SLONCE_21.noc * Math.min(1, Math.max(0, (1.8 - moc) / 1.3));
        U.uJasnosc21.value.set(JASNOSC_21[0] * w * n, JASNOSC_21[1] * w * n); U.uNieboLisci.value = NIEBO_21 / w;
      }
      const el = Math.asin(Math.max(-1, Math.min(1, U.uSlonceKier.value.z)));
      N.zapasCienia = Math.min(160, Math.max(N0.zapasCienia, 17 / Math.max(Math.tan(el), 0.05)));
    },
    stats: () => ({
      drzewa: D.n, lod0: stan.instancje[0], lod1: stan.instancje[1], obrazki: stan.instancje[2], trojkaty: Math.round(stan.trojkaty),
      rysunki: stan.rysunki, przypisanieMs: +stan.ms.toFixed(2), rekordyMs: +stan.msRekordow.toFixed(2), wzrosty: stan.wzrosty,
      pojemnosc: wszystkie.reduce((s, p) => s + p.cap, 0), barwy: U.uBarwy.value > 0.5, zapasCienia: Math.round(N.zapasCienia)
    })
  };
}
