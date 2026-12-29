// Propy miasta — JEDEN graf materiału TSL dla wszystkiego na scenie pokazu: propy (partie instancji), ściany podwórka,
// posadzka, strefy (trawnik, plac zabaw, ścieżki, place, nawierzchnia techniczna) i grunt za ścianami.
//
// Umowa danych (dema/propy-miasta/README.md): barwę, szorstkość, metal i światła niesie `COLOR_0` (VEC4, liniowo):
//   R = ton × 0,5 + 0,5, G = id materiału / 15, B = rodzaj światła / 8, A = ziarno światła 0…1.
// Tabele `materialy` i `swiatla` z manifestu idą do tablic uniformów (`wczytajTabele`) — graf się nie zmienia.
// Okna (światło 1): komórki z `TEXCOORD_0` (v zapisane odwrócone), część świeci nocą, szyby odbijają niebo za dnia.
//
// Wszystkie siatki to `Mesh` z `InstancedBufferGeometry` (pułapka 24: nie `InstancedMesh`); rekord instancji
// (12 liczb, jeden `InstancedInterleavedBuffer` — jeden bufor wierzchołków, pułapka 42):
//   iA = (x, y, z, kąt)          pozycja kotwicy w świecie (układ Blendera, +Z góra) i obrót wokół pionu
//   iB = (sx, sy, sz, ziarno)    skala (propy: równa; strefy: wymiary bryły jednostkowej), ziarno egzemplarza 0…1
//   iC = (moc, odcień, rodzaj, kształt)
//        moc 0…1 — mnożnik emisji i lamp egzemplarza (gaszenie), odcień −1…1 (zieleń, ton),
//        rodzaj powierzchni: 0 model z COLOR_0, 1 posadzka, 2 trawnik, 3 plac zabaw, 4 ścieżka, 5 plac (pierścienie),
//                            6 grunt za ścianami, 7 nawierzchnia techniczna; kształt strefy: 0 prostokąt, 1 koło.
// Geometrie modeli są już w układzie Blendera (strona obraca je raz przy wczytaniu: glTF +Y góra → +Z).
//
// Światło: słońce / księżyc z cieniem (światło three), reszta w emisji, bez gałęzi (maski 0 / 1 ze `step`):
//   - lampy analityczne (lista `lampy` propów × egzemplarze + lampy podwórka), moc · n·l / (d² + 1), gładko do zera
//     na zasięgu, bez cieni, × `uNoc` — jedna tablica uniformów w układzie świata, pętla we fragmencie;
//   - światło nieba (gradient dzień / noc po normalnej) na powierzchniach rozproszonych;
//   - odbicie nieba: szyby, okna, woda (Fresnel; woda z falowaniem normalnej z szumu pozycji i czasu) i metale.
// Funkcje pomocnicze wklejane (bez `setLayout`, pułapki 1 i 35); pochodne okien i spoin liczone bez rozgałęzień.
import * as THREE from 'three/webgpu';
import {
  Fn, Loop, abs, atan, attribute, cameraPosition, clamp, cos, dot, float, floor, fract, fwidth, int, inverseSqrt,
  length, max, min, mix, normalLocal, normalWorld, normalize, positionGeometry, positionWorld, reflect, round, sin,
  smoothstep, step, uniform, uniformArray, uv, varying, vec2, vec3, vec4
} from 'three/tsl';

export const MAKS_MATERIALOW = 16;
export const MAKS_SWIATEL = 8;
/** Pojemność tablicy lamp sceny (wybór najważniejszych — strona, `wybierzLampy`). */
export const MAKS_LAMP = 96;
/** Długość rekordu instancji (liczby float32). */
export const REKORD = 12;
/** Rodzaje powierzchni (iC.z). */
export const POW = Object.freeze({ model: 0, posadzka: 1, trawnik: 2, plac_zabaw: 3, sciezka: 4, plac: 5, grunt: 6, tech: 7 });

/**
 * Niebo (radiancje liniowe, HDR przed tonami): [dzień, noc]. Odbicie: dół → horyzont → zenit. Światło nieba
 * powierzchni rozproszonych: irradiancja / π dla normalnej w górę, poziomej i w dół (wypełnia cień słońca).
 */
export const NIEBO = Object.freeze({
  zenit: [[0.30, 0.43, 0.66], [0.0035, 0.0055, 0.011]],
  horyzont: [[0.70, 0.74, 0.77], [0.030, 0.026, 0.028]],
  dol: [[0.24, 0.24, 0.23], [0.006, 0.006, 0.007]],
  otoczenieGora: [[0.17, 0.19, 0.235], [0.012, 0.015, 0.024]],
  otoczenieSciana: [[0.14, 0.15, 0.165], [0.008, 0.009, 0.014]],
  otoczenieDol: [[0.07, 0.065, 0.055], [0.003, 0.003, 0.003]],
  f0Szyby: 0.2,
  odbicieMaks: 0.6,
  roleta: [0.42, 0.40, 0.36]
});

/**
 * Moc świateł (mnożnik barwy z tabeli `swiatla`): [noc, dzień]. Noc — emiter > 1 (bloom, próg 0,9); dzień — oprawa
 * jasna pod progiem. Neon to cienkie linie — trochę słabszy niż w budynkach (z bliska linie są grubsze w pikselach).
 */
export const MOC_SWIATEL = Object.freeze({
  1: [0.85, 0.0],    // okna (komórki 3,4 × 4 m są duże — ciepła szyba, nie biała plama)
  2: [4.5, 0.32],    // lampa ciepła
  3: [5.0, 0.36],    // lampa biała
  4: [7.0, 1.2],     // lampa czerwona
  5: [3.2, 0.5],     // neon A (cyjan)
  6: [3.2, 0.5],     // neon B (magenta)
  7: [5.0, 1.4]      // żar
});

// ------------------------------------------------------------------------------------------------ hasze i szum

const hasz31 = (p) => {
  const p3 = fract(p.mul(0.1031));
  const q = p3.add(dot(p3, p3.zyx.add(31.32)));
  return fract(q.x.add(q.y).mul(q.z));
};
const hasz33 = (p) => {
  const p3 = fract(p.mul(vec3(0.1031, 0.103, 0.0973)));
  const q = p3.add(dot(p3, p3.yxz.add(33.33)));
  return fract(q.xxy.add(q.yxx).mul(q.zyx));
};
function szum3(p) {
  const i = floor(p).toVar();
  const f = fract(p).toVar();
  const u = f.mul(f).mul(f.mul(-2.0).add(3.0)).toVar();
  const h = (x, y, z) => hasz31(i.add(vec3(x, y, z)));
  return mix(
    mix(mix(h(0, 0, 0), h(1, 0, 0), u.x), mix(h(0, 1, 0), h(1, 1, 0), u.x), u.y),
    mix(mix(h(0, 0, 1), h(1, 0, 1), u.x), mix(h(0, 1, 1), h(1, 1, 1), u.x), u.y),
    u.z
  );
}
const szum3x2 = (p) => szum3(p).mul(0.65).add(szum3(p.mul(2.07).add(vec3(13.1, 7.7, 3.3))).mul(0.35));
/** Maska 0 / 1: wartość `x` (float, całkowita) równa `k`. */
const rowne = (x, k) => step(k - 0.5, x).mul(step(x, k + 0.5));
/** Spoina: 1 na linii (odległość od krawędzi komórki `d` [m] < pół szerokości `s`), wygładzona o piksel `w`. */
const spoina = (d, s, w) => float(1.0).sub(smoothstep(float(s).sub(w), float(s).add(w), d));

// ------------------------------------------------------------------------------------------------ uniformy

export function utworzUniformy() {
  const zera = (n) => Array.from({ length: n }, () => new THREE.Vector4(0, 0, 0, 0));
  return {
    uNoc: uniform(0),
    uCzas: uniform(0),
    uPodworko: uniform(new THREE.Vector2(37.4, 27.2)),
    uLiczbaLamp: uniform(0),
    uMatBarwa: uniformArray(zera(MAKS_MATERIALOW), 'vec4').setName('prMatBarwa'),
    uMatPar: uniformArray(zera(MAKS_MATERIALOW), 'vec4').setName('prMatPar'),
    uSwBarwa: uniformArray(zera(MAKS_SWIATEL), 'vec4').setName('prSwBarwa'),
    uSwMoc: uniformArray(zera(MAKS_SWIATEL), 'vec4').setName('prSwMoc'),
    // lampy: (x, y, z, zasięg) w świecie i (r, g, b) × moc lampy × moc egzemplarza
    uLampyPoz: uniformArray(zera(MAKS_LAMP), 'vec4').setName('prLampyPoz'),
    uLampyBarwa: uniformArray(zera(MAKS_LAMP), 'vec4').setName('prLampyBarwa')
  };
}

/** Tabele `materialy` i `swiatla` manifestu do uniformów (+ moce `MOC_SWIATEL`, okna: `udzial`). */
export function wczytajTabele(U, manifest, udzialOkien = 0.55) {
  const mb = U.uMatBarwa.array, mp = U.uMatPar.array;
  for (let i = 0; i < MAKS_MATERIALOW; i++) { mb[i].set(0.5, 0.5, 0.5, 0.8); mp[i].set(0, 0, 0, 0); }
  for (const m of manifest.materialy || []) {
    const i = m.id | 0;
    if (i < 0 || i >= MAKS_MATERIALOW || !Array.isArray(m.barwa)) continue;
    mb[i].set(m.barwa[0], m.barwa[1], m.barwa[2], Number.isFinite(m.szorstkosc) ? m.szorstkosc : 0.8);
    mp[i].set(Number.isFinite(m.metal) ? m.metal : 0, 0, 0, 0);
  }
  const sb = U.uSwBarwa.array, sm = U.uSwMoc.array;
  for (let i = 0; i < MAKS_SWIATEL; i++) {
    sb[i].set(0, 0, 0, 0);
    const moc = i >= 1 ? (MOC_SWIATEL[i] || [4, 0.3]) : [0, 0];
    sm[i].set(moc[0], moc[1], 0, 0);
  }
  for (const s of manifest.swiatla || []) {
    const i = s.id | 0;
    if (i < 1 || i >= MAKS_SWIATEL || !Array.isArray(s.barwa)) continue;
    sb[i].set(s.barwa[0], s.barwa[1], s.barwa[2], 0);
  }
  sb[1].w = Math.max(0, Math.min(1, udzialOkien));
}


/** Lampy sceny ({ p: [x, y, z] w świecie, barwa, moc, zasieg }) do tablicy uniformów. Zwraca liczbę wpisanych. */
export function wpiszLampy(U, lampy) {
  const lp = U.uLampyPoz.array, lb = U.uLampyBarwa.array;
  let n = 0;
  for (const l of lampy) {
    if (n >= MAKS_LAMP) break;
    lp[n].set(l.p[0], l.p[1], l.p[2], Math.max(0.5, l.zasieg));
    lb[n].set(l.barwa[0] * l.moc, l.barwa[1] * l.moc, l.barwa[2] * l.moc, 0);
    n++;
  }
  for (let i = n; i < MAKS_LAMP; i++) { lp[i].set(0, 0, 0, 0); lb[i].set(0, 0, 0, 0); }
  U.uLiczbaLamp.value = n;
  return n;
}

// ------------------------------------------------------------------------------------------------ graf

/** Niebo w kierunku `d` (świat, +Z góra) dla pory `noc` (0…1). Wołać w `Fn`. */
export function nieboKierunku(d, noc) {
  const N = (k) => mix(vec3(...NIEBO[k][0]), vec3(...NIEBO[k][1]), noc);
  const wDol = smoothstep(0.0, 0.6, d.z.negate());
  const doZenitu = smoothstep(-0.02, 0.9, d.z);
  return mix(mix(N('horyzont'), N('dol'), wDol), N('zenit'), doZenitu);
}

/** Światło lamp (bez cieni) w punkcie `p` o normalnej `n`. Wołać w `Fn`. */
function swiatloLamp(U, p, n) {
  const suma = vec3(0.0).toVar();
  Loop({ start: int(0), end: int(U.uLiczbaLamp), type: 'int', condition: '<' }, ({ i }) => {
    const lp = U.uLampyPoz.element(i);
    const lb = U.uLampyBarwa.element(i);
    const d = lp.xyz.sub(p).toVar();
    const d2 = max(dot(d, d), 1e-4).toVar();
    const ndl = max(dot(n, d.mul(inverseSqrt(d2))), 0.0);
    const x = d2.div(lp.w.mul(lp.w));
    const okno = clamp(float(1.0).sub(x.mul(x)), 0.0, 1.0);
    suma.addAssign(lb.rgb.mul(ndl.mul(okno.mul(okno).div(d2.add(1.0)))));
  });
  return suma;
}

/** Materiał wszystkiego na scenie (graf RAZ). */
export function utworzMaterial(U, pozycja = positionWorld) {
  const iA = attribute('iA', 'vec4');
  const iB = attribute('iB', 'vec4');
  const iC = attribute('iC', 'vec4');

  // — wierzchołki: skala, obrót wokół pionu, przesunięcie (pass cienia bierze ten sam `positionNode`)
  const positionNode = Fn(() => {
    const c = cos(iA.w).toVar(), s = sin(iA.w).toVar();
    const p = positionGeometry.mul(iB.xyz).toVar();
    const nl = attribute('normal', 'vec3').div(iB.xyz).toVar();
    normalLocal.assign(normalize(vec3(nl.x.mul(c).sub(nl.y.mul(s)), nl.x.mul(s).add(nl.y.mul(c)), nl.z)));
    return vec3(p.x.mul(c).sub(p.y.mul(s)).add(iA.x), p.x.mul(s).add(p.y.mul(c)).add(iA.y), p.z.add(iA.z));
  })();
  const vLok = varying(positionGeometry.mul(iB.xyz), 'vPrLok');
  const vB = varying(iB, 'vPrB').setInterpolation('flat');
  const vC = varying(iC, 'vPrC').setInterpolation('flat');
  const ziarno = vB.w;
  const mocEgz = vC.x;
  const odcien = vC.y;
  const rp = round(vC.z).toVar('prRodzaj');
  const kolo = step(0.5, vC.w);

  const kol = attribute('color', 'vec4');
  const ton = kol.x.mul(2.0).sub(1.0);
  const idM = int(round(kol.y.mul(15.0)));
  const idMF = round(kol.y.mul(15.0)).toVar('prIdM');
  const rodzajF = round(kol.z.mul(8.0)).mul(rowne(rp, 0)).toVar('prSw');
  const rodzaj = int(rodzajF);
  // ziarno światła z COLOR_0.A — stałe na trójkącie, ale interpolacja wnosi błąd ~1e-7, który hasz okien wzmacnia do
  // szumu pikseli na krawędzi rolety; zaokrąglenie do 1/4096 go usuwa
  const ziarnoSw = round(kol.w.mul(4096.0)).div(4096.0).toVar('prZiarnoSw');
  const mOkno = rowne(rodzajF, 1);
  const mLampa = step(1.5, rodzajF);
  const czysta = rowne(idMF, 5).add(rowne(idMF, 8));
  const mWoda = rowne(idMF, 13).mul(rowne(rp, 0));
  const mZielen = rowne(idMF, 11).add(rowne(idMF, 14)).mul(rowne(rp, 0));

  // — pochodne na początku (bez rozgałęzień): komórki okien i spoiny posadzek
  const pW = pozycja.toVar('prPozW');
  const nW = normalWorld.normalize().toVar('prNorW');
  const okUv = vec2(uv().x, float(1.0).sub(uv().y)).toVar('prUv');
  const wUv = max(fwidth(okUv), vec2(1e-4)).toVar('prWUv');
  const wP = max(fwidth(pW.xy), vec2(1e-4)).toVar('prWP');
  const wL = max(fwidth(vLok.xy), vec2(1e-4)).toVar('prWL');

  // — okna (jak w materiale budynków): światło nocne (rgb) + szyba (a); roleta i jasność odbicia za dnia
  const okna = Fn(() => {
    const k = okUv;
    const f = fract(k).toVar();
    const zk = ziarnoSw.mul(97.0).add(ziarno.mul(131.0));
    const h = hasz33(vec3(floor(k.x), floor(k.y), zk)).toVar();
    const w = wUv;
    const szx = smoothstep(float(0.13).sub(w.x), float(0.13).add(w.x), f.x).mul(float(1.0).sub(smoothstep(float(0.87).sub(w.x), float(0.87).add(w.x), f.x)));
    const szy = smoothstep(float(0.20).sub(w.y), float(0.20).add(w.y), f.y).mul(float(1.0).sub(smoothstep(float(0.84).sub(w.y), float(0.84).add(w.y), f.y)));
    const szyba = szx.mul(szy);
    const sw1 = U.uSwBarwa.element(int(1)).toVar();
    const swieci = float(1.0).sub(step(sw1.w, h.x));
    const barwa = sw1.rgb.mul(mix(vec3(1.0, 0.84, 0.65), vec3(1.0, 1.16, 1.43), h.y));
    return vec4(barwa.mul(mix(0.35, 1.25, h.z).mul(swieci).mul(szyba)), szyba);
  })().toVar('prOkna');
  const oknaDzien = Fn(() => {
    const k = okUv;
    const f = fract(k);
    const h2 = hasz33(vec3(floor(k.x).add(41.7), floor(k.y).add(17.3), ziarnoSw.mul(97.0).add(ziarno.mul(131.0)).add(5.9))).toVar();
    const jest = float(1.0).sub(step(0.2, h2.y));
    const wys = mix(0.25, 0.95, fract(h2.y.mul(17.0)));
    const fy = f.y.sub(0.20).div(0.64);
    const wy = wUv.y.div(0.64);
    const roleta = jest.mul(smoothstep(float(1.0).sub(wys).sub(wy), float(1.0).sub(wys).add(wy), fy));
    return vec4(roleta, mix(0.6, 1.4, h2.z), 0.0, 0.0);
  })().toVar('prOknaDzien');

  // — posadzki i strefy: (rgb, szorstkość) dla rodzajów 1…7
  const posadzki = Fn(() => {
    const p = pW.xy;
    const beton = U.uMatBarwa.element(int(0)).rgb.toVar();
    const beton2 = U.uMatBarwa.element(int(12)).rgb.toVar();
    const plamy = szum3x2(vec3(p.mul(0.07), 1.3)).toVar();
    const ziarnko = szum3(vec3(p.mul(3.1), 4.7));

    // posadzka podwórka: płyty 1,2 × 2,4 m na mijankę, pas obwodowy (2,6 m) z płyt 0,8 × 0,8, jaśniejszy
    const doKrawedzi = min(U.uPodworko.x.sub(abs(p.x)), U.uPodworko.y.sub(abs(p.y))).toVar();
    const pas = float(1.0).sub(smoothstep(2.5, 2.7, doKrawedzi));
    const kx = p.x.div(1.2), rzad = floor(kx);
    const ky = p.y.div(2.4).add(fract(rzad.mul(0.5)).mul(1.0));
    const fp = vec2(fract(kx).mul(1.2), fract(ky).mul(2.4));
    const dP = min(min(fp.x, float(1.2).sub(fp.x)), min(fp.y, float(2.4).sub(fp.y)));
    const hP = hasz31(vec3(rzad, floor(ky), 7.0));
    const fq = fract(p.div(0.8)).mul(0.8);
    const dQ = min(min(fq.x, float(0.8).sub(fq.x)), min(fq.y, float(0.8).sub(fq.y)));
    const hQ = hasz31(vec3(floor(p.div(0.8)), 3.0));
    const ww = max(wP.x, wP.y);
    const spP = spoina(dP, 0.012, ww), spQ = spoina(dQ, 0.01, ww);
    const plyta = beton.mul(mix(0.6, 0.74, hP)).mul(float(0.9).add(plamy.mul(0.2)));
    const plytaPasa = beton.mul(mix(0.8, 0.9, hQ)).mul(float(0.94).add(plamy.mul(0.12)));
    const posadzka = mix(mix(plyta, beton.mul(0.35), spP), mix(plytaPasa, beton.mul(0.42), spQ), pas).mul(float(0.96).add(ziarnko.mul(0.08)));

    // strefy: odległość od krawędzi bryły w jej układzie (prostokąt / koło), góra / bok
    const l = vLok.xy;
    const dProst = min(vB.x.mul(0.5).sub(abs(l.x)), vB.y.mul(0.5).sub(abs(l.y)));
    const r = length(l).toVar();
    const dKolo = vB.x.mul(0.5).sub(r);
    const eS = mix(dProst, dKolo, kolo).toVar();
    const gora = step(0.6, nW.z);
    const wl = max(wL.x, wL.y);

    // trawnik z krawężnikiem (0,16 m)
    const traw = U.uMatBarwa.element(int(11)).rgb;
    const kepy = szum3x2(vec3(p.mul(1.3), 2.0));
    const trawa = traw.mul(float(0.75).add(kepy.mul(0.5))).mul(mix(vec3(1.0), vec3(1.15, 1.05, 0.8), smoothstep(0.55, 0.8, szum3(vec3(p.mul(0.25), 9.0)))));
    const kraw = float(1.0).sub(smoothstep(float(0.16).sub(wl), float(0.16).add(wl), eS)).max(float(1.0).sub(gora));
    const trawnik = mix(trawa, beton.mul(1.05), kraw);

    // plac zabaw: miękka nawierzchnia z granulek (ciepła terakota + drobne jasne ziarna), obrzeże 0,12 m
    // granulki 1,5 cm: z daleka (granulka < 2 px) ich średnia — bez szumu pikseli
    const granulki = hasz31(vec3(floor(p.div(0.015)), 11.0));
    const z_daleka = smoothstep(0.004, 0.012, ww);
    const jasne = mix(step(0.86, granulki), 0.14, z_daleka);
    const guma = mix(vec3(0.20, 0.085, 0.05), vec3(0.34, 0.2, 0.12), jasne).mul(float(0.9).add(plamy.mul(0.18)));
    const obrzeze = float(1.0).sub(smoothstep(float(0.12).sub(wl), float(0.12).add(wl), eS)).max(float(1.0).sub(gora));
    const zabawa = mix(guma, vec3(0.20, 0.19, 0.18), obrzeze);

    // ścieżka: jasne płyty 0,6 × 0,6 (w świecie — ciągłe na skrzyżowaniu)
    const fs = fract(p.div(0.6)).mul(0.6);
    const dS = min(min(fs.x, float(0.6).sub(fs.x)), min(fs.y, float(0.6).sub(fs.y)));
    const hS = hasz31(vec3(floor(p.div(0.6)), 5.0));
    const sciezka = mix(beton.mul(mix(0.92, 1.06, hS)), beton.mul(0.5), spoina(dS, 0.008, ww)).mul(float(0.95).add(ziarnko.mul(0.1)));

    // plac: kamień w pierścieniach 0,6 m wokół środka bryły, segmenty ~0,9 m, obwódka ciemniejsza
    const pier = r.div(0.6);
    const nrPier = floor(pier);
    const obw = max(nrPier.mul(6.2832).mul(0.6).div(0.9), 1.0).floor();
    const kat = atan(l.y, l.x).div(6.2832).add(0.5).add(hasz31(vec3(nrPier, 1.0, 2.0)));
    const seg = fract(kat).mul(obw);
    const dR = min(fract(pier), float(1.0).sub(fract(pier))).mul(0.6);
    const dA = min(fract(seg), float(1.0).sub(fract(seg))).mul(max(r, 0.3).mul(6.2832).div(obw));
    const hK = hasz31(vec3(nrPier, floor(seg), 9.0));
    const kamien = mix(mix(beton2.mul(1.25), beton.mul(0.95), step(0.5, fract(nrPier.mul(0.5)))), beton.mul(1.1), step(0.75, hK)).mul(mix(0.88, 1.06, hK));
    const spK = max(spoina(dR, 0.01, wl), spoina(dA, 0.01, wl));
    const obwodka = float(1.0).sub(smoothstep(float(0.3).sub(wl), float(0.3).add(wl), eS)).max(float(1.0).sub(gora));
    const plac = mix(mix(kamien, beton.mul(0.4), spK), beton2.mul(0.55), obwodka);

    // grunt za ścianami: stonowana ziemia / stary beton z szumem w dwóch skalach
    const g0 = U.uMatBarwa.element(int(10)).rgb;
    const ga = szum3x2(vec3(p.mul(0.012), 0.5));
    const gb = szum3x2(vec3(p.mul(0.15), 4.5));
    const grunt = mix(g0.mul(0.8), g0.mul(1.15), smoothstep(0.3, 0.75, ga)).mul(float(1.0).sub(smoothstep(0.5, 0.85, gb).mul(0.25))).mul(float(0.95).add(ziarnko.mul(0.1)));

    // nawierzchnia techniczna: ciemny asfalt, pas ostrzegawczy 0,45 m w ukośne pasy (akcent / czerń)
    const asfalt = vec3(0.045, 0.048, 0.052).mul(float(0.85).add(plamy.mul(0.3))).mul(float(0.9).add(ziarnko.mul(0.2)));
    const akcent = U.uMatBarwa.element(int(6)).rgb;
    const pasy = smoothstep(0.48, 0.52, fract(l.x.add(l.y).div(0.7)));
    const pasT = float(1.0).sub(smoothstep(float(0.45).sub(wl), float(0.45).add(wl), eS)).mul(step(0.08, eS)).mul(gora);
    const tech = mix(asfalt, mix(vec3(0.03), akcent.mul(0.9), pasy), pasT);

    const m1 = rowne(rp, 1), m2 = rowne(rp, 2), m3 = rowne(rp, 3), m4 = rowne(rp, 4), m5 = rowne(rp, 5), m6 = rowne(rp, 6), m7 = rowne(rp, 7);
    const barwa = posadzka.mul(m1).add(trawnik.mul(m2)).add(zabawa.mul(m3)).add(sciezka.mul(m4)).add(plac.mul(m5)).add(grunt.mul(m6)).add(tech.mul(m7));
    const szorst = float(0.86).mul(m1).add(mix(0.95, 0.8, kraw).mul(m2)).add(float(0.96).mul(m3)).add(float(0.8).mul(m4))
      .add(float(0.78).mul(m5)).add(float(0.95).mul(m6)).add(float(0.9).mul(m7));
    return vec4(barwa, szorst);
  })().toVar('prPosadzki');

  // — powierzchnia modelu: (rgb, szorstkość)
  const powierzchnia = Fn(() => {
    const mat = U.uMatBarwa.element(idM).toVar();
    const jasTon = float(1.0).add(ton.mul(0.14));
    const drobne = szum3(pW.mul(2.3));
    const plamy = szum3x2(pW.mul(0.35).add(vec3(ziarno.mul(17.0), 3.1, 0.0)));
    // zieleń: odcień egzemplarza (żółtawy ↔ sinozielony) i jaśniejsze / ciemniejsze kępy liści
    const odc = mix(vec3(1.0), mix(vec3(0.82, 1.0, 1.2), vec3(1.25, 1.08, 0.7), odcien.mul(0.5).add(0.5)), mZielen);
    const kepy = mix(1.0, float(0.72).add(szum3x2(pW.mul(1.6).add(ziarno.mul(9.0))).mul(0.56)), mZielen);
    const brud = mix(float(0.92).add(plamy.mul(0.12)).mul(float(0.97).add(drobne.mul(0.06))), 1.0, czysta.add(mWoda).min(1.0));
    const zwykla = mat.rgb.mul(jasTon).mul(odc).mul(kepy).mul(brud).mul(float(1.0).add(odcien.mul(0.05).mul(float(1.0).sub(mZielen))));
    // okna: rama ciemna, szyba z materiału 8, roleta jasna
    const szklo = U.uMatBarwa.element(int(8)).toVar();
    const roleta = oknaDzien.x;
    const szybaBarwa = mix(szklo.rgb, vec3(...NIEBO.roleta).mul(mix(0.85, 1.1, oknaDzien.y.sub(0.6).div(0.8))), roleta);
    const oknoBarwa = mix(vec3(0.055, 0.058, 0.062), szybaBarwa, okna.w);
    const oknoSz = mix(0.6, mix(szklo.w, 0.85, roleta), okna.w);
    // oprawa światła: jasna, matowa w barwie światła
    const sw = U.uSwBarwa.element(rodzaj).rgb;
    const lampaBarwa = vec3(0.22).add(sw.mul(0.55));
    const barwa = mix(mix(zwykla, oknoBarwa, mOkno), lampaBarwa, mLampa);
    const szorst = mix(mix(clamp(mat.w.add(plamy.sub(0.5).mul(0.12)), 0.04, 1.0), oknoSz, mOkno), 0.35, mLampa);
    // posadzki i strefy zastępują model
    const m0 = rowne(rp, 0);
    return vec4(mix(posadzki.rgb, barwa, m0), mix(posadzki.a, szorst, m0));
  })().toVar('prPowierzchnia');

  const metal = U.uMatPar.element(idM).x.mul(float(1.0).sub(mOkno).sub(mLampa).max(0.0)).mul(rowne(rp, 0)).toVar('prMetal');

  // — emisja: światła egzemplarza, lampy (noc), niebo (światło i odbicia)
  const emisja = Fn(() => {
    const noc = U.uNoc;
    const moc = U.uSwMoc.element(rodzaj).toVar();
    const mocTeraz = mix(moc.y, moc.x, noc);
    const sw = U.uSwBarwa.element(rodzaj).rgb;
    const eOkna = okna.rgb.mul(mocTeraz).mul(mOkno);
    const eLampy = sw.mul(mocTeraz).mul(mLampa);
    const rozproszone = powierzchnia.rgb.mul(float(1.0).sub(metal)).toVar();
    const odLamp = swiatloLamp(U, pW, nW).mul(rozproszone).mul(1.0 / Math.PI).mul(noc);
    const swiatla = eOkna.add(eLampy).mul(mocEgz).add(odLamp);

    // światło nieba (wypełnia cień słońca; nocą słaba łuna miasta)
    const N = (k) => mix(vec3(...NIEBO[k][0]), vec3(...NIEBO[k][1]), noc);
    const irr = mix(mix(N('otoczenieSciana'), N('otoczenieGora'), max(nW.z, 0.0)), N('otoczenieDol'), max(nW.z.negate(), 0.0));
    const otoczenie = rozproszone.mul(irr).mul(float(1.0).sub(mLampa));

    // odbicie nieba: szyby i okna (Fresnel szkła powlekanego), woda (falowanie normalnej), metale (barwa metalu)
    const v = normalize(cameraPosition.sub(pW)).toVar();
    const t = U.uCzas;
    const fal = vec2(
      szum3(vec3(pW.xy.mul(3.0), t.mul(0.9))).sub(szum3(vec3(pW.xy.mul(3.0).add(vec2(0.37, 0.0)), t.mul(0.9)))),
      szum3(vec3(pW.xy.mul(3.0).add(vec2(5.1, 2.3)), t.mul(0.8))).sub(szum3(vec3(pW.xy.mul(3.0).add(vec2(5.1, 2.67)), t.mul(0.8))))
    ).mul(0.6);
    const nOdb = normalize(nW.add(vec3(fal, 0.0).mul(mWoda))).toVar();
    const r = reflect(v.negate(), nOdb).toVar();
    const niebo = nieboKierunku(r, noc);
    const x = float(1.0).sub(clamp(dot(nOdb, v), 0.0, 1.0)).toVar();
    const x2 = x.mul(x);
    const x5 = x2.mul(x2).mul(x);
    const fSzyby = float(NIEBO.f0Szyby).add(float(1.0 - NIEBO.f0Szyby).mul(x5));
    const fWody = float(0.02).add(float(0.98).mul(x5));
    const maskaSzkla = mOkno.mul(okna.w).mul(float(1.0).sub(oknaDzien.x))
      .add(float(1.0).sub(mOkno).sub(mLampa).max(0.0).mul(czysta).mul(rowne(rp, 0)));
    const jasOdb = mix(1.0, oknaDzien.y, mOkno);
    const odbSzyby = min(niebo.mul(fSzyby.mul(jasOdb)), vec3(NIEBO.odbicieMaks)).mul(maskaSzkla);
    const odbWody = min(niebo.mul(fWody.mul(0.9)), vec3(NIEBO.odbicieMaks)).mul(mWoda);
    const odbMetalu = niebo.mul(powierzchnia.rgb).mul(metal).mul(mix(0.9, 0.25, powierzchnia.a));
    return swiatla.add(otoczenie).add(odbSzyby).add(odbWody).add(odbMetalu);
  })();

  const m = new THREE.MeshStandardNodeMaterial();
  m.name = 'propy (partia)';
  m.positionNode = positionNode;
  m.colorNode = vec4(powierzchnia.rgb, 1.0);
  m.roughnessNode = powierzchnia.a;
  m.metalnessNode = metal;
  m.emissiveNode = emisja;
  return m;
}
