// Generator statków 3D — fizyka okrętu: SPRAWDZENIE PRZYPIĘCIA OBRAZU (moduł czysty: bez three, bez DOM).
//
// Niezależne przeliczenie tego, co rysuje shader (maska `pozycjaPrzypieta`, `obraz/materialy.js`), z danych siatek
// i stanu silnika — do weryfikacji w harnessie (`__statki3d.fizyka.sprawdz()`), nie do pętli klatki (alokuje).
//
//   sprawdzPrzypiecie({ st, siatki, tablica, s, ind, nodeWorld, ciala }) → raport
//     st       StanCiala (`fizyka/cialo.js`)
//     siatki   [{ cialo, widoczna, pos(v) → [x,y,z], kom(v) → numer komórki, idx: Uint32Array, macierz: number[16] | null }]
//              (macierz: przekształcenie siatki w ramie obrazu = ramie ciała 0; null = jednostkowa)
//     tablica  bufor stanu komórek wysłany do shadera (Float32Array; 16 liczb na komórkę — `fizyka/zgniot.js`), baza —
//              pierwsza komórka okrętu w buforze
//     rama     { c, s, tx, ty } — świat dema → rama obrazu (null — rama ciała 0)
//     s, ind   siatka komórek i indeks najbliższych (`fizyka/siatka.js`)
//     ciala    [{ nr, wezly(cb(ix, iy, X, Y)) }] — żywe węzły ciała z pozycją w świecie dema wprost z silnika
//
// Raport (liczby trójkątów):
//   buforZgodny            bufor shadera = mapa komórek stanu
//   rozjechane             trójkąty, których wierzchołki mają różne komórki (zwinąłby się tylko kawałek — rozciąganie)
//   zlaKomorka             trójkąty przypięte do innej komórki niż ta pod środkiem (w szablonie) / najbliższa (poza nim)
//   widoczneNadMartwa      rysowane trójkąty, których komórka nie należy do ciała siatki (ma być 0)
//   ukryteNadZywa          trójkąty żywej komórki, których nie rysuje żadna siatka (ma być 0)
//   wystaja                rysowane trójkąty z wierzchołkiem nad komórką szablonu, która dziś NIE należy do ciała siatki
//                          (drzazgi brzegu — wariant „komórka pod środkiem”); wystajaMax — najgłębiej [j.]
//   poza                   błąd położenia obrazu wraków / okrętu względem węzłów silnika [j.] (max), wgniecenie max
//   nan                    pozy, wgniecenia, macierze nieskończone
export function sprawdzPrzypiecie({ st, siatki, tablica, s, ind, ciala, kotwicaPunktu, komorkaPod, baza = 0, rama = null }) {
  const N = st.cialo.length;
  const r = {
    buforZgodny: true, buforRoznice: 0,
    trojkaty: 0, rozjechane: 0, zlaKomorka: 0, bezPrzypiecia: 0,
    widoczneNadMartwa: 0, ukryteNadZywa: 0, ukryteWrakPozaLimitem: 0,
    wystaja: 0, wystajaMax: 0,
    poza: { maxBlad: 0, maxWgniecenie: 0, wezly: 0, cialaBezObrazu: [] },
    nan: 0, ciala: st.liczbaCial,
  };
  for (let c = 0; c < N; c++) if (tablica[(baza + c) * 16] !== st.cialo[c]) { r.buforZgodny = false; r.buforRoznice++; }
  for (let k = 0; k < st.liczbaCial; k++) {
    const q = st.ciala[k];
    if (!q.zywe) continue;
    for (const v of [q.c, q.s, q.tx, q.ty, q.x, q.y, q.kat, q.vx, q.vy, q.w]) if (!Number.isFinite(v)) r.nan++;
  }
  for (let i = 0; i < st.przesun.length; i++) if (!Number.isFinite(st.przesun[i])) r.nan++;

  // które ciała mają widoczną siatkę (dla „ukryte nad żywą”): ciało → zbiór siatek (po indeksie oryginału)
  const rysowane = new Map();   // `${zrodlo}|${cialo}` → true
  for (const m of siatki) if (m.widoczna) rysowane.set(`${m.zrodlo}|${m.cialo}`, m);

  const komDod = (x, y) => kotwicaPunktu(s, ind, x, y);
  for (const m of siatki) {
    if (m.macierz) for (const v of m.macierz) if (!Number.isFinite(v)) r.nan++;
    const I = m.idx, nT = Math.floor(I.length / 3);
    const oryginal = m.cialo === 0;
    for (let t = 0; t < nT; t++) {
      const a = I[t * 3], b = I[t * 3 + 1], c = I[t * 3 + 2];
      const ka = m.kom(a), kb = m.kom(b), kc = m.kom(c);
      if (oryginal) r.trojkaty++;
      if (ka !== kb || kb !== kc) { if (oryginal) r.rozjechane++; continue; }
      const kod = ka >= 0 && ka < N ? st.cialo[ka] : null;
      // co rysuje shader
      const widac = m.widoczna && (ka < 0 ? m.cialo === 0 : kod === m.cialo);
      if (widac && ka >= 0 && kod !== m.cialo) r.widoczneNadMartwa++;
      if (oryginal) {
        if (ka < 0) { r.bezPrzypiecia++; continue; }
        // przypięcie: komórka pod środkiem (szablon) albo najbliższa
        const pa = m.pos(a), pb = m.pos(b), pc = m.pos(c);
        const cx = (pa[0] + pb[0] + pc[0]) / 3, cy = (pa[1] + pb[1] + pc[1]) / 3;
        if (komDod(cx, cy) !== ka) r.zlaKomorka++;
        // ukryte nad żywą: komórka żywego ciała k ≥ 0, a siatki (oryginał dla 0, kopia dla k) nie ma albo niewidoczna
        if (kod >= 0) {
          const kto = rysowane.get(`${m.zrodlo}|${kod}`);
          if (!kto) { r.ukryteNadZywa++; if (kod > 0 && !siatki.some((q) => q.zrodlo === m.zrodlo && q.cialo === kod)) r.ukryteWrakPozaLimitem++; }
        }
      }
      // drzazgi: rysowany trójkąt — wierzchołek nad komórką szablonu, która NIE należy do ciała siatki
      if (widac) {
        let gl = 0;
        for (const p of [m.pos(a), m.pos(b), m.pos(c)]) {
          const kp = komorkaPod(s, p[0], p[1]);
          if (kp < 0 || !ind.szablon[kp] || kp === ka) continue;
          if (st.cialo[kp] === m.cialo) continue;
          // głębokość: odległość wierzchołka od kwadratu komórki przypięcia
          const ix = ka % s.nx, iy = (ka - ix) / s.nx;
          const ax = s.X0 + ix * s.cs, ay = s.Y0 + iy * s.cs;
          const dx = p[0] < ax ? ax - p[0] : p[0] > ax + s.cs ? p[0] - ax - s.cs : 0;
          const dy = p[1] < ay ? ay - p[1] : p[1] > ay + s.cs ? p[1] - ay - s.cs : 0;
          const d = Math.sqrt(dx * dx + dy * dy);
          if (d > gl) gl = d;
        }
        if (gl > 0.5) { r.wystaja++; if (gl > r.wystajaMax) r.wystajaMax = gl; }
      }
    }
  }

  // pozy: obraz środka komórki (+ wgniecenie) w ramie obrazu ↔ węzeł silnika przeniesiony do ramy obrazu
  const r0 = st.ciala[0];
  const R = rama || { c: r0.c, s: -r0.s, tx: -(r0.c * r0.tx + r0.s * r0.ty), ty: -(-r0.s * r0.tx + r0.c * r0.ty) };
  const macierzCiala = new Map();
  for (const m of siatki) if (m.widoczna && !macierzCiala.has(m.cialo)) macierzCiala.set(m.cialo, m.macierz);
  for (const q of ciala) {
    if (!st.ciala[q.nr] || !st.ciala[q.nr].zywe) continue;
    if (!macierzCiala.has(q.nr)) { r.poza.cialaBezObrazu.push(q.nr); continue; }
    const M = macierzCiala.get(q.nr);
    q.wezly((ix, iy, X, Y) => {
      const c = ix + iy * s.nx;
      const px = s.X0 + (ix + 0.5) * s.cs + st.przesun[c * 2], py = s.Y0 + (iy + 0.5) * s.cs + st.przesun[c * 2 + 1];
      const wg = Math.sqrt(st.przesun[c * 2] ** 2 + st.przesun[c * 2 + 1] ** 2);
      if (wg > r.poza.maxWgniecenie) r.poza.maxWgniecenie = wg;
      const ox = M ? M[0] * px + M[4] * py + M[12] : px, oy = M ? M[1] * px + M[5] * py + M[13] : py;
      const ex = R.c * X - R.s * Y + R.tx, ey = R.s * X + R.c * Y + R.ty;
      const e = Math.sqrt((ox - ex) ** 2 + (oy - ey) ** 2);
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
