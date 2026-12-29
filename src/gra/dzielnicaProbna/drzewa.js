// DRZEWA PRÓBNEJ DZIELNICY: drzewa z kartek city buildera (`drzewaLiscie3D.js`), które rosną na podwórkach, skwerach i przy ulicach. Poziom szczegółu i kadr liczy moduł buildera z kamery w osiach dzielnicy.
import * as THREE from 'three/webgpu';
import { utworzDrzewaLiscie, wczytajDrzewaMiasta } from '../../../dema/budynki-miasta/drzewaLiscie3D.js';

/** Obrazy zestawu w połowie boku: drzewa ogląda się z kilkunastu metrów i dalej, a w pełnym rozmiarze ważą 60 MB na karcie. */
export async function wczytajDrzewa() {
  const z = await wczytajDrzewaMiasta(), pol = async (t) => { const o = t.image, w = o.width >> 1, h = o.height >> 1; t.image = await createImageBitmap(o, { resizeWidth: w, resizeHeight: h, resizeQuality: 'high', premultiplyAlpha: 'none', colorSpaceConversion: 'none' }); t.needsUpdate = true; }; await Promise.all(['liscie', 'imp', 'impN'].map((k) => pol(z.tekstury[k])));
  const m = z.manifest; return { ...z, manifest: { ...m, atlas: { ...m.atlas, szer: m.atlas.szer >> 1, wys: m.atlas.wys >> 1 }, impostory: { ...m.impostory, szer: m.impostory.szer >> 1, wys: m.impostory.wys >> 1 } } };
}

/** `lista` — drzewa z układu. → { siatki, materialy (do podmiany światła), ustaw(kam, wierszy), czas(s), stan }. */
export function utworzDrzewa({ zestaw, lista }) {
  const wg = new Map(); for (const d of lista) { const k = `${d.gatunek}|${+d.bor}`; if (!wg.has(k)) wg.set(k, []); wg.get(k).push(d); }
  const pusto = Array.from({ length: lista.length }, () => ({ x: 0, y: 0 })), O = utworzDrzewaLiscie({ zestaw, drzewa: pusto });      // pojemność od razu na wszystkie: większy bufor w biegu to nowa siatka
  O.ustawRekordy([...wg.values()].map((L) => { const rek = new Float32Array(8 * L.length); L.forEach((d, i) => rek.set([d.x, d.y, d.z, d.kat, d.wys, d.odcien, d.ziarno, 0], 8 * i)); return { rek, n: L.length, gatunek: L[0].gatunek, wysokosc: 1, iglaste: L[0].bor }; }));
  O.ustawBarwy(false); O.ustawWiatr(true); const siatki = O.partie.flatMap((p) => [p.meshGl, p.mesh].filter(Boolean)); for (const p of O.partie) { if (p.meshGl) p.meshGl.renderOrder = 2.4; p.mesh.renderOrder = 2.5; }
  return { siatki, U: O.U, materialy: O.materialy, ustaw: (kam, wierszy) => { O.ustawWidok(kam, wierszy); }, ukryj() { for (const s of siatki) s.visible = false; }, czas: O.czas, stan: () => O.stats() };
}
