// Generator statków 3D — fizyka okrętu: SPRAWDZENIE PRZYPIĘCIA OBRAZU BRYŁY 3D (moduł czysty: bez three, bez DOM).
//
// Niezależne przeliczenie tego, co rysuje shader bryły (`wezlyZywe3D` w `obraz/materialy.js`): wierzchołek należy do komórki
// kratownicy 3D swojego kawałka (kotwica `kotwicaWierzcholka3`: kolumna z płaskiego przypięcia, wysokość ze środka
// kawałka), jest widoczny, gdy ta komórka należy do ciała siatki,
// a siatka rysuje tylko swój zakres trójkątów (`drawRange`). Do harnessu (`__statki3d.fizyka.sprawdz()`), nie do pętli
// klatki (przegląda wszystkie trójkąty).
//
//   sprawdzBryly({ st, siatki, tablica, ind, kotwicaWierzcholka3, komorka3, rama, ciala })
//     st       StanBryly (`fizyka/bryla.js`)
//     siatki   [{ zrodlo, cialo, widoczna, idx, start, count (zakres w indeksach), pos(v) → [x,y,z], kaw(v) → [x,y,z],
//                kom(v) → komórka płaskiego przypięcia (aKomorka),
//                macierz: number[16] (kolumnami) }]
//     tablica  bufor stanu komórek bryły wysłany do shadera (16 liczb na komórkę)
//     rama     { c, s, tx, ty } — świat dema → rama obrazu
//     ciala    [{ nr, wezly(cb(ix, iy, iz, X, Y, Z)) }] — żywe węzły ciała w świecie dema wprost z silnika
//
// Raport (liczby trójkątów):
//   buforZgodny / buforRoznice   bufor shadera = mapa komórek stanu
//   rozjechane              trójkąty, których wierzchołki mają różne kotwice (kawałek zwinąłby się tylko w części)
//   ukryteNadZywa           trójkąty komórki żywego ciała k, których nie rysuje żadna widoczna siatka ciała k (ma być 0)
//   rysowane, zwiniete      trójkąty w zakresach widocznych siatek: rysowane (komórka = ciało siatki) i zwinięte
//   widoczneNadMartwa       rysowane trójkąty nad komórką martwą albo cudzą (z definicji reguły — ma być 0)
//   wystaja, wystajaMax     rysowane trójkąty z wierzchołkiem nad komórką szablonu innego ciała albo martwą (brzeg
//                           kawałka — w obrazie ścina go poszarpany brzeg fragmentu), najgłębiej [j.]
//   poza                    błąd położenia obrazu ciał względem węzłów silnika [j.] (max), wgniecenie max
//   nan                     pozy, wgniecenia, macierze nieskończone
export function sprawdzBryly({ st, siatki, tablica, ind, kotwicaWierzcholka3, komorka3, rama, ciala }) {
  const N = st.N;
  const r = {
    buforZgodny: true, buforRoznice: 0, trojkaty: 0, rozjechane: 0, ukryteNadZywa: 0, rysowane: 0, zwiniete: 0,
    widoczneNadMartwa: 0, wystaja: 0, wystajaMax: 0,
    poza: { maxBlad: 0, maxWgniecenie: 0, wezly: 0, cialaBezObrazu: [] }, nan: 0, ciala: st.liczbaCial,
  };
  for (let k = 0; k < N; k++) if (tablica[k * 16] !== st.cialo[k]) { r.buforZgodny = false; r.buforRoznice++; }
  for (let i = 0; i < st.przesun.length; i++) if (!Number.isFinite(st.przesun[i])) r.nan++;
  for (let k = 0; k < st.liczbaCial; k++) {
    const q = st.ciala[k];
    if (!q.zywe) continue;
    for (const v of [q.tx, q.ty, q.tz, q.qx, q.qy, q.qz, q.qw]) if (!Number.isFinite(v)) r.nan++;
  }
  // siatki rysujące ciało: `${zrodlo}|${cialo}` → siatka (widoczna)
  const rysuje = new Map();
  for (const m of siatki) if (m.widoczna) rysuje.set(`${m.zrodlo}|${m.cialo}`, m);
  const kotW = (m, v) => { const p = m.kaw(v); return kotwicaWierzcholka3(st, ind, Math.round(m.kom(v)), p[0], p[1], p[2]); };
  for (const m of siatki) {
    if (m.macierz) for (const v of m.macierz) if (!Number.isFinite(v)) r.nan++;
    const I = m.idx, nT = Math.floor(I.length / 3), oryginal = m.cialo === 0;
    const t0 = Math.floor(m.start / 3), t1 = Math.min(nT, Math.floor((m.start + m.count) / 3));
    if (oryginal) {
      // wszystkie trójkąty siatki: przypięcie i pokrycie żywych komórek przez siatki ich ciał
      for (let t = 0; t < nT; t++) {
        r.trojkaty++;
        const ka = kotW(m, I[t * 3]), kb = kotW(m, I[t * 3 + 1]), kc = kotW(m, I[t * 3 + 2]);
        if (ka !== kb || kb !== kc) { r.rozjechane++; continue; }
        if (ka < 0) continue;
        const kod = st.cialo[ka];
        if (kod < 0) continue;
        const kto = rysuje.get(`${m.zrodlo}|${kod}`);
        if (!kto) { r.ukryteNadZywa++; continue; }
        const s0 = Math.floor(kto.start / 3), s1 = Math.floor((kto.start + kto.count) / 3);
        if (t < s0 || t >= s1) r.ukryteNadZywa++;
      }
    }
    if (!m.widoczna) continue;
    for (let t = t0; t < t1; t++) {
      const a = I[t * 3];
      const ka = kotW(m, a);
      const kod = ka >= 0 ? st.cialo[ka] : null;
      if (kod !== m.cialo) { r.zwiniete++; continue; }
      r.rysowane++;
      if (!(kod >= 0)) r.widoczneNadMartwa++;
      // drzazgi: wierzchołek nad komórką szablonu innego ciała albo martwą
      let gl = 0;
      for (let j = 0; j < 3; j++) {
        const p = m.pos(I[t * 3 + j]);
        const kp = komorka3(st, p[0], p[1], p[2]);
        if (kp < 0 || kp === ka || st.cialo[kp] === -2 || st.cialo[kp] === m.cialo) continue;
        const nxy = st.nx * st.ny, iz = Math.floor(ka / nxy), rr = ka - iz * nxy, iy = Math.floor(rr / st.nx), ix = rr - iy * st.nx;
        const x0 = st.X0 + ix * st.cs, y0 = st.Y0 + iy * st.cs, z0 = st.Z0 + iz * st.cs;
        const dx = p[0] < x0 ? x0 - p[0] : p[0] > x0 + st.cs ? p[0] - x0 - st.cs : 0;
        const dy = p[1] < y0 ? y0 - p[1] : p[1] > y0 + st.cs ? p[1] - y0 - st.cs : 0;
        const dz = p[2] < z0 ? z0 - p[2] : p[2] > z0 + st.cs ? p[2] - z0 - st.cs : 0;
        const d = Math.sqrt(dx * dx + dy * dy + dz * dz);
        if (d > gl) gl = d;
      }
      if (gl > 0.5) { r.wystaja++; if (gl > r.wystajaMax) r.wystajaMax = gl; }
    }
  }
  // pozy: obraz środka komórki (+ wgniecenie) w ramie obrazu ↔ węzeł silnika przeniesiony do ramy
  const R = rama || { c: 1, s: 0, tx: 0, ty: 0 };
  const macierzCiala = new Map();
  for (const m of siatki) if (m.widoczna && !macierzCiala.has(m.cialo)) macierzCiala.set(m.cialo, m.macierz);
  for (const q of ciala) {
    if (!st.ciala[q.nr] || !st.ciala[q.nr].zywe) continue;
    if (!macierzCiala.has(q.nr)) { r.poza.cialaBezObrazu.push(q.nr); continue; }
    const M = macierzCiala.get(q.nr);
    q.wezly((ix, iy, iz, X, Y, Z) => {
      const c = ix + iy * st.nx + iz * st.nx * st.ny;
      const px = st.X0 + (ix + 0.5) * st.cs + st.przesun[c * 3];
      const py = st.Y0 + (iy + 0.5) * st.cs + st.przesun[c * 3 + 1];
      const pz = st.Z0 + (iz + 0.5) * st.cs + st.przesun[c * 3 + 2];
      const wg = Math.sqrt(st.przesun[c * 3] ** 2 + st.przesun[c * 3 + 1] ** 2 + st.przesun[c * 3 + 2] ** 2);
      if (wg > r.poza.maxWgniecenie) r.poza.maxWgniecenie = wg;
      const ox = M[0] * px + M[4] * py + M[8] * pz + M[12];
      const oy = M[1] * px + M[5] * py + M[9] * pz + M[13];
      const oz = M[2] * px + M[6] * py + M[10] * pz + M[14];
      const ex = R.c * X - R.s * Y + R.tx, ey = R.s * X + R.c * Y + R.ty, ez = Z;
      const e = Math.sqrt((ox - ex) ** 2 + (oy - ey) ** 2 + (oz - ez) ** 2);
      if (!Number.isFinite(e)) r.nan++;
      else if (e > r.poza.maxBlad) r.poza.maxBlad = e;
      r.poza.wezly++;
    });
  }
  r.poza.maxBlad = +r.poza.maxBlad.toFixed(5);
  r.poza.maxWgniecenie = +r.poza.maxWgniecenie.toFixed(3);
  r.wystajaMax = +r.wystajaMax.toFixed(2);
  return r;
}
