// HUTA — BATERIA: SCALANIE SCEN BUDOWLI ZESTAWU (etap 8 „wydajność”; czysty JS, bez three).
//
// Budowla zestawu portowego (`PortBuilding3D`) rysuje się jednym rysunkiem na (zestaw bg / fg / dach × rodzaj bryły) oraz
// płyty i napisy na zestaw. Trzy budowle stanowiska rudy (zasiek, pirs, odkurzacz) stoją w tej samej ramce, z tym samym
// słońcem i zegarem — scalone w jedną budowlę dają te same instancje w mniejszej liczbie rysunków. Instancje i płyty
// zostają bit w bit (te same liczby, kolejność: scena po scenie), zmienia się tylko NUMER GRUPY RUCHOMEJ (przesunięcie
// o grupy scen wcześniejszych — rig sceny dostaje przesunięte numery) i podział na rysunki.
// Warunki (sprawdza `mergeBuildingScenes`): suma lamp ≤ `PB_MAX_LAMPS` (lampa świeci na całą budowlę), suma grup <
// `PB_MAX_GROUPS`; kanały lamp (`uChan`) są wspólne — scena, która ich nie czyta (tryby bez parametru kanału), może się
// dołączyć do sceny, która je pisze. Napisy — tylko jedna scena z napisami (jeden atlas, ten sam układ).
import { PB_FX, PB_MAX_GROUPS, PB_MAX_LAMPS } from '../../kit/sceny.js';

const STRIDE = 20;
const GROUP = 12;
const FX_MODE = 17;
const FX_PARAM = 19;
/** Tryby efektu, które czytają kanał `uChan[parametr]`. */
const CHANNEL_MODES = new Set([PB_FX.fill, PB_FX.weld, PB_FX.status, PB_FX.queue, PB_FX.show, PB_FX.launch, PB_FX.alarm]);

/** Najwyższy numer grupy ruchomej w scenie (0 — brak grup). */
export function maxGroupOf(scene) {
  let g = 0;
  for (const set of Object.values(scene.sets)) for (const data of Object.values(set)) for (let i = GROUP; i < data.length; i += STRIDE) if (data[i] > g) g = data[i];
  return g;
}
/** Czy scena czyta kanały lamp (efekt z parametrem kanału). */
export function readsChannels(scene) {
  for (const set of Object.values(scene.sets)) for (const data of Object.values(set)) for (let i = 0; i < data.length; i += STRIDE) if (data[i + 16] !== 0 && CHANNEL_MODES.has(data[i + FX_MODE])) return true;
  return false;
}

/**
 * Scena scalona z `scenes` (kolejność rysowania instancji: scena po scenie). Wynik: { scene, groupOffset: [przesunięcie grup
 * sceny k] }. `rigs[k]` sceny k — z numerami grup przesuniętymi przez `shiftRig(rig, off, keys)` (klucze podaje wołający).
 * Rzuca, gdy lamp za dużo, grup za dużo, napisy w więcej niż jednej scenie albo kanały czyta więcej niż jedna scena.
 */
export function mergeBuildingScenes(scenes, { labels: labelsAny = false } = {}) {
  const sets = { bg: { box: [], cyl: [], torus: [], cone: [] }, fg: { box: [], cyl: [], torus: [], cone: [] }, roof: { box: [], cyl: [], torus: [], cone: [] } };
  const plates = [];
  const labels = [];
  const lamps = [];
  const groupOffset = [];
  let off = 0;
  let withLabels = 0;
  let withChannels = 0;
  for (const sc of scenes) {
    groupOffset.push(off);
    for (const [set, kinds] of Object.entries(sc.sets)) {
      for (const [kind, data] of Object.entries(kinds)) {
        const out = sets[set][kind];
        const base = out.length;
        for (let i = 0; i < data.length; i++) out.push(data[i]);
        if (off > 0) for (let i = base + GROUP; i < out.length; i += STRIDE) if (out[i] > 0) out[i] += off;
      }
    }
    for (const p of sc.plates) plates.push(p);
    if (sc.labels.length) withLabels++;
    for (const l of sc.labels) labels.push(l);
    for (const l of sc.lamps) lamps.push(l);
    if (readsChannels(sc)) withChannels++;
    off += maxGroupOf(sc);
  }
  if (lamps.length > PB_MAX_LAMPS) throw new Error(`scalanie budowli: ${lamps.length} lamp > ${PB_MAX_LAMPS}`);
  if (off + 1 > PB_MAX_GROUPS) throw new Error(`scalanie budowli: ${off} grup > ${PB_MAX_GROUPS - 1}`);
  if (withLabels > 1 && !labelsAny) throw new Error('scalanie budowli: napisy w więcej niż jednej scenie (atlas napisów by się zmienił)');
  if (withLabels > 1 && labelAtlasSize(labels) !== labelAtlasSize(scenes.find((s) => s.labels.length).labels)) {
    throw new Error('scalanie budowli: atlas napisów zmieniłby rozmiar');
  }
  if (withChannels > 1) throw new Error('scalanie budowli: kanały lamp czyta więcej niż jedna scena');
  let instances = 0;
  for (const set of Object.values(sets)) for (const data of Object.values(set)) instances += data.length / STRIDE;
  return { scene: { sets, plates, labels, lamps, rig: {}, instances }, groupOffset };
}

/**
 * Wysokość atlasu napisów budowli (jak `makeLabelAtlas` w `portBuildings3D.js`: komórki 512 × 116, 4 kolumny, wysokość —
 * potęga dwójki). Napisy pierwszej sceny zachowują komórki (kolejność), więc przy tej samej wysokości atlasu ich próbki
 * są te same; napis dołączony dostaje nową komórkę.
 */
export function labelAtlasSize(labels) {
  const unique = new Set(labels.map((l) => `${l.text}|${l.small}`));
  const rows = Math.ceil(unique.size / 4);
  return Math.max(128, 2 ** Math.ceil(Math.log2(Math.max(1, rows * 116))));
}

/** Rig z numerami grup przesuniętymi o `off` (klucze `keys` — liczby albo tablice liczb; reszta bez zmian). */
export function shiftRig(rig, off, keys) {
  const out = { ...rig };
  for (const k of keys) {
    const v = rig[k];
    if (Array.isArray(v)) out[k] = v.map((g) => (g > 0 ? g + off : g));
    else if (typeof v === 'number') out[k] = v > 0 ? v + off : v;
  }
  return out;
}

/** Kopia sceny przesunięta o `dx` wzdłuż x układu budowli (instancje, płyty, napisy, lampy) — bez zmiany reszty liczb. */
export function shiftScene(sc, dx) {
  const sets = {};
  for (const [set, kinds] of Object.entries(sc.sets)) {
    sets[set] = {};
    for (const [kind, data] of Object.entries(kinds)) {
      const out = data.slice();
      for (let i = 0; i < out.length; i += STRIDE) out[i] += dx;
      sets[set][kind] = out;
    }
  }
  const plates = sc.plates.map((p) => ({ ...p, points: p.points.map(([x, z]) => [x + dx, z]) }));
  const labels = sc.labels.map((l) => (Array.isArray(l.at) ? { ...l, at: [l.at[0] + dx, l.at[1]] } : l));
  if (sc.labels.length && !sc.labels.every((l) => Array.isArray(l.at))) throw new Error('shiftScene: nieznany układ napisu');
  const lamps = sc.lamps.map((L) => [L[0] + dx, L[1], L[2], L[3]]);
  return { ...sc, sets, plates, labels, lamps };
}
/** Grupy odkurzacza w rigu (`buildOreVacScene`). */
export const VAC_GROUPS = Object.freeze(['gantry', 'trolley', 'boomPipe', 'hose', 'bell', 'ship']);
/**
 * ODKURZACZE TRZECH STANOWISK jako JEDNA budowla: sceny bez lamp, kanałów i napisów, więc scalenie nie zmienia oświetlenia
 * (lampa budowli świeci na całą budowlę w promieniu do 2 450 j. — dlatego zasiek i pirs z lampami zostają osobno).
 * `scenes[i]` w układzie stanowiska, `dxs[i]` — przesunięcie stanowiska w kompleksie. Wynik: { scene, rigs[i] } — rig
 * stanowiska z numerami grup scalonej budowli (macierze grup są w układzie stanowiska: obraz sprzęga je z przesunięciem —
 * `T(dx) · M · T(−dx)`).
 */
export function mergedVacScenes(scenes, dxs) {
  const { scene, groupOffset } = mergeBuildingScenes(scenes.map((s, i) => shiftScene(s, dxs[i])));
  const rigs = scenes.map((s, i) => shiftRig(s.rig, groupOffset[i], VAC_GROUPS));
  scene.rig = { vacs: rigs };
  return { scene, rigs };
}

/** Liczba rysunków budowli z danej sceny (jak `PortBuilding3D`: zestaw × rodzaj z instancjami, płyty i napisy na zestaw). */
export function drawCallsOf(scene) {
  let n = 0;
  for (const set of ['bg', 'fg', 'roof']) {
    for (const kind of ['box', 'cyl', 'torus', 'cone']) if (scene.sets[set][kind] && scene.sets[set][kind].length) n++;
    if (scene.plates.some((p) => (p.set || 'bg') === set)) n++;
    if (scene.labels.some((l) => (l.set || 'bg') === set)) n++;
  }
  return n;
}
