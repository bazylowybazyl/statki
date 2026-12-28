// OGIEŃ — wspólny obraz płomieni i iskier (TSL) dla lasu po lądowaniu (`ladowanie-cytadeli/ogienLasu.js`) i pożarów budynków (`ogienMiasta.js`).
//
// Symulacja płynu jest policzona raz (`scripts/blender/ogien/`), a gra odtwarza jej zapętlony zapis: natężenie, temperaturę i sadzę
// widziane z czterech wysokości oka, bo kamera gry patrzy z góry. Każdy ogień ma własną fazę, wielkość, siłę i pochylenie od wiatru.
// Wszystkie ognie jednego bufora to jeden rysunek, iskry drugi. Barwę daje paleta ognia gry, więc zmiana barw nie wymaga nowego zapisu.
//
// Rekord ognia (`REKORD` × vec4): 0: nasada x, y, z, wysokość bryły [m] | 1: szerokość bryły [m], siła 0…1, ziarno 0…1 + klasa tempa, żar (mnożnik temperatury)
//   2: pochylenie x, y [m na szczycie], sadza 0…1 (+ `Z_OKNA`: płomień wychodzi z otworu, więc jego nasady nie widać), ile iskier 0…1
import * as THREE from 'three/webgpu';
import {
  Discard, Fn, If, cameraProjectionMatrix, clamp, cos, cross, dot, exp, float, floor, fract, hash, instanceIndex, int, length, max, min, mix, modelViewMatrix, normalize,
  positionGeometry, screenSize, sin, smoothstep, sqrt, step, storage, texture, uniform, varyingProperty, vec2, vec3, vec4
} from 'three/tsl';
import { GAS_FIRE_STOPS, gasFirePalette } from '../../src/3d/gas/gasCommon.js';
import { blendAddytywnePremul } from '../../src/3d/tsl/mieszanie.js';

export const REKORD = 3, ISKIER = 7, Z_OKNA = 2;
/**
 * Klasa tempa ognia wysokiego na `wys` metrów przy pełnej sile (duży porusza się wolniej): dodawana do ziarna. AGENT: ma być stała przez całe życie
 * ognia. Tempo dzieli czas gry, więc gdyby szło za chwilową wysokością, każda jej zmiana przewijałaby pętlę o dziesiątki klatek i ogień by migotał.
 */
export const klasaTempa = wys => Math.max(0, Math.min(7, Math.round((Math.sqrt(wys / 12.3) - 0.45) / 0.18)));
const tempoKlasy = k => k.mul(0.18).add(0.45);
const odw = x => float(1).sub(x);
const zm = (typ, w) => { const z = typ(0).toVar(); z.assign(w); return z; };
const STOPNIE = GAS_FIRE_STOPS.blackbody.map(c => vec3(...c));
const paleta = T => gasFirePalette(T, STOPNIE);

/** Bajty z pliku spakowanego gzipem (serwer bywa, że rozpakuje go sam). */
async function rozpakuj(adres) {
  const o = await fetch(adres);
  if (!o.ok) throw Error(`brak ${adres} (HTTP ${o.status})`);
  const b = new Uint8Array(await o.arrayBuffer());
  if (b[0] !== 0x1f || b[1] !== 0x8b) return b;
  return new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
}

/** Atlasy z `assets/ogien/`: { plomien: { tekstura, opis }, dym: { tekstura, opis } }. */
export async function wczytajOgien(baza = '/assets/ogien') {
  const opis = await (await fetch(`${baza}/ogien.json`)).json(), wynik = {};
  await Promise.all(Object.entries(opis.atlasy).map(async ([nazwa, a]) => {
    const dane = await rozpakuj(`${baza}/${a.plik}`), t = new THREE.DataTexture(dane, a.bok[0], a.bok[1], THREE.RGBAFormat, THREE.UnsignedByteType);
    if (dane.length !== a.bok[0] * a.bok[1] * 4) throw Error(`atlas ognia „${nazwa}” ma zły rozmiar`);
    t.name = 'Ogień — ' + nazwa; t.colorSpace = THREE.NoColorSpace; t.flipY = false;
    t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true;
    wynik[nazwa] = { tekstura: t, opis: a };
  }));
  return wynik;
}

/**
 * Odczyt pętli z atlasu. W wierzchołku `ustaw` wybiera wysokość oka i dwie klatki, w pikselu `probka` miesza je tak, że język ognia
 * między klatkami jedzie w górę, zamiast przenikać sam w siebie.
 */
export function petlaAtlasu({ tekstura, opis }, nazwa) {
  const { klatek, kolumn, elewacje, klatka, skok = 0 } = opis, wiersze = Math.ceil(klatek / kolumn), rzedow = wiersze * elewacje.length;
  const vUv = varyingProperty('vec2', 'vOgienUv' + nazwa), vKafle = varyingProperty('vec4', 'vOgienKafle' + nazwa), vMiedzy = varyingProperty('vec2', 'vOgienMiedzy' + nazwa);
  const granice = elewacje.slice(1).map((e, i) => Math.sin((e.el + elewacje[i].el) * Math.PI / 360));
  return {
    /** Miejsce w kadrze zapisu (0…1, od dołu), w pikselu. */
    uv: vUv,
    /** Numer rzędu wysokości oka: `sinEl` — sinus kąta nad poziomem, `los` — każdy ogień przełącza się w innym miejscu. */
    rzad: (sinEl, los) => granice.reduce((s, g) => s.add(step(los.sub(0.5).mul(0.11).add(g), sinEl)), float(0)),
    /** `uv` — 0…1 w kadrze (v od dołu), `faza` — 0…1 pętli, `rzad` — wysokość oka. */
    ustaw(uv, faza, rzad) {
      const f = zm(float, fract(faza).mul(klatek)), a = zm(float, floor(f)), b = zm(float, a.add(1).mod(klatek));
      const kafel = k => vec2(k.mod(kolumn), floor(k.div(kolumn)).add(rzad.mul(wiersze)));
      vUv.assign(uv); vKafle.assign(vec4(kafel(a), kafel(b))); vMiedzy.assign(vec2(fract(f), rzad));
    },
    probka() {
      const w = vMiedzy.x, bieg = vUv.y.mul(0.6).add(0.4).mul(skok).mul(odw(vMiedzy.y.div(elewacje.length)));
      const brzeg = vec2(0.75 / klatka[0], 0.75 / klatka[1]), siatka = vec2(kolumn, rzedow);
      const gdzie = (kafel, dv) => { const q = clamp(vUv.add(vec2(0, dv)), brzeg, vec2(1).sub(brzeg)); return kafel.add(vec2(q.x, odw(q.y))).div(siatka); };
      // Pochodne z ciągłego uv: numer kafla skacze między ogniami, a nie wewnątrz jednego.
      const dx = zm(vec2, vUv.dFdx().mul(vec2(1, -1)).div(siatka)), dy = zm(vec2, vUv.dFdy().mul(vec2(1, -1)).div(siatka));
      const A = texture(tekstura, gdzie(vKafle.xy, bieg.mul(w).negate())).grad(dx, dy), B = texture(tekstura, gdzie(vKafle.zw, bieg.mul(odw(w)))).grad(dx, dy);
      return zm(vec4, mix(A, B, w));
    }
  };
}

/** Kwad zwrócony do oka, przypięty do nasady: wspólny dla ognia i dymu. Zwraca { prawo, gora, doOka, sinEl, cosEl, dal } w osiach obiektu. */
export function kuOku(nasada) {
  const c = zm(vec3, modelViewMatrix.mul(vec4(nasada, 1)).xyz), dal = zm(float, max(length(c), 0.01));
  const doOka = zm(vec3, normalize(vec4(c.negate().div(dal), 0).mul(modelViewMatrix).xyz));
  const prawo = zm(vec3, normalize(vec3(doOka.y.negate(), doOka.x.add(1e-5), 0))), gora = zm(vec3, cross(doOka, prawo));
  return { c, dal, doOka, prawo, gora, sinEl: doOka.z, cosEl: zm(float, sqrt(max(0, odw(doOka.z.mul(doOka.z))))) };
}

/** Uniformy ognia: `czas` [s] — stoi w pauzie, `dzien` 0…1 — ile światła ma sadza, `mgla` — barwa powietrza i jego gęstość na metr. */
export function uniformyOgnia() {
  return { czas: uniform(0), dzien: uniform(1), mgla: uniform(new THREE.Vector4(0.5, 0.6, 0.75, 0)), moc: uniform(1) };
}

/**
 * Materiał płomieni czytający rekordy z `dane` (węzeł storage vec4). `przed` — ile razy dalej w stronę oka stoi kwad (las: przed liśćmi korony),
 * `przezDym(p)` — ile światła przepuszcza dym stojący przed ogniem (`utworzDymy`).
 */
export function materialPlomieni(atlas, dane, u, nazwa = 'płomienie', przed = 1, przezDym = null) {
  const { opis } = atlas, petla = petlaAtlasu(atlas, 'P'), vOg = varyingProperty('vec4', 'vOgienDane'), vDal = varyingProperty('vec2', 'vOgienDal');
  const okres = opis.klatek / opis.fps;
  const m = new THREE.NodeMaterial();
  m.name = 'Ogień — ' + nazwa; m.transparent = true; m.depthWrite = false; m.fog = false; m.lights = false; m.toneMapped = false; m.side = THREE.DoubleSide; m.forceSinglePass = true;
  m.blending = THREE.CustomBlending; m.blendEquation = THREE.AddEquation; m.blendSrc = THREE.OneFactor; m.blendDst = THREE.OneMinusSrcAlphaFactor; m.premultipliedAlpha = false;
  m.vertexNode = Fn(() => {
    const nr = int(instanceIndex).mul(REKORD).toVar(), F0 = zm(vec4, dane.element(nr)), F1 = zm(vec4, dane.element(nr.add(1))), F2 = zm(vec4, dane.element(nr.add(2)));
    const { dal, doOka, prawo, gora, sinEl, cosEl, c } = kuOku(F0.xyz), ziarno = zm(float, fract(F1.z)), sila = F1.y;
    const rzad = zm(float, petla.rzad(sinEl, fract(ziarno.mul(57.3)))), uv = positionGeometry.xy.mul(0.5).add(0.5);
    // Słabnący ogień jest niższy, a przy samym końcu także węższy.
    const wys = zm(float, F0.w.mul(sila.mul(0.62).add(0.38))), szer = zm(float, F1.x.mul(smoothstep(0, 0.25, sila).mul(0.35).add(0.65)));
    const tempo = tempoKlasy(floor(F1.z)).mul(okres);
    petla.ustaw(vec2(mix(uv.x, odw(uv.x), step(0.5, fract(ziarno.mul(13.7)))), uv.y), u.czas.div(tempo).add(ziarno.mul(7.13)), rzad);
    const polowa = szer.mul(0.5 * opis.glebia / opis.szer), dol = polowa.mul(sinEl).negate(), szczyt = wys.mul(cosEl).add(polowa.mul(sinEl));
    // Kwad stoi przed ogniem tak, że jego dolny brzeg nie wchodzi pod ziemię.
    const p = vec3(prawo.mul(positionGeometry.x.mul(szer).mul(0.5)).add(gora.mul(mix(dol, szczyt, uv.y))).add(doOka.mul(polowa.mul(cosEl).mul(przed))).add(vec3(F2.xy.mul(uv.y), 0)));
    // Tuż przy oku płomień i iskry gasną: gracz nie patrzy przez ścianę ognia.
    const zOkna = step(Z_OKNA - 0.5, F2.z);
    const widac = zm(float, 1);
    if (przezDym) If(sila.greaterThan(0.012), () => { widac.assign(przezDym(F0.xyz.add(vec3(F2.xy.mul(0.4), wys.mul(0.4))))); });
    vOg.assign(vec4(sila.mul(smoothstep(2, 9, dal)), F1.w, F2.z.sub(zOkna.mul(Z_OKNA)), widac)); vDal.assign(vec2(dal, mix(1, uv.y.mul(4.2), zOkna)));
    // Zgaszony rekord zwija się w punkt.
    return cameraProjectionMatrix.mul(vec4(c.add(modelViewMatrix.mul(vec4(p.mul(step(0.012, sila)), 0)).xyz), 1));
  })();
  m.fragmentNode = Fn(() => {
    const q = petla.probka(), nasada = zm(float, smoothstep(0, 1, vDal.y)), swieci = zm(float, q.x.mul(q.x).mul(nasada)), T = zm(float, q.y), sadza = q.z;
    // Gasnący ogień traci najpierw końce języków.
    const zostaje = zm(float, swieci.mul(smoothstep(odw(vOg.x).mul(0.5), odw(vOg.x).mul(0.5).add(0.3), swieci.add(0.12))));
    // Cienka warstwa płomienia jest czerwona, gruba i gorąca kremowa.
    const temp = zm(float, T.mul(zostaje.mul(1.35).add(0.62)).mul(vOg.y).mul(1.55).add(0.16));
    // Ciemny dym na końcach języków: tam, gdzie gaz jest jeszcze ciepły, ale już nie świeci. Odcina płomienie od jasnej ściany i od siebie nawzajem.
    const bok = min(petla.uv.x, odw(petla.uv.x)), dymek = smoothstep(0.12, 0.4, T).mul(odw(zostaje)).mul(odw(zostaje)).mul(smoothstep(0, 0.45, petla.uv.y)).mul(smoothstep(0, 0.18, bok)).mul(odw(smoothstep(0.72, 1, petla.uv.y))).mul(1.45);
    const kryje = zm(float, clamp(sadza.add(dymek).mul(vOg.z).mul(smoothstep(0, 0.3, vOg.x)).mul(nasada), 0, 0.95));
    const alfa = zm(float, clamp(zostaje.mul(0.92).add(kryje), 0, 1));
    Discard(alfa.mul(vOg.w).lessThan(0.006));
    const jasno = paleta(temp).mul(temp.mul(temp).mul(1.15).add(temp.mul(0.9)).add(0.22)).mul(zostaje).mul(u.moc);
    const ciemna = vec3(0.055, 0.046, 0.04).mul(u.dzien.mul(1.5).add(0.12)).mul(kryje);
    const przez = zm(float, exp(vDal.x.negate().mul(u.mgla.w)));
    return vec4(jasno.add(ciemna).mul(przez).add(u.mgla.xyz.mul(odw(przez)).mul(alfa)), alfa).mul(vOg.w);
  })();
  return m;
}

/** Iskry nad ogniami z tego samego bufora: `ISKIER` na ogień, bez stanu — miejsce i wiek wynikają z zegara. */
export function materialIskier(dane, u, nazwa = 'iskry') {
  const vBarwa = varyingProperty('vec4', 'vIskraBarwa'), vWzdluz = varyingProperty('float', 'vIskraWzdluz');
  const m = new THREE.NodeMaterial();
  m.name = 'Ogień — ' + nazwa; m.transparent = true; m.depthWrite = false; m.fog = false; m.lights = false; m.toneMapped = false; m.side = THREE.DoubleSide; m.forceSinglePass = true;
  blendAddytywnePremul(m);
  m.vertexNode = Fn(() => {
    const ogien = int(instanceIndex).div(ISKIER).toVar(), nr = ogien.mul(REKORD).toVar(), F0 = zm(vec4, dane.element(nr)), F1 = zm(vec4, dane.element(nr.add(1))), F2 = zm(vec4, dane.element(nr.add(2)));
    const ktora = zm(float, float(int(instanceIndex).sub(ogien.mul(ISKIER))).add(floor(F1.z.mul(4096)).mul(8))), l1 = zm(float, hash(ktora.add(3))), l2 = zm(float, hash(ktora.add(1711)));
    const zycie = l1.mul(2.6).add(1.9), bieg = zm(float, u.czas.div(zycie).add(l2.mul(19))), wiek = zm(float, fract(bieg)), los = zm(float, hash(floor(bieg).mul(61).add(ktora)));
    const jest = zm(float, step(0.02, F1.y).mul(step(los, F2.w.mul(F1.y))));
    const wys = F0.w, kat = los.mul(6.2832), r = F1.x.mul(0.2).mul(l2.sqrt().add(wiek.mul(0.8)));
    // Szybko w górę z gorącym powietrzem, potem krąży i odpływa z wiatrem.
    const wzlot = zm(float, wys.mul(wiek.mul(2.1).sub(wiek.mul(wiek).mul(0.8)).mul(l1.mul(0.7).add(0.65)).add(0.12)));
    const wir = vec2(sin(wiek.mul(9).add(los.mul(40))), cos(wiek.mul(7.3).add(los.mul(71)))).mul(wys.mul(0.09).mul(wiek));
    const p = F0.xyz.add(vec3(vec2(cos(kat), sin(kat)).mul(r).add(wir).add(F2.xy.mul(wiek.mul(2.2).mul(wiek))), wzlot));
    const c = zm(vec3, modelViewMatrix.mul(vec4(p, 1)).xyz), kier = zm(vec3, normalize(modelViewMatrix.mul(vec4(wir.mul(0.6).add(F2.xy.mul(0.05)).add(vec2(sin(los.mul(90)), cos(los.mul(50)))), wys.mul(odw(wiek).mul(0.5).add(0.2)), 0)).xyz));
    const poprzek = zm(vec3, normalize(cross(kier, c).add(vec3(1e-6, 0, 0))));
    const px = zm(float, c.z.negate().mul(2).div(cameraProjectionMatrix.element(1).y.mul(screenSize.y))), gr = zm(float, los.mul(0.07).add(0.05).mul(sqrt(wys.div(14)).add(0.35))), szer = zm(float, max(gr, px.mul(0.7)));
    c.addAssign(kier.mul(positionGeometry.y).mul(max(gr.mul(los.mul(4).add(2.2)), szer)).add(poprzek.mul(positionGeometry.x.mul(szer))).mul(jest));
    vWzdluz.assign(positionGeometry.y);
    const gasnie = smoothstep(0, 0.06, wiek).mul(odw(smoothstep(0.5, 1, wiek))).mul(sin(u.czas.mul(17).add(los.mul(300))).mul(0.3).add(0.75));
    vBarwa.assign(vec4(paleta(float(2.0).sub(wiek.mul(1.25))).mul(gasnie.mul(jest).mul(smoothstep(6, 22, c.z.negate())).mul(min(gr.div(szer), 1)).mul(4.6)).mul(exp(c.z.mul(u.mgla.w))), positionGeometry.x));
    return cameraProjectionMatrix.mul(vec4(c, 1));
  })();
  m.fragmentNode = Fn(() => {
    // AGENT: na krawędzi drobnej siatki (MSAA) wartość z wierzchołków wychodzi daleko poza −1…1. Bez `max` iskra miała tam ujemną jasność i zostawiała czarny piksel.
    const rgb = zm(vec3, vBarwa.xyz.mul(exp(vBarwa.w.mul(vBarwa.w).mul(-2.2))).mul(max(0, odw(vWzdluz.mul(vWzdluz)))));
    return vec4(rgb, max(rgb.x, max(rgb.y, rgb.z)).min(1).mul(0.5));
  })();
  return m;
}

/** Siatka kwadów na instancjach. `ile` — ile rysować bez rozkazu pośredniego. */
export function kwady(material, ile = 0) {
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  g.instanceCount = ile;
  const mesh = new THREE.Mesh(g, material);
  mesh.name = material.name; mesh.frustumCulled = false;
  return mesh;
}

/** Bufor rekordów ogni: { atrybut, wezel (odczyt), zapis }. */
export function buforOgni(ile, nazwa) {
  const atrybut = new THREE.StorageBufferAttribute(new Float32Array(ile * REKORD * 4), 4);
  return { atrybut, ile, wezel: storage(atrybut, 'vec4', ile * REKORD).toReadOnly().setName(nazwa), zapis: storage(atrybut, 'vec4', ile * REKORD) };
}
