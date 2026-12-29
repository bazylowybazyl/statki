// Budowa miasta — PIESI, DANE: gotowe klatki 16 postaci (`assets/ludzie/postacie.bin`, Microsoft Rocketbox, MIT), tempo kroku i wygląd osób.
// Czysty JS, bez three, DOM i Math.random. Obraz: `piesi3D.js`.
//
// Plik niesie gotowe wierzchołki w pozach, więc nikt nie liczy szkieletu. Klatki chodu mają nierówne tempo: stopa cofa się raz o 20 cm, raz
// o 5 cm na klatkę. Dlatego klatkę wybiera się z przebytej drogi przez tabelę zmierzoną na podeszwach (`tempoKroku`): stopa, która stoi
// na ziemi, naprawdę stoi w miejscu.
import { GRUPA, ILE_LUDZI, MODEL_LUDZI } from '../../src/game/cityBuilder/agenciLiczby.js';
import { CZYNNOSC } from '../../src/game/cityBuilder/agenciBufor.js';
import { CELE_KOLEJNO } from '../../src/game/cityBuilder/agenciPodroze.js';

/**
 * Klatki postaci w pamięci karty: 4 gesty rozmowy na stojąco, 12 chodu, 3 siedzące (z pliku; leżących i bezwładnych miasto nie potrzebuje)
 * i spokojne stanie złożone tutaj (`spokojneStanie`).
 */
export const KLATKI = Object.freeze({ stoi: 0, stojacych: 4, idzie: 4, krokow: 12, siedzi: 16, siedzacych: 3, zPliku: 19, spokoj: 19, razem: 20 });
/** Barwy ubrań w tablicy karty: po 4 na strój (góra, dół, buty, akcent), potem odcienie skóry i włosów. */
export const PALETA = Object.freeze({ strojow: 28, skor: 8, wlosow: 8, razem: 28 * 4 + 16 });
/** Kolejność części ciała w pliku: numer w górnych bitach narożnika. */
export const CZESCI = Object.freeze(['skora', 'gora', 'dol', 'wlosy', 'buty', 'akcent']);
const W_CZAPCE = 11;

/**
 * `postacie.bin` → { dane: Uint32Array [spis × 4 | trójkąty | wierzchołki], postaci, narozniki: [pełna, uproszczona, figurka], zasieg, cykle, tempo }.
 * Wpisy spisu (pierwszy trójkąt, narożników, pierwszy wierzchołek, wierzchołków na klatkę): 0…p−1 postacie pełne, p…2p−1 uproszczone,
 * 2p figurka na nogach (klatki: stoi, krok), 2p + 1 figurka siedząca.
 */
export function przygotujPostacie(ab) {
  const v = new DataView(ab);
  if (v.getUint32(0, true) !== 0x3144554c) throw new Error('postacie: to nie jest plik LUD1');
  const n = v.getUint32(4, true), G = JSON.parse(new TextDecoder().decode(new Uint8Array(ab, 8, n))), p = G.postaci;
  if (G.sloty.join() !== CZESCI.join()) throw new Error('postacie: inna kolejność części ciała');
  const I = new Uint32Array(ab, 8 + n, G.idx[1]), V = new Uint32Array(ab, 8 + n + G.idx[1] * 4, G.wierz[1] * 2), fig = G.modele.slice(2 * p);
  const M = [...G.modele.slice(0, 2 * p).map((m) => ({ ...m, klatek: KLATKI.razem })), { ...fig[0], klatek: 2 }, { ...fig[2], klatek: 1 }];
  // część postaci dzieli siatkę z daleka, więc każda idzie do pamięci raz
  const gdzie = new Map(), spis = M.length * 4;
  let nI = 0, nV = 0;
  for (const m of M) { const k = `${m.idx[0]}:${m.wierz[0]}`; if (!gdzie.has(k)) { gdzie.set(k, [nI, nV]); nI += m.idx[1]; nV += m.wierz[1] * m.klatek; } }
  const dane = new Uint32Array(spis + nI + nV * 2), byly = new Set();
  M.forEach((m, i) => {
    const k = `${m.idx[0]}:${m.wierz[0]}`, [a, b] = gdzie.get(k);
    dane.set([spis + a, m.idx[1], spis + nI + b * 2, m.wierz[1]], i * 4);
    if (byly.has(k)) return;
    byly.add(k);
    dane.set(I.subarray(m.idx[0], m.idx[0] + m.idx[1]), spis + a);
    // czapka w kolorze spodni: w jasnym dodatku z góry wygląda jak siwa głowa
    if (i % p === W_CZAPCE && i < 2 * p) for (let q = spis + a; q < spis + a + m.idx[1]; q++) if (dane[q] >>> 12 === 5) dane[q] = (dane[q] & 4095) | (2 << 12);
    dane.set(V.subarray(m.wierz[0] * 2, (m.wierz[0] + m.wierz[1] * Math.min(m.klatek, KLATKI.zPliku)) * 2), spis + nI + b * 2);
    if (i < 2 * p) {
      spokojneStanie(dane, spis + nI + b * 2, m.wierz[1], i % p, G.zasieg);
      wygladzWlosy(dane, spis + nI + b * 2, m.wierz[1], [...new Set(Array.from(I.subarray(m.idx[0], m.idx[0] + m.idx[1])).filter((e) => e >>> 12 === 3).map((e) => e & 4095))], G.zasieg);
    }
  });
  const naj = (a, b) => Math.max(...M.slice(a, b).map((m) => m.idx[1]));
  const P = { dane, postaci: p, narozniki: [naj(0, p), naj(p, 2 * p), naj(2 * p)], zasieg: G.zasieg, cykle: null, tempo: null };
  return Object.assign(P, tempoKroku(P));
}

const s16 = (v) => (v << 16) >> 16, s8 = (v) => (v << 24) >> 24;
/** Normalna z dwóch bajtów (ośmiościan) → out i z powrotem; ten sam zapis co w pliku i w karcie. */
function czytajNormalna(h, out) {
  const x = s8(h >>> 16) / 127, y = s8(h >>> 24) / 127, z = 1 - Math.abs(x) - Math.abs(y), t = Math.max(-z, 0), nx = x - Math.sign(x || 1) * t, ny = y - Math.sign(y || 1) * t, l = Math.sqrt(nx * nx + ny * ny + z * z) || 1;
  out[0] = nx / l; out[1] = ny / l; out[2] = z / l;
}
const bajt = (v) => Math.round(Math.max(-1, Math.min(1, v)) * 127) & 255;
function zapiszNormalna(x, y, z) {
  const l = Math.abs(x) + Math.abs(y) + Math.abs(z) || 1, nx = x / l, ny = y / l;
  return z < 0 ? (bajt((1 - Math.abs(ny)) * Math.sign(nx || 1)) << 16) | (bajt((1 - Math.abs(nx)) * Math.sign(ny || 1)) << 24) : (bajt(nx) << 16) | (bajt(ny) << 24);
}

/** Włosy mają mało trójkątów i jasne pokazują ich kanty: normalna w połowie wskazuje od środka włosów, jak na kuli. */
function wygladzWlosy(D, o, n, wlosy, zasieg) {
  const s = zasieg / 32767, m = [0, 0, 0];
  for (let k = 0; k < KLATKI.razem && wlosy.length; k++) {
    let cx = 0, cy = 0, cz = 0;
    for (const i of wlosy) { const a = o + (k * n + i) * 2; cx += s16(D[a]); cy += s16(D[a] >>> 16); cz += s16(D[a + 1]); }
    cx = (cx / wlosy.length) * s; cy = (cy / wlosy.length) * s; cz = (cz / wlosy.length) * s;
    for (const i of wlosy) {
      const a = o + (k * n + i) * 2, x = s16(D[a]) * s - cx, y = s16(D[a] >>> 16) * s - cy, z = s16(D[a + 1]) * s - cz, l = Math.sqrt(x * x + y * y + z * z) || 1;
      czytajNormalna(D[a + 1], m); D[a + 1] = ((D[a + 1] & 65535) | zapiszNormalna(m[0] * 0.45 + (x / l) * 0.55, m[1] * 0.45 + (y / l) * 0.55, m[2] * 0.45 + (z / l) * 0.55)) >>> 0;
    }
  }
}

/**
 * SPOKOJNE STANIE: w pliku stojący tylko gestykulują. W marszu dwa razy na cykl nogi się mijają, a ręce wiszą przy ciele; średnia obu tych chwil
 * to człowiek, który stoi. Domieszka gestu rozluźnia ręce, u każdej postaci trochę inaczej. `o` — pierwszy wierzchołek, `n` — wierzchołków
 * na klatkę; wynik trafia do klatki `KLATKI.spokoj`.
 */
function spokojneStanie(D, o, n, postac, zasieg) {
  const { idzie, krokow, spokoj, stoi, stojacych } = KLATKI, pol = krokow / 2, s = zasieg / 32767, wsp = (k, i, os) => { const a = o + (k * n + i) * 2; return s16(os === 1 ? D[a] >>> 16 : os ? D[a + 1] : D[a]) * s; };
  const lewa = [], prawa = [];
  for (let i = 0; i < n; i++) if (wsp(stoi, i, 2) < 0.1 && Math.abs(wsp(stoi, i, 1)) > 0.02) (wsp(stoi, i, 1) > 0 ? lewa : prawa).push(i);
  const srednia = (l, k) => l.reduce((q, i) => q + wsp(k, i, 0), 0) / (l.length || 1), rozstaw = (k) => srednia(lewa, idzie + k % krokow) - srednia(prawa, idzie + k % krokow), wagi = [];
  for (let k = 0; k < krokow; k++) { const a = rozstaw(k), b = rozstaw(k + 1); if (a * b < 0 && wagi.length < 4) { const t = a / (a - b); wagi.push([idzie + k, (1 - t) * 0.41], [idzie + (k + 1) % krokow, t * 0.41]); } }
  wagi.push([stoi + postac % stojacych, 1 - wagi.reduce((q, w) => q + w[1], 0)]);
  const p = new Float32Array(n * 6), m = [0, 0, 0]; let dol = 9;
  for (let i = 0; i < n; i++) {
    for (const [k, w] of wagi) {
      czytajNormalna(D[o + (k * n + i) * 2 + 1], m);
      for (let c = 0; c < 3; c++) { p[i * 6 + c] += wsp(k, i, c) * w; p[i * 6 + 3 + c] += m[c] * w; }
    }
    dol = Math.min(dol, p[i * 6 + 2]);
  }
  const slowo = (v) => Math.round(Math.max(-1, Math.min(1, v / zasieg)) * 32767) & 65535;
  for (let i = 0; i < n; i++) {
    const q = i * 6, z = p[q + 2] - dol * Math.max(0, 1 - p[q + 2] / 0.5), a = o + (spokoj * n + i) * 2;
    D[a] = (slowo(p[q]) | (slowo(p[q + 1]) << 16)) >>> 0;
    D[a + 1] = (slowo(z) | zapiszNormalna(p[q + 3], p[q + 4], p[q + 5])) >>> 0;
  }
}
/** Położenie wierzchołka `nr` wpisu `wpis` w klatce `k` [m] → out; ten sam odczyt co w karcie. */
export function wierzcholek(P, wpis, k, nr, out) {
  const D = P.dane, o = D[wpis * 4 + 2] + (k * D[wpis * 4 + 3] + nr) * 2, a = D[o], b = D[o + 1], s = P.zasieg / 32767;
  out[0] = Math.max(-32767, s16(a)) * s; out[1] = Math.max(-32767, s16(a >>> 16)) * s; out[2] = Math.max(-32767, s16(b)) * s;
  return out;
}

/**
 * TEMPO KROKU ze stóp: o ile metrów podeszwa cofa się na każdą z 12 klatek chodu. Obie stopy robią to samo z przesunięciem o pół cyklu, więc
 * wychodzi sześć liczb, mediana z dorosłych postaci. `cykle` — długość pełnego cyklu (dwa kroki) każdej postaci [m], `tempo` — część cyklu
 * przebyta do początku klatki 0…12.
 */
function tempoKroku(P) {
  const { krokow, idzie } = KLATKI, pol = krokow / 2, a = [0, 0, 0], b = [0, 0, 0], zmierz = [];
  for (let c = 0; c < P.postaci; c++) {
    const n = P.dane[c * 4 + 3], stopy = [];
    for (let i = 0; i < n; i++) { wierzcholek(P, c, KLATKI.stoi, i, a); if (a[2] < 0.1 && Math.abs(a[1]) > 0.02) stopy.push(i, a[1] > 0 ? 0 : pol); }
    const suma = new Float64Array(pol), ile = new Float64Array(pol);
    for (let k = 0; k < krokow; k++) for (let q = 0; q < stopy.length; q += 2) {
      wierzcholek(P, c, idzie + k, stopy[q], a); wierzcholek(P, c, idzie + (k + 1) % krokow, stopy[q], b);
      const d = a[0] - b[0];
      // podeszwa leży na ziemi w obu klatkach i naprawdę się cofa (przy oderwaniu palce się obracają)
      if (a[2] < 0.012 && b[2] < 0.012 && d > 0.03) { const j = (k + stopy[q + 1]) % pol; suma[j] += d; ile[j]++; }
    }
    zmierz.push(Array.from(suma, (s, j) => (ile[j] ? s / ile[j] : NaN)));
  }
  const mediana = (l) => { const s = l.filter((x) => x === x).sort((x, y) => x - y); return s.length ? s[s.length >> 1] : NaN; };
  const wzor = Array.from({ length: pol }, (_, j) => mediana(zmierz.map((z) => z[j])));
  if (wzor.some((x) => !(x > 0))) throw new Error('postacie: nie da się zmierzyć kroku');
  const cykl = wzor.reduce((s, x) => s + x, 0) * 2, tempo = new Float64Array(krokow + 1);
  for (let k = 0; k < krokow; k++) tempo[k + 1] = tempo[k] + wzor[k % pol] / cykl;
  tempo[krokow] = 1;
  return { cykle: Float64Array.from(zmierz, (z) => cykl * (mediana(z.map((x, j) => x / wzor[j])) || 1)), tempo };
}

/** Klatka chodu 0…12 (z ułamkiem) dla części cyklu `f` 0…1. */
export function klatkaKroku(tempo, f) {
  const n = tempo.length - 1; let k = 0;
  while (k < n - 1 && tempo[k + 1] <= f) k++;
  return k + (f - tempo[k]) / (tempo[k + 1] - tempo[k]);
}

// ------------------------------------------------------------------------------------------------ wygląd

const h = (s) => s.split(' ').map((c) => parseInt(c, 16));
/** Stroje [góra, dół, buty, akcent]: robocze barwy mieszkańców, jasne i ciemne eleganckie, żywe na wycieczkę, mundury służb. */
const STROJE = Object.freeze({
  mieszkancy: ['3a5f83 363c46 2a2726 c8b48a', 'c3cacd 7488a0 3a342e d7d3c8', '667a5c a3957a 4a3b2c c9a25a', 'b3543c 4b5563 2e2825 d8cdb8', 'c4b59a 5a626d 3a322b 7d5a3a', '4c5a6b 8a8069 3d352d b9b3a4',
    'b98a3c 3a4d69 2d2927 e8e2d2', '724c5b 474b52 292627 c9b79c', '9fb0b8 4b5c70 332f2d 4a5a66', '3f8c88 8d918d 35302c c6b893', '7d664f 434a54 322b27 d9d0bd', 'd3cdc0 6d8199 40372f 8a6a45'],
  patrycjusze: ['f0ede4 e4dfd2 c9b27a c8a04a', '262a32 1f2229 18181a c8a04a', '2a3f6b 202a42 1a1b1f e6e2d8', 'e9e4d8 2a2f38 2a211a b08a45', '6e2836 26282d 1b1b1c d9c28a', 'cdbfa6 efe9dc 8a6a3f f5f1e6'],
  goscie: ['3fa7a3 e5dcc8 f2f0ea f2b84b', 'e07a5f 3d5a80 f4f1ea fbf7ee', 'e3bb52 4a6fa5 e9e4d8 fbf7ee', 'f5f3ee 7fa7b5 d9c7a5 e07a5f', '8ab17d e9e2d0 b08c60 f2cc5b', 'b56576 355070 f0ece2 eaac8b'],
  sluzby: ['2a4870 28344a 1b1d20 f0a020', 'e8eaec 30486b 1e2227 1f6fd0', '4b535d 39404a 1d1f21 e6c229', '30594c 2a3c37 1c1f1d e8e4d6']
});
const SKORY = h('f1c7a5 e3b08a d29b74 b98058 9a6542 7b4c2f 5c3722 3f2518'), WLOSY = h('1b1512 2b1d14 46301f 6a4426 9a6f3c c4a15e 7f7d7a b7b2a9');
const poczatek = {}, wszystkie = [];
for (const [n, l] of Object.entries(STROJE)) { poczatek[n] = [wszystkie.length, l.length]; wszystkie.push(...l.map(h)); }
if (wszystkie.length !== PALETA.strojow) throw new Error(`stroje: ${wszystkie.length} zamiast ${PALETA.strojow}`);
/** Barwy sRGB 0xRRGGBB w kolejności tablicy karty (`PALETA`). */
export const BARWY_PIESZYCH = Object.freeze([...wszystkie.flat(), ...SKORY, ...WLOSY]);

// postacie w pliku: 0 garnitur, 1 kucharka, 2–5 kobiety, 6 dziewczynka, 7 suknia, 8–11 mężczyźni, 12 chłopiec, 13–14 mundur, 15 strój sportowy.
// Dziewiątej (włosy na twarzy) nikt nie dostaje.
const Z_PRACY = [0, 1, 2, 3, 4, 5, 8, 10, 11, 2, 4, 8, 10], PO_PRACY = [2, 3, 4, 5, 6, 8, 10, 11, 12, 15, 3, 5, 8, 11];
const POSTACIE = { [GRUPA.patrycjusze]: [0, 7, 0, 3], [GRUPA.goscie]: [2, 4, 5, 6, 7, 8, 10, 11, 12, 15], [GRUPA.sluzby]: [13, 14] };
const STROJ = { [GRUPA.patrycjusze]: 'patrycjusze', [GRUPA.goscie]: 'goscie', [GRUPA.sluzby]: 'sluzby' };
const DO_PRACY = new Set(['praca', 'dom', 'dostawa', 'sluzba'].map((c) => CELE_KOLEJNO.indexOf(c)));
/** Kolejne liczby 0…1 z ziarna: ten sam człowiek wygląda co dzień tak samo. */
const los = (ziarno, nr) => { let q = Math.imul((ziarno ^ (nr * 0x9e3779b9)) >>> 0, 0x85ebca6b); q = Math.imul(q ^ (q >>> 13), 0xc2b2ae35); return ((q ^ (q >>> 16)) >>> 0) / 4294967296; };

/**
 * Wygląd osoby → out: { postac, barwy, los, wzrost }. `barwy` to jedna liczba: strój + 32 × (skóra + 8 × włosy). Numer modelu z agentów jest
 * życzeniem: gdy postać nie pasuje do grupy albo celu (dziecko w drodze do pracy), zastępuje ją inna.
 */
export function wygladOsoby(model, grupa, cel, ziarno, out) {
  const chce = (model - MODEL_LUDZI) % ILE_LUDZI, lista = POSTACIE[grupa] || (DO_PRACY.has(cel) ? Z_PRACY : PO_PRACY), postac = lista.includes(chce) ? chce : lista[ziarno % lista.length];
  const dziecko = postac === 6 || postac === 12, [od, ile] = poczatek[STROJ[grupa] || (dziecko || postac === 15 ? 'goscie' : 'mieszkancy')];
  const skora = Math.floor(los(ziarno, 2) ** 1.25 * PALETA.skor), siwy = !dziecko && los(ziarno, 4) < 0.1;
  // ciemna skóra ma ciemne włosy, siwe tylko u dorosłych
  const wlosy = siwy ? 6 + Math.floor(los(ziarno, 5) * 2) : Math.floor(los(ziarno, 3) * (skora > 4 ? 2.99 : 5.99));
  out.postac = postac; out.barwy = od + Math.floor(los(ziarno, 1) * ile) + 32 * (skora + PALETA.skor * wlosy); out.los = los(ziarno, 6);
  out.wzrost = 0.955 + 0.09 * los(ziarno, 7);
  return out;
}

/**
 * Wpis spisu i klatka dla osoby: `poziom` 0 pełna, 1 uproszczona, 2 figurka; `droga` [m]; wynik [wpis, klatka] w out. Kto stoi, ma klatkę kroku,
 * w której się zatrzymał, a ułamek wpisu mówi, ile w nim spokojnego stania: `postoj` 0…1 prowadzi obraz, żeby zatrzymanie było płynne.
 */
export function pozaOsoby(P, poziom, postac, czynnosc, droga, wzrost, losOsoby, out, postoj = czynnosc === CZYNNOSC.stoi ? 1 : 0) {
  const idzie = czynnosc === CZYNNOSC.idzie || czynnosc === CZYNNOSC.niesie || czynnosc === CZYNNOSC.stoi, siedzi = czynnosc === CZYNNOSC.siedzi, cykl = P.cykle[postac] * wzrost, f = droga / cykl - Math.floor(droga / cykl);
  if (poziom === 2) { out[0] = 2 * P.postaci + (siedzi ? 1 : 0); out[1] = idzie ? (1 - Math.abs(1 - ((f * 4) % 2))) * (1 - postoj) : 0; return out; }
  out[0] = poziom * P.postaci + postac + (idzie ? Math.min(0.998, postoj * postoj * (3 - 2 * postoj)) : 0);
  out[1] = idzie ? KLATKI.idzie + klatkaKroku(P.tempo, f) : siedzi ? KLATKI.siedzi + Math.floor(losOsoby * (KLATKI.siedzacych - 0.01)) : KLATKI.stoi + Math.floor(losOsoby * (KLATKI.stojacych - 0.01));
  return out;
}
