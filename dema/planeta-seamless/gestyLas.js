// Gęsty las Planety 21: prawdziwe drzewa do ok. 1,6 km, dalej obrazki do 6,9 km, za nimi las w pikselu gruntu (`dalekiLas.js`).
//
// Drzewo to grupy po co najwyżej 64 kartki albo 128 trójkątów kory (`src/3d/odsiew/poziomy.js`, zestaw `assets/las/` ze
// `scripts/las-grupy.mjs`). Co klatkę kernel wybiera drzewa z kadru, stawia je na gruncie takim, jak go rysuje siatka z tej
// odległości, i dla każdego bierze grupy, których błąd mieści się w pikselu. Rysunek jest pośredni.
//
// Kartki zmieniają wielkość płynnie między poziomami, więc w chwili przełączenia grupy obraz jest ten sam. Na końcu zasięgu
// drzewo przenika w swój obrazek przez pokrycie próbek MSAA.
//
// ZAGAJNIK (oczko 63 m) jest wspólny dla drzew i obrazków: ten sam wzór pni, to samo ziarno, ta sama gęstość z płata lasu.
import * as THREE from 'three/webgpu';
import {
  Break, Discard, Fn, If, Loop, abs, atan, atomicAdd, atomicLoad, atomicMin, atomicStore, clamp, cos, cross, dot, exp, float, floor, fract, fwidth, instanceIndex, int,
  length, max, min, mix, normalize, select, sin, smoothstep, step, storage, texture, uint, uniform, uniformArray, uvec2, varyingProperty,
  vec2, vec3, vec4, vertexIndex, cameraNear, cameraFar, positionView, viewZToPerspectiveDepth, dFdx, dFdy
} from 'three/tsl';
import { KARTKI, TROJKATY } from '../../src/3d/odsiew/poziomy.js';
import { NR_PLATU, oknoPlatow } from './oknoPlatow.js';
import { oknoNaStale, zasiegBezDziur } from './oknoNaStale.js';
import { barwaProfilu, zabarw } from './profil.js';
import { ZMIENNYCH_WALKI } from '../../src/3d/swiatloWalki.js';
import { mozeBycZielono, probka, smooth, SKALE, TAU } from './pole.js';
import { DALEKI_LAS, los, plamyLasu, pole, zwarcie } from './roslinnosc.js';

// Oczek zagajników w boku grubego płatu i sam płat, jak w dzisiejszym lesie: ta sama siatka na planecie.
const OCZEK = 13, PLAT = 920 * 4 / 4.48, OCZKO = PLAT / OCZEK;
/** Pni w pełnym zagajniku (dziś 16) i ile różnych wzorów rozstawienia. */
export const PNI = 42, WZOROW = 16;
/** Średni odstęp pni w pełnym lesie [m], dla lasu w pikselu gruntu. */
export const ODSTEP_PNI = OCZKO / Math.sqrt(PNI);
/** Drzewa 3D: okno siewu [m] i odległość, w której drzewo zamienia się w obrazek (każde w innym miejscu tego pasa). */
export const ZASIEG_DRZEW = 1840, ZAMIANA = [1240, 1620];
const PRZENIKANIE = 0.07;
// Cztery skale rzeźby, które siatka gruntu gubi w zasięgu drzew.
const OKTAWY = [5, 6, 7, 8];
// Egzemplarz rysunku ma stałą liczbę wierzchołków, a grupy dalekich drzew są małe. Każda klasa wielkości to osobny rysunek:
// [kartek albo trójkątów w grupie, miejsc na liście, do jakiej odległości]. Pełne grupy liści mają kilka klas, od najbliższych: karta
// rysuje je w tej kolejności, więc bliskie korony zasłaniają dalsze, zanim te zdążą kosztować.
const KLASY_LISCI = [[KARTKI, 32768, 45], [KARTKI, 32768, 100], [KARTKI, 65536, 210], [KARTKI, 65536], [28, 65536], [14, 65536]];
const KLASY_KORY = [[TROJKATY, 65536], [48, 65536], [12, 65536]], MAX_DRZEW = 65536;
const suma = (klasy, k = klasy.length, i = 0) => klasy.slice(0, k).reduce((s, q) => s + q[i], 0);

/** Drzewostan zmienia się co kilkaset metrów: ciemniejszy i niższy albo jaśniejszy i wyższy. Granice sumy dwóch skal szumu. */
export const DRZEWOSTAN = [0.36, 0.64];

const odw = x => float(1).sub(x);
const zm = (typ, wartosc) => { const z = typ(0).toVar(); z.assign(wartosc); return z; };

// ------------------------------------------------------------------------------------------------ zestaw

export function mapaGlebi(opis, dane) {
  const { klatka, azymuty, elewacje, odmiany } = opis.obrazki;
  const w = klatka / 2 * azymuty, h = klatka / 2 * elewacje.length * odmiany.length;
  if (dane.byteLength !== w * h) throw new Error('Głębia buków nie pasuje do atlasu');
  const t = new THREE.DataTexture(dane, w, h, THREE.RedFormat);
  t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = true; t.needsUpdate = true;
  return t;
}

export async function wczytajGestyLas(baza = '/assets/las', glebia = false) {
  const wez = async plik => { const o = await fetch(`${baza}/${plik}`); if (!o.ok) throw new Error(`brak ${baza}/${plik} (HTTP ${o.status})`); return o; };
  const [opis, bin] = await Promise.all([wez('buk.json').then(o => o.json()), wez('buk.bin').then(o => o.arrayBuffer())]);
  const tl = new THREE.TextureLoader(), tekstury = {};
  await Promise.all([['liscie', 'liscie.png', 1], ['obrazki', 'obrazki.png', 1], ['obrazkiN', 'obrazki-n.png', 0]].map(async ([n, plik, srgb]) => {
    const t = tekstury[n] = await tl.loadAsync(`${baza}/${plik}`);
    t.flipY = false; t.anisotropy = 4; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.needsUpdate = true;
  }));
  if (glebia) tekstury.glebia = mapaGlebi(opis, new Uint8Array(await (await wez('glebia.bin')).arrayBuffer()));
  return rozpakujGestyLas(opis, bin, tekstury);
}

export function rozpakujGestyLas(opis, bin, tekstury) {
  const wytnij = (n, T) => new T(bin, ...opis.bufory[n]);
  return { opis, tekstury, grupy: wytnij('grupy', Float32Array), kartki: wytnij('kartki', Float32Array), kora: wytnij('kora', Float32Array), indeks: wytnij('indeks', Uint32Array) };
}

// ------------------------------------------------------------------------------------------------ siew

/**
 * Wzory zagajników: [dx, dy (m), przesunięcie ziarna, —] dla każdego pnia. Pnie stoją w całym oczku, więc sąsiednie pełne
 * zagajniki stykają się bez przerwy. Kolejność jest losowa: rzadszy zagajnik to po prostu krótszy początek listy.
 */
export function wzoryZagajnikow() {
  const w = new Float32Array(WZOROW * PNI * 4), KOL = 6, RZ = PNI / KOL;
  for (let n = 0; n < WZOROW; n++) {
    const kolej = Array.from({ length: PNI }, (_, k) => k).sort((a, b) => los(n * 977 + a * 13 + 5) - los(n * 977 + b * 13 + 5));
    kolej.forEach((k, t) => {
      const o = 4 * (n * PNI + t), s = n * 4099 + k * 31;
      w[o] = ((k % KOL + 0.5 + 0.72 * (los(s) - 0.5)) / KOL - 0.5) * OCZKO;
      w[o + 1] = ((Math.floor(k / KOL) + 0.5 + 0.72 * (los(s + 1) - 0.5)) / RZ - 0.5) * OCZKO;
      w[o + 2] = los(s + 2);
    });
  }
  return w;
}

/**
 * Zagajnik w oczku (gx, gy) grubego płatu: { pni, ziarno, wzor, stan }. `stan` 0…15 to rodzaj drzewostanu (`drzewostan`). Warunki wzrostu jak `las` w `zasiej` dzisiejszego lasu, ale gęstość
 * jest płynna: w środku płatu lasu korony się stykają, na skraju drzewa rzedną. Na łące stoją pojedyncze kępy drzew.
 */
export function zagajnik(p, ix, iy, kolumny, pasy, gx, gy, s, out) {
  const id = (Math.imul(ix, 73856093) ^ Math.imul(iy, 19349663)) + 11 * (gx + gy * OCZEK);
  out.lon = TAU * (ix + (gx + 0.5) / OCZEK) / kolumny;
  out.lat = Math.PI * ((iy + (gy + 0.5) / OCZEK) / pasy - 0.5);
  out.pni = out.stan = 0; out.ziarno = los(id + 3); out.wzor = Math.floor(los(id + 7) * WZOROW);
  probka(p, out.lon, out.lat, s);
  if (s.teren < 9 || s.brt < 0.0016 || s.lodowiec > 0.27 || s.snieg > 0.82) return out;
  const cieplo = s[1] - (s.h - s[0] + Math.max(0, s[0] - 1250) * (0.35 / 1.35)) * 0.00016;
  const klimat = smooth(0.34, 0.48, cieplo) * smooth(0.17, 0.42, Math.max(s[2], s.oaza * 0.65)) * (1 - smooth(0.1, 0.46, s.susza - s.oaza)) * (1 - s.tundra);
  if (klimat <= 0) return out;
  const plamy = plamyLasu(p, s), las = Math.max(zwarcie(p, s, plamy), s.oaza * 0.63);
  // Przed skrajem lasu stoją pojedyncze drzewa, więc nie kończy się on ścianą.
  let gestosc = klimat * Math.max(las, 0.14 * smooth(0.37, 0.48, plamy + (s[2] - 0.5) * 0.47));
  if (los(id + 2) < 0.014 * klimat) gestosc = Math.max(gestosc, 0.2 + 0.4 * los(id + 5));
  out.pni = Math.round(gestosc * PNI);
  if (out.pni) out.stan = Math.round(15 * smooth(...DRZEWOSTAN, pole(p, s, 4) * 0.5 + pole(p, s, 6) * 0.5));
  return out;
}

/** Okno pni z własną wysokością każdego. Rekord: [x, y, z, ziarno drzewa + pni w zagajniku + 64 · drzewostan], [cztery oktawy rzeźby]. Jeden krok to jeden zagajnik. */
export function oknoDrzew(p, wzory, zegar, bokOkna = 11) {
  const CZESC = 2, s = { oktawy: new Float64Array(SKALE.length), ileOktaw: 11 }, z = {}, bokCzesci = Math.ceil(OCZEK / CZESC);
  return oknoPlatow(p, { bok: PLAT / CZESC, bokOkna, zasieg: ZASIEG_DRZEW, limit: bokCzesci ** 2 * PNI, rekord: 2, wielokrotnosc: CZESC, odBliskich: true }, zegar, (q, a, o0, krok) => {
    const x0 = Math.floor(q.i % CZESC * OCZEK / CZESC), x1 = Math.floor((q.i % CZESC + 1) * OCZEK / CZESC);
    const y0 = Math.floor(q.j % CZESC * OCZEK / CZESC), y1 = Math.floor((q.j % CZESC + 1) * OCZEK / CZESC), szer = x1 - x0;
    if (krok === 0) {
      const lon = TAU * (q.i + 0.5) / q.kolumny, lat = Math.PI * ((q.j + 0.5) / q.pasy - 0.5);
      if (!mozeBycZielono(p, lon, lat)) return true;
      probka(p, lon, lat, s);
      const r = 1 + s.h / p.R;
      q.x = s.x * r; q.y = s.y * r; q.z = s.z * r;
      return false;
    }
    const k = krok - 1, kolumny = q.kolumny / CZESC, pasy = q.pasy / CZESC;
    zagajnik(p, Math.floor(q.i / CZESC), Math.floor(q.j / CZESC), kolumny, pasy, x0 + k % szer, y0 + Math.floor(k / szer), s, z);
    const cosLat = Math.cos(z.lat);
    for (let t = 0; t < z.pni; t++) {
      const w = 4 * (z.wzor * PNI + t);
      probka(p, z.lon + wzory[w] / (p.R * cosLat), z.lat + wzory[w + 1] / p.R, s);
      if (s.teren < 6 || s.brt < 0.001 || s.snieg > 0.71 || s.lodowiec > 0.27) continue;
      const r = 1 + s.h / p.R, o = o0 + q.n++ * 8;
      a[o] = s.x * r - q.x; a[o + 1] = s.y * r - q.y; a[o + 2] = s.z * r - q.z; 
      // Zaokrąglone jak na karcie, gdzie obrazek składa to samo ziarno z dwóch liczb.
      // Część całkowita niesie gęstość zagajnika i drzewostan.
      a[o + 3] = Math.fround(Math.fround(z.ziarno) + wzory[w + 2]) % 1 + z.pni + 64 * z.stan;
      let reszta = 0;
      for (let n = OKTAWY[3] + 1; n < s.ileOktaw; n++) reszta += s.oktawy[n];
      for (let n = 0; n < 4; n++) a[o + 4 + n] = s.oktawy[OKTAWY[n]] + (n === 3 ? reszta : 0);
    }
    return k + 1 >= szer * (y1 - y0);
  });
}

/** Okno zagajników dla obrazków. Rekord: [x, y, z, ziarno], [nachylenie E, N, pni, wzór + 16 · drzewostan]. Jeden krok to rząd oczek. */
export function oknoZagajnikow(p, zegar, bokOkna = 19) {
  const s = {}, z = {}, W = OCZEK + 2, siatka = new Float64Array(W * W * 3);
  return oknoPlatow(p, { bok: PLAT, bokOkna, zasieg: DALEKI_LAS, limit: OCZEK ** 2, rekord: 2, siejOd: 1.3, odBliskich: true }, zegar, (q, a, o0, krok) => {
    const lonS = TAU * (q.i + 0.5) / q.kolumny, latS = Math.PI * ((q.j + 0.5) / q.pasy - 0.5), cosLat = Math.cos(latS);
    if (krok === 0) {
      if (!mozeBycZielono(p, lonS, latS)) return true;
      probka(p, lonS, latS, s);
      const r = 1 + s.h / p.R;
      q.x = s.x * r; q.y = s.y * r; q.z = s.z * r;
      return false;
    }
    const y = krok - 2;
    for (let x = -1; x <= OCZEK; x++) {
      const g = 3 * ((y + 1) * W + x + 1);
      zagajnik(p, q.i, q.j, q.kolumny, q.pasy, x, y, s, z);
      siatka[g] = (z.lon - lonS) * cosLat * p.R; siatka[g + 1] = (z.lat - latS) * p.R; siatka[g + 2] = s.h;
      if (x < 0 || y < 0 || x === OCZEK || y === OCZEK || !z.pni) continue;
      const r = 1 + s.h / p.R, o = o0 + q.n++ * 8;
      a[o] = s.x * r - q.x; a[o + 1] = s.y * r - q.y; a[o + 2] = s.z * r - q.z; a[o + 3] = z.ziarno;
      a[o + 4] = g; a[o + 6] = z.pni; a[o + 7] = z.wzor + 16 * z.stan;
    }
    if (y < OCZEK) return false;
    for (let k = 0; k < q.n; k++) {
      const o = o0 + k * 8, g = a[o + 4];
      a[o + 4] = (siatka[g + 5] - siatka[g - 1]) / (siatka[g + 3] - siatka[g - 3]);
      a[o + 5] = (siatka[g + 2 + 3 * W] - siatka[g + 2 - 3 * W]) / (siatka[g + 1 + 3 * W] - siatka[g + 1 - 3 * W]);
    }
    return true;
  });
}

/**
 * Las, który stoi wokół miasta zamiast jechać za kamerą (`oknoNaStale.js`): boki okien w płatach [drzewa 411 m, zagajniki 821 m] i czas siewu na
 * klatkę [ms], gdy brak widać i gdy nie. Drzewa zajmują 41 MB na karcie i tyle samo na stronie, zagajniki 6 MB.
 */
export const LAS_STALY = { drzewa: 25, zagajniki: 33, wKadrze: 6, wTle: 2 };
/** Promień mapy cienia dalekich koron wokół miasta [m] i jej bok w tekselach. */
export const CIEN_STALY = { promien: 12600, bok: 1400 };

// ------------------------------------------------------------------------------------------------ wspólny wygląd

// Z ziarna drzewa: skala, odcień, obrót, odległość zamiany w obrazek. Te same wzory w drzewie i w obrazku.
// `gest` 0…1 to zapełnienie zagajnika. Na skraju stoją głównie młode, niższe drzewa, a w lesie co ósme jest młode.
export const skalaDrzewa = (typ, gest, stan) => {
  const wiek = fract(typ.mul(43.1)), mlode = max(odw(gest).mul(wiek), step(0.88, wiek).mul(0.9));
  return typ.mul(0.62).add(0.78).mul(mix(0.88, 1.12, stan)).mul(odw(mlode.mul(0.52)));
};
const skalaCpu = (typ, gest, stan) => {
  const wiek = typ * 43.1 % 1, mlode = Math.max((1 - gest) * wiek, wiek >= 0.88 ? 0.9 : 0);
  return (typ * 0.62 + 0.78) * (0.88 + 0.24 * stan) * (1 - mlode * 0.52);
};
/** Barwa drzewostanu, wspólna z `dalekiLas.js`: od chłodnej ciemnej po ciepłą jasną. */
export const barwaStanu = stan => mix(vec3(0.72, 0.84, 1), vec3(1.2, 1.1, 0.86), stan);
const odcienDrzewa = (typ, stan) => mix(vec3(0.24, 0.37, 0.55), vec3(0.66, 0.63, 0.47), fract(typ.mul(71.93))).mul(barwaStanu(stan));
const katDrzewa = typ => typ.mul(135.7);
const zamiana = (typ, zasieg) => fract(typ.mul(17.37)).mul(ZAMIANA[1] - ZAMIANA[0]).add(ZAMIANA[0]).mul(zasieg);
// Najpierw wchodzi obrazek, potem schodzi drzewo. Dwa półprzezroczyste naraz zajmowałyby te same próbki MSAA i zostawiały dziury.
const udzial3D = (typ, d, zasieg) => { const g = zamiana(typ, zasieg); return odw(smoothstep(g, g.mul(1 + PRZENIKANIE), d)); };
const udzialObrazka = (typ, d, zasieg) => { const g = zamiana(typ, zasieg); return smoothstep(g.mul(1 - PRZENIKANIE), g, d); };

/** Półmrok między koronami: w gęstym lesie boki i spód korony toną w cieniu sąsiadów, a wierzch świeci. Wspólny z `dalekiLas.js`. */
export const polmrok = (nz, gestosc) => mix(1, mix(0.34, 1.06, smoothstep(-0.25, 0.8, nz)), gestosc);
/** Światło liścia o normalnej `n`, wspólne dla drzew i obrazków. Wybuchy i strzały dokłada `walkaTSL.js` (niżej kernele `światło wybuchów`). */
function swiatloLisci(p, u, n, slonce, widocznosc = null) {
  const mu = dot(n, u.sun), dzien = smoothstep(-0.14, 0.18, u.sun.z).mul(0.95).add(0.05);
  const strona = max(0, mu.mul(0.85).add(0.15)).add(max(0, mu.negate()).mul(0.2));
  const promien = barwaProfilu(p.profil?.promien?.[0], [1.17, 0.99, 0.77]).mul(slonce).mul(strona);
  const niebo = barwaProfilu(p.profil?.rosliny?.otoczenie, [0.191, 0.242, 0.319]).mul(n.z.mul(0.18).add(0.9));
  return (widocznosc ? promien.mul(widocznosc.y).add(niebo.mul(widocznosc.x)) : promien.add(niebo)).mul(dzien);
}

// Ile nieba i Słońca widzi fragment korony. Górna, nasłoneczniona strona
// wychodzi z cienia sąsiadów wcześniej niż dolne gałęzie i strona odwrócona.
function przeswity(u, lokalnie, gest, sasiedzi) {
  const gora = smoothstep(6.5, 14.5, lokalnie.z);
  const ku = dot(lokalnie.xy, u.sun.xy);
  const brzeg = smoothstep(8.2, 14.7, lokalnie.z.add(ku.mul(0.86)));
  const niski = odw(smoothstep(0.15, 0.96, u.sun.z));
  const zaslona = mix(gest.mul(0.52), sasiedzi, niski);
  return vec2(odw(gest.mul(0.49).mul(odw(gora))),
    mix(0.47, 1.14, brzeg).mul(odw(zaslona.mul(0.83).mul(odw(gora)))));
}
function mgla(p, u, pomoc, ray, dystans) {
  const gestosc = mix(1 / (20500 * (p.profil?.przejrzystosc ?? 1)), 1 / 155000, smoothstep(0, 9300, u.wys)).mul(mix(0.24, 1, smoothstep(0.31, 0.99, length(ray.xy))));
  return vec4(pomoc.atmosfera(ray, u).mul(barwaProfilu(p.profil?.mgla, [0.62, 0.76, 0.96])), odw(exp(dystans.negate().mul(gestosc))).mul(0.86));
}
// Pokrycie próbek MSAA z alfy: krawędź liścia ma szerokość piksela niezależnie od zbliżenia. Bez MSAA zostaje zwykłe wycięcie.
function krawedz(alfa, prog, udzial, bezMsaa) {
  const ostra = clamp(alfa.sub(prog).div(max(fwidth(alfa), 0.004)).add(0.5), 0, 1).mul(udzial).toVar();
  Discard(ostra.lessThan(mix(0.06, 0.5, bezMsaa)));
  return ostra;
}

function geometriaBez(wierzcholkow, indeks = null) {
  const g = new THREE.InstancedBufferGeometry();
  // Materiał bierze wszystko z buforów po numerze wierzchołka. `position` jest tu dla three (liczba wierzchołków).
  g.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(wierzcholkow * 3), 3));
  if (indeks) g.setIndex(indeks);
  g.instanceCount = 1;
  return g;
}
const kwady = ile => Array.from({ length: ile }, (_, k) => { const n = 4 * k; return [n, n + 1, n + 2, n, n + 2, n + 3]; }).flat();

/**
 * Gęsty las sceny. `zestaw` z `wczytajGestyLas`, `pomoc` = { odstepSiatki, wagaSiatki, atmosfera, cel }, gdzie `cel()` to cel
 * sceny (wysokość i próbki MSAA), `kora` — tekstura kory, `korony` i `grupy` — mapy cienia (`cienPokrycia`), wspólne z dzisiejszym lasem.
 */
export function gestyLas(p, u, zestaw, kora, pogoda, korony, grupy, pomoc) {
  const { opis, tekstury } = zestaw, wzory = wzoryZagajnikow();
  // Strona miasta: okna przypięte do miejsca. Gra ma `u.dalekiLas.koniec` puste, więc jej kod shaderów i siew są jak dotąd.
  const staly = u.dalekiLas?.koniec ? {} : null, KONIEC = staly ? u.dalekiLas.koniec : DALEKI_LAS;
  const okno = oknoDrzew(p, wzory, u.sianie, staly ? LAS_STALY.drzewa : undefined), daleko = oknoZagajnikow(p, u.sianie, staly ? LAS_STALY.zagajniki : undefined);
  if (staly) {
    staly.drzewa = oknoNaStale(p, okno, { bok: PLAT / 2, bokOkna: LAS_STALY.drzewa, zasieg: ZASIEG_DRZEW });
    staly.zagajniki = oknoNaStale(p, daleko, { bok: PLAT, bokOkna: LAS_STALY.zagajniki, zasieg: DALEKI_LAS });
  }
  // Pożar po lądowaniu cytadeli (`ladowanie-cytadeli/pozarLasu.js`). Bez niego kod shaderów jest taki jak w grze.
  const pozar = u.ladowisko?.pozar;
  pozar?.przygotujKore(zestaw.kora);
  const wlaczona = uniform(0), pxNaM = uniform(1500), prog = uniform(2), bezMsaa = uniform(0), zasieg = uniform(1);
  const przestrzenny = tekstury.glebia && (u.przestrzenny ?? uniform(0));
  let wybranoGlebie = false;
  const plany = uniformArray(Array.from({ length: 6 }, () => new THREE.Vector4()), 'vec4');
  const macierz = new THREE.Matrix4(), kadr = new THREE.Frustum(), rozmiar = new THREE.Vector2();
  const buf = (tab, n) => new THREE.StorageBufferAttribute(tab, n);
  // Lista wybranych zagajników: nigdy więcej niż te w zasięgu wzroku, choćby okno było większe.
  const ILE = okno.PLATY * okno.LIMIT, ILE_Z = Math.min(daleko.PLATY, 361) * daleko.LIMIT;
  const bGrup = buf(zestaw.grupy, 4), bKartki = buf(zestaw.kartki, 4), bKora = buf(zestaw.kora, 4), bIndeks = buf(zestaw.indeks, 1), bWzory = buf(wzory, 4);
  const bDrzewa = buf(new Float32Array(MAX_DRZEW * 16), 4), bGrLisci = buf(new Uint32Array(suma(KLASY_LISCI, undefined, 1) * 2), 2), bGrKory = buf(new Uint32Array(suma(KLASY_KORY, undefined, 1) * 2), 2);
  const bZagajniki = buf(new Float32Array(ILE_Z * 12), 4);
  const czyt = (b, typ) => storage(b, typ, b.count).toReadOnly(), zap = (b, typ) => storage(b, typ, b.count);

  // Wszystkie rozkazy w jednym buforze, bo kernel ma limit buforów: liście (z indeksem, po 5 liczb), kora (bez, po 4), obrazki, licznik drzew.
  const LISCI = KLASY_LISCI.map((_, k) => 5 * k + 1), poLisciach = 5 * LISCI.length, KORY = KLASY_KORY.map((_, k) => poLisciach + 4 * k + 1);
  const OBRAZKOW = poLisciach + 4 * KORY.length + 1, DRZEW = OBRAZKOW + 4, BRYL = DRZEW + 2;
  const rozkaz = new THREE.IndirectStorageBufferAttribute(new Uint32Array([
    ...KLASY_LISCI.flatMap(([n], k) => [n * 6, 0, suma(KLASY_LISCI, k, 0) * 6, 0, 0]),
    ...KLASY_KORY.flatMap(([n], k) => [n * 3, 0, suma(KLASY_KORY, k, 0) * 3, 0]), PNI * 6, 0, 0, 0, 0, 0,
    ...(przestrzenny ? [PNI * 6, 0, 0, 0, 0] : [])]), 1);
  const liczby = storage(rozkaz, 'uint', rozkaz.count).toAtomic(), licznik = i => liczby.element(uint(i));
  const zeruj = Fn(() => { for (const i of [...LISCI, ...KORY, OBRAZKOW, DRZEW, ...(przestrzenny ? [BRYL] : [])]) atomicStore(licznik(i), uint(0)); })().compute(1, [1]);
  zeruj.name = 'las: zerowanie';
  // Licznik rośnie też wtedy, gdy na liście brakuje miejsca. Rysunek nie może czytać poza nią.
  const przytnij = Fn(() => {
    LISCI.forEach((i, k) => atomicMin(licznik(i), uint(KLASY_LISCI[k][1])));
    KORY.forEach((i, k) => atomicMin(licznik(i), uint(KLASY_KORY[k][1])));
  })().compute(1, [1]);
  przytnij.name = 'las: granice list';

  const wKadrze = (lok, r) => { const w = zm(float, 1); for (let i = 0; i < 6; i++) w.mulAssign(step(r.negate(), dot(plany.element(i).xyz, lok).add(plany.element(i).w))); return w; };
  const zakresy = uniformArray(opis.odmiany.map(o => new THREE.Vector2(...o.grupy)), 'vec2');
  const nrOdmiany = typ => int(min(floor(typ.mul(opis.odmiany.length)), opis.odmiany.length - 1));

  // ---------------------------------------------------------------- wybór drzew i grup
  // Płaty idą od najbliższego, więc kolejność na listach jest w przybliżeniu od bliskich do dalekich.
  const zPlatu = (o, platy) => {
    const plat = zm(vec4, platy.element(instanceIndex.div(uint(o.LIMIT)))), nr = zm(float, floor(plat.w.div(NR_PLATU))), wPlacie = zm(uint, instanceIndex.mod(uint(o.LIMIT))), ile = zm(uint, uint(plat.w.sub(nr.mul(NR_PLATU))));
    // W płacie rzędy idą z południa na północ. Płat na południe od kamery czyta je od końca, też od bliskich do dalekich.
    const odKonca = dot(plat.xyz, u.N).lessThan(0), miejsce = select(odKonca, ile.sub(uint(1)).sub(wPlacie), wPlacie);
    return { plat, jest: wPlacie.lessThan(ile), rekord: zm(uint, uint(nr).mul(uint(o.LIMIT)).add(miejsce).mul(uint(2))) };
  };
  const dopisz = (numery, klasy, lista, ile, wpis, d) => {
    const klasa = k => {
      const m = zm(uint, atomicAdd(licznik(numery[k]), uint(1)));
      If(m.lessThan(uint(klasy[k][1])), () => { lista.element(m.add(uint(suma(klasy, k, 1)))).assign(wpis); });
    };
    // Od najmniejszej klasy, a przy równej wielkości od najbliższej.
    const male = klasy.length - 2, warunek = [male + 1, male].map(k => [k, ile.lessThan(klasy[k][0] + 0.5)]);
    for (let k = 0; k < male - 1; k++) warunek.push([k, d.lessThan(klasy[k][2])]);
    let lancuch = null;
    for (const [k, w] of warunek) lancuch = lancuch ? lancuch.ElseIf(w, () => klasa(k)) : If(w, () => klasa(k));
    lancuch.Else(() => klasa(male - 1));
  };
  // Klasa z numeru wierzchołka: { w — numer wierzchołka w grupie, miejsce — na liście grup }.
  const zKlasy = (klasy, wierzcholkow) => {
    const od = uint(0).toVar(), lista = uint(0).toVar();
    for (let k = 1; k < klasy.length; k++) {
      const pierwszy = uint(suma(klasy, k) * wierzcholkow);
      If(vertexIndex.greaterThanEqual(pierwszy), () => { od.assign(pierwszy); lista.assign(uint(suma(klasy, k, 1))); });
    }
    return { w: zm(uint, vertexIndex.sub(od)), miejsce: zm(uint, instanceIndex.add(lista)) };
  };
  const wybierz = Fn(() => {
    const korzenie = czyt(okno.dane, 'vec4'), platy = czyt(okno.platy, 'vec4'), grupy = czyt(bGrup, 'vec4');
    const drzewa = zap(bDrzewa, 'vec4'), grLisci = zap(bGrLisci, 'uvec2'), grKory = zap(bGrKory, 'uvec2');
    const { plat, jest, rekord } = zPlatu(okno, platy);
    If(jest, () => {
      const a = zm(vec4, korzenie.element(rekord)), calk = zm(float, floor(a.w)), stan16 = zm(float, floor(calk.div(64))), typ = zm(float, a.w.sub(calk));
      const gest = zm(float, calk.sub(stan16.mul(64)).div(PNI)), stan = zm(float, stan16.div(15)), skala = zm(float, skalaDrzewa(typ, gest, stan));
      const swiat = zm(vec3, a.xyz.add(plat.xyz)), lok = zm(vec3, vec3(dot(swiat, u.E), dot(swiat, u.N), dot(swiat, u.Z).sub(u.baza)));
      const srodek = zm(vec3, lok.add(vec3(0, 0, skala.mul(7.8)))), oko = vec3(0, 0, u.wys), d = zm(float, length(srodek.sub(oko)));
      const udzial = zm(float, udzial3D(typ, d, zasieg)), ogien = pozar && pozar.kodDrzewa(lok, typ);
      if (pozar) udzial.mulAssign(pozar.stoi(ogien, typ));
      If(udzial.greaterThan(0).and(wKadrze(srodek, skala.mul(9.4).add(4)).greaterThan(0)), () => {
        const nr = zm(uint, atomicAdd(licznik(DRZEW), uint(1)));
        If(nr.lessThan(uint(MAX_DRZEW)), () => {
          const b = zm(vec4, korzenie.element(rekord.add(uint(1)))), odstep = zm(float, pomoc.odstepSiatki(length(lok.xy), u));
          for (const [k, os] of ['x', 'y', 'z', 'w'].entries()) lok.z.subAssign(b[os].mul(odw(pomoc.wagaSiatki(SKALE[OKTAWY[k]], odstep))));
          if (u.ladowisko?.rosliny) u.ladowisko.rosliny(lok);
          const ray = zm(vec3, srodek.sub(oko).div(max(d, 0.01))), t = zm(float, prog.mul(d).div(pxNaM.mul(skala)));
          const slonce = zm(float, pogoda.cien(srodek).mul(smoothstep(-0.08, 0.35, u.sun.z)).mul(1.28));
          const o = nr.mul(uint(4));
          drzewa.element(o).assign(vec4(lok, skala));
          drzewa.element(o.add(uint(1))).assign(vec4(typ, t, udzial, slonce));
          drzewa.element(o.add(uint(2))).assign(mgla(p, u, pomoc, ray, d));
          const sasiedzi = przestrzenny ? float(0).toVar() : 0;
          if (przestrzenny) If(przestrzenny.greaterThan(0), () => { sasiedzi.assign(korony.sasiedzi(lok, skala, gest)); });
          drzewa.element(o.add(uint(3))).assign(vec4(gest, stan, sasiedzi, ogien ?? 0));
          const zakres = zm(vec2, zakresy.element(nrOdmiany(typ))), kat = katDrzewa(typ), cs = zm(vec2, vec2(cos(kat), sin(kat))), blisko = zm(float, step(d, 190));
          const zlisciami = pozar ? zm(float, pozar.bezLisci(ogien, typ)).lessThan(0.5) : null;
          Loop({ start: uint(0), end: uint(zakres.y), type: 'uint', condition: '<' }, ({ i }) => {
            const g = zm(uint, uint(zakres.x).add(i)), g2 = zm(vec4, grupy.element(g.mul(uint(3)).add(uint(2))));
            // Lista maleje po progu rodzica, więc dalej nie ma już nic do rysowania.
            If(g2.y.lessThanEqual(t), () => { Break(); });
            If(g2.x.lessThanEqual(t), () => {
              const widac = float(1).toVar();
              // Tylko bliskie drzewo jest większe od kadru albo wystaje poza niego dużą częścią.
              If(blisko.greaterThan(0), () => {
                const k = zm(vec4, grupy.element(g.mul(uint(3)))), s = vec3(cs.x.mul(k.x).sub(cs.y.mul(k.y)), cs.y.mul(k.x).add(cs.x.mul(k.y)), k.z);
                widac.assign(wKadrze(lok.add(s.mul(skala)), k.w.mul(skala).add(0.5)));
              });
              If(widac.greaterThan(0), () => {
                const g1 = zm(vec4, grupy.element(g.mul(uint(3)).add(uint(1)))), wpis = uvec2(nr, g);
                If(g1.z.greaterThan(0.5), () => { const lisc = () => dopisz(LISCI, KLASY_LISCI, grLisci, g1.y, wpis, d); if (zlisciami) If(zlisciami, lisc); else lisc(); }).Else(() => dopisz(KORY, KLASY_KORY, grKory, g1.y, wpis, d));
              });
            });
          });
        });
      });
    });
  })().compute(ILE);
  wybierz.name = 'las: drzewa i grupy';

  // Typowy kadr buka ma ~20 m. Poniżej 8 px odzyskujemy wczesny test głębi.
  // Każdy zagajnik trafia na jeden koniec wspólnej listy. Światła czytają oba.
  const pikseleKadru = d => pxNaM.mul(20).div(max(1, d));
  const odTylu = i => uint(ILE_Z - 1).sub(i);
  const wybierzDalekie = Fn(() => {
    const dane = czyt(daleko.dane, 'vec4'), platy = czyt(daleko.platy, 'vec4'), lista = zap(bZagajniki, 'vec4');
    const { plat, jest, rekord } = zPlatu(daleko, platy);
    If(jest, () => {
      const a = zm(vec4, dane.element(rekord)), b = zm(vec4, dane.element(rekord.add(uint(1))));
      const swiat = zm(vec3, a.xyz.add(plat.xyz)), lok = zm(vec3, vec3(dot(swiat, u.E), dot(swiat, u.N), dot(swiat, u.Z).sub(u.baza))), d = zm(float, length(lok.sub(vec3(0, 0, u.wys))));
      // Zagajnik na stromiźnie jest dłuższy o spadek stoku. Do tego korona i jej obrazek.
      const promien = zm(float, length(vec3(b.xy, 1)).mul(45).add(26));
      If(d.add(promien).greaterThan(zasieg.mul(ZAMIANA[0] * (1 - PRZENIKANIE))).and(d.sub(promien).lessThan(KONIEC)).and(wKadrze(lok, promien).greaterThan(0)), () => {
        // Jeden zagajnik to kilkanaście drzew na 63 m, więc hak dostaje zapas: grupa nie wchodzi koronami na drogę.
        if (u.ladowisko?.rosliny) u.ladowisko.rosliny(lok, 24);
        const kolejny = () => atomicAdd(licznik(OBRAZKOW), uint(1));
        const nr = przestrzenny ? uint(0).toVar() : zm(uint, kolejny());
        if (przestrzenny) If(przestrzenny.greaterThan(0).and(pikseleKadru(d).greaterThan(8)), () => {
          nr.assign(odTylu(atomicAdd(licznik(BRYL), uint(1))));
        }).Else(() => { nr.assign(kolejny()); });
        const n = nr.mul(uint(3)), slonce = pogoda.cien(lok).mul(smoothstep(-0.08, 0.35, u.sun.z)).mul(1.28);
        lista.element(n).assign(vec4(lok, a.w));
        // Pni 0…42 i wzór 0…15 w jednej liczbie, obok światło.
        lista.element(n.add(uint(1))).assign(vec4(b.xy, b.z.add(b.w.mul(64)), slonce));
        // Zagajnik jest co najmniej kilometr dalej, więc jego mgła jest jedna.
        lista.element(n.add(uint(2))).assign(mgla(p, u, pomoc, lok.sub(vec3(0, 0, u.wys)).div(max(d, 0.01)), d));
      });
    });
  })().compute(ILE_Z);
  wybierzDalekie.name = 'las: zagajniki';

  // ---------------------------------------------------------------- światło wybuchów
  // Kernel liczy je raz na drzewo i raz na zagajnik obrazków, tylko gdy coś świeci. W wierzchołku liście kosztowałyby pętlę
  // po światłach na każdym rogu kartki. Bufory powstają dopiero ze światłem walki, więc sceny bez niego ich nie mają.
  const walkaJest = uniform(0), bufWalki = {}, wWalce = (nazwa, ile) => bufWalki[nazwa] ??= buf(new Float32Array(ile * ZMIENNYCH_WALKI * 4), 4);
  const zapisz = (bufor, nr, z) => z.forEach((q, k) => bufor.element(nr.mul(uint(ZMIENNYCH_WALKI)).add(uint(k))).assign(q));
  const wczytaj = (bufor, nr) => Array.from({ length: ZMIENNYCH_WALKI }, (_, k) => zm(vec4, bufor.element(nr.mul(uint(ZMIENNYCH_WALKI)).add(uint(k)))));
  /** W wierzchołku drzewa: `licz(zrodlo)` tylko wtedy, gdy w tej klatce pada na nie jakieś światło. */
  const zWalki = (nrDrzewa, licz) => {
    if (pogoda.walka) If(walkaJest.greaterThan(0.5), () => { const z = wczytaj(czyt(wWalce('drzewa', MAX_DRZEW), 'vec4'), nrDrzewa); If(pogoda.walka.pada(z), () => licz(z)); });
  };
  const walkaDrzew = Fn(() => {
    If(instanceIndex.lessThan(atomicLoad(licznik(DRZEW))), () => {
      const D0 = zm(vec4, czyt(bDrzewa, 'vec4').element(instanceIndex.mul(uint(4))));
      zapisz(zap(wWalce('drzewa', MAX_DRZEW), 'vec4'), instanceIndex, pogoda.walka.kepa(D0.xyz.add(vec3(0, 0, D0.w.mul(8.6)))));
    });
  })().compute(MAX_DRZEW);
  walkaDrzew.name = 'las: światło wybuchów';
  const walkaZagajnikow = Fn(() => {
    const plaski = instanceIndex.lessThan(atomicLoad(licznik(OBRAZKOW)));
    If(przestrzenny ? plaski.or(odTylu(instanceIndex).lessThan(atomicLoad(licznik(BRYL)))) : plaski, () => {
      const lista = czyt(bZagajniki, 'vec4'), lok = zm(vec3, lista.element(instanceIndex.mul(uint(3))).xyz.add(vec3(0, 0, 9))), stok = zm(vec4, lista.element(instanceIndex.mul(uint(3)).add(uint(1))));
      const z = pogoda.walka.kepa(lok), jasno = q => { const c = q[0].xyz.add(q[2].xyz).toVar(); return max(c.x, max(c.y, c.z)); }, tu = zm(float, jasno(z));
      If(tu.greaterThan(0.002), () => {
        // O ile jaśniej jest po każdej stronie zagajnika: bez tego plama światła składała się z kwadratów po 63 m.
        const zmiana = zm(vec2, vec2(0)), krok = OCZKO / 2;
        Loop({ start: int(0), end: int(4), type: 'int', condition: '<', name: 'strona' }, ({ strona }) => {
          const znak = zm(float, float(strona.mod(int(2))).mul(-2).add(1)), os = zm(vec2, select(strona.lessThan(int(2)), vec2(1, 0), vec2(0, 1)));
          zmiana.addAssign(os.mul(znak).mul(jasno(pogoda.walka.kepa(lok.add(vec3(os, dot(os, stok.xy)).mul(znak.mul(krok)))))));
        });
        zmiana.assign(clamp(zmiana.div(tu.mul(2 * krok)), -1 / krok, 1 / krok));
        z[1].w.assign(zmiana.x); z[3].w.assign(zmiana.y);
      });
      zapisz(zap(wWalce('zagajniki', ILE_Z), 'vec4'), instanceIndex, z);
    });
  })().compute(ILE_Z);
  walkaZagajnikow.name = 'las: światło wybuchów na obrazkach';

  // ---------------------------------------------------------------- materiały
  const nowy = (nazwa, pokrycie) => {
    const m = new THREE.MeshBasicNodeMaterial({ toneMapped: false, side: THREE.DoubleSide });
    m.name = 'Planeta 21 — gęsty las, ' + nazwa; m.alphaToCoverage = pokrycie;
    return m;
  };
  const wiatr = (z, waga, faza, typ) => vec2(1, 0.33).mul(sin(typ.mul(135.7).add(u.czas.mul(1.1))).mul(0.14).add(0.08).mul(z.mul(0.071)).add(sin(faza.mul(TAU).add(u.czas.mul(3))).mul(waga).mul(0.055)));

  const liscie = nowy('liście', true), vGdzie = varyingProperty('vec3', 'vLisc'), vBarwa = varyingProperty('vec3', 'vBarwaLiscia'), vMgla = varyingProperty('vec4', 'vMglaLiscia'), vUv = varyingProperty('vec4', 'vUvLiscia'), vWalkaLisci = varyingProperty('vec3', 'vWalkaLisci');
  liscie.positionNode = Fn(() => {
    const wpisy = czyt(bGrLisci, 'uvec2'), grupy = czyt(bGrup, 'vec4'), kartki = czyt(bKartki, 'vec4'), drzewa = czyt(bDrzewa, 'vec4');
    const { w: nr, miejsce } = zKlasy(KLASY_LISCI, 4), karta = zm(uint, nr.div(uint(4))), rog = zm(uint, nr.mod(uint(4)));
    const wpis = uvec2(0).toVar(); wpis.assign(wpisy.element(miejsce));
    const g1 = zm(vec4, grupy.element(wpis.y.mul(uint(3)).add(uint(1)))), g2 = zm(vec4, grupy.element(wpis.y.mul(uint(3)).add(uint(2)))), o = zm(uint, wpis.x.mul(uint(4)));
    const D0 = zm(vec4, drzewa.element(o)), D1 = zm(vec4, drzewa.element(o.add(uint(1)))), pos = zm(vec3, D0.xyz);
    vMgla.assign(drzewa.element(o.add(uint(2)))); vBarwa.assign(vec3(0)); vUv.assign(vec4(0));
    if (pogoda.walka) vWalkaLisci.assign(vec3(0));
    If(float(karta).lessThan(g1.y), () => {
      const k = zm(uint, uint(g1.x).add(karta)).mul(uint(4));
      const k0 = zm(vec4, kartki.element(k)), k1 = zm(vec4, kartki.element(k.add(uint(1)))), k2 = zm(vec4, kartki.element(k.add(uint(2)))), k3 = zm(vec4, kartki.element(k.add(uint(3))));
      const cx = zm(float, select(rog.equal(uint(1)).or(rog.equal(uint(2))), float(1), float(-1))), cy = zm(float, select(rog.greaterThanEqual(uint(2)), float(1), float(-1)));
      // Między progiem własnym a progiem rodzica zostające kartki rosną, a znikające maleją. Na progu obie grupy są identyczne.
      const x = zm(float, clamp(D1.y.sub(g2.x).div(max(g2.y.sub(g2.x), 1e-4)), 0, 1)), h = abs(k0.w).mul(select(k0.w.lessThan(0), odw(x), mix(1, g1.w, x)));
      const w = zm(vec3, k1.xyz.mul(cx).add(k2.xyz.mul(cy))), lokalnie = zm(vec3, k0.xyz.add(w.mul(h))), typ = D1.x, kat = katDrzewa(typ), cs = zm(vec2, vec2(cos(kat), sin(kat)));
      const obroc = v => vec3(cs.x.mul(v.x).sub(cs.y.mul(v.y)), cs.y.mul(v.x).add(cs.x.mul(v.y)), v.z);
      const D3p = pozar && zm(vec4, drzewa.element(o.add(uint(3)))), spalona = pozar && pozar.kartka({ kod: D3p.w, typ, D0, srodek: zm(vec3, obroc(k0.xyz)), ziarno: k3.w });
      if (spalona) lokalnie.assign(k0.xyz.add(w.mul(h).mul(spalona.wielkosc)));
      pos.assign(D0.xyz.add(obroc(lokalnie).add(vec3(wiatr(lokalnie.z, k2.w, k3.w, typ), 0)).mul(D0.w)));
      const n = zm(vec3, normalize(obroc(k3.xyz.add(w.mul(0.3)))));
      const D3 = zm(vec4, drzewa.element(o.add(uint(3))));
      const widok = przestrzenny && mix(vec2(1), przeswity(u, obroc(lokalnie), D3.x, D3.z), przestrzenny);
      if (spalona) {
        // Blask ognia pada na liście ocalałych drzew razem ze Słońcem.
        const swiatlo = zm(vec3, swiatloLisci(p, u, n, D1.w, widok));
        If(D3p.w.greaterThan(0.5), () => { swiatlo.addAssign(pozar.swiatloDrzewa(pozar.odSrodka(D0), n, typ).mul(1.5)); });
        vBarwa.assign(odcienDrzewa(typ, D3.y).mul(k2.w.mul(0.62).add(0.38)).mul(polmrok(n.z, D3.x)).mul(swiatlo).mul(spalona.barwa));
      } else vBarwa.assign(odcienDrzewa(typ, D3.y).mul(k2.w.mul(0.62).add(0.38)).mul(polmrok(n.z, D3.x)).mul(swiatloLisci(p, u, n, D1.w, widok)));
      // Jak słońce: gotowe światło na rogu kartki, w pikselu mnoży je barwa liścia z tekstury.
      zWalki(wpis.x, zrodlo => {
        const barwa = zm(vec3, vec3(...LISC).mul(odcienDrzewa(typ, D3.y)).mul(k2.w.mul(0.62).add(0.38)).mul(polmrok(n.z, D3.x)));
        vWalkaLisci.assign(pogoda.walka.rosliny({ n, barwa, reszta: vBarwa.mul(vec3(...LISC)), zrodlo }).div(vec3(...LISC)));
      });
      const kafel = k1.w, rzad = opis.atlas.rzad;
      vUv.assign(vec4(vec2(kafel.mod(rzad), floor(kafel.div(rzad))).add(vec2(cx, cy.negate()).mul(0.5).add(0.5)).div(rzad),
        // Kartka widziana z boku to poziomy pasek. Jej liście kurczą się, zanim się nim stanie. Przezroczystość robi szare duchy na niebie.
        D1.z, mix(1.05, 0.36, smoothstep(0.08, 0.3, abs(dot(obroc(cross(k1.xyz, k2.xyz)), normalize(vec3(0, 0, u.wys).sub(D0.xyz).sub(obroc(k0.xyz).mul(D0.w)))))))));
    });
    vGdzie.assign(pos);
    return pos;
  })();
  // `Discard` nie przerywa shadera, więc mgłę i chmury pomija dopiero warunek.
  const tylkoWidoczne = (alfa, barwa) => { const w = vec4(0).toVar(); If(alfa.greaterThan(0), () => { w.assign(vec4(barwa(), alfa)); }); return w; };
  const teksel = texture(tekstury.liscie, vUv.xy), zaMgla = (barwa, m) => zabarw(barwa, p.profil?.rosliny?.barwa).mul(odw(m.w));
  liscie.colorNode = Fn(() => {
    const t = zm(vec4, teksel), prog = pozar ? zm(float, pozar.progLiscia(vUv.w)) : vUv.w, zZarem = barwa => pozar ? barwa.add(pozar.zarLiscia(t.a, prog).mul(odw(vMgla.w))) : barwa;
    return tylkoWidoczne(krawedz(t.a, prog, vUv.z, bezMsaa), () => pogoda.widok(vGdzie, zZarem(mix(zabarw(t.rgb.mul(vec3(...wyrownaj(opis.atlas.srednia))).mul(vBarwa), p.profil?.rosliny?.barwa), vMgla.xyz, vMgla.w)),
      pogoda.walka && zaMgla(t.rgb.mul(vec3(...wyrownaj(opis.atlas.srednia))).mul(vWalkaLisci), vMgla)));
  })();

  const pnie = nowy('kora', true), vG = varyingProperty('vec3', 'vKora'), vN = varyingProperty('vec4', 'vNormalnaKory'), vK = varyingProperty('vec4', 'vUvKory'), vM = varyingProperty('vec4', 'vMglaKory'), vWalkaKory = varyingProperty('vec3', 'vWalkaKory');
  pnie.positionNode = Fn(() => {
    const wpisy = czyt(bGrKory, 'uvec2'), grupy = czyt(bGrup, 'vec4'), wierz = czyt(bKora, 'vec4'), ix = czyt(bIndeks, 'uint'), drzewa = czyt(bDrzewa, 'vec4');
    const { w: nr, miejsce } = zKlasy(KLASY_KORY, 3);
    const wpis = uvec2(0).toVar(); wpis.assign(wpisy.element(miejsce));
    const g1 = zm(vec4, grupy.element(wpis.y.mul(uint(3)).add(uint(1)))), o = zm(uint, wpis.x.mul(uint(4))), D0 = zm(vec4, drzewa.element(o)), D1 = zm(vec4, drzewa.element(o.add(uint(1)))), pos = zm(vec3, D0.xyz);
    vM.assign(drzewa.element(o.add(uint(2)))); vN.assign(vec4(0, 0, 1, 0)); vK.assign(vec4(0));
    if (pogoda.walka) vWalkaKory.assign(vec3(0));
    If(nr.lessThan(uint(g1.y).mul(uint(3))), () => {
      const v = zm(uint, ix.element(uint(g1.x).mul(uint(3)).add(nr)).mul(uint(3)));
      const a = zm(vec4, wierz.element(v)), b = zm(vec4, wierz.element(v.add(uint(1)))), c = zm(vec4, wierz.element(v.add(uint(2)))), typ = D1.x, kat = katDrzewa(typ), cs = zm(vec2, vec2(cos(kat), sin(kat)));
      const obroc = q => vec3(cs.x.mul(q.x).sub(cs.y.mul(q.y)), cs.y.mul(q.x).add(cs.x.mul(q.y)), q.z), lokalnie = zm(vec3, a.xyz);
      // Nasada schodzi pod grunt, żeby na stoku pień nie stał w powietrzu.
      lokalnie.z.subAssign(max(0, odw(lokalnie.z)).mul(0.9));
      const D3p = pozar && zm(vec4, drzewa.element(o.add(uint(3))));
      if (pozar) pozar.kora({ kod: D3p.w, typ, lokalnie, n: b.xyz, promien: c.z });
      pos.assign(D0.xyz.add(obroc(lokalnie).add(vec3(wiatr(a.z, c.y, fract(typ.mul(7)), typ), 0)).mul(D0.w)));
      // Gałęzie w koronie są w cieniu liści, jasny zostaje pień pod nią.
      vN.assign(vec4(obroc(b.xyz), D1.w)); vK.assign(vec4(a.w, b.w, c.x.mul(mix(1, 0.4, smoothstep(4.2, 7, a.z))), D1.z));
      if (przestrzenny) {
        const D3 = zm(vec4, drzewa.element(o.add(uint(3))));
        vN.w.mulAssign(mix(1, przeswity(u, obroc(lokalnie), D3.x, D3.z).y, przestrzenny));
      }
      if (pozar) pozar.przewroc({ kod: D3p.w, typ, D0, pos, n: vN.xyz });
      zWalki(wpis.x, zrodlo => {
        const barwa = vec3(...KORA).mul(0.45);
        vWalkaKory.assign(pogoda.walka.rosliny({ n: normalize(vN.xyz), barwa, reszta: vec3(0), liscie: 0, zrodlo }).div(barwa).mul(vK.z.mul(0.8).add(0.2)));
      });
    });
    vG.assign(pos);
    return pos;
  })();
  const tKora = texture(kora, vK.xy);
  pnie.colorNode = Fn(() => {
    const n = zm(vec3, normalize(vN.xyz)), k = zm(vec4, tKora), dzien = smoothstep(-0.14, 0.18, u.sun.z).mul(0.95).add(0.05);
    const swiatlo = n => barwaProfilu(p.profil?.promien?.[0], [1.17, 0.99, 0.77]).mul(vN.w).mul(max(0, dot(n, u.sun))).mul(vK.z)
      .add(barwaProfilu(p.profil?.rosliny?.otoczenie, [0.191, 0.242, 0.319]).mul(vK.z.mul(0.7).add(0.3))).mul(dzien), osw = swiatlo(n);
    // Spalona kora ma rzeźbę popękanych płatów, więc liczy światło jeszcze raz, dla swojej normalnej.
    const kolor = k.rgb.mul(vec3(...KORA)).mul(osw), poOgniu = pozar ? pozar.barwaKory(kolor, k, osw, { n, miejsce: vG, swiatlo, uv: vK.xy, bok: kora.image?.width || 256, probka: (o, x, y) => texture(kora, vK.xy.add(o)).grad(x, y) }) : kolor;
    return vec4(pogoda.widok(vG, mix(poOgniu, vM.xyz, vM.w), pogoda.walka && k.rgb.mul(vec3(...KORA)).mul(vWalkaKory).mul(odw(vM.w))), krawedz(float(1), 0.5, vK.w, bezMsaa));
  })();

  const bryly = przestrzenny && nowy('obrazki przestrzenne', true);
  const obrazki = nowy('obrazki', true), oUv = varyingProperty('vec4', 'vObrazek'), oN = varyingProperty('vec4', 'vObrotObrazka'), oB = varyingProperty('vec3', 'vOdcienObrazka'), oG = varyingProperty('vec3', 'vGdzieObrazek'), oM = varyingProperty('vec4', 'vMglaObrazka');
  const { azymuty, elewacje, odmiany: widoki } = opis.obrazki, kadry = uniformArray(widoki.map(o => new THREE.Vector4(...o.srodek, o.bok)), 'vec4');
  const oPromien = varyingProperty('vec4', 'vPromienBuka'), oKorona = varyingProperty('vec4', 'vKoronaBuka');
  const pozycjaObrazka = zGlebia => Fn(() => {
    const lista = czyt(bZagajniki, 'vec4'), wz = czyt(bWzory, 'vec4'), pien = zm(uint, vertexIndex.div(uint(4))), rog = zm(uint, vertexIndex.mod(uint(4)));
    const nr = zGlebia ? odTylu(instanceIndex) : instanceIndex;
    const a = zm(vec4, lista.element(nr.mul(uint(3)))), b = zm(vec4, lista.element(nr.mul(uint(3)).add(uint(1)))), kod = zm(float, floor(b.z.div(64))), stan16 = zm(float, floor(kod.div(16))), wzor = zm(float, kod.sub(stan16.mul(16))), pni = zm(float, b.z.sub(kod.mul(64))), gest = pni.div(PNI), stan = stan16.div(15);
    const pos = zm(vec3, a.xyz), oko = vec3(0, 0, u.wys);
    oM.assign(lista.element(nr.mul(uint(3)).add(uint(2)))); oUv.assign(vec4(0)); oN.assign(vec4(1, 0, 0, 0)); oB.assign(vec3(0));
    if (zGlebia) { oPromien.assign(vec4(0)); oKorona.assign(vec4(0)); }
    if (pogoda.walka) pogoda.walka.przekaz([vec4(0, 0, 0, 1), vec4(0), vec4(0), vec4(0)]);
    If(float(pien).lessThan(pni.sub(0.5)), () => {
      const w = zm(vec4, wz.element(uint(wzor).mul(uint(PNI)).add(pien))), typ = zm(float, fract(a.w.add(w.z))), odmiana = zm(int, nrOdmiany(typ)), wymiar = zm(vec4, kadry.element(odmiana)), skala = zm(float, skalaDrzewa(typ, gest, stan));
      const baza = zm(vec3, a.xyz.add(vec3(w.xy, dot(w.xy, b.xy)))), kat = katDrzewa(typ), cs = zm(vec2, vec2(cos(kat), sin(kat)));
      const sr = zm(vec3, baza.add(vec3(cs.x.mul(wymiar.x).sub(cs.y.mul(wymiar.y)), cs.y.mul(wymiar.x).add(cs.x.mul(wymiar.y)), wymiar.z).mul(skala)));
      // Odległość do tego samego punktu co w kernelu drzew, więc obie postacie przenikają się w tej samej chwili.
      const d = zm(float, length(baza.add(vec3(0, 0, skala.mul(7.8))).sub(oko))), koniec = zm(float, staly ? fract(typ.mul(17.37)).mul(0.31).add(0.69).mul(KONIEC) : fract(typ.mul(17.37)).mul(DALEKI_LAS * 0.31).add(DALEKI_LAS * 0.69));
      const udzial = zm(float, udzialObrazka(typ, d, zasieg).mul(odw(smoothstep(koniec.mul(0.96), koniec, d))).mul(step(6, baza.z.add(u.baza))));
      const doOka = zm(vec3, oko.sub(sr).div(max(d, 0.01))), bok = vec2(doOka.y.negate(), doOka.x), prawo = zm(vec3, vec3(bok.div(max(length(bok), 1e-5)), 0)), gora = cross(doOka, prawo);
      const ux = zm(float, select(rog.equal(uint(1)).or(rog.equal(uint(2))), float(1), float(0))), uy = zm(float, select(rog.greaterThanEqual(uint(2)), float(1), float(0)));
      const kolumna = floor(fract(atan(doOka.y, doOka.x).sub(kat).div(TAU).add(0.5 / azymuty).add(1)).mul(azymuty)), 
        // Próg widoku z góry inny u każdego drzewa, bez linii biegnącej przez las przy wznoszeniu.
        prog = fract(typ.mul(31.7)).sub(0.5), rzad = step(prog.mul(0.16).add(0.57), doOka.z).add(step(prog.mul(0.08).add(0.9), doOka.z)).add(float(odmiana).mul(elewacje.length));
      pos.assign(sr.add(prawo.mul(ux.sub(0.5)).add(gora.mul(uy.sub(0.5))).mul(wymiar.w).mul(skala).mul(step(0.001, udzial))));
      oUv.assign(vec4(vec2(kolumna.add(ux), rzad.add(uy.oneMinus())).div(vec2(azymuty, widoki.length * elewacje.length)), udzial, b.w));
      oN.assign(vec4(cs, gest, 0)); oB.assign(odcienDrzewa(typ, stan));
      if (pozar) {
        const ogien = pozar.kodDrzewa(baza, typ);
        oB.mulAssign(pozar.obrazek({ kod: ogien, typ, lok: baza, rog: vec2(ux, uy).mul(2).sub(1), bok: wymiar.w, ku: doOka }));
        oUv.z.mulAssign(pozar.stoi(ogien, typ));
        pos.assign(mix(sr, pos, step(0.001, oUv.z)));
      }
      if (zGlebia) {
        // Kierunek do oka w osiach wybranej kamery ortograficznej wypieku.
        // Składowa pionowa ma odwrócony znak w atlasie (pierwszy wiersz u góry).
        const az = zm(float, kolumna.mul(TAU / azymuty).add(kat));
        const el = zm(float, rzad.sub(float(odmiana).mul(elewacje.length)).mul(elewacje[1] - elewacje[0]).add(elewacje[0]).mul(TAU / 360));
        const wzdluz = zm(float, dot(doOka.xy, vec2(cos(az), sin(az))));
        const wBok = dot(doOka.xy, vec2(sin(az).negate(), cos(az)));
        const wDol = wzdluz.mul(sin(el)).sub(doOka.z.mul(cos(el)));
        const bokM = zm(float, wymiar.w.mul(skala));
        // Małe korony mają poniżej piksela paralaksy. Wygaszamy przesunięcie UV
        // i ograniczamy je przy rzucie z góry, gdzie azymut jest niestabilny.
        const udzialGlebi = zm(float, smoothstep(8, 12, pikseleKadru(length(a.xyz.sub(oko)))));
        const waga = udzialGlebi.mul(smoothstep(5, 16, bokM.mul(pxNaM).div(max(1, d)))).mul(smoothstep(0.01, 0.19, length(doOka.xy)));
        oPromien.assign(vec4(vec2(wBok, wDol).mul(waga).div(vec2(azymuty, widoki.length * elewacje.length)), bokM.mul(udzialGlebi), skala));
        oKorona.assign(vec4(pos.sub(baza).div(skala), udzialGlebi));
      }
      if (pogoda.walka) If(walkaJest.greaterThan(0.5), () => {
        const z = wczytaj(czyt(wWalce('zagajniki', ILE_Z), 'vec4'), nr);
        pogoda.walka.przekaz(z, exp(dot(vec2(z[1].w, z[3].w), w.xy)));
      });
    });
    oG.assign(pos);
    return pos;
  })();
  obrazki.positionNode = pozycjaObrazka(false);
  const tObr = texture(tekstury.obrazki, oUv.xy), tNorm = texture(tekstury.obrazkiN, oUv.xy);
  const kolorObrazka = trafienie => Fn(() => {
    const tx = mapa => texture(mapa, trafienie.xy).grad(dFdx(oUv.xy), dFdy(oUv.xy));
    const t = zm(vec4, trafienie ? tx(tekstury.obrazki) : tObr), q = zm(vec3, (trafienie ? tx(tekstury.obrazkiN) : tNorm).rgb.mul(2).sub(1)), n = zm(vec3, normalize(vec3(oN.x.mul(q.x).sub(oN.y.mul(q.y)), oN.y.mul(q.x).add(oN.x.mul(q.y)), q.z)));
    const d = zm(float, length(oG.sub(vec3(0, 0, u.wys)))), brzeg = pozar && pozar.piksel.krawedz(t.a, mix(0.4, 0.26, smoothstep(1400, 5400, d)), oUv.z, bezMsaa);
    const alfa = pozar ? brzeg.krycie : zm(float, krawedz(t.a, mix(0.4, 0.26, smoothstep(1400, 5400, d)), oUv.z, bezMsaa));
    // Pień (jedyna ciepła barwa obrazka) stoi w cieniu korony. Jasny robił z dalekiego lasu rządek białych kresek.
    const pien = mix(1, 0.42, smoothstep(0, 0.015, t.r.sub(t.g)));
    const bezSwiatla = () => t.rgb.mul(pien).mul(vec3(...wyrownaj(opis.obrazki.srednia))).mul(oB).mul(polmrok(n.z, oN.z));
    return tylkoWidoczne(alfa, () => {
      const przesuniecie = trafienie && zm(vec3, vec3(0, 0, u.wys).sub(oG).mul(trafienie.w));
      const lok = trafienie ? oG.add(przesuniecie) : oG;
      const widok = trafienie && mix(vec2(1), przeswity(u, oKorona.xyz.add(przesuniecie.div(max(oPromien.w, 0.01))),
        oN.z, oN.z.mul(0.7)), oKorona.w);
      const barwa = () => pozar ? pozar.piksel.barwa(bezSwiatla(), t.a, brzeg, swiatloLisci(p, u, n, oUv.w, widok)) : bezSwiatla().mul(swiatloLisci(p, u, n, oUv.w, widok));
      const kolor = mix(zabarw(barwa(), p.profil?.rosliny?.barwa), oM.xyz, oM.w);
      return pogoda.widok(lok, kolor, pogoda.walka && zaMgla(pogoda.walka.rosliny({ n, barwa: bezSwiatla(), reszta: kolor }), oM));
    });
  })();
  obrazki.colorNode = kolorObrazka(null);
  // Osobny materiał: zapis głębi fragmentu ogranicza wczesny test głębi.
  // Zwykły las zachowuje płaskie prostokąty i swój tańszy test.
  if (bryly) {
    bryly.positionNode = pozycjaObrazka(true);
    const trafienie = Fn(() => {
      const uv = oUv.xy, dx = dFdx(uv), dy = dFdy(uv);
      const glebia = q => texture(tekstury.glebia, q).grad(dx, dy).r.sub(128 / 255);
      const siatka = vec2(azymuty, widoki.length * elewacje.length);
      const kafel = floor(uv.mul(siatka));
      // Jedna korekta promienia, potem właściwa głębia w nowym miejscu.
      const q = zm(vec2, clamp(uv.add(oPromien.xy.mul(glebia(uv))), kafel.add(0.015).div(siatka), kafel.add(0.985).div(siatka)));
      const h = zm(float, glebia(q).mul(oPromien.z));
      return vec4(q, h, h.div(max(1, length(oG.sub(vec3(0, 0, u.wys))))));
    })();
    bryly.depthNode = viewZToPerspectiveDepth(positionView.z.mul(odw(trafienie.w)), cameraNear, cameraFar);
    bryly.colorNode = kolorObrazka(trafienie);
  }

  // ---------------------------------------------------------------- siatki
  const gLisci = geometriaBez(suma(KLASY_LISCI) * 4, kwady(suma(KLASY_LISCI)));
  gLisci.setIndirect(rozkaz, LISCI.map(i => 4 * (i - 1)));
  const gKory = geometriaBez(suma(KLASY_KORY) * 3);
  gKory.setIndirect(rozkaz, KORY.map(i => 4 * (i - 1)));
  const gObrazkow = geometriaBez(PNI * 4, kwady(PNI));
  gObrazkow.setIndirect(rozkaz, 4 * (OBRAZKOW - 1));
  const siatki = [[gKory, pnie], [gLisci, liscie], [gObrazkow, obrazki]];
  if (bryly) {
    const gBryl = geometriaBez(PNI * 4, kwady(PNI));
    gBryl.setIndirect(rozkaz, 4 * (BRYL - 1));
    siatki.push([gBryl, bryly]);
  }
  const obiekty = siatki.map(([g, m]) => {
    const mesh = new THREE.Mesh(g, m);
    mesh.name = m.name; mesh.frustumCulled = mesh.matrixAutoUpdate = mesh.visible = false;
    return mesh;
  });
  const doPolicz = [], oswietlane = [], cienie = [cienieKoron(u, korony, okno, false), cienieKoron(u, grupy, daleko, true)];
  let widacDrzewa = false, widacDalekie = false, celZasiegu = 1;
  let plynny = 1;
  const kula = new THREE.Sphere(), srodekMiasta = {}, czas = staly ? { teraz: () => performance.now(), bylo: 0 } : null;
  /** Klatka lasu, który stoi: siew w kolejności patrzenia i zasięgi, za którymi rysuje się lżejsza postać. Zwraca, czy w kadrze niczego nie brakuje. */
  function stoi(lon, lat, wys, s) {
    const t0 = czas.teraz(), dt = Math.min(0.1, (t0 - czas.bylo) / 1000), { drzewa, zagajniki } = staly;
    czas.bylo = t0;
    const wKadrzeSceny = (e, n, r) => { kula.center.set(e, n, 0); kula.radius = r + 250; return kadr.intersectsSphere(kula); };
    drzewa.patrz(lon, lat, wys, wKadrzeSceny); zagajniki.patrz(lon, lat, wys, wKadrzeSceny);
    // Co najmniej jeden krok na klatkę, nawet gdy karta albo procesor nie nadąża.
    let krokow = 0;
    const doMs = ms => () => krokow++ === 0 || czas.teraz() - t0 < ms;
    // Obrazki przed drzewami: są lżejsze i zasłaniają brak drzew.
    zagajniki.siej(doMs(LAS_STALY.wKadrze), true); drzewa.siej(doMs(LAS_STALY.wKadrze), true);
    if (!zagajniki.siej(doMs(LAS_STALY.wTle), false)) drzewa.siej(doMs(LAS_STALY.wTle), false);
    const brakDrzew = drzewa.stan.najblizszyBrak / (ZAMIANA[1] * (1 + PRZENIKANIE));
    plynny += Math.max(-0.004, Math.min(0.004, celZasiegu - plynny));
    zasieg.value = zasiegBezDziur(zasieg.value, brakDrzew, plynny, dt);
    KONIEC.value = zasiegBezDziur(KONIEC.value, zagajniki.stan.najblizszyBrak, DALEKI_LAS, dt);
    const drzewaBlisko = wys < ZASIEG_DRZEW, obrazkiBlisko = wys < DALEKI_LAS;
    okno.poloz(s); daleko.poloz(s);
    // Kernele idą tylko po płatach w zasięgu, a te leżą na początku listy.
    const ileD = drzewaBlisko ? okno.blizejNiz(ZASIEG_DRZEW + PLAT) : 0, ileZ = obrazkiBlisko ? daleko.blizejNiz(DALEKI_LAS + PLAT) : 0;
    wybierz.count = Math.max(1, ileD) * okno.LIMIT; wybierzDalekie.count = Math.max(1, ileZ) * daleko.LIMIT;
    widacDrzewa = ileD > 0 && okno.rekordow > 0; widacDalekie = ileZ > 0 && daleko.rekordow > 0;
    return !zagajniki.stan.wKadrze && !drzewa.stan.wKadrze;
  }
  return {
    obiekty, wlaczona, okno, daleko, prog, progDomyslny: prog.value, gotowa: false, staly,
    /** Strona miasta: miejsce, wokół którego las stoi [rad]. Zegar wstrzykują testy. */
    zakotwicz(lon, lat, teraz = null) {
      if (!staly) return;
      staly.drzewa.zakotwicz(lon, lat); staly.zagajniki.zakotwicz(lon, lat);
      if (teraz) czas.teraz = teraz;
      if (srodekMiasta.lon !== lon || srodekMiasta.lat !== lat) { probka(p, lon, lat, srodekMiasta); srodekMiasta.lon = lon; srodekMiasta.lat = lat; }
    },
    ustawWariant(w) {
      wlaczona.value = Number(w !== 'dawny');
      wybranoGlebie = w === 'przestrzenny';
    },
    /** Udział pełnego zasięgu drzew 3D (słabsza karta: przełącznik płynności). Dochodzi do niego powoli, więc drzewa nie wyskakują. */
    ustawZasieg(x) { celZasiegu = x; },
    ustaw(lon, lat, wys, s) {
      if (!staly) zasieg.value += Math.max(-0.004, Math.min(0.004, celZasiegu - zasieg.value));
      macierz.multiplyMatrices(u.kamera.projectionMatrix, u.kamera.matrixWorldInverse);
      kadr.setFromProjectionMatrix(macierz, u.kamera.coordinateSystem);
      for (let i = 0; i < 6; i++) plany.array[i].set(kadr.planes[i].normal.x, kadr.planes[i].normal.y, kadr.planes[i].normal.z, kadr.planes[i].constant);
      let komplet;
      if (staly) komplet = stoi(lon, lat, wys, s);
      else {
        const a = okno.ustaw(lon, lat, wys, s), b = daleko.ustaw(lon, lat, wys, s);
        komplet = a !== false && b !== false;
        widacDrzewa = a !== null && okno.rekordow > 0; widacDalekie = b !== null && daleko.rekordow > 0;
      }
      // Do pierwszego kompletu na ekranie stoi dzisiejszy las, razem ze swoimi mapami cienia.
      // Las, który stoi, zastępuje brak koronami w pikselu gruntu, więc rządzi od pierwszej klatki.
      if (komplet || staly) this.gotowa = true;
      widacDrzewa &&= this.gotowa; widacDalekie &&= this.gotowa;
      obiekty[0].visible = obiekty[1].visible = widacDrzewa;
      obiekty[2].visible = widacDalekie;
      if (bryly) {
        obiekty[3].visible = widacDalekie && wybranoGlebie;
        przestrzenny.value = Number(wybranoGlebie && this.gotowa);
      }
      doPolicz.length = oswietlane.length = 0;
      if (widacDrzewa || widacDalekie) doPolicz.push(zeruj);
      if (widacDrzewa) { doPolicz.push(wybierz); oswietlane.push(walkaDrzew); }
      if (widacDalekie) { doPolicz.push(wybierzDalekie); oswietlane.push(walkaZagajnikow); }
      if (widacDrzewa) doPolicz.push(przytnij);
      if (this.gotowa) { cienie[0].krok(s, widacDrzewa); cienie[1].krok(s, widacDalekie, staly && srodekMiasta.x !== undefined ? srodekMiasta : s); }
      return komplet;
    },
    ukryj() {
      if (przestrzenny) przestrzenny.value = 0;
      if (!this.gotowa && !doPolicz.length) return;
      for (const o of obiekty) o.visible = false;
      for (const c of cienie) c.odNowa();
      doPolicz.length = oswietlane.length = 0; this.gotowa = false;
    },
    krok: {
      name: 'Planeta 21 — wybór drzew',
      warm({ renderer }) { renderer.compute([zeruj, wybierz, wybierzDalekie, przytnij]); },
      update({ renderer }) {
        if (!doPolicz.length) return;
        // Wielkość metra na ekranie z odległości jednego metra: z rzutu kamery i wysokości celu sceny.
        const cel = pomoc.cel?.();
        pxNaM.value = u.kamera.projectionMatrix.elements[5] * (cel?.height ?? renderer.getDrawingBufferSize(rozmiar).y) / 2;
        bezMsaa.value = Number(!((cel?.samples ?? 0) > 1));
        renderer.compute(doPolicz);
      }
    },
    /** Światło wybuchów na wybranych drzewach i zagajnikach, po kroku wyżej. `jest` — czy cokolwiek świeci. Tylko w scenie z `pogoda.walka`. */
    swiatlo: {
      warm({ renderer }) { renderer.compute([walkaDrzew, walkaZagajnikow]); },
      update({ renderer }, jest) { walkaJest.value = Number(jest); if (jest && oswietlane.length) renderer.compute(oswietlane); }
    },
    /** Do narzędzi: ile drzew, grup i zagajników wybrała karta w ostatniej klatce. */
    async licznik(renderer) {
      const l = new Uint32Array(await renderer.getArrayBufferAsync(rozkaz));
      return { drzew: l[DRZEW], lisci: LISCI.map(i => l[i]), kory: KORY.map(i => l[i]), zagajnikow: l[OBRAZKOW] + (l[BRYL] ?? 0), przestrzennych: l[BRYL] ?? 0 };
    }
  };
}

/**
 * Mapa cienia koron z płatów okna, składana w częściach: pełny las to kilkadziesiąt tysięcy koron. Gotowa mapa wchodzi w całości,
 * a nowa zaczyna się po zasianiu płatu albo gdy kamera odleci od środka poprzedniej.
 */
function cienieKoron(u, cien, okno, zagajniki) {
  const NA_KLATKE = 1400, KROKU = zagajniki ? PLAT : PLAT / 2, srodek = { x: NaN, y: 0, z: 0 }, nowy = { x: 0, y: 0, z: 0 }, krokMapy = cien.promien * 0.1, daleko2 = ((cien.promienMapy ?? cien.promien) * 1.42 + KROKU) ** 2;
  const oddal = (a, s) => (s.x - a.x) ** 2 + (s.y - a.y) ** 2 + (s.z - a.z) ** 2;
  let plat = -1, od = 0, wersja = -1;
  /** `s` — kamera, `gdzie` — środek mapy: kamera albo miejsce, które stoi. */
  const krok = (s, widac, gdzie = s) => {
    cien.aktywne.value = Number(widac && !Number.isNaN(srodek.x));
    if (!widac) return;
    // Po skoku kamery zaczęta mapa jest już nie z tego miejsca.
    if (plat >= 0 ? oddal(nowy, gdzie) > (6 * krokMapy) ** 2 : wersja !== okno.wersja || !(oddal(srodek, gdzie) < krokMapy ** 2)) {
      wersja = okno.wersja; plat = od = 0;
      nowy.x = gdzie.x; nowy.y = gdzie.y; nowy.z = gdzie.z;
      cien.zacznij();
    }
    if (plat >= 0) {
      const a = okno.dane.array;
      let n = NA_KLATKE;
      for (; plat < okno.PLATY && n > 0; plat++, od = 0) {
        const q = okno.stan[plat], o0 = plat * okno.LIMIT * 8;
        // Płat w trakcie siewu nie ma jeszcze drzew na ekranie. Wróci w następnej mapie, z nową `wersja`.
        if (q.wToku || oddal(nowy, q) > daleko2) continue;
        for (; od < q.n && n > 0; od++, n--) {
          const o = o0 + od * 8, x = q.x + a[o] - nowy.x, y = q.y + a[o + 1] - nowy.y, z = q.z + a[o + 2] - nowy.z;
          if (zagajniki) cien.korona(x, y, z, 40 * Math.sqrt(a[o + 6] / PNI) + 4, 0.35 + 0.65 * a[o + 6] / PNI); else {
            const w = a[o + 3], calk = Math.floor(w), stan = calk >> 6;
            cien.korona(x, y, z, skalaCpu(w - calk, (calk & 63) / PNI, stan / 15) * 6.2, 1);
          }
        }
        if (od < q.n) break;
      }
      if (plat >= okno.PLATY) { cien.zakoncz(); plat = -1; srodek.x = nowy.x; srodek.y = nowy.y; srodek.z = nowy.z; cien.aktywne.value = 1; }
    }
    if (!Number.isNaN(srodek.x)) cien.offset.value.set(srodek.x - s.x, srodek.y - s.y, srodek.z - s.z);
  };
  // Mapę mógł w międzyczasie zapisać dzisiejszy las.
  return { krok, odNowa() { srodek.x = NaN; plat = wersja = -1; } };
}

// Kartki i obrazki dostają średnią barwę dzisiejszych buków, na której stoi też las w pikselu gruntu (`LISC` w `dalekiLas.js`).
const LISC = [0.110, 0.199, 0.027], KORA = [0.35, 0.296, 0.24];
const wyrownaj = sr => LISC.map((x, k) => x / sr[k]);
