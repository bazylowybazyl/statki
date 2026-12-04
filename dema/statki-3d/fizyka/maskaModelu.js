// Generator statków 3D — fizyka okrętu: MASKA Z GEOMETRII MODELU i WSPÓLNE OKNO dwóch okrętów (moduł czysty: bez three,
// bez DOM, bez silnika).
//
// Scena `frachtowiec` (strona dema, `?scena=frachtowiec`): okręt 2 to model GLB inny niż okręt 1. Shader żywych zniszczeń
// zna JEDNĄ siatkę komórek (`materialy.ustawSiatkeKomorek` — uniformy X0, Y0, cs, nx, ny), a okręty dzielą bufor stanu
// komórek (`baza` drugiego = nx · ny), więc oba okręty tej sceny liczą się na WSPÓLNYM OKNIE maski: suma okna pancernika
// (`MASKA_PANCERNIKA`) i obrysu drugiego modelu z zapasem, boki — wielokrotności komórki, linie siatki w tych samych
// miejscach co w oknie pancernika (komórki pancernika są te same co w innych scenach). Każdy okręt ma w tym oknie własną
// maskę: pancernik — rzut brył (`maskaPancernikaWOknie`, cialo.js), model — rzut z góry WSZYSTKICH trójkątów geometrii
// (`maskaModelu`), domknięty i poszerzony jak obrys zderzeń pancernika (`obrysZderzen`, siatka.js).
import { KOMORKA_PX, MASKA_PANCERNIKA, obrysZderzen } from './siatka.js';

/**
 * Obrys zderzeń modelu z Blendera: rzut z góry to już prawdziwy obrys płyt (okap pancernika — 8 j. — nadrabiał płyty,
 * których bryły generatora nie mają), więc okap tylko na zaokrąglenie rastra; domknięcie skleja szczeliny węższe niż
 * 2 · 8 j. (kratownica, poręcze, zaciski między kontenerami) — puste miejsce na kontener (54 × 33 j.) zostaje dziurą.
 */
export const OBRYS_MODELU = Object.freeze({ domkniecie: 8, okap: 2 });

/**
 * Wspólne okno maski: okno `bazowe` (np. `MASKA_PANCERNIKA`) poszerzone tak, by objęło pudło `pudlo` (j. okrętu) z
 * zapasem `zapas` j. z każdej strony; przyrosty — całe komórki (linie siatki zostają na swoich miejscach).
 * @param {{ x0: number, yGora: number, szer: number, wys: number }} bazowe
 * @param {{ min: number[], max: number[] }} pudlo
 */
export function oknoWspolne(bazowe, pudlo, zapas = 30, komorkaPx = KOMORKA_PX) {
  const cs = komorkaPx;
  const przyrost = (d) => (d > 0 ? Math.ceil(d / cs - 1e-9) : 0);
  const lewo = przyrost(bazowe.x0 - (pudlo.min[0] - zapas));
  const prawo = przyrost(pudlo.max[0] + zapas - (bazowe.x0 + bazowe.szer));
  const gora = przyrost(pudlo.max[1] + zapas - bazowe.yGora);
  const dol = przyrost((bazowe.yGora - bazowe.wys) - (pudlo.min[1] - zapas));
  return Object.freeze({
    x0: bazowe.x0 - lewo * cs, yGora: bazowe.yGora + gora * cs,
    szer: bazowe.szer + (lewo + prawo) * cs, wys: bazowe.wys + (gora + dol) * cs,
  });
}

/**
 * Okno maski pary okrętów BEZ pancernika (tryb pary strony, `dema/statki-3d/okrety.js`): najmniejsze okno obejmujące
 * wszystkie pudła `pudla` (j. okrętu, każdy okręt w swoim układzie) z zapasem `zapas` j., o bokach z całych komórek i
 * liniach siatki na miejscach okna `wzor` (domyślnie okna pancernika — każda para ma linie siatki w tych samych
 * miejscach). Nie mniejsze niż 4 × 2 komórki (`ukladSiatki`).
 * @param {{ min: number[], max: number[] }[]} pudla
 */
export function oknoPudel(pudla, zapas = 30, komorkaPx = KOMORKA_PX, wzor = MASKA_PANCERNIKA) {
  const cs = komorkaPx;
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (const p of pudla || []) {
    if (!p || !Array.isArray(p.min) || !Array.isArray(p.max)) continue;
    if (p.min[0] < x0) x0 = p.min[0]; if (p.max[0] > x1) x1 = p.max[0];
    if (p.min[1] < y0) y0 = p.min[1]; if (p.max[1] > y1) y1 = p.max[1];
  }
  if (!(x1 >= x0) || !(y1 >= y0)) return wzor;
  const lewo = wzor.x0 + Math.floor((x0 - zapas - wzor.x0) / cs + 1e-9) * cs;
  let prawo = wzor.x0 + Math.ceil((x1 + zapas - wzor.x0) / cs - 1e-9) * cs;
  const gora = wzor.yGora + Math.ceil((y1 + zapas - wzor.yGora) / cs - 1e-9) * cs;
  let dol = wzor.yGora + Math.floor((y0 - zapas - wzor.yGora) / cs + 1e-9) * cs;
  if (prawo - lewo < 4 * cs) prawo = lewo + 4 * cs;
  if (gora - dol < 2 * cs) dol = gora - 2 * cs;
  return Object.freeze({ x0: lewo, yGora: gora, szer: prawo - lewo, wys: gora - dol });
}

/**
 * Maska rzutu z góry geometrii okrętu (`OkretDane.czesci`: pos / idx w układzie okrętu, 1 px = 1 j.): piksel należy do
 * rzutu, gdy jego środek leży w rzucie XY któregoś trójkąta; potem obrys zderzeń (`obrysZderzen`). Obraz RGBA jak
 * `maskaRzutu` (wiersz 0 = lewa burta, +Y) — wejście `HullBodies.createHull`.
 * @param {{ czesci: { pos: Float32Array, idx: ArrayLike<number> }[] }} dane
 * @param {{ x0: number, yGora: number, szer: number, wys: number }} okno
 * @param {{ domkniecie: number, okap: number }} [obrys]
 * @returns {{ width: number, height: number, data: Uint8ClampedArray, pikseleRzutu: number }}
 */
export function maskaModelu(dane, okno, obrys = OBRYS_MODELU) {
  const W = okno.szer, H = okno.wys, data = new Uint8ClampedArray(W * H * 4);
  const x0 = okno.x0, yG = okno.yGora;
  let rzut = 0;
  const pisz = (px, py) => {
    const o = (py * W + px) * 4;
    if (data[o + 3]) return;
    data[o] = 140; data[o + 1] = 150; data[o + 2] = 160; data[o + 3] = 255;
    rzut++;
  };
  for (const c of dane?.czesci || []) {
    if (!c || !c.pos || !c.idx) continue;
    const P = c.pos, I = c.idx;
    for (let t = 0; t + 2 < I.length; t += 3) {
      // piksele okna: u = x − x0 (kolumna), v = yGóra − y (wiersz); środek piksela (u + ½, v + ½)
      const a = I[t] * 3, b = I[t + 1] * 3, d = I[t + 2] * 3;
      const ax = P[a] - x0, ay = yG - P[a + 1], bx = P[b] - x0, by = yG - P[b + 1], cx = P[d] - x0, cy = yG - P[d + 1];
      if (!(Number.isFinite(ax) && Number.isFinite(ay) && Number.isFinite(bx) && Number.isFinite(by) && Number.isFinite(cx) && Number.isFinite(cy))) continue;
      const pole = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay);
      let u0 = Math.floor(Math.min(ax, bx, cx) - 0.5), u1 = Math.ceil(Math.max(ax, bx, cx) - 0.5);
      let v0 = Math.floor(Math.min(ay, by, cy) - 0.5), v1 = Math.ceil(Math.max(ay, by, cy) - 0.5);
      if (u0 < 0) u0 = 0; if (v0 < 0) v0 = 0; if (u1 > W - 1) u1 = W - 1; if (v1 > H - 1) v1 = H - 1;
      if (u0 > u1 || v0 > v1) continue;
      if (Math.abs(pole) < 1e-9) continue;          // ściana pionowa widziana z góry — rzut bez pola (krawędź łapią sąsiednie ściany)
      const sg = pole > 0 ? 1 : -1;
      for (let v = v0; v <= v1; v++) {
        const py = v + 0.5;
        for (let u = u0; u <= u1; u++) {
          const px = u + 0.5;
          const w0 = ((bx - ax) * (py - ay) - (px - ax) * (by - ay)) * sg;
          if (w0 < 0) continue;
          const w1 = ((cx - bx) * (py - by) - (px - bx) * (cy - by)) * sg;
          if (w1 < 0) continue;
          const w2 = ((ax - cx) * (py - cy) - (px - cx) * (ay - cy)) * sg;
          if (w2 < 0) continue;
          pisz(u, v);
        }
      }
    }
  }
  const m = obrysZderzen({ width: W, height: H, data }, obrys.domkniecie, obrys.okap);
  m.pikseleRzutu = rzut;
  return m;
}

/** Zasięg szablonu ciała (`cialo.siatka`, `cialo.szablon`) w układzie okrętu: brzegi skrajnych komórek [j.]. */
export function zasiegSzablonu(cialo) {
  const s = cialo.siatka, sz = cialo.szablon;
  let ix0 = Infinity, ix1 = -Infinity, iy0 = Infinity, iy1 = -Infinity;
  for (let k = 0; k < sz.length; k++) {
    if (!sz[k]) continue;
    const ix = k % s.nx, iy = (k - ix) / s.nx;
    if (ix < ix0) ix0 = ix; if (ix > ix1) ix1 = ix;
    if (iy < iy0) iy0 = iy; if (iy > iy1) iy1 = iy;
  }
  if (!(ix1 >= ix0)) return { x0: 0, x1: 0, y0: 0, y1: 0 };
  return { x0: s.X0 + ix0 * s.cs, x1: s.X0 + (ix1 + 1) * s.cs, y0: s.Y0 + iy0 * s.cs, y1: s.Y0 + (iy1 + 1) * s.cs };
}

/** Największy zapas tabeli najbliższych komórek (≤ `zMax`), przy którym (nx + 2z)(ny + 2z) ≤ `limit` (bufor shadera). */
export function zapasTabeli(s, limit, zMax = 12) {
  for (let z = zMax; z >= 0; z--) if ((s.nx + 2 * z) * (s.ny + 2 * z) <= limit) return z;
  return -1;
}
