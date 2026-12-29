// Budynki miasta — strona pokazu modelu GLB z Blendera w rzucie izometrycznym, pod światłem i postem jak w grze,
// w dzień i w nocy; ARKUSZ ZESTAWU (?arkusz=1) — wszystkie rodzaje we wspólnej skali na jednym obrazie.
//
// Strona: własny WebGPURenderer (demo, jak dema/statki-3d.js — nie Core3D, nie w src/). Z dema statków 3D bierze
// przez import: scenę ze słońcem z cieniem, wypełnieniem i mapą otoczenia (`utworzScene`, `NASTAWY_SCENY`) i kamerę
// ortograficzną pochyloną (`KameraOkretu`); post — jak demo statków i gra: pass sceny (MSAA 4, HDR) → bloom gry
// (`BloomGry`, src/3d/tsl/postGry.js, nastawy `BLOOM_DEFAULTS`) → ACES gry → sRGB (src/3d/tsl/kolorGry.js).
// Własne: materiał TSL budynku i gruntu (budynki-miasta/material.js), grunt, noc (księżyc zamiast słońca), tło bez
// gwiazd, wczytanie modelu wg umowy GLB (wersja 1).
//
// ŚWIAT dema: płaszczyzna XY, Z w górę. Układ Blendera (+X przód, +Z góra) = układ budynku; glTF ma +Y w górę, więc
// węzeł „uklad” obraca plik o +90° wokół X (y_glTF → z). Pojedynczy model stoi początkiem w początku świata i obraca
// się wokół niego. Arkusz: każdy budynek obraca się wokół środka swojego rzutu (`zakres`) w swoim polu siatki; kamera
// patrzy na cały arkusz (ten sam kąt i rzut co kadr pojedynczy, kurs kamery 0).
//
// Adres:
//   ?model=<nazwa>        plik dema/budynki-miasta/modele/<nazwa>.glb + .json (domyślnie bateria-01, gdy go nie ma — proba)
//   ?arkusz=1             pełny arkusz (przegląd): blok na styl (neon, terra, mars, zlom — kolumny obok siebie), w bloku
//                         rzędy: cele, wieże, arkologie, kwartały, nabrzeża, kompleksy, zespoły; długi rząd łamany; ?model= pomijany
//   ?arkusz=wieze|arkologie|kwartaly|nabrzeza|kompleksy|zespoly
//   ?arkusz=ccg           PRÓBA: sześć wież z kupionego generatora w rzędzie (01, 01p, 02…05; `budynki-miasta/ccg.js`)
//   ?arkusz=lz            budowle łączone (umowa ccg-2, `budynki-miasta/lz.js`): wszystkie modele ze spisu `lz/spis.json`
//                         — kwartały po 5 w rzędzie, landmarki, megabudynki i centra w osobnych rzędach
//   ?lz=1                 (z ?miasto=1) BUDOWLE ŁĄCZONE: kwartały, zespoły, kompleksy i arkologie → budowle z generatora
//                         (kwartał, landmark, megabudynek 2 × 1 / 2 × 2, centrum); kadry setView 'lz', 'lz-mega'
//   ?ccg=1|2              PRÓBA (z ?miasto=1): zespoły (1) i także kompleksy (2) jako siatki wież generatora
//                         jeden rodzaj klocka, rząd na styl: neon (<rodzaj>-NN), terra, mars, zlom (<rodzaj>-<styl>-NN);
//                         rząd bez plików pominięty
//   ?szklo=jasne|ciemne   (budowle z generatora: lz, ccg, arkusze lz / ccg) szkło za dnia. Bez parametru — `ciemne`
//                         (domyślne: f0 0,05, odbicie maks. 0,25, emisja za dnia 0,35 — ciemne wieże jak w renderach
//                         Blendera); `jasne` — dawny wygląd (0,2 / 0,6 / 0,25: elewacje szaroniebieskie od nieba)
//   ?szkloF0=<0–1> ?szkloMaks=<0–1> ?emisjaDzien=<0–2>   nadpisania pojedynczych wartości wybranego zestawu
//   ?teksturyPoziom=<0–4> (budowle z generatora, tylko tekstury KTX2) ile najwyższych poziomów mipmap pominąć przy
//                         wczytaniu: 0 (domyślnie) — pełna rozdzielczość, 1 — połowa wymiaru i ćwierć pamięci…;
//                         wartość w stats().tekstury (urządzenie musi mieć `texture-compression-bc`)
//   ?arkusz=cele          cele oblężenia: wiersz = styl, kolumna = bateria, osłona, baza, kapitol (<cel>[-<styl>]-01);
//                         brakująca pozycja pusta
//   ?miasto=1             MIASTO Z BRYŁ (krok 3a, budynki-miasta/miasto.js): układ z rekordu miasta, partie instancji
//                         w oknie wokół kamery, stany zniszczenia, trafienia oblężenia (klik — trafienie, ciągnięcie
//                         — przesuw, R — odbudowa, F — widok startowy); ?model= i ?arkusz= pomijane
//   ?zestaw=neon|terra|mars|zlom   zestaw brył miasta (domyślnie neon)
//   ?styl=neon|ziemski|monument    styl miasta z generatora planet — gęstość i układ (domyślnie neon)
//   ?okno=<m>             promień okna zabudowy (domyślnie 2500)
//   ?paletaTest=1         próba palet per obiekt: co drugi budynek dostaje w pamięci strony tabele „terra” (białe
//                         ściany, zimne okna, druga barwa) — pliki bez zmian
//   ?pora=dzien|noc       (klawisz N, przycisk)
//   ?obrot=<°>            obrót budynku (w arkuszu — każdego) wokół pionu (przeciąganie myszą)
//   ?zoom=<px na m>       bez — cały budynek / arkusz w kadrze (kółko — zoom do kursora, F — wszystko w kadrze)
//   ?wieza=<°>            obrót węzła ruch__wieza wokół pionu (od pozy z pliku); model bez węzła — bez skutku
//   ?lufa=<°>             podniesienie lufy: kąt węzła ruch__kolyska wokół osi poprzecznej (zamiast pozy z pliku)
//   ?lampyTest=1          lampy testowe rzucające światło (gdy JSON nie ma pola `lampy`; tylko pojedynczy model)
//   ?panel=0              bez panelu (zrzuty)
//   ?kat=<°>              pochylenie kamery od pionu (domyślnie 40)
//   ?brud=0               bez brudu proceduralnego
//   ?cien=<px>            rozmiar mapy cienia (domyślnie 4096, arkusz 8192)
// Hak narzędzi: window.__budynki = { ready, error, setView(v), runFrames(n) → Promise, stats() }; w trybie miasta
// także trafienie(x, y), serieTrafien(), odbuduj(), setView({ miejsce: 'srodek' | 'nabrzeze' | 'trafienia' | 'przeglad' | 'styk' | 'srodmiescie' | 'ccg' | 'lz' | 'lz-mega' })
// (przegląd: kadr ~10 km — kilka dzielnic naraz, okno zabudowy na ten czas większe; styk: ulica między dwoma
// sąsiednimi kompleksami jednej dzielnicy; srodmiescie: kapitol z otoczeniem z bliska).
import * as THREE from 'three/webgpu';
import '../src/3d/three/zgodnosc.js';
import { dot, float, fract, max, nodeObject, pass, screenCoordinate, uniform, vec2, vec3, vec4 } from 'three/tsl';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { BloomGry, hdrBezpieczny } from '../src/3d/tsl/postGry.js';
import { acesGry, linearDoSrgb } from '../src/3d/tsl/kolorGry.js';
import { BLOOM_DEFAULTS } from '../src/3d/bloomConfig.js';
import { compileAsyncNaCelu } from '../src/3d/rozgrzewka.js';
import { utworzScene, NASTAWY_SCENY } from './statki-3d/obraz/scena.js';
import { KameraOkretu } from './statki-3d/obraz/kamera.js';
import {
  MAKS_PALET, kluczPalety, lampyRaportu, utworzMaterialy, wczytajTabele, wpiszLampy, wpiszPozycjeLamp
} from './budynki-miasta/material.js';
import { zbudujMiasto } from './budynki-miasta/miasto.js';
import {
  wczytajCcg, materialCcg, MODELE_ARKUSZA_CCG, ustawSzkloCcg, ZESTAWY_SZKLA_CCG, SZKLO_CCG_DOMYSLNE,
  ustawPoziomTeksturCcg, ustawWsparcieBcCcg, POZIOM_TEKSTUR_MAKS, pamiecTekstur
} from './budynki-miasta/ccg.js';
import { wczytajSpisLz } from './budynki-miasta/lz.js';

/** Model z teksturami z kupionego generatora (`ccg-…` próba, `lz-…` budowle łączone) — `wczytajCcg`, `materialCcg`. */
const zTekstur = (n) => n.startsWith('ccg-') || n.startsWith('lz-');
/** Arkusz `lz`: kwartały w rzędach po tyle. */
const KWARTALY_W_RZEDZIE_LZ = 5;

const MODELE = Object.keys(import.meta.glob('./budynki-miasta/modele/*.glb'))
  .map((k) => k.replace(/^.*\//, '').replace(/\.glb$/, '')).sort();

const $ = (id) => document.getElementById(id);
const params = new URLSearchParams(location.search);
const DEG = Math.PI / 180;
const KLATKI_POD_KURTYNA = 3;
const KLATKI_POMIJANIA = 60;
const CZAS_POMIJANIA_MS = 2500;
/** Arkusze: [nazwa w adresie, pozycja panelu]. `pelny` = `?arkusz=1`. */
const ARKUSZE = Object.freeze([
  ['pelny', 'arkusz zestawu (przegląd)'],
  ['cele', 'arkusz celów oblężenia (style)'],
  ['wieze', 'arkusz wieżowców (style)'],
  ['arkologie', 'arkusz arkologii (style)'],
  ['kwartaly', 'arkusz kwartałów (style)'],
  ['nabrzeza', 'arkusz nabrzeży (style)'],
  ['kompleksy', 'arkusz kompleksów (style)'],
  ['zespoly', 'arkusz zespołów (style)'],
  ['ccg', 'arkusz wież z generatora (próba ccg)'],
  ['lz', 'arkusz budowli łączonych (lz)']
]);
const MIASTO = params.get('miasto') === '1';
const ARG_ARKUSZA = MIASTO ? null : params.get('arkusz');
const ARKUSZ_RODZAJ = ARG_ARKUSZA === '1' || ARG_ARKUSZA === 'pelny' ? 'pelny'
  : ARKUSZE.some(([n]) => n === ARG_ARKUSZA) ? ARG_ARKUSZA : null;
const ARKUSZ = ARKUSZ_RODZAJ !== null;
const OPCJA_ARKUSZA = '__arkusz:';
const OPCJA_MIASTA = '__miasto';
const liczba = (nazwa, domyslna) => {
  const v = params.get(nazwa);
  if (v === null || v === '') return domyslna;
  const n = Number(v);
  return Number.isFinite(n) ? n : domyslna;
};
const ogranicz = (v, a, b) => (v < a ? a : v > b ? b : v);
const mod360 = (v) => ((v % 360) + 360) % 360;

/**
 * Szkło i światła za dnia budowli z generatora (`materialCcg` — tryby `lz`, `ccg`, arkusze `lz` i `ccg`): uniformy
 * modułu, ustawiane raz przy starcie strony, przed pierwszym obrazem. Zestawy w `ccg.js` (`ZESTAWY_SZKLA_CCG`): bez
 * parametru — domyślny `ciemne`; `?szklo=jasne` — dawny wygląd; `?szkloF0=`, `?szkloMaks=` (0–1), `?emisjaDzien=`
 * (0–2) nadpisują pojedyncze wartości wybranego zestawu.
 */
const SZKLO_ZESTAW = (() => {
  const s = params.get('szklo');
  if (s === null) return SZKLO_CCG_DOMYSLNE;
  if (Object.hasOwn(ZESTAWY_SZKLA_CCG, s)) return s;
  console.warn(`?szklo=${s}: nieznany zestaw — pominięty (są: ${Object.keys(ZESTAWY_SZKLA_CCG).join(', ')})`);
  return SZKLO_CCG_DOMYSLNE;
})();
const SZKLO_START = (() => {
  const z = { ...ZESTAWY_SZKLA_CCG[SZKLO_ZESTAW] };
  for (const [nazwa, pole, maks] of [['szkloF0', 'f0', 1], ['szkloMaks', 'maks', 1], ['emisjaDzien', 'emisjaDzien', 2]]) {
    if (!params.has(nazwa)) continue;
    const s = params.get(nazwa);
    const n = s === '' ? NaN : Number(s);
    if (Number.isFinite(n) && n >= 0 && n <= maks) z[pole] = n;
    else console.warn(`?${nazwa}=${s}: poza zakresem 0–${maks} albo nie liczba — pominięte`);
  }
  return ustawSzkloCcg(z);
})();
/**
 * Pomijanie najwyższych poziomów tekstur KTX2 budowli z generatora (`?teksturyPoziom=N`, całkowite 0–4; bez parametru
 * 0 — pełna rozdzielczość, 1 — połowa wymiaru i ćwierć pamięci). Tekstury JPG (próba `ccg`) bez zmian.
 */
const POZIOM_TEKSTUR = (() => {
  if (!params.has('teksturyPoziom')) return ustawPoziomTeksturCcg(0);
  const s = params.get('teksturyPoziom');
  const n = /^\d+$/.test(s) ? Number(s) : NaN;
  if (Number.isInteger(n) && n >= 0 && n <= POZIOM_TEKSTUR_MAKS) return ustawPoziomTeksturCcg(n);
  console.warn(`?teksturyPoziom=${s}: poza zakresem 0–${POZIOM_TEKSTUR_MAKS} albo nie liczba całkowita — 0`);
  return ustawPoziomTeksturCcg(0);
})();

/**
 * Noc: słońce przygaszone do księżyca (chłodne, słabe), wypełnienie i niebo przyciemnione. Zestaw świateł się nie
 * zmienia (klucz materiałów) — tylko `intensity`, barwa i `environmentIntensity`.
 */
const NOC = Object.freeze({
  ksiezycBarwa: [0.55, 0.68, 1.0], ksiezycMoc: 0.5,
  wypelnienieMoc: 0.014, otoczenieMoc: 0.1,
  tlo: [0.006, 0.007, 0.009]
});
const DZIEN_TLO = [0.09, 0.092, 0.085];

/** Lampy testowe (?lampyTest=1) w układzie Blendera budynku — tylko do próby, plik JSON bez zmian. */
const LAMPY_TESTOWE = Object.freeze([
  { p: [56, 41, 9], barwa: [1.0, 0.66, 0.34], moc: 260, zasieg: 38 },
  { p: [-56, 41, 9], barwa: [1.0, 0.66, 0.34], moc: 260, zasieg: 38 },
  { p: [56, -41, 9], barwa: [1.0, 0.66, 0.34], moc: 260, zasieg: 38 },
  { p: [-56, -41, 9], barwa: [1.0, 0.66, 0.34], moc: 260, zasieg: 38 },
  { p: [0, -50, 5], barwa: [0.92, 0.96, 1.0], moc: 220, zasieg: 34 },
  { p: [30, 0, 46], barwa: [1.0, 0.12, 0.62], moc: 120, zasieg: 30 }
]);

/**
 * Arkusze: rzędy od góry kadru (najdalej, +Y) do dołu (najbliżej). Nazwy plików: styl `neon` bez wrostka
 * (`wieza-03`, `bateria-01`), style frakcji z wrostkiem (`wieza-terra-03`, `bateria-mars-01`). Odmiany klocka — wszystkie
 * pliki `<przedrostek>NN` w kolejności numeru. Odstęp między budynkami w rzędzie: `ODSTEP_X` + 10% sumy promieni rzutu;
 * między rzędami: `ODSTEP_Y` + wysokość przedniego rzędu × tg(kąt kamery) — wysoki budynek z przodu nie zasłania rzędu
 * za sobą. Arkusz celów — siatka (kolumna = rodzaj celu, brakująca pozycja pusta). Pełny arkusz — blok na styl (kolumny
 * obok siebie, `ODSTEP_BLOKU`, wyrównane do góry), w bloku rzędy: cele, wieże, arkologie, kwartały, nabrzeża; rząd
 * szerszy niż `SZER_RZEDU_PELNY` łamie się na równe części.
 */
const STYLE = Object.freeze(['neon', 'terra', 'mars', 'zlom']);
const RODZAJE = Object.freeze({ wieze: 'wieza', arkologie: 'arkologia', kwartaly: 'kwartal', nabrzeza: 'nabrzeze', kompleksy: 'kompleks', zespoly: 'zespol' });
const CELE = Object.freeze(['bateria', 'oslona', 'baza', 'kapitol']);
const przedrostek = (rdzen, styl) => (styl === 'neon' ? `${rdzen}-` : `${rdzen}-${styl}-`);
/** Pliki odmian `<rdzen>[-<styl>]-NN` w kolejności numeru. */
function odmiany(rdzen, styl) {
  const p = przedrostek(rdzen, styl);
  const numer = (n) => Number(n.slice(p.length));
  return MODELE.filter((n) => n.startsWith(p) && /^\d+$/.test(n.slice(p.length))).sort((a, b) => numer(a) - numer(b));
}
const plikCelu = (cel, styl) => `${przedrostek(cel, styl)}01`;

/**
 * Tabele próby palet (`?paletaTest=1`): biel „terra” — ściany ~0,66, zimne okna z ciepłą drugą barwą. Tylko w pamięci
 * strony; reszta raportu (lampy, zakres) z pliku.
 */
function tabeleProby(raport) {
  const mat = (raport.materialy || []).map((m) => ({ ...m }));
  const ustaw = (id, barwa, sz) => {
    const m = mat.find((x) => x.id === id);
    if (m) { m.barwa = barwa; if (sz !== undefined) m.szorstkosc = sz; }
  };
  ustaw(0, [0.66, 0.66, 0.64], 0.6);
  ustaw(1, [0.38, 0.39, 0.4]);
  ustaw(2, [0.55, 0.57, 0.58]);
  ustaw(6, [0.05, 0.3, 0.62]);
  ustaw(8, [0.02, 0.035, 0.05]);
  const sw = (raport.swiatla || []).map((s) => (s.id === 1 ? { ...s, barwa: [0.85, 0.93, 1.0] } : { ...s }));
  return { ...raport, styl: 'terra (próba)', materialy: mat, swiatla: sw, okna: { udzial: 0.6, barwa2: [1.0, 0.7, 0.4], udzial2: 0.2 } };
}
const ODSTEP_X = 40;
const ODSTEP_Y = 90;
const ODSTEP_BLOKU = 360;
const SZER_RZEDU_PELNY = 4200;

const S = {
  model: '', pora: params.get('pora') === 'noc' ? 'noc' : 'dzien',
  kat: ogranicz(liczba('kat', 40), 0, 85),
  obrot: mod360(liczba('obrot', 30)), obrotTeraz: NaN,
  wieza: liczba('wieza', 0), lufa: params.has('lufa') ? liczba('lufa', 0) : null,
  dopasowany: true,
  ostatnia: 0, klatki: 0, cienKlatki: 6, czekajacy: [], bledyKlatki: 0,
  bledy: [], uwagi: [], odsloniete: false, pipelineSync: 0, pipelineSyncNazwy: [], pominieteRysunki: 0,
  pominieteNazwy: [], pominieteStale: [], raport: null, wezly: {}, rysunki: 0, trojkaty: 0, siatki: 0, liczbaLamp: 0
};

const hak = window.__budynki = {
  ready: false, error: null,
  setView() { return null; },
  runFrames() { return Promise.resolve(false); },
  stats() { return { bledy: S.bledy.slice(), uwagi: S.uwagi.slice() }; }
};

const bledyEl = $('errors');
function zglos(tekst) {
  const t = String(tekst);
  if (S.bledy.length < 40) S.bledy.push(t);
  if (!hak.ready && !hak.error) hak.error = t;
  bledyEl.style.display = 'block';
  if (bledyEl.textContent.length < 6000) bledyEl.textContent += `${t}\n`;
  console.error(t);
}
const uwaga = (t) => { if (S.uwagi.length < 40 && !S.uwagi.includes(t)) S.uwagi.push(t); };
window.addEventListener('error', (e) => zglos(`JS: ${e.message} @ ${e.filename}:${e.lineno}`));
window.addEventListener('unhandledrejection', (e) => zglos(`Promise: ${e.reason?.stack || e.reason}`));
const kurtynaTekst = (t) => { $('kurtyna-tekst').textContent = t; };
if (params.get('panel') === '0') document.body.classList.add('czysto');

function wybierzModel() {
  const z = params.get('model');
  if (z && /^[A-Za-z0-9_-]+$/.test(z)) return z;
  return MODELE.includes('bateria-01') ? 'bateria-01' : 'proba';
}

/**
 * Plan arkusza z plików, które są: `{ bloki: [{ siatka, rzedy: [{ nazwy: [nazwa | null], zawin }] }] }`. Rząd bez
 * plików pominięty (uwaga), w arkuszu celów brakująca pozycja = `null` (puste miejsce w kolumnie).
 */
function planArkusza(rodzaj, spisLz) {
  // próba ccg: sześć wież generatora w rzędzie (01, 01p, 02…05; katalog `budynki-miasta/ccg/`)
  if (rodzaj === 'ccg') return { bloki: [{ siatka: false, rzedy: [{ nazwy: MODELE_ARKUSZA_CCG.slice() }] }] };
  // budowle łączone: kwartały po `KWARTALY_W_RZEDZIE_LZ`, potem landmarki, megabudynki, centra — każdy rodzaj osobno
  if (rodzaj === 'lz') {
    const m = spisLz?.modele || [];
    const rzedy = [];
    const kw = m.filter((x) => x.rodzaj === 'kwartal').map((x) => x.nazwa);
    for (let k = 0; k < kw.length; k += KWARTALY_W_RZEDZIE_LZ) rzedy.push({ nazwy: kw.slice(k, k + KWARTALY_W_RZEDZIE_LZ) });
    for (const r of ['landmark', 'megabudynek', 'centrum']) {
      const nazwy = m.filter((x) => x.rodzaj === r).map((x) => x.nazwa);
      if (nazwy.length) rzedy.push({ nazwy });
      else uwaga(`arkusz lz: brak modeli rodzaju ${r} (rząd pominięty)`);
    }
    return { bloki: [{ siatka: false, rzedy }] };
  }
  if (RODZAJE[rodzaj]) {
    const rzedy = [];
    for (const styl of STYLE) {
      const nazwy = odmiany(RODZAJE[rodzaj], styl);
      if (nazwy.length) rzedy.push({ nazwy });
      else uwaga(`arkusz: brak modeli ${przedrostek(RODZAJE[rodzaj], styl)}NN (rząd pominięty)`);
    }
    return { bloki: [{ siatka: false, rzedy }] };
  }
  if (rodzaj === 'cele') {
    const rzedy = [];
    for (const styl of STYLE) {
      const nazwy = CELE.map((c) => (MODELE.includes(plikCelu(c, styl)) ? plikCelu(c, styl) : null));
      if (nazwy.some(Boolean)) rzedy.push({ nazwy });
      else uwaga(`arkusz: brak celów stylu ${styl} (rząd pominięty)`);
      for (const c of CELE) if (nazwy.some(Boolean) && !MODELE.includes(plikCelu(c, styl))) uwaga(`arkusz: brak modelu ${plikCelu(c, styl)} (puste miejsce)`);
    }
    return { bloki: [{ siatka: true, rzedy }] };
  }
  // pełny: blok na styl
  const bloki = [];
  for (const styl of STYLE) {
    const rzedy = [];
    const cele = CELE.map((c) => plikCelu(c, styl)).filter((n) => MODELE.includes(n));
    if (cele.length) rzedy.push({ nazwy: cele });
    for (const rdzen of Object.values(RODZAJE)) {
      const nazwy = odmiany(rdzen, styl);
      if (nazwy.length) rzedy.push({ nazwy, zawin: true });
    }
    if (rzedy.length) bloki.push({ siatka: false, rzedy });
    else uwaga(`arkusz: brak modeli stylu ${styl} (blok pominięty)`);
  }
  return { bloki };
}

/** Szerokość rzędu budynków (bez pustych) z odstępami jak w układzie. */
function szerokoscRzedu(bs) {
  const b = bs.filter(Boolean);
  let w = 0;
  for (let j = 0; j < b.length; j++) w += j ? b[j - 1].r + ODSTEP_X + 0.1 * (b[j - 1].r + b[j].r) + b[j].r : 0;
  return b.length ? w + b[0].r + b[b.length - 1].r : 0;
}

/**
 * Układa rzędy bloku (`rz` — tablice budynków albo `null`) od dołu kadru (−Y) w górę; każdy rząd wyśrodkowany w X
 * (siatka: kolumny wspólne dla wszystkich rzędów, szerokość kolumny z największego promienia). Zwraca obrys bloku.
 */
function ulozBlok(rz, siatka, tgKata) {
  let kolumny = null;
  if (siatka) {
    const n = Math.max(...rz.map((r) => r.length));
    const R = [];
    for (let j = 0; j < n; j++) {
      const rs = rz.map((r) => r[j]).filter(Boolean).map((b) => b.r);
      R.push(rs.length ? Math.max(...rs) : null);
    }
    kolumny = new Array(n).fill(null);
    let x = 0, pop = -1;
    for (let j = 0; j < n; j++) {
      if (R[j] === null) continue;                       // kolumna bez żadnego pliku — pominięta
      if (pop >= 0) x += R[pop] + ODSTEP_X + 0.1 * (R[pop] + R[j]) + R[j];
      kolumny[j] = x; pop = j;
    }
    const pierwsza = R.findIndex((r) => r !== null);
    const srodek = (kolumny[pierwsza] - R[pierwsza] + x + R[pop]) / 2;
    for (let j = 0; j < n; j++) if (kolumny[j] !== null) kolumny[j] -= srodek;
  }
  let y = 0, poprzedni = null;
  for (let i = rz.length - 1; i >= 0; i--) {             // od ostatniego rzędu (dół kadru) w górę
    const bs = rz[i].filter(Boolean);
    const rmax = Math.max(...bs.map((b) => b.r));
    if (poprzedni) y = poprzedni.y + poprzedni.rmax + poprzedni.hmax * tgKata + ODSTEP_Y + rmax;
    poprzedni = { y, rmax, hmax: Math.max(...bs.map((b) => b.h)) };
    if (kolumny) {
      for (let j = 0; j < rz[i].length; j++) if (rz[i][j]) rz[i][j].korzen.position.set(kolumny[j], y, 0);
      continue;
    }
    let x = 0;
    for (let j = 0; j < bs.length; j++) {
      const b = bs[j];
      if (j > 0) { const a = bs[j - 1]; x += a.r + ODSTEP_X + 0.1 * (a.r + b.r) + b.r; }
      b.korzen.position.x = x;
    }
    const srodekX = (bs[0].korzen.position.x - bs[0].r + x + bs[bs.length - 1].r) / 2;
    for (const b of bs) { b.korzen.position.x -= srodekX; b.korzen.position.y = y; }
  }
  return obrys(rz.flat().filter(Boolean));
}
function obrys(bs) {
  const o = { x0: Infinity, x1: -Infinity, y0: Infinity, y1: -Infinity };
  for (const b of bs) {
    const p = b.korzen.position;
    o.x0 = Math.min(o.x0, p.x - b.r); o.x1 = Math.max(o.x1, p.x + b.r);
    o.y0 = Math.min(o.y0, p.y - b.r); o.y1 = Math.max(o.y1, p.y + b.r);
  }
  return o;
}
const przesun = (bs, dx, dy) => { for (const b of bs) { b.korzen.position.x += dx; b.korzen.position.y += dy; } };

/** Układ arkusza: bloki obok siebie (wyrównane do góry), cały arkusz wyśrodkowany w początku świata. */
function ulozArkusz(plan, wgNazwy, tgKata) {
  const wszystkie = [];
  let kursor = 0;
  for (const blok of plan.bloki) {
    const rz = [];
    for (const r of blok.rzedy) {
      const bs = r.nazwy.map((n) => (n ? wgNazwy.get(n) : null));
      const w = szerokoscRzedu(bs);
      if (!r.zawin || w <= SZER_RZEDU_PELNY) { rz.push(bs); continue; }
      const czesci = Math.ceil(w / SZER_RZEDU_PELNY), na = Math.ceil(bs.length / czesci);
      for (let k = 0; k < bs.length; k += na) rz.push(bs.slice(k, k + na));
    }
    const bs = rz.flat().filter(Boolean);
    if (!bs.length) continue;
    const o = ulozBlok(rz, blok.siatka, tgKata);
    if (plan.bloki.length > 1) { przesun(bs, kursor - o.x0, -o.y1); kursor += o.x1 - o.x0 + ODSTEP_BLOKU; }
    wszystkie.push(...bs);
  }
  // cały arkusz wyśrodkowany (bryła cienia i kamera — kula wokół początku)
  const o = obrys(wszystkie);
  przesun(wszystkie, plan.bloki.length > 1 ? -(o.x0 + o.x1) / 2 : 0, -(o.y0 + o.y1) / 2);
}

async function wczytajModel(nazwa) {
  if (zTekstur(nazwa)) return wczytajCcg(nazwa);                    // ccg / lz: geometria + tekstury
  const baza = `/dema/budynki-miasta/modele/${nazwa}`;
  const odp = await fetch(`${baza}.json`);
  if (!odp.ok) throw new Error(`brak raportu ${baza}.json (HTTP ${odp.status})`);
  const raport = await odp.json();
  const gltf = await new GLTFLoader().loadAsync(`${baza}.glb`);
  return { raport, gltf };
}

/** Zakres modelu (układ Blendera): z raportu, a bez niego — z geometrii. */
function zakresModelu(raport, uklad, nazwa) {
  const z = raport.zakres;
  if (z && Array.isArray(z.min) && Array.isArray(z.max) && z.min.length === 3 && z.max.length === 3) return z;
  uklad.updateMatrixWorld(true);
  const b = new THREE.Box3().setFromObject(uklad);
  uwaga(`${nazwa}: raport bez „zakres” — zakres z geometrii`);
  return { min: b.min.toArray(), max: b.max.toArray() };
}

async function main() {
  if (!('gpu' in navigator)) { kurtynaTekst('Demo wymaga przeglądarki z WebGPU.'); zglos('WebGPU niedostępne'); return; }
  const adapter = await navigator.gpu.requestAdapter().catch(() => null);
  if (!adapter) { kurtynaTekst('Demo wymaga przeglądarki z WebGPU.'); zglos('Brak adaptera WebGPU'); return; }
  const requiredLimits = {};
  for (const k of ['maxBufferSize', 'maxTextureDimension2D', 'maxVertexAttributes', 'maxStorageBufferBindingSize']) {
    if (Number.isFinite(adapter.limits[k])) requiredLimits[k] = adapter.limits[k];
  }

  // — renderer (kanwa bez MSAA: próbki na passie sceny; ton i sRGB w poście)
  const renderer = new THREE.WebGPURenderer({ antialias: false, alpha: false, requiredLimits });
  const wybierzDpr = () => ogranicz(liczba('dpr', window.devicePixelRatio || 1), 0.5, 2);
  let dpr = wybierzDpr();
  renderer.setPixelRatio(dpr);
  renderer.setSize(innerWidth, innerHeight);
  renderer.toneMapping = THREE.NoToneMapping;
  renderer.shadowMap.enabled = true;                 // przed pierwszą kompilacją; potem bez zmian
  renderer.shadowMap.type = THREE.PCFShadowMap;
  $('root').appendChild(renderer.domElement);
  await renderer.init();
  if (renderer.backend.isWebGPUBackend !== true) { zglos('WebGPURenderer przełączył się na WebGL2'); return; }
  // tekstury KTX2 budowli z generatora (BC1 / BC5 / BC7): bez cechy wczytanie rzuca błąd z nazwą pliku — bez zapasu na JPG
  const wsparcieBc = renderer.hasFeature('texture-compression-bc');
  ustawWsparcieBcCcg(wsparcieBc);
  const device = renderer.backend.device;
  device.addEventListener('uncapturederror', (e) => zglos(`WebGPU: ${e.error?.message || e.error}`));

  // Osłona jak w demie statków (Core3D._guardPendingPipelines): rysunek z pipeline'em „w budowie” czeka; pomijany
  // dłużej = błąd z nazwą siatki. Licznik pipeline'ów tworzonych synchronicznie po odsłonięciu (ma być 0).
  {
    const backend = renderer.backend;
    const draw = backend.draw;
    const pomijane = new Map();
    const nazwa = (ro) => `${ro?.material?.name || ro?.material?.type || '?'} @ ${ro?.object?.name || ro?.object?.type || '?'}`;
    backend.draw = function rysujGdyGotowy(renderObject, info) {
      const data = this.get(renderObject.pipeline);
      if (data.pipeline === undefined && data.error !== true) {
        S.pominieteRysunki++;
        let p = pomijane.get(renderObject);
        if (!p || S.klatki - p.ostatnia > 1) { p = { od: S.klatki, ostatnia: S.klatki, czas: performance.now(), zgloszony: false }; pomijane.set(renderObject, p); }
        p.ostatnia = S.klatki;
        if (S.pominieteNazwy.length < 12) { const n = nazwa(renderObject); if (!S.pominieteNazwy.includes(n)) S.pominieteNazwy.push(n); }
        if (!p.zgloszony && S.klatki - p.od > KLATKI_POMIJANIA && performance.now() - p.czas > CZAS_POMIJANIA_MS) {
          p.zgloszony = true;
          if (S.pominieteStale.length < 12) S.pominieteStale.push(nazwa(renderObject));
          zglos(`Rysunek pomijany od ${S.klatki - p.od} klatek — pipeline nie powstał: ${nazwa(renderObject)}`);
        }
        return undefined;
      }
      if (pomijane.size > 0) pomijane.delete(renderObject);
      return draw.call(this, renderObject, info);
    };
    const pu = backend.pipelineUtils;
    if (pu && typeof pu.createRenderPipeline === 'function') {
      const orig = pu.createRenderPipeline;
      pu.createRenderPipeline = function (ro, promises) {
        if (!promises && S.odsloniete) {
          S.pipelineSync++;
          if (S.pipelineSyncNazwy.length < 12) S.pipelineSyncNazwy.push(nazwa(ro));
        }
        return orig.call(this, ro, promises);
      };
    }
  }

  // — scena dema statków: słońce z cieniem, wypełnienie, mapa otoczenia; stoją PRZED pierwszą kompilacją
  kurtynaTekst('scena i mapa otoczenia…');
  const scena = utworzScene({ mapaCienia: liczba('cien', ARKUSZ || MIASTO ? 8192 : 4096) });
  scena.ustawDpr(dpr);
  if (!scena.zbudujOtoczenie(renderer)) for (const u of scena.stan.uwagi) uwaga(u);
  // tło: bez gwiazd (budynek stoi na gruncie; grunt wypełnia kadr, tło widać tylko przy skrajnym oddaleniu)
  const uTlo = uniform(new THREE.Color().setRGB(...DZIEN_TLO));
  scena.scena.backgroundNode = vec4(uTlo, 1.0);
  const DZIEN = {
    slonceBarwa: scena.slonce.color.clone(), slonceMoc: scena.slonce.intensity,
    wypelnienieMoc: scena.wypelnienie.intensity, otoczenieMoc: scena.scena.environmentIntensity
  };

  // — modele; tryb miasta (budynki-miasta/miasto.js): partie instancji z układu miasta zamiast budynków-obiektów
  const mat = utworzMaterialy({ partia: MIASTO });
  mat.U.uBrud.value = params.get('brud') === '0' ? 0 : 1;
  let miasto = null;
  if (MIASTO) {
    if (params.has('model') || params.has('arkusz')) uwaga('?miasto=1: ?model / ?arkusz pomijane');
    try {
      miasto = await zbudujMiasto({
        scena: scena.scena, mat, params, modele: MODELE, uwaga, kurtynaTekst,
        wczytajModel: (n) => wczytajModel(n).catch((e) => { throw new Error(`${n}: ${e.message}`); })
      });
    } catch (e) {
      kurtynaTekst(`Nie zbudowałem miasta: ${e.message}`);
      zglos(`miasto: ${e?.stack || e}`);
      return;
    }
    S.model = `miasto-${miasto.zestaw}`;
  }
  if (ARG_ARKUSZA !== null && !ARKUSZ) uwaga(`?arkusz=${ARG_ARKUSZA}: nieznany arkusz (znane: 1, ${ARKUSZE.slice(1).map(([n]) => n).join(', ')}) — pojedynczy model`);
  let spisLz = null;
  if (ARKUSZ_RODZAJ === 'lz') {
    try {
      spisLz = await wczytajSpisLz();
      for (const b of spisLz.bledy) uwaga(`lz: ${b}`);
    } catch (e) { kurtynaTekst(`Arkusz lz: ${e.message}`); zglos(`arkusz lz: ${e.message}`); return; }
  }
  const plan = ARKUSZ ? planArkusza(ARKUSZ_RODZAJ, spisLz) : null;
  const nazwy = MIASTO ? [] : ARKUSZ ? plan.bloki.flatMap((b) => b.rzedy.flatMap((r) => r.nazwy.filter(Boolean))) : [wybierzModel()];
  if (!MIASTO) {
    S.model = ARKUSZ ? (ARKUSZ_RODZAJ === 'pelny' ? 'arkusz' : `arkusz-${ARKUSZ_RODZAJ}`) : nazwy[0];
    if (!nazwy.length) { kurtynaTekst('Arkusz: brak modeli.'); zglos('arkusz: brak modeli'); return; }
    kurtynaTekst(ARKUSZ ? `arkusz: ${nazwy.length} modeli…` : `model ${S.model}…`);
  }
  let wczytane;
  try {
    wczytane = await Promise.all(nazwy.map((n) => wczytajModel(n).catch((e) => { throw new Error(`${n}: ${e.message}`); })));
  } catch (e) {
    kurtynaTekst(`Nie wczytałem modelu: ${e.message}`);
    zglos(`model ${e.message}`);
    return;
  }
  // palety (umowa 1.1): każdy model rysuje się SWOIMI tabelami `materialy` / `swiatla` / `okna`; modele o tych samych
  // tabelach dzielą paletę. Ponad `MAKS_PALET` różnych — paleta 0 i uwaga.
  if (params.get('paletaTest') === '1') {
    for (let i = 1; i < wczytane.length; i += 2) wczytane[i].raport = tabeleProby(wczytane[i].raport);
    if (wczytane.length === 1) wczytane[0].raport = tabeleProby(wczytane[0].raport);
  }
  const palety = [];
  const paletyModeli = wczytane.map(({ raport }, i) => {
    const klucz = kluczPalety(raport);
    let p = palety.findIndex((x) => x.klucz === klucz);
    if (p < 0) {
      if (palety.length >= MAKS_PALET) { uwaga(`${nazwy[i]}: palet ponad ${MAKS_PALET} — rysuje się paletą 0`); return 0; }
      p = palety.length;
      palety.push({ klucz, modele: [], styl: typeof raport.styl === 'string' ? raport.styl : null });
      wczytajTabele(mat.U, raport, p);
    }
    palety[p].modele.push(nazwy[i]);
    return p;
  });
  S.raport = ARKUSZ || MIASTO ? null : wczytane[0].raport;
  const lampyTest = !ARKUSZ && params.get('lampyTest') === '1';
  if (!ARKUSZ && !MIASTO && !Array.isArray(wczytane[0].raport.lampy) && !lampyTest) uwaga('raport modelu bez pola „lampy” — światło lamp: 0 (próba: ?lampyTest=1)');

  // budynek: korzeń (obrót wokół Z świata, pozycja pola arkusza) → przesunięcie (−środek rzutu; pojedynczy model — 0;
  // to jest układ Blendera budynku) → układ (glTF +Y w górę → +Z) → scena pliku
  const budynki = [];
  const wezlyRuchu = [];
  for (let i = 0; i < nazwy.length; i++) {
    const { raport, gltf, tekstury } = wczytane[i];
    const zCcg = zTekstur(nazwy[i]);
    const materialModelu = zCcg ? materialCcg(mat.U, nazwy[i], raport, tekstury) : mat.budynek;
    const korzen = new THREE.Group();
    korzen.name = `budynek ${nazwy[i]}`;
    const przes = new THREE.Group();
    przes.name = 'układ budynku';
    const uklad = new THREE.Group();
    uklad.name = 'glTF → Z w górę';
    uklad.rotation.x = Math.PI / 2;
    korzen.add(przes);
    przes.add(uklad);
    uklad.add(gltf.scene);
    const bm = { od: 0, n: 0, paleta: paletyModeli[i], odSwiata: new THREE.Matrix4() };
    const wezly = {};
    gltf.scene.traverse((o) => {
      const n = o.userData?.name || o.name;
      if (typeof n === 'string' && (n.startsWith('ruch__') || n.startsWith('bryla__'))) wezly[n] = o;
      if (!o.isMesh) return;
      if (!zCcg && !o.geometry.getAttribute('color')) uwaga(`${nazwy[i]}: siatka ${n} bez COLOR_0 — rysuje się barwą materiału 0`);
      if (!o.geometry.getAttribute('uv')) uwaga(`${nazwy[i]}: siatka ${n} bez TEXCOORD_0`);
      o.material = materialModelu;
      o.castShadow = true;
      o.receiveShadow = true;
      o.userData.bm = bm;
      S.siatki++;
      S.trojkaty += (o.geometry.index ? o.geometry.index.count : o.geometry.getAttribute('position').count) / 3;
    });
    const zakres = zakresModelu(raport, uklad, nazwy[i]);
    const cx = ARKUSZ ? (zakres.min[0] + zakres.max[0]) / 2 : 0;
    const cy = ARKUSZ ? (zakres.min[1] + zakres.max[1]) / 2 : 0;
    przes.position.set(-cx, -cy, 0);
    // promień rzutu wokół osi obrotu (pole arkusza i bryła cienia nie zależą od obrotu)
    let r = 1;
    for (let k = 0; k < 4; k++) r = Math.max(r, Math.hypot((k & 1 ? zakres.max[0] : zakres.min[0]) - cx, (k & 2 ? zakres.max[1] : zakres.min[1]) - cy));
    const wieza = wezly.ruch__wieza || null;
    const kolyska = wezly.ruch__kolyska || null;
    if (wieza || kolyska) wezlyRuchu.push({ wieza, kolyska, qWieza0: wieza ? wieza.quaternion.clone() : null, qKolyska0: kolyska ? kolyska.quaternion.clone() : null });
    const lampy = lampyRaportu(raport, lampyTest ? LAMPY_TESTOWE : null);
    if ((Array.isArray(raport.lampy) ? raport.lampy.length : 0) > lampy.length && !lampyTest) uwaga(`${nazwy[i]}: lamp ponad ${lampy.length} — reszta pominięta`);
    budynki.push({ nazwa: nazwy[i], styl: typeof raport.styl === 'string' ? raport.styl : null, raport, korzen, przes, wezly, zakres, cx, cy, r, h: Math.max(1, zakres.max[2]), zMin: Math.min(0, zakres.min[2]), bm, lampy });
    scena.scena.add(korzen);
  }
  S.wezly = budynki.length === 1 ? budynki[0].wezly : {};
  if (!ARKUSZ && !MIASTO) {
    if ((params.has('wieza') || params.has('lufa')) && !budynki[0].wezly.ruch__wieza) uwaga('model bez węzła ruch__wieza — ?wieza / ?lufa bez skutku');
    else if (params.has('lufa') && !budynki[0].wezly.ruch__kolyska) uwaga('model bez węzła ruch__kolyska — ?lufa bez skutku');
  }

  // pozy domyślne węzłów ruchu (z pliku) — ?wieza / ?lufa obracają od nich
  const _q = new THREE.Quaternion();
  const OS_PION = new THREE.Vector3(0, 1, 0);       // pion w układzie glTF (= +Z Blendera)
  const OS_POPRZ = new THREE.Vector3(0, 0, 1);      // oś poprzeczna w glTF (= −Y Blendera): +kąt podnosi lufę +X
  function ustawRuch() {
    for (const w of wezlyRuchu) {
      if (w.wieza) w.wieza.quaternion.copy(w.qWieza0).multiply(_q.setFromAxisAngle(OS_PION, S.wieza * DEG));
      if (w.kolyska) {
        if (S.lufa === null) w.kolyska.quaternion.copy(w.qKolyska0);
        else w.kolyska.quaternion.setFromAxisAngle(OS_POPRZ, S.lufa * DEG);
      }
    }
  }
  ustawRuch();

  // — układ arkusza: rzędy od dołu kadru (najbliżej, −Y) do góry, bloki obok siebie, cały arkusz wyśrodkowany
  const tgKata = Math.tan(S.kat * DEG);
  if (ARKUSZ) ulozArkusz(plan, new Map(budynki.map((b) => [b.nazwa, b])), tgKata);

  // zakres sceny (świat, niezależny od obrotu): pojedynczy model — jego zakres w układzie budynku (kamera obraca się
  // z kursem budynku), arkusz — suma kół rzutu budynków (kamera z kursem 0)
  let zakres;
  if (ARKUSZ) {
    const mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity];
    for (const b of budynki) {
      const p = b.korzen.position;
      mn[0] = Math.min(mn[0], p.x - b.r); mx[0] = Math.max(mx[0], p.x + b.r);
      mn[1] = Math.min(mn[1], p.y - b.r); mx[1] = Math.max(mx[1], p.y + b.r);
      mn[2] = Math.min(mn[2], b.zMin); mx[2] = Math.max(mx[2], b.h);
    }
    zakres = { min: mn, max: mx };
  } else if (MIASTO) {
    // okno zabudowy (względem jego środka; kamera i cień idą za oknem)
    zakres = { min: [-miasto.okno.R, -miasto.okno.R, 0], max: [miasto.okno.R, miasto.okno.R, 700] };
  } else {
    zakres = budynki[0].zakres;
  }
  const srodek = [0, 1, 2].map((i) => (zakres.min[i] + zakres.max[i]) / 2);
  const rModelu = 0.5 * Math.hypot(zakres.max[0] - zakres.min[0], zakres.max[1] - zakres.min[1], zakres.max[2] - zakres.min[2]);
  const wysokosc = Math.max(1, zakres.max[2]);
  // promień rzutu wokół początku świata (oś obrotu pojedynczego modelu, środek arkusza)
  let rRzutu = 1;
  for (let k = 0; k < 4; k++) rRzutu = Math.max(rRzutu, Math.hypot(k & 1 ? zakres.max[0] : zakres.min[0], k & 2 ? zakres.max[1] : zakres.min[1]));

  // — lampy: jedna tablica w układzie świata; budynek czyta swoje, grunt — wszystkie
  if (MIASTO) {
    // okno startowe (lampy celów w oknie wpisuje miasto)
    miasto.klatka(miasto.miejsca.srodek[0], miasto.miejsca.srodek[1]);
  } else S.liczbaLamp = wpiszLampy(mat.U, budynki);
  const sumaLamp = budynki.reduce((s, b) => s + b.lampy.length, 0);
  if (S.liczbaLamp < sumaLamp) uwaga(`lamp razem ${sumaLamp} — ponad pojemność tablicy, wpisane ${S.liczbaLamp}`);

  // — grunt (szum: pojedynczy model — w układzie budynku, obraca się z nim; arkusz — w układzie świata)
  let grunt;
  if (MIASTO) grunt = miasto.grunt;          // grunt i morze miasta: półpłaszczyzny po obu stronach brzegu
  else {
    grunt = new THREE.Mesh(new THREE.PlaneGeometry(ARKUSZ ? 60000 : 8000, ARKUSZ ? 60000 : 8000), mat.grunt);
    grunt.name = 'grunt';
    grunt.position.z = -0.02;
    grunt.receiveShadow = true;
    grunt.userData.bm = { od: 0, n: S.liczbaLamp, paleta: 0, odSwiata: ARKUSZ ? new THREE.Matrix4() : budynki[0].bm.odSwiata };
    scena.scena.add(grunt);
  }

  // — cień: kula na osi obrotu obejmuje budynki i ich cień na gruncie przy niskim słońcu
  const elS = NASTAWY_SCENY.el * DEG;
  const rCienia = rRzutu + wysokosc / Math.tan(elS) + 4;
  scena.dopasujCien(wysokosc * 0.3, rCienia);
  /**
   * Miasto: bryła cienia (kula wokół środka okna) idzie za oknem zabudowy — `dopasujCien` stawia słońce względem
   * początku świata, tu przesunięcie o środek okna (jak `ulozSwiatla` w scenie dema statków).
   */
  function cienMiasta() {
    const R = miasto.okno.R + 700 / Math.tan(elS) * 0.5;
    scena.dopasujCien(150, R);
    const st = scena.stan, k = scena.kierunek, ox = miasto.okno.x, oy = miasto.okno.y;
    scena.slonce.position.set(ox + k.x * 2 * st.R, oy + k.y * 2 * st.R, st.kulaZ + k.z * 2 * st.R);
    scena.slonce.target.position.set(ox, oy, st.kulaZ);
    scena.wypelnienie.position.x += ox - scena.wypelnienie.target.position.x;
    scena.wypelnienie.position.y += oy - scena.wypelnienie.target.position.y;
    scena.wypelnienie.target.position.set(ox, oy, st.kulaZ);
    for (const o of [scena.slonce, scena.slonce.target, scena.wypelnienie, scena.wypelnienie.target]) o.updateMatrixWorld();
    scena.odswiezCien();
  }
  if (MIASTO) cienMiasta();

  // — kamera
  const kam = new KameraOkretu();
  kam.ustawOkno(innerWidth, innerHeight);
  kam.stala = 0.08;
  kam.ustaw({ kat: S.kat }, false);
  const kursKamery = () => (ARKUSZ || MIASTO ? 0 : S.obrotTeraz * DEG);
  function kulaKamery() {
    // grunt sięga daleko poza budynek: bryła głębi kamery obejmuje cały widoczny kawałek gruntu
    const zasieg = Math.hypot(kam.szer, kam.wys) / Math.max(1e-3, kam.zoom);
    // miasto: kula wokół początku świata obejmuje punkt kamery i widoczny grunt wokół niego
    if (MIASTO) kam.ustawKule(0, Math.hypot(kam.cel.x, kam.cel.y) + zasieg * 0.6 + 1500);
    else kam.ustawKule(srodek[2], Math.max(rModelu * 1.2, zasieg * 0.6 + rModelu));
  }
  /** Miasto: zoom startowy — kadr ~4,4 km szerokości (szerokość okna zabudowy). */
  const oknoStrony = MIASTO ? miasto.okno.R : 0;
  const zoomMiasta = () => Math.max(0.05, Math.min(innerWidth / 4400, innerHeight / (3000 * Math.cos(S.kat * DEG))));
  function dopasuj(plynnie, miejsce) {
    S.dopasowany = true;
    if (MIASTO) {
      if (miasto.miejsca[miejsce]) S.miejsce = miejsce;
      const p = miasto.miejsca[S.miejsce] || miasto.miejsca.srodek;
      const przeglad = S.miejsce === 'przeglad';
      miasto.ustawOkno(przeglad ? Math.max(miasto.przeglad.okno, oknoStrony) : oknoStrony);
      const zoom = przeglad ? Math.max(0.02, Math.min(innerWidth / miasto.przeglad.szer, innerHeight / (miasto.przeglad.szer * 0.62 / Math.cos(S.kat * DEG)))) : zoomMiasta();
      kam.ustaw({ zoom, cel: [p[0], p[1], 0] }, plynnie);
      return;
    }
    kam.dopasuj(zakres, ARKUSZ ? 0 : S.obrot * DEG, { margines: ARKUSZ ? 0.04 : 0.14 }, plynnie);
  }

  // — post: pass (MSAA 4) → siatka HDR → bloom gry → ACES gry → sRGB (+ dither ±0,5 / 255)
  const pipeline = new THREE.RenderPipeline(renderer);
  const scenePass = pass(scena.scena, kam.kamera, { samples: 4 });
  const kolorSceny = hdrBezpieczny(scenePass.getTextureNode('output'));
  const bloom = nodeObject(new BloomGry(kolorSceny, BLOOM_DEFAULTS.strength, BLOOM_DEFAULTS.radius, BLOOM_DEFAULTS.threshold));
  const uBloom = uniform(params.get('bloom') === '0' ? 0 : 1);
  const uEkspozycja = uniform(ogranicz(liczba('eksp', 1), 0.05, 8));
  const liniowo = max(kolorSceny.rgb.add(bloom.rgb.mul(uBloom)), vec3(0.0)).mul(uEkspozycja);
  const ign = fract(float(52.9829189).mul(fract(dot(screenCoordinate.xy, vec2(0.06711056, 0.00583715)))));
  pipeline.outputNode = vec4(linearDoSrgb(acesGry(liniowo)).add(ign.sub(0.5).div(255.0)), 1.0);
  pipeline.outputColorTransform = false;

  // ------------------------------------------------------------------------------------------------ pora i widok

  const _kolor = new THREE.Color();
  function ustawPore(pora) {
    S.pora = pora === 'noc' ? 'noc' : 'dzien';
    const noc = S.pora === 'noc';
    mat.U.uNoc.value = noc ? 1 : 0;
    scena.slonce.color.copy(noc ? _kolor.setRGB(...NOC.ksiezycBarwa) : DZIEN.slonceBarwa);
    scena.slonce.intensity = noc ? NOC.ksiezycMoc : DZIEN.slonceMoc;
    scena.wypelnienie.intensity = noc ? NOC.wypelnienieMoc : DZIEN.wypelnienieMoc;
    scena.scena.environmentIntensity = noc ? NOC.otoczenieMoc : DZIEN.otoczenieMoc;
    uTlo.value.setRGB(...(noc ? NOC.tlo : DZIEN_TLO));
    $('p-pora').textContent = noc ? 'Dzień' : 'Noc';
  }

  /** Widok: { pora, obrot, zoom, kat, wieza, lufa, dopasuj, cel } — pola opcjonalne. */
  function ustawWidok(v = {}) {
    if (v.pora) ustawPore(v.pora);
    if (Number.isFinite(v.obrot)) S.obrot = mod360(v.obrot);
    if (Number.isFinite(v.kat)) { S.kat = ogranicz(v.kat, 0, 85); kam.ustaw({ kat: S.kat }, false); }
    if (Number.isFinite(v.wieza)) S.wieza = v.wieza;
    if ('lufa' in v) S.lufa = Number.isFinite(v.lufa) ? v.lufa : null;
    ustawRuch();
    if (Number.isFinite(v.zoom) && v.zoom > 0) {
      S.dopasowany = false;
      if (MIASTO && miasto.miejsca[v.miejsce]) S.miejsce = v.miejsce;
      if (MIASTO) miasto.ustawOkno(S.miejsce === 'przeglad' ? Math.max(miasto.przeglad.okno, oknoStrony) : oknoStrony);
      const cel = v.cel || (MIASTO ? [...(miasto.miejsca[S.miejsce] || miasto.miejsca.srodek), 0] : srodek);
      kam.ustaw({ zoom: v.zoom, cel }, false);
    } else if (v.dopasuj !== false) {
      dopasuj(false, v.miejsce);
    }
    S.obrotTeraz = S.obrot;
    S.cienKlatki = Math.max(S.cienKlatki, 2);
    return true;
  }

  // ------------------------------------------------------------------------------------------------ panel i wejście

  const sel = $('p-model');
  const MIASTO_LZ = MIASTO && params.get('lz') === '1';
  for (const [wartosc, tekst, wybrana] of [[OPCJA_MIASTA, 'miasto z brył (partie, oblężenie)', MIASTO && !MIASTO_LZ], [`${OPCJA_MIASTA}-lz`, 'miasto z budowli łączonych (lz)', MIASTO_LZ]]) {
    const o = document.createElement('option');
    o.value = wartosc; o.textContent = tekst;
    if (wybrana) o.selected = true;
    sel.appendChild(o);
  }
  for (const [rodzaj, tekst] of ARKUSZE) {
    const o = document.createElement('option');
    o.value = OPCJA_ARKUSZA + rodzaj; o.textContent = tekst;
    if (ARKUSZ_RODZAJ === rodzaj) o.selected = true;
    sel.appendChild(o);
  }
  for (const m of (MODELE.length ? MODELE : [S.model])) {
    const o = document.createElement('option');
    o.value = m; o.textContent = m;
    if (!ARKUSZ && !MIASTO && m === S.model) o.selected = true;
    sel.appendChild(o);
  }
  sel.addEventListener('change', () => {
    const p = new URLSearchParams(location.search);
    const miastoOpcja = sel.value === OPCJA_MIASTA || sel.value === `${OPCJA_MIASTA}-lz`;
    if (miastoOpcja) { p.set('miasto', '1'); p.delete('arkusz'); p.delete('model'); } else p.delete('miasto');
    if (sel.value === `${OPCJA_MIASTA}-lz`) p.set('lz', '1'); else p.delete('lz');
    if (miastoOpcja) { /* tryb miasta */ } else if (sel.value.startsWith(OPCJA_ARKUSZA)) {
      const rodzaj = sel.value.slice(OPCJA_ARKUSZA.length);
      p.set('arkusz', rodzaj === 'pelny' ? '1' : rodzaj); p.delete('model');
    } else { p.delete('arkusz'); p.set('model', sel.value); }
    p.set('pora', S.pora);
    location.search = p.toString();
  });
  $('p-pora').addEventListener('click', (e) => { ustawPore(S.pora === 'noc' ? 'dzien' : 'noc'); e.currentTarget.blur(); });
  window.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.altKey || e.metaKey || e.repeat) return;
    if (e.target && e.target.tagName === 'SELECT') return;
    if (e.code === 'KeyN') ustawPore(S.pora === 'noc' ? 'dzien' : 'noc');
    else if (e.code === 'KeyF') dopasuj(true);
    else if (e.code === 'KeyR' && MIASTO) { miasto.odbuduj(); odswiezPoTrafieniu(); }
  });
  // miasto: stan obrony w panelu (HTML, nie obraz 3D), trafienie odświeża okno, cień i opis
  const stanEl = $('p-stan');
  function odswiezPoTrafieniu() {
    if (!MIASTO) return;
    S.cienKlatki = Math.max(S.cienKlatki, 2);
    if (stanEl) stanEl.textContent = miasto.opisObrony();
  }
  if (MIASTO && stanEl) { stanEl.style.display = ''; stanEl.textContent = miasto.opisObrony(); }
  const _ray = new THREE.Raycaster();
  const _ndc = new THREE.Vector2();
  const _plaszczyzna = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
  const _pkt = new THREE.Vector3();
  /** Punkt gruntu (z = 0) pod pikselem okna — albo null. */
  function gruntPod(px, py) {
    _ndc.set((px / innerWidth) * 2 - 1, 1 - (py / innerHeight) * 2);
    _ray.setFromCamera(_ndc, kam.kamera);
    return _ray.ray.intersectPlane(_plaszczyzna, _pkt) ? [_pkt.x, _pkt.y] : null;
  }
  const kanwa = renderer.domElement;
  let ciag = null;
  kanwa.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    ciag = { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, id: e.pointerId };
    kanwa.setPointerCapture(e.pointerId);
    kanwa.classList.add('ciagnie');
  });
  kanwa.addEventListener('pointermove', (e) => {
    if (!ciag || e.pointerId !== ciag.id) return;
    const dx = e.clientX - ciag.x, dy = e.clientY - ciag.y;
    ciag.x = e.clientX; ciag.y = e.clientY;
    if (MIASTO) { S.dopasowany = false; kam.przesun(dx, dy); return; }    // miasto: ciągnięcie przesuwa kadr
    S.obrot = mod360(S.obrot - dx * 0.4);
  });
  const koniec = (e) => {
    if (!ciag || e.pointerId !== ciag.id) return;
    // miasto: klik bez przesuwu = trafienie z orbity w punkt gruntu pod kursorem
    if (MIASTO && e.type === 'pointerup' && Math.hypot(e.clientX - ciag.x0, e.clientY - ciag.y0) < 5) {
      const p = gruntPod(e.clientX, e.clientY);
      if (p) { S.ostatnieTrafienie = miasto.trafienie(p[0], p[1]); odswiezPoTrafieniu(); }
    }
    ciag = null;
    kanwa.classList.remove('ciagnie');
  };
  kanwa.addEventListener('pointerup', koniec);
  kanwa.addEventListener('pointercancel', koniec);
  kanwa.addEventListener('wheel', (e) => {
    e.preventDefault();
    S.dopasowany = false;
    kam.zoomWPunkcie(Math.exp(-e.deltaY * 0.0015), e.clientX, e.clientY);
  }, { passive: false });
  kanwa.addEventListener('dblclick', () => { if (!MIASTO) dopasuj(true); });
  window.addEventListener('resize', () => {
    dpr = wybierzDpr();
    renderer.setPixelRatio(dpr);
    renderer.setSize(innerWidth, innerHeight);
    scena.ustawDpr(dpr);
    kam.ustawOkno(innerWidth, innerHeight);
    if (S.dopasowany) dopasuj(false);
  });

  // widok startowy
  ustawPore(S.pora);
  {
    const zoom = liczba('zoom', NaN);
    ustawWidok({ obrot: S.obrot, zoom: zoom > 0 ? zoom : undefined, dopasuj: !(zoom > 0) });
  }

  // ------------------------------------------------------------------------------------------------ klatka

  /** Poza budynków (obrót wokół pionu), macierze świat → budynek i pozycje lamp w świecie. */
  function ustawPoze(obrotRad) {
    for (const b of budynki) {
      b.korzen.rotation.z = obrotRad;
      b.korzen.updateMatrixWorld(true);
      b.bm.odSwiata.copy(b.przes.matrixWorld).invert();
      wpiszPozycjeLamp(mat.U, b, b.przes.matrixWorld);
    }
  }

  let obrotPozy = NaN;
  function klatka(teraz) {
    const dt = S.ostatnia > 0 ? ogranicz((teraz - S.ostatnia) / 1000, 0, 0.1) : 1 / 60;
    S.ostatnia = teraz;
    let cien = false;
    if (S.obrotTeraz !== S.obrot) {
      const d = ((((S.obrot - S.obrotTeraz) % 360) + 540) % 360) - 180;
      const k = 1 - Math.exp(-dt / 0.06);
      S.obrotTeraz = !Number.isFinite(S.obrotTeraz) || Math.abs(d) < 0.02 ? S.obrot : mod360(S.obrotTeraz + d * k);
      cien = true;
    }
    if (S.obrotTeraz !== obrotPozy) { obrotPozy = S.obrotTeraz; ustawPoze(S.obrotTeraz * DEG); }
    if (S.cienKlatki > 0) { S.cienKlatki--; cien = true; }
    if (cien) scena.odswiezCien();
    kulaKamery();
    kam.aktualizuj(dt, kursKamery());
    // miasto: okno zabudowy idzie za punktem kamery (przeliczenie tylko po przesunięciu; wtedy też bryła cienia)
    if (MIASTO && miasto.klatka(kam.cel.x, kam.cel.y)) cienMiasta();

    const t0 = performance.now();
    pipeline.render();
    S.czasRenderuMs = S.czasRenderuMs > 0 ? S.czasRenderuMs * 0.9 + (performance.now() - t0) * 0.1 : performance.now() - t0;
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
  }
  function bezpiecznaKlatka(teraz) {
    try {
      klatka(teraz);
      S.bledyKlatki = 0;
    } catch (e) {
      zglos(`Klatka: ${e?.stack || e}`);
      if (++S.bledyKlatki > 20) {
        renderer.setAnimationLoop(null);
        zglos('Pętla zatrzymana po powtarzających się błędach.');
        for (const c of S.czekajacy.splice(0)) c.ok(false);
      }
    }
  }
  const czekajKlatek = (n = 1) => new Promise((ok) => { S.czekajacy.push({ n: Math.max(1, n | 0), ok: () => ok(true) }); });

  // ------------------------------------------------------------------------------------------------ rozgrzewka

  kurtynaTekst('kompilacja shaderów…');
  const tR = performance.now();
  S.obrotTeraz = S.obrot;
  obrotPozy = S.obrotTeraz;
  ustawPoze(S.obrot * DEG);
  kulaKamery();
  kam.aktualizuj(0, kursKamery());
  scena.scena.updateMatrixWorld(true);
  // miasto: każda partia i cel z licznikiem instancji ≥ 2 na czas kompilacji i klatek pod kurtyną (pass sceny i pass
  // mapy cienia budują pipeline'y z instancjami — partia, której nie ma w oknie startowym, nie kompiluje się potem w klatce)
  const przywrocInstancje = MIASTO ? miasto.wymusInstancje() : null;
  // kompilacja W CELU PASSA; przed pierwszym renderem strony licznik renderów ≥ 1 (pułapka 45)
  if (renderer.info.calls === 0) renderer.info.calls = 1;
  {
    const poprzedni = renderer.getRenderTarget();
    try {
      renderer.setRenderTarget(scenePass.renderTarget);
      await compileAsyncNaCelu(renderer, scena.scena, kam.kamera);
    } finally {
      renderer.setRenderTarget(poprzedni);
    }
  }
  // klatki pod kurtyną: quad postu (passy bloomu) i pass mapy cienia budują pipeline'y przy pierwszym rysunku
  renderer.setAnimationLoop(bezpiecznaKlatka);
  await czekajKlatek(KLATKI_POD_KURTYNA);
  if (przywrocInstancje) { przywrocInstancje(); S.cienKlatki = Math.max(S.cienKlatki, 2); await czekajKlatek(2); }
  const czasRozgrzewkiMs = Math.round(performance.now() - tR);

  // ------------------------------------------------------------------------------------------------ hak

  hak.setView = ustawWidok;
  hak.runFrames = (n = 1) => czekajKlatek(n);
  hak.stats = () => ({
    model: S.model, arkusz: ARKUSZ_RODZAJ, modele: MODELE.slice(), pora: S.pora,
    palety: MIASTO ? miasto.palety.map((p) => ({ styl: p.styl, modele: p.modele.slice() })) : palety.map((p) => ({ styl: p.styl, modele: p.modele.slice() })),
    budynki: budynki.map((b) => ({ nazwa: b.nazwa, styl: b.styl, paleta: b.bm.paleta, x: +b.korzen.position.x.toFixed(1), y: +b.korzen.position.y.toFixed(1), r: +b.r.toFixed(1), h: b.h, lampy: b.bm.n, od: b.bm.od })),
    siatki: S.siatki, trojkaty: S.trojkaty, wezly: Object.keys(S.wezly), lampy: S.liczbaLamp,
    zakres, bledy: S.bledy.slice(), uwagi: S.uwagi.slice(),
    widok: { kat: kam.kat, obrot: S.obrotTeraz, zoom: kam.zoom, wieza: S.wieza, lufa: S.lufa },
    klatka: { numer: S.klatki, rysunki: S.rysunki, trojkaty: S.trojkatyKlatki, renderCpuMs: +(S.czasRenderuMs || 0).toFixed(2) },
    miasto: MIASTO ? { ...miasto.stats(), miejsce: S.miejsce || 'srodek', ostatnieTrafienie: S.ostatnieTrafienie || null } : null,
    czasRozgrzewkiMs,
    pipelineSync: S.pipelineSync, pipelineSyncNazwy: S.pipelineSyncNazwy.slice(),
    pominieteRysunki: S.pominieteRysunki, pominieteNazwy: S.pominieteNazwy.slice(), pominieteStale: S.pominieteStale.slice(),
    okno: { szer: innerWidth, wys: innerHeight, dpr },
    szkloCcg: ustawSzkloCcg(), szkloCcgStart: { ...SZKLO_START, zestaw: SZKLO_ZESTAW },
    tekstury: { poziom: POZIOM_TEKSTUR, wsparcieBc, ccg: pamiecTekstur('ccg-'), lz: pamiecTekstur('lz-') }
  });
  /** Szkło i światła za dnia budowli z generatora: `hak.szkloCcg({ f0, maks, emisjaDzien })` → bieżące wartości (bez argumentu — odczyt). */
  hak.szkloCcg = (obj) => ustawSzkloCcg(obj);
  hak.wnetrze = { renderer, scena, kam, mat, budynki, korzen: budynki[0]?.korzen || null, grunt, miasto, pipeline, nastawy: { bloom: uBloom, ekspozycja: uEkspozycja }, S };
  if (MIASTO) {
    /** Trafienie w punkt miasta [m] (x wschód, y północ). */
    hak.trafienie = (x, y) => { const r = miasto.trafienie(x, y); S.ostatnieTrafienie = r; odswiezPoTrafieniu(); return r; };
    /** Seria trafień z ustalonych punktów (otwarty teren, pod osłoną, 2 × emiter osłony). */
    hak.serieTrafien = () => { const r = miasto.seria(); S.ostatnieTrafienie = r[r.length - 1] || null; odswiezPoTrafieniu(); return r; };
    hak.odbuduj = () => { miasto.odbuduj(); odswiezPoTrafieniu(); return true; };
  }

  S.odsloniete = true;
  $('kurtyna').classList.add('gotowe');
  if (!hak.ready && !hak.error) hak.ready = true;
}

main().catch((e) => zglos(`Start: ${e?.stack || e}`));
