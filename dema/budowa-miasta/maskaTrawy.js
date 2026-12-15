// Rzut nawierzchni z faktycznych trójkątów gruntu. Maska drzew ma margines kilku metrów
// przy ulicach i wyklucza całe strefy, także ich trawniki. Tu rozróżniamy chodnik i darń.
import { R } from '../../src/game/cityPlan/grunt/przekroje.js';
import { POZIOMY } from '../../src/game/cityBuilder/poziomyDrog.js';

export const BOK_MASKI = 1152, N_MASKI = 3072;
const skala = N_MASKI / BOK_MASKI;

// Przecięcia poziomej linii środków tekseli z dwiema krawędziami trójkąta.
function trojkat(dane, a, b, c, d, e, f, kod, margines = 0) {
  const y0 = Math.max(0, Math.ceil(Math.min(b, d, f)));
  const y1 = Math.min(N_MASKI, Math.ceil(Math.max(b, d, f)));
  for (let y = y0; y < y1; y++) {
    const ab = (b > y) !== (d > y);
    const x0 = ab ? a + (c - a) * (y - b) / (d - b) : c + (e - c) * (y - d) / (f - d);
    const x1 = (b > y) !== (f > y) ? a + (e - a) * (y - b) / (f - b) : c + (e - c) * (y - d) / (f - d);
    const i0 = Math.max(0, Math.ceil(Math.min(x0, x1)) - margines);
    const i1 = Math.min(N_MASKI, Math.ceil(Math.max(x0, x1)) + margines);
    if (i0 >= i1) continue;
    const r = y * N_MASKI;
    if (kod) {
      for (let x = i0; x < i1; x++) dane[r + x] = Math.min(dane[r + x], kod);
    } else {
      const koniec = Math.min(N_MASKI - 1, y + margines);
      for (let j = Math.max(0, y - margines); j <= koniec; j++) dane.fill(0, j * N_MASKI + i0, j * N_MASKI + i1);
    }
  }
}

// 255 łąka, 128 koszona zieleń na podwyższeniu, 0 inne nawierzchnie nad trawą.
// Okno przeliczane po zmianie gruntu lub przesunięciu kamery o kilkadziesiąt metrów.
export function rzutGruntu(dane, siatki, x0, y0, dzialki) {
  dane.fill(255);
  for (const m of siatki.values()) {
    if (!m.visible || m.castShadow) continue; // estakady przepuszczają trawę pod spodem
    const g = m.geometry, bb = g.boundingBox;
    const dx = m.position.x - x0, dy = m.position.y - y0;
    if (bb.max.x + dx < 0 || bb.min.x + dx > BOK_MASKI || bb.max.y + dy < 0 || bb.min.y + dy > BOK_MASKI) continue;
    const p = g.attributes.position.array, typ = g.attributes.pow.array, indeks = g.index.array;
    for (let i = 0; i < indeks.length; i += 3) {
      const rodzaj = typ[indeks[i] * 4];
      if (rodzaj === R.teren) continue;
      const a = indeks[i] * 3, b = indeks[i + 1] * 3, c = indeks[i + 2] * 3;
      // Wykop wycina roślinność, ale nad tunelem z pełnym prześwitem rośnie łąka.
      if (Math.max(p[a + 2], p[b + 2], p[c + 2]) <= -POZIOMY.przeswit) continue;
      const ax = dx + p[a], bx = dx + p[b], cx = dx + p[c];
      if (Math.max(ax, bx, cx) < 0 || Math.min(ax, bx, cx) >= BOK_MASKI) continue;
      const ay = dy + p[a + 1], by = dy + p[b + 1], cy = dy + p[c + 1];
      if (Math.max(ay, by, cy) < 0 || Math.min(ay, by, cy) >= BOK_MASKI) continue;
      // Otwarty wykop jest szerszy niż pas drogi o mur 0,6 m z obu stron (wykopyStanu).
      const wykop = Math.min(p[a + 2], p[b + 2], p[c + 2]) < -0.01;
      const koszona = !wykop && (rodzaj === R.trawnik || rodzaj === R.zielen || rodzaj === R.park);
      trojkat(dane, ax * skala - 0.5, ay * skala - 0.5, bx * skala - 0.5, by * skala - 0.5,
        cx * skala - 0.5, cy * skala - 0.5, koszona ? 128 : 0, wykop ? Math.ceil(0.6 * skala) : 0);
    }
  }
  // Osobne budowle usługowe nie mają kawałka nawierzchni w siatkach gruntu.
  if (dzialki) for (const rogi of dzialki.values()) {
    if (rogi.length !== 4) continue;
    for (let k = 1; k <= 2; k++) {
      const a = rogi[0], b = rogi[k], c = rogi[k + 1];
      trojkat(dane, (a[0] - x0) * skala - 0.5, (a[1] - y0) * skala - 0.5,
        (b[0] - x0) * skala - 0.5, (b[1] - y0) * skala - 0.5,
        (c[0] - x0) * skala - 0.5, (c[1] - y0) * skala - 0.5, 0);
    }
  }
}
