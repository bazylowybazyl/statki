// Demo „okręt na szkielecie z płytami” — ROZSTAW DYSZ PIONOWYCH I BOCZNYCH z mapy wysokości (moduł czysty).
//
// Prośba użytkownika (12-09): „fizyka 3d sterowanie 3d. Góra dół — silniki na górze (żeby pchały w dół), silniki na
// dole (żeby pchały do góry), boczne już mamy”. Modele nie mają miejsc dysz pionowych, więc rozstaw z automatu:
// - PIONOWE: pary symetryczne (±y) na dziobie, śródokręciu i rufie, na PŁASKICH miejscach pokładu (góra, wydech w
//   górę — pchają w dół) i dna (dół, wydech w dół — pchają w górę): okno 3 × 3 komórek mapy o rozrzucie wysokości
//   ≤ `plaskie`, na poziomie pokładu stacji (30. percentyl wierzchu — wieże i mostek są wyżej) albo dna (30. percentyl
//   spodu od dołu), najbliżej punktu docelowego (połowa półszerokości kadłuba w tej stacji);
// - BOCZNE: pary na dziobie i rufie na burtach (skraj rzutu ± y, wysokość w połowie burty), wydech w bok — Q / E
//   i obrót (dziób i rufa przeciwnie).
// Wynik w układzie MODELU (rama P0 + com — jak pozycje z Blendera), żeby zapisać go w rejestrze (`modele.js`).

export const ROZSTAW = Object.freeze({
  stacjePion: [0.62, 0, -0.62],   // udział półdługości od środka (dziób +X)
  stacjeBok: [0.55, -0.55],
  okno: 0.08,                     // ± udział długości wokół stacji
  plaskie: 2.5,                   // [j.] rozrzut wysokości 3 × 3 komórek
  pokladTol: 6,                   // [j.] od poziomu pokładu / dna stacji
  promien: 12                     // [j.] promień wylotu
});

const percentyl = (a, q) => { if (!a.length) return NaN; const b = a.slice().sort((x, y) => x - y); return b[Math.min(b.length - 1, Math.floor(q * b.length))]; };

/**
 * d — dane modelu (`daneModelu`: mapa wysokości w ramie P0, com). Zwraca { pion: [{ x, y, z, nz, r }],
 * bok: [{ x, y, z, ny, r }] } w układzie modelu; nz / ny — kierunek WYDECHU (+1 / −1).
 */
export function rozstawDysz(d, o = {}) {
  const R = { ...ROZSTAW, ...o };
  const m = d.mapa, W = m.W, H = m.H, c = m.cell, com = d.com;
  const X = (ix) => m.x0 + (ix + 0.5) * c, Y = (iy) => m.y0 + (iy + 0.5) * c;
  const top = (ix, iy) => m.top[iy * W + ix], bot = (ix, iy) => m.bot[iy * W + ix];
  const ok = (ix, iy) => ix >= 0 && iy >= 0 && ix < W && iy < H && Number.isFinite(top(ix, iy));
  const x0 = m.x0, x1 = m.x0 + W * c, cx = (x0 + x1) / 2, hl = (x1 - x0) / 2;
  const doModelu = (x, y, z) => [+(x + com[0]).toFixed(1), +(y + com[1]).toFixed(1), +(z + com[2]).toFixed(1)];
  const pion = [], bok = [];
  for (const f of R.stacjePion) {
    const xs = cx + f * hl, ia = Math.max(0, Math.floor((xs - R.okno * 2 * hl - x0) / c)), ib = Math.min(W - 1, Math.ceil((xs + R.okno * 2 * hl - x0) / c));
    // półszerokość stacji i poziomy pokładu / dna
    let yMax = 0; const topy = [], boty = [];
    for (let ix = ia; ix <= ib; ix++) for (let iy = 0; iy < H; iy++) if (ok(ix, iy)) { yMax = Math.max(yMax, Math.abs(Y(iy))); topy.push(top(ix, iy)); boty.push(-bot(ix, iy)); }
    if (!topy.length) continue;
    const poklad = percentyl(topy, 0.3), dno = -percentyl(boty, 0.3);
    // para symetryczna: kandydat po stronie +y ważny, gdy jego lustro (−y) też spełnia warunki
    let luz = 1;   // druga próba: progi × 2 (spód dziobu bywa zbieżny — bez płaskiej pary przy progach podstawowych)
    const plaskieOk = (ix, iy, gora, poziom) => {
      if (ix < 1 || iy < 1 || ix >= W - 1 || iy >= H - 1) return false;
      let lo = Infinity, hi = -Infinity;
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
        if (!ok(ix + a, iy + b)) return false;
        const v = gora ? top(ix + a, iy + b) : bot(ix + a, iy + b);
        if (v < lo) lo = v; if (v > hi) hi = v;
      }
      if (hi - lo > R.plaskie * luz) return false;
      return Math.abs((gora ? top(ix, iy) : bot(ix, iy)) - poziom) <= R.pokladTol * luz;
    };
    const lustro = (iy) => Math.round((-Y(iy) - m.y0) / c - 0.5);
    for (const [gora, poziom] of [[true, poklad], [false, dno]]) {
      const ty = yMax * 0.5;
      let best = null, bd = Infinity;
      for (luz = 1; luz <= 2 && !best; luz++) for (let ix = ia + 1; ix < ib; ix++) for (let iy = 1; iy < H - 1; iy++) {
        if (Y(iy) <= c) continue;
        if (!plaskieOk(ix, iy, gora, poziom) || !plaskieOk(ix, lustro(iy), gora, poziom)) continue;
        const dd = (X(ix) - xs) ** 2 + (Y(iy) - ty) ** 2;
        if (dd < bd) { bd = dd; best = [ix, iy]; }
      }
      if (!best) continue;
      const [ix, iy] = best, im = lustro(iy);
      for (const [jy, v] of [[iy, gora ? top(ix, iy) : bot(ix, iy)], [im, gora ? top(ix, im) : bot(ix, im)]]) {
        const [x, y, z] = doModelu(X(ix), Y(jy), v);
        pion.push({ x, y, z, nz: gora ? 1 : -1, r: R.promien });
      }
    }
  }
  for (const f of R.stacjeBok) {
    const xs = cx + f * hl, ix = Math.min(W - 1, Math.max(0, Math.floor((xs - x0) / c)));
    for (const strona of [1, -1]) {
      // skraj rzutu po stronie burty w tej kolumnie
      let edge = -1;
      if (strona > 0) { for (let iy = H - 1; iy >= 0; iy--) if (ok(ix, iy)) { edge = iy; break; } }
      else { for (let iy = 0; iy < H; iy++) if (ok(ix, iy)) { edge = iy; break; } }
      if (edge < 0) continue;
      const z = (top(ix, edge) + bot(ix, edge)) / 2;
      const [x, y, zz] = doModelu(X(ix), Y(edge) + strona * c * 0.5, z);
      bok.push({ x, y, z: zz, ny: strona, r: R.promien });
    }
  }
  return { pion, bok };
}
