// DOK OKRĘTU — ZESPOŁY: części zestawu (`assets/terra-nova/dok21/dok21.glb`, buduje je `scripts/blender/dok21/zestaw.py`) złożone w siatki, które rysują
// się jednym poleceniem. Zespół to lista części, każda na własnej KOŚCI. Macierz kości leży we wspólnym buforze, a egzemplarz zna tylko jego początek
// (`iDok.x`), więc wszystkie zespoły mają jeden materiał i jeden pipeline.
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const WYSIEGNIK = ['wozek', 'tuba0', 'tuba1', 'tuba2', 'tuba3'];
/** Części po kolei = kości 0, 1, 2… `ile` — najwięcej egzemplarzy naraz. */
export const ZESPOLY = Object.freeze({
  szyna: { czesci: ['szyna'], ile: 104 },
  uchwyt: { czesci: [...WYSIEGNIK, 'glowica', 'lapa', 'lapa'], ile: 12 },
  ramie: { czesci: [...WYSIEGNIK, 'bark', 'ramie1', 'ramie2', 'nadgarstek', 'palnik'], ile: 12 },
  paliwo: { czesci: [...WYSIEGNIK, 'bark', 'ramie1', 'ramie2', 'nadgarstek', 'zlacze'], ile: 4 },
  podajnik: { czesci: ['podajnik'], ile: 32 },
  dron: { czesci: ['dron'], ile: 72 },
  barka: { czesci: ['barka'], ile: 1 },
  loze: { czesci: ['loze'], ile: 32 },
  kaseta: { czesci: ['kaseta'], ile: 32 }
});
/** Ile kości ma cały zestaw. */
export const KOSCI = Object.values(ZESPOLY).reduce((s, z) => s + z.czesci.length * z.ile, 0);

/** Plik zestawu → Map(część → { poz, nor, kol, ind }). W testach `fetch` podstawia odczyt z dysku. */
export async function wczytajCzesci() {
  const r = await fetch(new URL('../../../assets/terra-nova/dok21/dok21.glb', import.meta.url));
  if (!r.ok) throw new Error('dok21.glb ' + r.status);
  const { scene } = await new GLTFLoader().parseAsync(await r.arrayBuffer(), ''), wyn = new Map();
  scene.traverse((m) => { if (m.isMesh) { const g = m.geometry, A = g.attributes; if (A.color?.itemSize !== 4) throw new Error('dok21: część bez kodu powierzchni ' + m.name); wyn.set(m.name, { poz: A.position, nor: A.normal, kol: A.color, ind: g.index }); m.material.dispose(); } });
  return wyn;
}

/** Siatka zespołu: pozycja, normalna z numerem kości w czwartej składowej (kość / 16) i barwa z kodem powierzchni w alfie. */
export function zlozZespol(czesci, nazwy) {
  let nv = 0, ni = 0;
  for (const n of nazwy) { const c = czesci.get(n); if (!c) throw new Error('dok21: brak części ' + n); nv += c.poz.count; ni += c.ind ? c.ind.count : c.poz.count; }
  const poz = new Float32Array(nv * 3), nor = new Int16Array(nv * 4), kol = new Uint16Array(nv * 4), ind = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni);
  let v = 0, k = 0, r = 0;
  nazwy.forEach((n, kosc) => {
    const c = czesci.get(n), od = v;
    for (let i = 0; i < c.poz.count; i++, v++) {
      const x = c.poz.getX(i), y = c.poz.getY(i), z = c.poz.getZ(i);
      poz[v * 3] = x; poz[v * 3 + 1] = y; poz[v * 3 + 2] = z; r = Math.max(r, x * x + y * y + z * z);
      nor[v * 4] = Math.round(c.nor.getX(i) * 32767); nor[v * 4 + 1] = Math.round(c.nor.getY(i) * 32767); nor[v * 4 + 2] = Math.round(c.nor.getZ(i) * 32767); nor[v * 4 + 3] = Math.round(kosc / 16 * 32767);
      kol[v * 4] = Math.round(Math.min(1, c.kol.getX(i)) * 65535); kol[v * 4 + 1] = Math.round(Math.min(1, c.kol.getY(i)) * 65535); kol[v * 4 + 2] = Math.round(Math.min(1, c.kol.getZ(i)) * 65535); kol[v * 4 + 3] = Math.round(c.kol.getW(i) * 65535);
    }
    const m = c.ind ? c.ind.count : c.poz.count;
    for (let i = 0; i < m; i++) ind[k++] = od + (c.ind ? c.ind.getX(i) : i);
  });
  return { poz, nor, kol, ind, trojkaty: ni / 3, promien: Math.sqrt(r) };
}
