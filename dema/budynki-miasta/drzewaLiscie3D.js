// DRZEWA Z KARTEK Z TEKSTURĄ LIŚCI — PRÓBA jednego gatunku (buk; 2026-12-09, niewpięte: strona `dema/drzewa-proba.html`).
// Technika jak w grach z ładnymi drzewami: pień i grubsze gałęzie lekką siatką, korona z kartek z teksturą kępy liści
// (wycięta alfa, alpha-to-coverage przy MSAA), normalna wygięta od środka korony (miękkie cieniowanie), ciemniejsze wnętrze
// korony, przeświecanie liści pod słońce; z daleka obrazek drzewa wypieczony z 8 kierunków × 3 wysokości (impostor).
// Zestaw: `dema/budynki-miasta/drzewa-liscie/` (umowa `drzewa-liscie-1`, wypiek w Blenderze z dodatku Easy Tree —
// `.tmp/blender/drzewa-liscie/`): GLB z siatkami `drzewo__buk-liscie-<n>__lod<k>` (k = 0 / 1), `liscie.png` (atlas
// 8 kęp), `kora.png`, `impostory.png` + `impostory-n.png` (normalne), manifest JSON.
//
// PARTIE: na odmianę 2 siatki (lod0, lod1) + JEDNA siatka obrazków dla wszystkich odmian — każda z własnym buforem
// instancji (rekord 8 liczb: iA = (x, y, z, kąt), iB = (skala, odcień, ziarno, w); w = numer poziomu kartek 0 / 1 albo
// odmiana obrazka). Poziom wybiera CPU na egzemplarz z px/m w punkcie drzewa (kamera 3D — z odległości, rzut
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

/** Nastawy (px/m — skala w punkcie drzewa). */
export const DRZEWA_LISCIE = Object.freeze({
  lod0: 6.0,           // od tylu px/m — kartki pełne (~1260 trójkątów)
  lod1: 2.6,           // od tylu — kartki uproszczone (~156); niżej obrazek (2 trójkąty)
  pasmo: 0.18,         // pół szerokości pasma przejścia (ułamek progu) — dither między poziomami
  // rzut gry (ortho, kąt stały 50° nad horyzontem = klatka obrazka wypieczona dokładnie pod tym kątem): obrazek do
  // 7 px/m (drzewo 15 m ≈ 105 px przy klatce 128 px), kartki uproszczone do 10, wyżej pełne
  lod0Orto: 10.0, lod1Orto: 7.0,
  wiatr: 1.0,
  nocKorony: 2.4,      // jak `LASY_OBRAZ.nocKorony` (korony w świetle księżyca jaśniejsze niż sama łuna)
  zapasCienia: 18      // [m] — promień kuli drzewa przy obcinaniu do kadru powiększony (cień drzew tuż za kadrem)
});

const REKORD = 8;

/** Zestaw: { manifest, geometrie: Map(węzeł → geometria, +Z góra), tekstury }. */
export async function wczytajDrzewaLiscie(baza = '/dema/budynki-miasta/drzewa-liscie') {
  const odp = await fetch(`${baza}/drzewa-liscie.json`);
  if (!odp.ok) throw new Error(`brak ${baza}/drzewa-liscie.json (HTTP ${odp.status})`);
  const manifest = await odp.json();
  const gltf = await new GLTFLoader().loadAsync(`${baza}/drzewa-liscie.glb`);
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
/** Kierunek DO kamery w punkcie (perspektywa — z położenia, rzut ortograficzny — oś kamery; w passie cienia — kamera cienia). */
function doKamery(p) {
  const orto = cameraProjectionMatrix.element(3).w;
  const tyl = normalize(cameraWorldMatrix.element(2).xyz);
  return normalize(mix(normalize(cameraPosition.sub(p)), tyl, orto));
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
/** Odcień egzemplarza (−1 … 1 → chłodna / ciepła zieleń) — jak `lasy3D`. */
const odcienLisci = (o) => mix(vec3(0.86, 1.0, 1.12), vec3(1.16, 1.05, 0.76), clamp(o.mul(0.5).add(0.5), 0.0, 1.0));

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
    const sk = iB.x.toVar();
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
    const liscie = lisc.rgb.mul(U.uLiscie).mul(odcienLisci(vB.y));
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

  // środek obrazka i kierunek do kamery — liczone osobno w każdym użyciu (pułapka 36 / 39: bez wspólnych węzłów etapów)
  const srodek = () => {
    const o = uOdm.element(int(iB.w));
    const c = cos(iA.w), s = sin(iA.w);
    const sr = o.xyz.mul(iB.x);
    return iA.xyz.add(vec3(sr.x.mul(c).sub(sr.y.mul(s)), sr.x.mul(s).add(sr.y.mul(c)), sr.z));
  };
  const positionNode = Fn(() => {
    const o = uOdm.element(int(iB.w));
    const p = srodek().toVar();
    const k = doKamery(p).toVar();
    const f = k.negate();
    const prawo = normalize(cross(f, vec3(0.0, 0.0, 1.0)).add(vec3(1e-4, 0.0, 0.0))).toVar();
    const gora = cross(prawo, f);
    const bok = o.w.mul(iB.x);
    // wiatr: górna krawędź kołysze się jak korona (amplituda jak kartki przy h ≈ 1)
    const t = U.uCzas;
    const amp = U.uWiatr.mul(0.3).mul(iB.x).mul(q.y.add(0.5)).mul(sin(t.mul(0.37).add(iA.x.mul(0.012)).add(iA.y.mul(0.009))).mul(0.5).add(0.8));
    const wx = sin(t.mul(1.1).add(iB.z.mul(6.2832))).mul(amp).add(amp.mul(0.5));
    normalLocal.assign(k);
    return p.add(prawo.mul(q.x.mul(bok))).add(gora.mul(q.y.mul(bok))).add(vec3(wx, 0.0, 0.0));
  })();

  // klatki: azymut i wysokość kierunku do kamery w układzie drzewa (etap wierzchołków, stałe na egzemplarz):
  // (kolumna k0, kolumna k1, wiersz j0, waga azymutu), waga wysokości osobno
  const elewacja = () => {
    const k = doKamery(srodek());
    const el = asin(clamp(k.z, -1.0, 1.0)).mul(57.29578);
    return clamp(el.sub(E0).div(DE), 0.0, NE - 1.0001);
  };
  // (kolumna k0, kolumna k1, wiersz najbliższej wysokości, waga azymutu): mieszane są tylko dwa sąsiednie azymuty —
  // wysokość najbliższa (4 próbki zamiast 8; w rzucie gry kąt jest stały i równy klatce 50°)
  const vK = varying(Fn(() => {
    const k = doKamery(srodek()).toVar();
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
    // dither poziomu (piksel obrazka: d ≥ t1) — w masce obrazu; dawny obraz (A/B) — w alfie, także w passie cienia
    return vec4(rgb.mul(U.uLiscie).mul(odcienLisci(vB.y)), O.cienWlasny ? a.mul(step(vT.y, dither())) : a);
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
      const s = max(dot(vSr.sub(positionWorld), L), 0.0).add(0.75);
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

/** Partia: bufor instancji (pojemność stała = liczba drzew) i siatka na geometrii modelu (+ siatka przebiegu głębi). */
function partia(geo, material, pojemnosc, nazwa, matGl = null) {
  const dane = new Float32Array(Math.max(2, pojemnosc) * REKORD);
  const bufor = new THREE.InstancedInterleavedBuffer(dane, REKORD, 1);
  const ig = new THREE.InstancedBufferGeometry();
  for (const a of ['position', 'normal', 'uv', 'color']) if (geo.getAttribute(a)) ig.setAttribute(a, geo.getAttribute(a));
  if (geo.index) ig.setIndex(geo.index);
  ig.setAttribute('iA', new THREE.InterleavedBufferAttribute(bufor, 4, 0));
  ig.setAttribute('iB', new THREE.InterleavedBufferAttribute(bufor, 4, 4));
  ig.instanceCount = 0;
  const mesh = new THREE.Mesh(ig, material);
  mesh.name = nazwa;
  mesh.frustumCulled = false;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.matrixAutoUpdate = false;
  const trojkaty = (geo.index ? geo.index.count : geo.getAttribute('position').count) / 3;
  let meshGl = null;
  if (matGl) {
    // ta sama geometria (licznik instancji wspólny); cień rzuca przebieg głębi (wycięta alfa), główna siatka nie
    meshGl = new THREE.Mesh(ig, matGl);
    meshGl.name = `${nazwa} (głębia)`;
    meshGl.frustumCulled = false; meshGl.castShadow = true; meshGl.receiveShadow = false; meshGl.matrixAutoUpdate = false;
    meshGl.renderOrder = -10;
    mesh.castShadow = false;
  }
  return { mesh, meshGl, dane, bufor, n: 0, trojkaty };
}
function wyslij(pa) {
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
 * Drzewa z kartek. `drzewa` — [{ x, y, z, kat, skala, wariant (0…), odcien (−1…1), ziarno (0…1) }]. Zwraca { grupa, U,
 * ustawWidok(kamera, wysPx, zoomOrto), czas(t), ustawNoc(b), ustawWiatr(b), ustawSlonce(kier, barwa×moc),
 * wymusInstancje(), stats() }.
 */
export function utworzDrzewaLiscie({ zestaw, drzewa, N: N0 = DRZEWA_LISCIE, opcje = {} }) {
  const N = { ...N0 };
  const U = utworzUniformy();
  const man = zestaw.manifest;
  const { m: matK, mGl: matKGl } = utworzMaterialKartek(U, zestaw.tekstury, man.atlas, opcje);
  const matO = utworzMaterialObrazkow(U, zestaw.tekstury, man, opcje);
  const grupa = new THREE.Group();
  grupa.name = 'drzewa z kartek';
  const n = drzewa.length;
  const odm = man.odmiany.map((o, v) => [0, 1].map((k) => {
    const g = zestaw.geometrie.get(o.lod[k].wezel);
    if (!g) throw new Error(`drzewa z kartek: brak ${o.lod[k].wezel}`);
    const pa = partia(g, matK, n, `drzewa z kartek: ${o.nazwa} lod${k}`, matKGl);
    grupa.add(pa.mesh);
    if (pa.meshGl) grupa.add(pa.meshGl);
    return pa;
  }));
  const obrazki = partia(kwad(), matO, n, 'drzewa z kartek: obrazki');
  grupa.add(obrazki.mesh);
  const wszystkie = [...odm.flat(), obrazki];
  // wysokość odmiany × skala — promień kuli do obcinania
  const wys = man.odmiany.map((o) => o.wysokosc);
  const frustum = new THREE.Frustum(), mPV = new THREE.Matrix4(), kula = new THREE.Sphere();
  const stan = { instancje: [0, 0, 0], trojkaty: 0, rysunki: 0, ms: 0 };

  /** Przypisanie egzemplarzy do partii z kamery widoku. `wysPx` — wysokość obrazu [px]; `zoom` — px/m (rzut ortho). */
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
    stan.instancje[0] = stan.instancje[1] = stan.instancje[2] = 0;
    for (let i = 0; i < n; i++) {
      const d = drzewa[i], sk = d.skala, v = d.wariant;
      const cz = d.z + 8 * sk;
      kula.center.set(d.x, d.y, cz); kula.radius = wys[v] * 0.6 * sk + N.zapasCienia;
      if (!frustum.intersectsSphere(kula)) continue;
      const odl = Math.sqrt((d.x - k.x) ** 2 + (d.y - k.y) ** 2 + (cz - k.z) ** 2);
      const pxm = orto ? zoom : pxK / Math.max(odl, 0.5);
      // zapas 2% na różnicę float32 / float64 przy krawędziach pasma
      const t0_ = sm(P0 * (1 - b) * 0.98, P0 * (1 + b) * 1.02, pxm), t1_ = sm(P1 * (1 - b) * 0.98, P1 * (1 + b) * 1.02, pxm);
      const wpisz = (pa, w) => {
        const o = pa.n++ * REKORD, D = pa.dane;
        D[o] = d.x; D[o + 1] = d.y; D[o + 2] = d.z; D[o + 3] = d.kat;
        D[o + 4] = sk; D[o + 5] = d.odcien; D[o + 6] = d.ziarno; D[o + 7] = w;
      };
      if (t0_ > 0) { wpisz(odm[v][0], 0); stan.instancje[0]++; }
      if (t0_ < 1 && t1_ > 0) { wpisz(odm[v][1], 1); stan.instancje[1]++; }
      if (t1_ < 1) { wpisz(obrazki, v); stan.instancje[2]++; }
    }
    stan.trojkaty = 0; stan.rysunki = 0;
    for (const pa of wszystkie) { wyslij(pa); if (pa.n) { stan.trojkaty += pa.n * pa.trojkaty; stan.rysunki++; } }
    stan.ms = performance.now() - t0;
  }

  /** Rozgrzewka: każda siatka widoczna z licznikiem ≥ 2; zwraca przywrócenie. */
  function wymusInstancje() {
    const przywroc = [];
    for (const pa of wszystkie) {
      const m = pa.mesh, c = m.geometry.instanceCount, vis = m.visible;
      if (pa.n < 2) { pa.dane.fill(0, 0, 2 * REKORD); pa.dane[4] = pa.dane[REKORD + 4] = 1; pa.bufor.needsUpdate = true; }
      m.geometry.instanceCount = Math.max(2, c); m.visible = true;
      if (pa.meshGl) pa.meshGl.visible = true;
      przywroc.push(() => { m.geometry.instanceCount = c; m.visible = vis; if (pa.meshGl) pa.meshGl.visible = vis; });
    }
    return () => { for (const f of przywroc) f(); };
  }

  return {
    grupa, U, N, materialy: [matK, matO, matKGl].filter(Boolean), partie: wszystkie, ustawWidok, wymusInstancje,
    czas: (t) => { U.uCzas.value = t; },
    ustawNoc: (b) => { U.uNoc.value = b ? 1 : 0; },
    ustawWiatr: (b) => { U.uWiatr.value = b ? N.wiatr : 0; },
    /** Kierunek DO słońca (świat) i barwa × moc światła (przeświecanie liści). */
    ustawSlonce: (kier, barwa, moc) => { U.uSlonceKier.value.copy(kier).normalize(); U.uSlonceBarwa.value.copy(barwa).multiplyScalar(moc); },
    stats: () => ({ lod0: stan.instancje[0], lod1: stan.instancje[1], obrazki: stan.instancje[2], trojkaty: Math.round(stan.trojkaty), rysunki: stan.rysunki, przypisanieMs: +stan.ms.toFixed(2) })
  };
}
