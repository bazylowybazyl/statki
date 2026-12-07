// Lot Bellatora nad miastem — OBRAZ OKRĘTU (demo `dema/miasto-razem.html`, własny renderer dema — nie Core3D).
//
//  - Kadłub: plik GRY `assets/ships3d/pancernik-tn*.glb` (model z Blendera po narzędziu `scripts/statki-glb-gry.mjs`:
//    bez wież z pliku, ton paneli i AO w `aShade`), loader gry (`parseShipGlb` → `ShipGlbBuilder`), materiał modeli gry
//    `createShipMaterial({ shade: true })` z paletą Terra Novy (`SHIP_GLB_PALETTES.tn`) — ten sam graf co kadłuby gry
//    (bez haków Core3D: maski słońca, głębi warstwy i zasilania okrętu). Poziomy szczegółów jak w grze: pełna geometria
//    (`_pelny`, dociągana w tle) z bliska, LOD0, LOD1, LOD2 wg długości okrętu na ekranie, histereza 15% — wspólny materiał
//    i układ atrybutów, więc ten sam pipeline (podmiana `geometry`).
//  - Wieże: modele broni gry (`buildWeapon3D`; Tempest Mk II i Yamato L z Blendera — `assets/weapons3d/`, reszta
//    z budowniczego) na gniazdach z `gniazda.js` (górna bateria na pokładzie, dolna do góry nogami na płytach dennych —
//    `t.strona`), klasa `Turret` dema Atlasa (obrót, pochylenie z limitami, odrzut,
//    wyloty luf — `fire` pod strzelanie). Jeden materiał wież jak w grze (paleta broni, AO z pliku, budowniczy — AO 1).
//    Wieże idą za punktem gruntu pod kursorem (bez kursora — spoczynek na wprost dziobu).
//  - Strugi dysz MAIN: kwad na osi każdej dyszy obrócony wokół niej twarzą do kamery, jeden materiał TSL (mieszanie
//    addytywne ONE, ONE), barwy z palety strugi Terra Novy („wodór”, `MAIN_EXHAUST_PALETTES`), moc z modelu lotu
//    (jałowy płomyk, pełny ciąg, dopalacz × 1,5); długość ~3–14 promieni wylotu (gra: struga ~10 R przy pełnym ciągu).
import * as THREE from 'three/webgpu';
import { Fn, abs, clamp, exp, float, max, mix, sin, smoothstep, uniform, uv, vec3, vec4 } from 'three/tsl';
import { parseShipGlb, ShipGlbBuilder, SHIP_GLB_PALETTES, shipGlbUrl } from '../../src/3d/ships3d/ships/shipGlb.js';
import { createShipMaterial } from '../../src/3d/ships3d/shipMaterials3D.tsl.js';
import { buildWeapon3D, WEAPON3D_FAMILY } from '../../src/3d/ships3d/weapons/weapons3D.js';
import { MAIN_EXHAUST_PALETTES } from '../../src/data/engineFx.js';
import { blendAddytywnePremul } from '../../src/3d/tsl/mieszanie.js';
import { Turret } from '../atlas3d-webgpu/statek.js';
import { loadBlenderWeapons, blenderPartGeometry, createBlenderWeaponMaterial } from '../atlas3d-webgpu/blenderBronie.js';
import { GNIAZDA_BELLATORA, KLASA_WIEZ_BELLATORA, DYSZE_BELLATORA, PUDLO_BELLATORA } from './gniazda.js';

/** Plik modelu gry (assets/ships3d/<plik>.glb, `_lod1`, `_lod2`, `_pelny`). */
export const PLIK_BELLATORA = 'pancernik-tn';
/** Długość okrętu [j.] — do wyboru poziomu szczegółów z zoomu. */
export const DLUGOSC_BELLATORA = PUDLO_BELLATORA.max[0] - PUDLO_BELLATORA.min[0];
/**
 * Progi poziomów [px długości okrętu na ekranie]: pełna geometria ≥ `pelny`, LOD0 ≥ `lod0`, LOD1 ≥ `lod1`, niżej LOD2
 * (gra: ustawienie „Wysoka” — pełna od 450 px, LOD2 poniżej 90 px; demo rysuje okręt duży, więc progi wyżej).
 */
export const PROGI_LOD = Object.freeze({ pelny: 900, lod0: 300, lod1: 110, histereza: 0.15 });
/** Rodziny wież z modelem z Blendera (assets/weapons3d/) — jak w grze (WEAPON_GLB_GAME). */
const RODZINY_GLB = Object.freeze(['tempest2', 'yamato2']);
/** Kształt strugi [promienie wylotu]: długość = R · (dl0 + dl · moc), szerokość kwadu = R · (sz0 + sz · moc). */
export const STRUGA_KSZTALT = Object.freeze({ dl0: 3, dl: 7.5, sz0: 2.8, sz: 0.6 });

async function wczytajDane(url) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`${url}: HTTP ${r.status}`);
  return parseShipGlb(await r.arrayBuffer());
}

/** Poziom szczegółów (0 — pełny, 1 — LOD0, 2 — LOD1, 3 — LOD2) z długości na ekranie i poprzedniego (histereza). */
export function poziomBellatora(px, prev = -1, pelnyGotowy = true) {
  const P = PROGI_LOD, h = P.histereza;
  const progi = [P.pelny, P.lod0, P.lod1];
  let k = 3;
  for (let i = 0; i < progi.length; i++) {
    // w górę (bliżej) od progu, w dół dopiero pod progiem × (1 − h)
    const prog = prev >= 0 && prev <= i ? progi[i] * (1 - h) : progi[i];
    if (px >= prog) { k = i; break; }
  }
  if (k === 0 && !pelnyGotowy) k = 1;
  return k;
}

/** Geometria części wieży z budowniczego w formacie części z Blendera (AO 1 — jak gra dla budowniczego). */
function geometriaBudowniczego(part) {
  if (!part) return null;
  const d = part.build();
  return blenderPartGeometry({ ...d, ao: new Float32Array(d.vertexCount).fill(1) });
}

/** Materiał strug dysz MAIN (jeden na wszystkie dysze): uniformy `moc` (0…1,5) i `faza` (przepływ, CPU). */
function materialStrug() {
  const uMoc = uniform(0.12);
  const uFaza = uniform(0);
  const pal = MAIN_EXHAUST_PALETTES.find((p) => p.id === 'wodor') || MAIN_EXHAUST_PALETTES[0];
  const [c0, c1, c2, c3] = pal.ramp.map((c) => vec3(c[0], c[1], c[2]));
  const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide });
  m.name = 'Bellator — struga MAIN';
  m.forceSinglePass = true;
  blendAddytywnePremul(m);
  m.fragmentNode = Fn(() => {
    // t: 0 przy wylocie → 1 na końcu strugi; s: 0 na osi → 1 na brzegu kwadu (uv z clampem — MSAA ekstrapoluje)
    const t = clamp(float(1).sub(uv().x), 0.0, 1.0).toVar();
    const s = clamp(abs(uv().y.sub(0.5)).mul(2.0), 0.0, 1.0).toVar();
    // półszerokość ciała: od wylotu rozpręża się, potem zwęża (łza, nie igła)
    const prof = mix(float(0.42), float(1.0), smoothstep(0.0, 0.3, t)).mul(float(1.0).sub(t.mul(0.55))).toVar();
    const q = s.div(max(prof, 0.05)).toVar();
    const zanik = float(1.0).sub(t).toVar();
    const fala = sin(t.mul(30.0).sub(uFaza)).mul(0.5).add(0.5);
    const cialo = exp(q.mul(q).mul(-2.4)).mul(zanik.mul(zanik)).mul(mix(float(0.82), float(1.0), fala));
    const qr = s.div(max(prof.mul(0.24), 0.02)).toVar();
    const rdzen = exp(qr.mul(qr).mul(-2.0)).mul(exp(t.mul(-6.0)));
    const moc = clamp(uMoc, 0.0, 1.6);
    const k = cialo.mul(0.7).add(rdzen.mul(1.1)).mul(moc.mul(0.55).add(0.45)).toVar();
    // rampa palety strugi Terra Novy (HDR: rdzeń nad progiem bloomu, ciało pod nim)
    const kol = mix(c0, c1, smoothstep(0.0, 0.3, k)).toVar();
    kol.assign(mix(kol, c2, smoothstep(0.3, 0.65, k)));
    kol.assign(mix(kol, c3, smoothstep(0.65, 1.0, k)));
    const a = clamp(k.mul(1.8), 0.0, 1.0).mul(smoothstep(0.0, 0.08, moc));
    return vec4(kol.mul(a), 1.0);
  })();
  return { material: m, uMoc, uFaza };
}

const _f = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _cel = new THREE.Vector3();
const _tmp = new THREE.Vector3();

/**
 * Bellator w scenie: wczytuje pliki (kadłub LOD0–LOD2, modele broni), buduje grupę `grupa` (poza okrętu w świecie;
 * dziecko sceny wstawia strona) i oddaje sterowanie obrazem. Pełna geometria (`_pelny`) dochodzi w tle.
 * @param {{ uwaga?: (t: string) => void }} [o]
 */
export async function zbudujBellatora(o = {}) {
  const uwaga = o.uwaga || ((t) => console.warn(t));
  const [dane, bronie] = await Promise.all([
    Promise.all([0, 1, 2].map((k) => wczytajDane(shipGlbUrl(PLIK_BELLATORA, k)).catch((e) => {
      if (k === 0) throw e;
      uwaga(`Bellator: brak poziomu LOD${k} (${e.message}) — poziom z sąsiedniego`);
      return null;
    }))),
    loadBlenderWeapons(RODZINY_GLB).catch((e) => { uwaga(`Bellator: modele broni z Blendera — ${e.message}`); return {}; })
  ]);
  for (let k = 1; k < dane.length; k++) if (!dane[k]) dane[k] = dane[k - 1];
  if (dane[0].unknownMaterials?.length) uwaga(`Bellator: nieznane materiały pliku ${dane[0].unknownMaterials.join(', ')}`);

  const grupa = new THREE.Group();
  grupa.name = 'Bellator';
  grupa.rotation.order = 'ZYX';     // kurs (Z) · pochylenie (Y) · przechył (X)

  // — kadłub: poziomy [pełny, LOD0, LOD1, LOD2] (pełny null do czasu wczytania)
  const materialKadluba = createShipMaterial({ shade: true, palette: SHIP_GLB_PALETTES.tn, name: 'Bellator — kadłub (miasto)' });
  const poziomy = [null, ...dane.map((d) => new ShipGlbBuilder(d).toGeometry(THREE))];
  const trojkaty = [0, ...dane.map((d) => d.triangleCount)];
  const kadlub = new THREE.Mesh(poziomy[1], materialKadluba);
  kadlub.name = 'Bellator — kadłub';
  kadlub.castShadow = true;
  kadlub.receiveShadow = true;
  grupa.add(kadlub);
  let poziom = 1;

  // — wieże w gniazdach
  const materialWiez = createBlenderWeaponMaterial({ name: 'Bellator — wieże (miasto)' });
  const geoRodzin = new Map();
  const geoRodziny = (fam) => {
    let g = geoRodzin.get(fam);
    if (g) return g;
    const model = buildWeapon3D(fam, { builder: true });             // układ (czop, lufy, limity) zawsze z FAMILIES
    const zBlendera = bronie[fam]?.geo || null;
    g = {
      model,
      geo: zBlendera || {
        ring: geometriaBudowniczego(model.parts.ring), housing: geometriaBudowniczego(model.parts.housing),
        barrel: geometriaBudowniczego(model.parts.barrel), spin: geometriaBudowniczego(model.parts.spin)
      },
      zrodlo: zBlendera ? 'blender' : 'budowniczy'
    };
    geoRodzin.set(fam, g);
    return g;
  };
  const wieze = [];
  // górna bateria na pokładzie, DOLNA (`strona: 'dol'`, decyzja D3) na płytach dennych: wieża do góry nogami — korzeń
  // obrócony o 180° wokół osi X okrętu (pierścień na płycie, lufy w dół); `Turret.aim` liczy w układzie korzenia
  for (const m of GNIAZDA_BELLATORA) {
    const fam = WEAPON3D_FAMILY[m.bron];
    if (!fam) continue;
    const { model, geo } = geoRodziny(fam);
    const t = new Turret({ id: m.id, x: m.x, y: m.y, z: m.z }, m.bron, geo, model, materialWiez, KLASA_WIEZ_BELLATORA);
    t.strona = m.strona === 'dol' ? 'dol' : 'gora';
    if (t.strona === 'dol') t.root.rotation.x = Math.PI;
    grupa.add(t.root);
    wieze.push(t);
  }

  // — strugi dysz MAIN: kwad x ∈ [−1, 0] (od wylotu ku rufie), y ∈ [−½, ½]
  const { material: materialStrugi, uMoc, uFaza } = materialStrug();
  const geoStrugi = new THREE.PlaneGeometry(1, 1);
  geoStrugi.translate(-0.5, 0, 0);
  const strugi = DYSZE_BELLATORA.map((d, i) => {
    const s = new THREE.Mesh(geoStrugi, materialStrugi);
    s.name = `Bellator — struga MAIN ${i + 1}`;
    s.position.set(d.x, d.y, d.z);
    s.renderOrder = 2;
    s.frustumCulled = false;
    s.userData.r = d.r;
    grupa.add(s);
    return s;
  });

  // — pełna geometria w tle (z bliska; brak pliku — z bliska LOD0)
  let pelnyStan = 'idzie';
  wczytajDane(shipGlbUrl(PLIK_BELLATORA, 'pelny')).then((d) => {
    poziomy[0] = new ShipGlbBuilder(d).toGeometry(THREE);
    trojkaty[0] = d.triangleCount;
    pelnyStan = 'gotowy';
  }).catch((e) => { pelnyStan = 'brak'; uwaga(`Bellator: pełna geometria — ${e.message} (z bliska LOD0)`); });

  let czasStrugi = 0;
  /**
   * Poza w świecie i obraz klatki. `poza` — { x, y, z, kurs, przechyl, pochyl, struga } (model lotu), `kamera` — kamera
   * sceny (kierunek strug), `zoom` — px na j. (poziom szczegółów), `cel` — punkt świata dla wież albo null, `dt` [s].
   */
  function ustaw(poza, kamera, zoom, cel, dt) {
    grupa.position.set(poza.x, poza.y, poza.z);
    grupa.rotation.set(poza.przechyl, poza.pochyl, poza.kurs);
    grupa.updateMatrixWorld(true);

    // poziom szczegółów z długości na ekranie
    const k = poziomBellatora(DLUGOSC_BELLATORA * zoom, poziom, !!poziomy[0]);
    if (k !== poziom && poziomy[k]) { poziom = k; kadlub.geometry = poziomy[k]; }

    // wieże: punkt celu (świat) albo spoczynek
    for (const t of wieze) {
      t.aim(cel ? _cel.copy(cel) : null, dt, _tmp);
      t.update(dt);
    }

    // strugi: moc, przepływ, długość i obrót wokół osi dyszy twarzą do kamery
    const moc = Math.max(0, poza.struga || 0);
    uMoc.value = moc;
    czasStrugi += dt * (6 + 10 * moc);
    if (czasStrugi > 1e4) czasStrugi -= 1e4;
    uFaza.value = czasStrugi;
    _f.set(0, 0, -1).applyQuaternion(kamera.quaternion);                 // kierunek patrzenia (świat)
    _f.applyQuaternion(_q.copy(grupa.quaternion).invert());               // … w układzie okrętu
    const phi = Math.atan2(_f.y, -_f.z);                                  // normalna kwadu (0, −sin φ, cos φ) ku kamerze
    const K = STRUGA_KSZTALT;
    for (const s of strugi) {
      const r = s.userData.r;
      s.rotation.set(phi, 0, 0);
      s.scale.set(r * (K.dl0 + K.dl * moc), r * (K.sz0 + K.sz * moc), 1);
    }
  }

  return {
    grupa, kadlub, wieze, strugi,
    materialy: { kadlub: materialKadluba, wieze: materialWiez, strugi: materialStrugi },
    /** Siatka LOD0 w układzie modelu (etap 2: taran — pole rzutu i zakres wysokości kadłuba w solverze wokseli). */
    geometriaKadluba: { position: dane[0].position, index: dane[0].index },
    ustaw,
    /** Wszystkie siatki okrętu (rozgrzewka strony). */
    siatki() { const out = []; grupa.traverse((x) => { if (x.isMesh) out.push(x); }); return out; },
    stats() {
      const rodziny = {};
      for (const [fam, g] of geoRodzin) rodziny[fam] = g.zrodlo;
      return { poziom: ['pelny', 'lod0', 'lod1', 'lod2'][poziom], trojkatyKadluba: trojkaty[poziom], pelny: pelnyStan, wieze: wieze.length, rodziny };
    }
  };
}
