// ZESTAW WIEŻ: wczytanie `assets/terra-nova/wieze21/wieze21.json` i jego plików (robią je generatory z `scripts/blender/wieze21/` i `scripts/wieze21-gry.mjs`).
// Format siatek jest ten sam co w zestawie lewej strony (`../lewa21/zestaw.js`): `poziom0…2`, `linie0…2`, barwa z kodem powierzchni w alfie, U = łuna / 4,
// a w liniach U = pół szerokości pasa / 8 m. Wymiary są w metrach, zero i osie każdej części opisuje `czesci.js`.
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { siatkaZGeometrii } from '../lewa21/zestaw.js';

// AGENT: adres jako szablon z `import.meta.url` w jednym wyrażeniu: tak rozpoznaje go Vite i pakuje cały katalog do wydania.
const adres = (n) => new URL(`../../../assets/terra-nova/wieze21/${n}`, import.meta.url);
async function plik(n) { const r = await fetch(adres(n)); if (!r.ok) throw new Error(`wieze21: ${n} ${r.status}`); return r; }
async function siatki(n) {
  const { scene } = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(await (await plik(n)).arrayBuffer(), ''), w = {};
  scene.traverse((m) => { if (m.isMesh) { w[m.name] = siatkaZGeometrii(m.geometry); m.material.dispose(); } }); return w;
}
const nazwa = (w, domyslna) => (typeof w === 'string' ? w : w?.siatka) ?? domyslna;

/** → { opis, modele: Map(id → { id, poziomy: [siatka | null × 3], linie: [siatka | null × 3] }) }. Pusty poziom (jarzmo z daleka) zostaje pusty: część wtedy znika. */
export async function wczytajZestawWiez() {
  await MeshoptDecoder.ready; const opis = await (await plik('wieze21.json')).json(), wpisy = Object.entries(opis.moduly ?? opis.modele ?? {}), S = new Map(), modele = new Map();
  await Promise.all([...new Set(wpisy.flatMap(([, o]) => o.poziomy.map((w) => w.plik ?? o.plik)))].map(async (n) => { S.set(n, await siatki(n)); }));
  for (const [id, o] of wpisy) {
    const m = { id, poziomy: [null, null, null], linie: [null, null, null] };
    o.poziomy.forEach((w, i) => { const nr = w.nr ?? w.poziom ?? i; m.poziomy[nr] = S.get(w.plik ?? o.plik)[nazwa(w, 'poziom' + nr)] ?? null; });
    (o.linie ?? []).forEach((w, i) => { const nr = w.poziom ?? w.nr ?? i; m.linie[nr] = S.get(w.plik ?? o.plik ?? o.poziomy[0].plik)[nazwa(w, 'linie' + nr)] ?? null; });
    if (!m.poziomy[0]) throw new Error(`wieze21: ${id} bez pełnego modelu`); modele.set(id, m);
  }
  return { opis, modele };
}
