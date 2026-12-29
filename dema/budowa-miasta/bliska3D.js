// Budowa miasta — POZIOM „Z BLISKA” budynków (2026-12-08: elementy pierzei klas n i w, `lz-pz-<L>-<n|w>` → `…-b`;
// lista `MODELE_Z_BLISKA` w `katalogBudowy.js`).
// Skorupa elementu pierzei (`lz-pz-…`, 0,2–1,9 tys. trójkątów, tekstury 1024²) ma cały detal źródła rzucony na płaskie ściany —
// z bliska (zoom builderа do 9 px/m) widać smugi i zlane neony. Model „z bliska” jest z TEGO SAMEGO źródła generatora, ale
// z prawdziwą geometrią tego, co daje sylwetkę (attyki z rurami neonów, szyldy i tablice, daszek i witryny cokołu, urządzenia
// na dachu, anteny), i z teksturami 2048² wypieczonymi krótkimi promieniami (`.tmp/blender/miasto-ccg/wypiek_bliska.py`,
// README tam). Rzut, front i pola `luk` jak w skorupie, bryła cięta co 4 m — ta sama partia gięta (`materialCcg(…, { giecie })`).
//
// POZIOM jest globalny z zoomu (kamera ortograficzna — każdy budynek ma na ekranie tę samą skalę; wzór: lasy w `lasy3D.js`):
// skorupa poniżej progu, model „z bliska” od progu (`POZIOM_BLISKA`, px urządzenia na metr, z histerezą). Oba poziomy są
// partiami z tym samym rekordem instancji — przełączenie to `visible` dwóch siatek (bez nowego pipeline'u, oba rozgrzane).
// Model „z bliska” NIE jest w spisie `lz/spis.json` (miasto generowane i strona złożona go nie stawiają).
// Zestaw Terra Nova (`ZESTAWY_STREF` katalogu, `tn/`): skorupa `tn-pz-…` i model `tn-pz-…-b` z naszego generatora budynków —
// ten sam format i ta sama droga (`.tmp/blender/miasto-tn/wypiek_tn.py`).
import * as THREE from 'three/webgpu';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { teksturaZKtx2, bajtyTeksturySkompresowanej } from '../budynki-miasta/ktx2bc.js';
import { katalogModelu } from '../budynki-miasta/lz.js';

/**
 * Próg poziomu „z bliska” [px urządzenia na metr] z histerezą (± ułamek progu). Z pomiaru 2026-12-08 (zrzuty 1:1 skorupy
 * i modelu przy 1–8 px/m, koszt klatki): poniżej ~2 px/m różnica sylwetki ginie w pikselu (attyka 1 m = 2 px), a koszt
 * trójkątów rośnie z kwadratem odwrotności zoomu.
 */
export const POZIOM_BLISKA = Object.freeze({ prog: 2.5, histereza: 0.1 });

/**
 * Trzeci poziom budowli tn-1, „tuż przy”: osobny plik `<nazwa>-blisko.glb` (`blisko` w JSON-ie modelu) z łukami bez kantów, fazami krawędzi,
 * poręczami i śrubami. Plik wczytuje się dopiero od `wczytaj` px/m, siatka rysuje się od `prog`. `mb` — najwięcej pamięci wierzchołków
 * tego poziomu na karcie: powyżej oddaje miejsce model, którego najdawniej nie było widać z bliska.
 */
export const POZIOM_TUZ = Object.freeze({ prog: 10, wczytaj: 6, histereza: 0.1, mb: 200 });
/** Progi jednego modelu: własny `prog` z JSON-a (domy stoją gęsto, więc przełączają się później) albo wspólne. */
export const progiTuz = (b) => (b?.prog ? Object.freeze({ ...POZIOM_TUZ, prog: b.prog, wczytaj: b.prog * 0.65 }) : POZIOM_TUZ);

/** Czy poziom „z bliska” przy `pxNaM` (px urządzenia na metr), gdy poprzednio był `poprz` (histereza). */
export function poziomBliska(pxNaM, poprz, N = POZIOM_BLISKA) {
  return pxNaM >= N.prog * (poprz ? 1 - N.histereza : 1 + N.histereza);
}

const _tekstury = new Map();       // `${nazwa}|${albedo}` → { albedo, emisja, orm }

/**
 * Wczytuje model „z bliska”: { raport, gltf, tekstury } — tekstury KTX2 jak `wczytajCcg` (`ccg.js`: albedo i emisja sRGB,
 * ORM liniowo, clamp, anizotropia 8). `albedo: 'bc1'` — wariant albedo w BC1 (`teksturyWarianty.albedoBc1`; tylko pomiar
 * A/B formatu), domyślnie plik `tekstury.albedo` (BC7).
 */
export async function wczytajBliska(nazwa, { albedo = 'bc7' } = {}) {
  const katalog = katalogModelu(nazwa);
  const odp = await fetch(`${katalog}/${nazwa}.json`);
  if (!odp.ok) throw new Error(`brak raportu ${katalog}/${nazwa}.json (HTTP ${odp.status})`);
  const raport = await odp.json();
  const gltf = await new GLTFLoader().loadAsync(`${katalog}/${nazwa}.glb`);
  const klucz = `${nazwa}|${albedo}`;
  if (!_tekstury.has(klucz)) {
    const jedna = async (wpis, srgb) => {
      if (!wpis?.plik) throw new Error(`${nazwa}: brak wpisu tekstury w raporcie`);
      const o = await fetch(`${katalog}/${wpis.plik}`);
      if (!o.ok) throw new Error(`tekstura ${wpis.plik}: HTTP ${o.status}`);
      const t = await teksturaZKtx2(await o.arrayBuffer());
      t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
      t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
      t.anisotropy = 8;
      t.name = wpis.plik;
      t.needsUpdate = true;
      return t;
    };
    const wAlb = albedo === 'bc1' && raport.teksturyWarianty?.albedoBc1 ? raport.teksturyWarianty.albedoBc1 : raport.tekstury?.albedo;
    const [a, e, o] = await Promise.all([jedna(wAlb, true), jedna(raport.tekstury?.emisja, true), jedna(raport.tekstury?.orm, false)]);
    _tekstury.set(klucz, { albedo: a, emisja: e, orm: o });
  }
  return { raport, gltf, tekstury: _tekstury.get(klucz) };
}

/** Pamięć tekstur modeli „z bliska” na karcie [MB]. */
export function pamiecTeksturBliska() {
  let b = 0;
  for (const t of _tekstury.values()) for (const x of [t.albedo, t.emisja, t.orm]) b += bajtyTeksturySkompresowanej(x);
  return +(b / 1048576).toFixed(2);
}
