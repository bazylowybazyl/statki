// ŚWIATŁO POŻARÓW w mieście na planecie — siatka świateł gry (`src/3d/fx/lightGrid.js`), ta sama droga, którą na planety świecą wybuchy
// i strzały (`src/3d/swiatloWalki.js`, `dema/planeta-seamless/walkaTSL.js`). Grunt, trawa i drzewa mają gotowy odbiór, a materiały miasta
// dostają go w `owin` gospodarza (`naMiescie`). Bez pożaru człon się nie liczy.
//
// AGENT: `swiatloPozarow` musi powstać przed pierwszym rysunkiem planety, bo wpina się w jej materiały (`uniformy.walka`).
import { Vector3 } from 'three/webgpu';
import { cameraWorldMatrix, normalWorld, positionView, uniform, vec4 } from 'three/tsl';
import { natezenieWalki } from '../../src/3d/swiatloWalki.js';
import { MOC_WALKI, walkaPlanety } from '../planeta-seamless/walkaTSL.js';

/** Barwa światła ognia i ile światła wraca od otoczenia na ścianę odwróconą od niego. */
const BARWA = [1, 0.43, 0.13], ODBITE = 0.075;

/** `core` — Core3D z siatką świateł, `planeta` — scena planety przed pierwszym rysunkiem, `kamera` — jej kamera. */
export function swiatloPozarow({ core, planeta, kamera }) {
  const grid = core.fx?.grid;
  if (!grid) return null;
  const walka = planeta.uniformy.walka = walkaPlanety(grid, planeta.uniformy, null), moc = uniform(0), oko = new Vector3(), q = new Vector3();
  const rosliny = [planeta.trawaNowa, planeta.lasNowy].filter(o => o?.swiatlo);
  let zrodlo = null, macierz = null, noc = null, bylo = false;
  const krok = {
    name: 'Światło pożarów miasta',
    warm(ctx) { for (const r of rosliny) r.swiatlo.warm(ctx); },
    /** Po krokach planety: kernele światła czytają drzewa i kępy wybrane w tej klatce. */
    update(ctx) {
      const lista = zrodlo?.() ?? null, jest = !!lista?.length;
      if (!jest && !bylo) return;
      bylo = jest;
      oko.setFromMatrixPosition(kamera.matrixWorld);
      grid.begin(oko.x, oko.y);
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      if (jest) for (const s of lista) {
        q.set(s.x, s.y, s.z + 2).applyMatrix4(macierz);
        const x = q.x - oko.x, y = q.y - oko.y;
        grid.add(x, y, q.z, s.r, BARWA[0] * s.moc, BARWA[1] * s.moc, BARWA[2] * s.moc);
        x0 = Math.min(x0, x - s.r); y0 = Math.min(y0, y - s.r); x1 = Math.max(x1, x + s.r); y1 = Math.max(y1, y + s.r);
      }
      if (jest) grid.build(x0, y0, x1, y1); else grid.build(-1, -1, 1, 1);
      moc.value = Number(jest);
      // Gotową barwę planety mnoży nocą światło księżyca, a ogień świeci sam.
      MOC_WALKI.value = jest ? 3 / (noc.x + noc.y + noc.z) : 0;
      const swieci = walka.wKernelu(oko);
      for (const r of rosliny) r.swiatlo.update(ctx, swieci);
    }
  };
  MOC_WALKI.value = 0;
  return {
    krok,
    /** Światło pożarów na materiale miasta: `barwa` — barwa powierzchni bez światła. Wołać w `Fn` wyjścia materiału. */
    naMiescie: barwa => barwa.mul(natezenieWalki(grid, { N: normalWorld, rel: cameraWorldMatrix.mul(vec4(positionView, 0)).xyz, moc, odbite: ODBITE })),
    /** `lista()` — światła { x, y, z, r, moc } w metrach miasta (`ogienMiasta.swiatla`), `doSceny` — macierz grupy miasta, `mnoznikNocy` — Vector3. */
    podlacz(lista, doSceny, mnoznikNocy) { zrodlo = lista; macierz = doSceny; noc = mnoznikNocy; }
  };
}
