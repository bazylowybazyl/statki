// src/3d/fighters/fighterModels.js
//
// MODELE MASZYN Z BLENDERA (reguła `mysliwce`, „Obraz 3D”, MODELE Z BLENDERA): dane brył rodzajów z
// `assets/fighters3d/<rodzaj>.bin` (konwersja eksportów Blendera: `node scripts/mysliwce-glb-gry.mjs`) → rejestr brył
// `registerFighterGeometry` (kontrakt w fighters.tsl.js). Pliki idą w tle od importu shipModels3DGame.js (obok GLB
// okrętów i broni), gra czeka na nie przed rozgrzewką (`prepareShipModels3D` — strona w startGame, worker w
// `prepare`). Partie powstają przy wpisie rozgrzewki `myśliwce 3D` (faza 'after' — po tym czekaniu); rodzaj, którego
// plik nie doszedł do tej chwili (błąd, limit czasu), zostaje na bryle zastępczej do końca sesji. Wszystkie partie mają
// ten sam materiał i układ atrybutów — model zamiast bryły nie zmienia pipeline'u.
// A/B: `?mysliwceGlb=0` — bryły zastępcze. Szew: bez `window` i DOM (fetch jest w workerze).
import { registerFighterGeometry } from './fighters.tsl.js';

/** Magia pliku ('HFM1') i wersja formatu (zapis: scripts/mysliwce-glb-gry.mjs, `zapiszBin`). */
export const FIGHTER_MODEL_MAGIC = 0x314d4648;
export const FIGHTER_MODEL_VERSION = 1;

/**
 * Ton części LAMPA = barwa lampy (atrybut `aPart.y`): 0 — czerwona (lewa burta), 1 — zielona (prawa), 0,75 — biała
 * (dziób, rufa), 80/255 — błękitna (lampy `Mars • lod` maszyn Marsa); 0,5 (bryły zastępcze, bomba) — dawna lampa w
 * barwie dysz z emisją instancji.
 */
export const FIGHTER_LAMP_TONE = Object.freeze({ red: 0, blue: 80 / 255, white: 0.75, green: 1 });

/** Rodzaje z modelem (nazwy jak FIGHTER_GEOMETRY_KINDS) → plik w assets/fighters3d: maszyny TN (i piratów). */
export const FIGHTER_MODEL_KINDS = Object.freeze(['fighter', 'interceptor', 'bomber', 'torpedo']);
/**
 * Maszyny Marsa (wypuszcza je okręt Marsa): `node scripts/mysliwce-mars-gry.mjs` (reguła `mysliwce-gra`, „Maszyny Marsa”).
 * Wczytywane razem z FIGHTER_MODEL_KINDS; bez pliku rodzaj Marsa rysuje partia maszyny TN tej roli (bez osobnej partii).
 */
export const FIGHTER_MODEL_KINDS_MARS = Object.freeze(['fighter-mars', 'bomber-mars']);
const WSZYSTKIE = Object.freeze([...FIGHTER_MODEL_KINDS, ...FIGHTER_MODEL_KINDS_MARS]);

export function fighterModelUrl(kind) {
  return new URL(`../../../assets/fighters3d/${kind}.bin`, import.meta.url).href;
}

/** `?mysliwceGlb=0` (adres strony) — bryły zastępcze zamiast modeli (A/B). */
export function fighterModelsEnabled(search = '') {
  return !/[?&]mysliwceGlb=0(?:&|$)/.test(String(search || ''));
}

/**
 * Plik `.bin` → dane kontraktu bez indeksu: { position, normal, part, tone, radius, triangles }. Rzuca przy złej
 * magii / wersji / rozmiarze.
 */
export function parseFighterModel(buffer) {
  const ab = buffer instanceof ArrayBuffer ? buffer : buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength);
  const dv = new DataView(ab);
  if (ab.byteLength < 32 || dv.getUint32(0, true) !== FIGHTER_MODEL_MAGIC) throw new Error('to nie plik modelu myśliwca');
  if (dv.getUint32(4, true) !== FIGHTER_MODEL_VERSION) throw new Error(`wersja ${dv.getUint32(4, true)} (oczekiwana ${FIGHTER_MODEL_VERSION})`);
  const nV = dv.getUint32(8, true), nI = dv.getUint32(12, true);
  const radius = dv.getFloat32(16, true), step = dv.getFloat32(20, true), i32 = (dv.getUint32(24, true) & 1) === 1;
  const w4 = (n) => (n + 3) & ~3;
  const oPos = 32, oNor = w4(oPos + nV * 6), oPart = w4(oNor + nV * 3), oTone = oPart + nV, oIdx = w4(oTone + nV);
  if (oIdx + nI * (i32 ? 4 : 2) > ab.byteLength || nI % 3 !== 0 || !(radius > 0)) throw new Error('uszkodzony plik modelu myśliwca');
  const pos = new Int16Array(ab, oPos, nV * 3);
  const nor = new Int8Array(ab, oNor, nV * 3);
  const prt = new Uint8Array(ab, oPart, nV);
  const ton = new Uint8Array(ab, oTone, nV);
  const idx = i32 ? new Uint32Array(ab, oIdx, nI) : new Uint16Array(ab, oIdx, nI);
  const position = new Float32Array(nI * 3);
  const normal = new Float32Array(nI * 3);
  const part = new Float32Array(nI);
  const tone = new Float32Array(nI);
  for (let i = 0; i < nI; i++) {
    const v = idx[i];
    if (v >= nV) throw new Error('indeks poza wierzchołkami');
    position[i * 3] = pos[v * 3] * step;
    position[i * 3 + 1] = pos[v * 3 + 1] * step;
    position[i * 3 + 2] = pos[v * 3 + 2] * step;
    let nx = nor[v * 3] / 127, ny = nor[v * 3 + 1] / 127, nz = nor[v * 3 + 2] / 127;
    const l = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1;
    normal[i * 3] = nx / l; normal[i * 3 + 1] = ny / l; normal[i * 3 + 2] = nz / l;
    part[i] = prt[v];
    tone[i] = ton[v] / 255;
  }
  return { position, normal, part, tone, radius, triangles: nI / 3 };
}

async function fetchArrayBuffer(url) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return r.arrayBuffer();
}

const _state = new Map();
let _loading = null;

/** Stan rodzaju: 'loading' | 'ready' | 'failed' | undefined (nie wczytywany). */
export function fighterModelState(kind) { return _state.get(kind); }

/**
 * Wczytuje modele wszystkich rodzajów z FIGHTER_MODEL_KINDS i FIGHTER_MODEL_KINDS_MARS i rejestruje je jako bryły rodzajów (raz — kolejne
 * wywołania: ta sama obietnica). Nie odrzuca: błąd pliku = ostrzeżenie, rodzaj zostaje na bryle zastępczej.
 */
export function loadFighterModels({ fetchFn = fetchArrayBuffer, enabled = true, register = registerFighterGeometry } = {}) {
  if (_loading) return _loading;
  if (!enabled) { _loading = Promise.resolve({ files: [], disabled: true }); return _loading; }
  for (const k of WSZYSTKIE) _state.set(k, 'loading');
  _loading = Promise.all(WSZYSTKIE.map(async (kind) => {
    try {
      const data = parseFighterModel(await fetchFn(fighterModelUrl(kind)));
      register(kind, () => data);
      _state.set(kind, 'ready');
      return { kind, ok: true, triangles: data.triangles };
    } catch (err) {
      _state.set(kind, 'failed');
      console.warn(`[myśliwce 3D] model ${kind}: ${err?.message || err} — bryła zastępcza`);
      return { kind, ok: false };
    }
  })).then((files) => ({ files }));
  return _loading;
}

/** Testy: zapomina stan wczytania (rejestru brył nie cofa). */
export function resetFighterModels() { _state.clear(); _loading = null; }
