// Generator statków 3D — wypiek AO w wierzchołkach (czysty moduł: bez three, bez DOM, działa w Node).
//
// `wypieczAO(okretDane)` wypełnia `dane.y` wszystkich części: 1 = odsłonięte, ~0,15–0,3 = dno głębokiego wąskiego
// rowu. AO działa w materiale na światło POŚREDNIE (otoczenie); cień słońca robi mapa cienia — razem dają rowy,
// które się nie spłaszczają. Wypiek w wierzchołkach zamiast GTAO: w three r183 GTAO zakłada kamerę perspektywiczną.
//
// Metoda — pole wysokości + horyzont:
//  1. Mapa wysokości okrętu z góry (oczko 1 j.): rasteryzacja trójkątów zwróconych w górę, najwyższy wygrywa.
//     Oczko bez geometrii to PUSTKA (kosmos), nie podłoga — próbka w pustce niczego nie zasłania.
//  2. Dla wierzchołka: punkt odsunięty po normalnej, w 12 kierunkach azymutu marsz po mapie (próbki dwuliniowe,
//     więc bez kratki; odstęp próbek rośnie do 8 j.) i największy kąt wzniesienia = horyzont. Mapa i kierunki
//     są symetryczne względem osi okrętu, więc burty lustrzane dostają to samo AO. Widoczny wycinek nieba
//     w kierunku to kąty od horyzontu (albo od płaszczyzny stycznej lica) w górę; całka z wagą cosinusa względem
//     NORMALNEJ wierzchołka, więc ściana boczna liczy horyzont „od swojej wysokości” i od swojej strony, a lico
//     poziome — z całej półkuli. Daleka przeszkoda słabnie gładko do zera na granicy zasięgu.
//  3. Wierzchołek POD czymś (okap płyty, spód): w każdym kierunku najpierw wyjście spod przykrycia (krótki marsz
//     drobnym krokiem); krawędź przykrycia ogranicza niebo z góry. Bez wyjścia w zasięgu — kierunek zasłonięty.
//  4. Warstwy wewnętrzne (rdzeń, szkielet, systemy) zakopane pod pancerzem liczą się z mapy BEZ pancerza —
//     po zdjęciu pancerza (rozbiór) nie są czarne; w rowach (odsłonięte) i na ścianach pod samym okapem biorą mapę
//     pełną, czyli ciemnieją od ścian i płyt.
//  5. Nakładki (warstwa 'detal': łaty, kopuły, wieże) leżą NA pancerzu: wierzchołek pancerza przykryty wyłącznie
//     nakładką liczy się z mapy bez nakładek. Inaczej pod łatą siedzi AO ~0 — po zdjęciu detalu (rozbiór) zostaje
//     po niej szary prostokąt, a w zwykłym widoku ciemna plama rozlewa się interpolacją do sąsiednich wierzchołków
//     płyty (o oczko podziału, nierówno). Cień styku przy nakładce dają wierzchołki obok niej (horyzont z mapy pełnej).
//  6. Elementy DROBNE (warstwa 'systemy': rury, kable, obejmy, skrzynki) wiszą nad dnem, a mapa wysokości widzi je
//     jak ściany od dna do wierzchu rury. Liczone wprost dawały dno rowu na dolnym ograniczniku wszędzie pod rurą
//     i skoki 0,46 → 0,06 → 0,20 między sąsiednimi wierzchołkami — przy docelowej gęstości rur (dno zakryte w 100%)
//     światło pośrednie w rowach spadłoby do zera i zależało od tego, czy wierzchołek trafił pod rurę. Dlatego
//     wierzchołki POZOSTAŁYCH warstw liczą horyzont z mapy BEZ elementów drobnych (niebo przechodzi pod rurą),
//     a wpływ drobnych dochodzi osobno i słabiej: AO = a + (b − a) · wagaDrobnych, gdzie b to wynik z mapy z drobnymi
//     (liczony tylko w ich pobliżu). Same elementy drobne liczą się z mapy pełnej.
//  7. Warstwy wnętrza (rdzeń, szkielet, systemy) mają wyższy dolny ogranicznik (`minWewn`): głębia rowu ma zostać
//     ciemna, ale czytelna — czerń robi cień słońca, nie AO.
//
// Mapa wysokości nie zna nawisów: pod okapem liczy się wysokość WIERZCHU płyty. To przybliżenie — głęboki cień
// pod okapem daje mapa cienia słońca. Oczko 1 j. (nie 2): punkt ściany odsunięty o 1,5 oczka musi leżeć pewnie POD
// okapem (4 j.) albo pewnie poza nim — przy oczku 2 j. trafiał w rampę krawędzi i ściany pod okapem wychodziły w plamy.

const DWA_PI = Math.PI * 2;

/**
 * Mapa wysokości części z góry.
 * @param {object[]} czesci
 * @param {{ min: number[], max: number[] }} bounds
 * @param {{ krok?: number, warstwy?: string[] | null, dno?: number }} [o]
 *        warstwy — które warstwy zasłaniają (null = wszystkie); dno — wysokość tam, gdzie nic nie ma
 * @returns {{ d: Float32Array, nx: number, ny: number, x0: number, y0: number, krok: number, dno: number }}
 *          d[iy * nx + ix] = wysokość w środku oczka (x0 + (ix + 0,5) krok, y0 + (iy + 0,5) krok)
 */
export function zbudujMapeWysokosci(czesci, bounds, o = {}) {
  const krok = o.krok || 1;
  const margines = 2;
  const x0 = Math.floor(bounds.min[0] / krok) * krok - margines * krok;
  const y0 = Math.floor(bounds.min[1] / krok) * krok - margines * krok;
  const nx = Math.ceil((bounds.max[0] - x0) / krok) + margines + 1;
  const ny = Math.ceil((bounds.max[1] - y0) / krok) + margines + 1;
  const dno = o.dno == null ? bounds.min[2] - Math.max(8, 4 * krok) : o.dno;
  const d = new Float32Array(nx * ny).fill(dno);
  const inv = 1 / krok;
  for (let ci = 0; ci < czesci.length; ci++) {
    const c = czesci[ci];
    if (o.warstwy && !o.warstwy.includes(c.warstwa)) continue;
    const p = c.pos, ix = c.idx;
    for (let i = 0; i < ix.length; i += 3) {
      const a = ix[i] * 3, b = ix[i + 1] * 3, e = ix[i + 2] * 3;
      const ax = p[a], ay = p[a + 1], az = p[a + 2];
      const bx = p[b], by = p[b + 1], bz = p[b + 2];
      const ex = p[e], ey = p[e + 1], ez = p[e + 2];
      const pole2 = (bx - ax) * (ey - ay) - (by - ay) * (ex - ax);     // > 0: trójkąt zwrócony w górę
      if (!(pole2 > 1e-9)) continue;
      const minx = Math.min(ax, bx, ex), maxx = Math.max(ax, bx, ex);
      const miny = Math.min(ay, by, ey), maxy = Math.max(ay, by, ey);
      let i0 = Math.ceil((minx - x0) * inv - 0.5), i1 = Math.floor((maxx - x0) * inv - 0.5);
      let j0 = Math.ceil((miny - y0) * inv - 0.5), j1 = Math.floor((maxy - y0) * inv - 0.5);
      if (i0 < 0) i0 = 0; if (j0 < 0) j0 = 0; if (i1 > nx - 1) i1 = nx - 1; if (j1 > ny - 1) j1 = ny - 1;
      const odw = 1 / pole2;
      let trafienia = 0;
      for (let j = j0; j <= j1; j++) {
        const y = y0 + (j + 0.5) * krok;
        for (let k = i0; k <= i1; k++) {
          const x = x0 + (k + 0.5) * krok;
          const w0 = ((bx - x) * (ey - y) - (by - y) * (ex - x)) * odw;
          const w1 = ((ex - x) * (ay - y) - (ey - y) * (ax - x)) * odw;
          const w2 = 1 - w0 - w1;
          if (w0 < -1e-6 || w1 < -1e-6 || w2 < -1e-6) continue;
          const z = w0 * az + w1 * bz + w2 * ez;
          const m = j * nx + k;
          if (z > d[m]) d[m] = z;
          trafienia++;
        }
      }
      if (trafienia === 0) {
        // trójkąt mniejszy od oczka (cienka rura, lampka): zaznacz oczko pod jego środkiem
        const k = Math.floor(((ax + bx + ex) / 3 - x0) * inv), j = Math.floor(((ay + by + ey) / 3 - y0) * inv);
        if (k >= 0 && j >= 0 && k < nx && j < ny) {
          const z = (az + bz + ez) / 3;
          const m = j * nx + k;
          if (z > d[m]) d[m] = z;
        }
      }
    }
  }
  return { d, nx, ny, x0, y0, krok, dno };
}

/** Wysokość mapy w punkcie (x, y) — próbka dwuliniowa między środkami oczek. */
export function probkaWysokosci(m, x, y) {
  let fx = (x - m.x0) / m.krok - 0.5, fy = (y - m.y0) / m.krok - 0.5;
  if (fx < 0) fx = 0; else if (fx > m.nx - 1.001) fx = m.nx - 1.001;
  if (fy < 0) fy = 0; else if (fy > m.ny - 1.001) fy = m.ny - 1.001;
  const ix = fx | 0, iy = fy | 0;
  fx -= ix; fy -= iy;
  const i = iy * m.nx + ix;
  const d = m.d;
  const a = d[i] + (d[i + 1] - d[i]) * fx;
  const b = d[i + m.nx] + (d[i + m.nx + 1] - d[i + m.nx]) * fx;
  return a + (b - a) * fy;
}

/**
 * Wypieka AO w wierzchołkach: wypełnia `dane.y` (indeks 4i + 1) wszystkich części okrętu.
 * @param {{ czesci: object[], bounds?: { min: number[], max: number[] } }} okret
 * @param {object} [o]
 * @param {number} [o.krok]       oczko mapy wysokości (domyślnie 1 j.; okap płyty ≥ 3 oczka liczy się stabilnie)
 * @param {number} [o.odstepMax]  największy odstęp próbek marszu (domyślnie 8 j.)
 * @param {number} [o.zasiegOkapu]  jak daleko szukać wyjścia spod przykrycia (domyślnie 12 j.)
 * @param {number} [o.kierunki]   liczba kierunków azymutu, 8–12 (domyślnie 12)
 * @param {number} [o.zasieg]     zasięg zasłaniania (domyślnie 96 j. — ponad półtorej szerokości rowu osi)
 * @param {number} [o.min]        najmniejsza wartość AO (domyślnie 0,06)
 * @param {number} [o.minWewn]    najmniejsza wartość AO warstw wnętrza (domyślnie 0,13; nie mniej niż `min`)
 * @param {string[]} [o.drobne]   warstwy elementów drobnych (domyślnie 'systemy') — inne warstwy liczą horyzont bez nich
 * @param {number} [o.wagaDrobnych]    udział zaciemnienia od elementów drobnych na innych warstwach (domyślnie 0,4)
 * @param {number} [o.zasiegDrobnych]  jak daleko od elementu drobnego liczyć jego wpływ (domyślnie 24 j.)
 * @param {number} [o.moc]        wykładnik kontrastu (domyślnie 1 — wartość fizyczna)
 * @param {string[]} [o.zaslaniajace]  warstwy, które zasłaniają (domyślnie wszystkie poza 'emisja')
 * @param {string[]} [o.wewnetrzne]    warstwy wnętrza — zakopane pod resztą liczą się z mapy samych tych warstw
 * @param {string[]} [o.nakladki]      warstwy leżące na innych (domyślnie 'detal') — to, co przykrywają, liczy się bez nich
 * @returns {{ wierzcholki: number, min: number, srednia: number, mapa: { nx: number, ny: number, krok: number } }}
 */
export function wypieczAO(okret, o = {}) {
  const czesci = okret.czesci;
  const krok = o.krok || 1;
  const ileKier = Math.max(4, Math.min(32, o.kierunki || 12));
  const zasieg = o.zasieg || 96;
  const aoMin = o.min == null ? 0.06 : o.min;
  const moc = o.moc || 1;
  const zaslaniajace = o.zaslaniajace || ['rdzen', 'szkielet', 'systemy', 'pancerz', 'detal'];
  const wewnetrzne = o.wewnetrzne || ['rdzen', 'szkielet', 'systemy'];
  const nakladki = (o.nakladki || ['detal']).filter((w) => zaslaniajace.includes(w));
  const drobne = (o.drobne || ['systemy']).filter((w) => zaslaniajace.includes(w));
  const wagaDrobnych = o.wagaDrobnych == null ? 0.4 : Math.min(1, Math.max(0, o.wagaDrobnych));
  const zasiegDrobnych = o.zasiegDrobnych || 24;
  const aoMinWewn = Math.max(aoMin, o.minWewn == null ? 0.13 : o.minWewn);

  // pudło z geometrii (nie ufamy cudzemu `bounds` — wariant mógł go nie policzyć)
  const bounds = { min: [Infinity, Infinity, Infinity], max: [-Infinity, -Infinity, -Infinity] };
  let ileW = 0;
  for (let ci = 0; ci < czesci.length; ci++) {
    const p = czesci[ci].pos;
    ileW += p.length / 3;
    for (let i = 0; i < p.length; i += 3) {
      for (let k = 0; k < 3; k++) { const v = p[i + k]; if (v < bounds.min[k]) bounds.min[k] = v; if (v > bounds.max[k]) bounds.max[k] = v; }
    }
  }
  if (ileW === 0) return { wierzcholki: 0, min: 1, srednia: 1, mapa: { nx: 0, ny: 0, krok } };

  // Zestaw trzech map: [pełna, samo wnętrze, bez nakładek]. Zestaw Z drobnymi i zestaw BEZ drobnych.
  const jest = (lista) => czesci.some((c) => lista.includes(c.warstwa));
  const dnoMapy = bounds.min[2] - Math.max(8, 4 * krok);
  function zestawMap(warstwy) {
    const pelna = zbudujMapeWysokosci(czesci, bounds, { krok, warstwy, dno: dnoMapy });
    const wewn = warstwy.filter((w) => wewnetrzne.includes(w));
    const zewn = warstwy.filter((w) => !wewnetrzne.includes(w));
    const saWewn = jest(wewn) && jest(zewn);
    const bezN = warstwy.filter((w) => !nakladki.includes(w));
    const saNakladki = nakladki.length > 0 && jest(nakladki.filter((w) => warstwy.includes(w)));
    return {
      pelna, saWewn, saNakladki,
      wewn: saWewn ? zbudujMapeWysokosci(czesci, bounds, { krok, warstwy: wewn, dno: dnoMapy }) : pelna,
      bezNakladek: saNakladki ? zbudujMapeWysokosci(czesci, bounds, { krok, warstwy: bezN, dno: dnoMapy }) : pelna,
    };
  }
  const mapyZ = zestawMap(zaslaniajace);
  const saDrobne = drobne.length > 0 && jest(drobne) && czesci.some((c) => zaslaniajace.includes(c.warstwa) && !drobne.includes(c.warstwa));
  const mapyBez = saDrobne ? zestawMap(zaslaniajace.filter((w) => !drobne.includes(w))) : mapyZ;
  const mapaPelna = mapyZ.pelna;
  const pusto = dnoMapy + 1e-3;            // próbka nie wyżej: pod nią nie ma geometrii

  // Gdzie są elementy drobne: kratka o oczku 8 j. z zaznaczonym otoczeniem ich trójkątów (zasięg wpływu) —
  // wierzchołek poza nią nie liczy się drugi raz.
  const OCZKO_D = 8;
  const dnx = Math.ceil((bounds.max[0] - bounds.min[0]) / OCZKO_D) + 1, dny = Math.ceil((bounds.max[1] - bounds.min[1]) / OCZKO_D) + 1;
  const przyDrobnych = saDrobne ? new Uint8Array(dnx * dny) : null;
  if (saDrobne) {
    for (let ci = 0; ci < czesci.length; ci++) {
      const c = czesci[ci];
      if (!drobne.includes(c.warstwa)) continue;
      const p = c.pos, ix = c.idx;
      for (let i = 0; i < ix.length; i += 3) {
        const a = ix[i] * 3, b = ix[i + 1] * 3, e = ix[i + 2] * 3;
        let i0 = Math.floor((Math.min(p[a], p[b], p[e]) - zasiegDrobnych - bounds.min[0]) / OCZKO_D);
        let i1 = Math.floor((Math.max(p[a], p[b], p[e]) + zasiegDrobnych - bounds.min[0]) / OCZKO_D);
        let j0 = Math.floor((Math.min(p[a + 1], p[b + 1], p[e + 1]) - zasiegDrobnych - bounds.min[1]) / OCZKO_D);
        let j1 = Math.floor((Math.max(p[a + 1], p[b + 1], p[e + 1]) + zasiegDrobnych - bounds.min[1]) / OCZKO_D);
        if (i0 < 0) i0 = 0; if (j0 < 0) j0 = 0; if (i1 > dnx - 1) i1 = dnx - 1; if (j1 > dny - 1) j1 = dny - 1;
        for (let j = j0; j <= j1; j++) for (let k = i0; k <= i1; k++) przyDrobnych[j * dnx + k] = 1;
      }
    }
  }

  // próbki marszu: odległości rosną ×1,38, odstęp najwyżej `odstepMax` (płyta grubości ≥ 8 j. nie wypadnie między próbki)
  const odstepMax = Math.max(o.odstepMax || 8, krok);
  const odl = [], zanik = [];
  {
    let s = krok, ds = krok * 0.6;
    while (s <= zasieg) {
      odl.push(s);
      const u = s / zasieg;
      zanik.push(1 - u * u * u * u);                      // pełna siła do ~połowy zasięgu, potem gładko do zera (bez progu)
      ds = Math.min(ds * 1.38, odstepMax);
      s += ds;
    }
  }
  const ileP = odl.length;
  const kx = new Float64Array(ileKier), ky = new Float64Array(ileKier);
  for (let i = 0; i < ileKier; i++) {
    const k = ((i + 0.5) / ileKier) * DWA_PI;             // pół kroku przesunięcia: żaden kierunek nie biegnie po osi, zestaw symetryczny
    kx[i] = Math.cos(k); ky[i] = Math.sin(k);
  }

  const tol = 0.75 * krok;                 // „pod przykryciem”: mapa wyżej niż punkt o więcej niż tol
  const odsunPoziom = 1.5 * krok;          // odsunięcie punktu po normalnej w poziomie (poza rampę dwuliniową krawędzi)
  const odsunPion = 0.25 * krok;           // i w pionie
  const zasiegOkapu = o.zasiegOkapu || 12;
  const krokiOkapu = Math.ceil(zasiegOkapu / krok);   // ile drobnych kroków szukamy wyjścia spod przykrycia
  const rZakopania = zasiegOkapu * (2 / 3);            // próba „zakopany pod pancerzem”: tyle dalej po normalnej

  // granice kąta wzniesienia z płaszczyzny stycznej, per kierunek — liczone raz na normalną (wierzchołki ściany mają tę samą)
  const dolny = new Float64Array(ileKier), gorny = new Float64Array(ileKier);
  const calkaDolna = new Float64Array(ileKier), calkaPelna = new Float64Array(ileKier);
  const wspA = new Float64Array(ileKier);
  let pnx = NaN, pny = NaN, pnz = NaN, sumaPelna = 1;
  const POL_PI = Math.PI / 2;
  // F(e) = a (e / 2 + sin 2e / 4) + b sin² e / 2 — całka (a cos e + b sin e) cos e
  const F = (a, b, e) => { const s = Math.sin(e); return a * (e * 0.5 + s * Math.cos(e) * 0.5) + b * s * s * 0.5; };

  function ustawNormalna(nx, ny, nz) {
    pnx = nx; pny = ny; pnz = nz;
    sumaPelna = 0;
    for (let i = 0; i < ileKier; i++) {
      const a = nx * kx[i] + ny * ky[i];
      wspA[i] = a;
      // a cos e + b sin e ≥ 0  ⇔  e ∈ [fi − 90°, fi + 90°], fi = atan2(b, a)
      const fi = Math.atan2(nz, a);
      let lo = fi - POL_PI, hi = fi + POL_PI;
      if (lo < -POL_PI) lo = -POL_PI;
      if (hi > POL_PI) hi = POL_PI;
      if (hi < lo) hi = lo;
      dolny[i] = lo; gorny[i] = hi;
      calkaDolna[i] = F(a, nz, lo);
      const pelna = F(a, nz, hi) - calkaDolna[i];
      calkaPelna[i] = pelna > 0 ? pelna : 0;
      sumaPelna += calkaPelna[i];
    }
    if (!(sumaPelna > 1e-9)) sumaPelna = 1;
  }

  const mx0 = mapaPelna.x0, my0 = mapaPelna.y0, mnx = mapaPelna.nx, inv = 1 / krok;
  const fxMax = mapaPelna.nx - 1.001, fyMax = mapaPelna.ny - 1.001;

  /**
   * Widoczna część nieba (0…1) z punktu (px, py, pz) o normalnej ustawionej przez `ustawNormalna`, względem mapy.
   * `h0` — wysokość mapy w punkcie.
   */
  function niebo(mapa, px, py, pz, nz, h0) {
    const przykryty = h0 - pz > tol;
    const d = mapa.d;
    let widoczne = 0;
    for (let ki = 0; ki < ileKier; ki++) {
      const pelna = calkaPelna[ki];
      if (!(pelna > 0)) continue;
      const dx = kx[ki], dy = ky[ki];
      let sStart = 0, tOkapu = Infinity, wagaOkapu = 1;
      if (przykryty) {
        // Wyjście spod przykrycia: drobny krok po mapie, szukamy OSTATNIEJ próbki pod przykryciem w zasięgu.
        // (Pierwsza nie wystarcza: promień biegnący wzdłuż krawędzi okapu wchodzi pod niego i wychodzi kilka razy —
        // krawędź na mapie jest schodkowa, a jej rampa dwuliniowa wisi w powietrzu i nie jest ścianą.)
        let ostatni = 0, dzOst = h0 - pz, dzPo = 0, dzOkapu = dzOst;
        for (let j = 1; j <= krokiOkapu; j++) {
          const dz = probkaWysokosci(mapa, px + dx * j * krok, py + dy * j * krok) - pz;
          if (dz > tol) { ostatni = j; dzOst = dz; if (dz > dzOkapu) dzOkapu = dz; } else if (ostatni === j - 1) dzPo = dz;
        }
        if (ostatni === krokiOkapu) continue;             // kierunek zasłonięty
        sStart = (ostatni + 1) * krok;                    // horyzont liczy się dopiero stąd
        // krawędź przykrycia między próbkami (liniowo) — AO zmienia się gładko, gdy wierzchołek jedzie względem mapy
        const sKraw = (ostatni + (dzOst - tol) / (dzOst - dzPo)) * krok;
        tOkapu = dzOkapu / Math.max(sKraw, 1e-6);         // krawędź przykrycia ogranicza niebo z góry
        // im dłuższa droga pod przykryciem, tym mniej nieba — płynnie do zera na granicy szukania (kierunek
        // prawie równoległy do ściany nie przeskakuje między „widzi” a „nie widzi”)
        wagaOkapu = Math.min(1, (zasiegOkapu - sKraw) / (0.5 * zasiegOkapu));
        if (!(wagaOkapu > 0)) continue;
      }
      let tMax = -1e9;
      let sPop = sStart, wysPop = -Infinity;
      for (let k = 0; k < ileP; k++) {
        const s = odl[k];
        if (s < sStart) continue;
        let fx = (px + dx * s - mx0) * inv - 0.5, fy = (py + dy * s - my0) * inv - 0.5;
        if (fx < 0) fx = 0; else if (fx > fxMax) fx = fxMax;
        if (fy < 0) fy = 0; else if (fy > fyMax) fy = fyMax;
        const ix = fx | 0, iy = fy | 0;
        fx -= ix; fy -= iy;
        const i = iy * mnx + ix;
        const g = d[i] + (d[i + 1] - d[i]) * fx;
        const h = d[i + mnx] + (d[i + mnx + 1] - d[i + mnx]) * fx;
        const wys = g + (h - g) * fy;
        if (wys <= pusto) { sPop = s; wysPop = -Infinity; continue; }   // pustka niczego nie zasłania
        let sW = s;
        if (wys > pz && wys - wysPop > 2 && s - sPop > 1.5 * krok) {
          // Próg (ściana) między próbkami: połowienie znajduje jego początek. Bez tego odległość ściany skakałaby
          // co odstęp próbek i dno rowu miałoby plamy.
          let lo = sPop, hi = s;
          const prog = wys - 0.25 * (wys - Math.max(wysPop, pz));
          for (let b = 0; b < 3; b++) {
            const mid = 0.5 * (lo + hi);
            if (probkaWysokosci(mapa, px + dx * mid, py + dy * mid) >= prog) hi = mid; else lo = mid;
          }
          sW = hi;
        }
        let t = (wys - pz) / sW;
        if (t > 0) t *= zanik[k];
        if (t > tMax) tMax = t;
        sPop = s; wysPop = wys;
      }
      let e1 = Math.atan(tMax);
      let f1;
      if (e1 <= dolny[ki]) { e1 = dolny[ki]; f1 = calkaDolna[ki]; } else f1 = F(wspA[ki], nz, e1);
      let e2 = gorny[ki];
      let f2;
      if (tOkapu !== Infinity) {
        const eo = Math.atan(tOkapu);
        if (eo < e2) { e2 = eo; f2 = F(wspA[ki], nz, e2); } else f2 = calkaDolna[ki] + pelna;
      } else f2 = calkaDolna[ki] + pelna;
      if (e2 > e1 && f2 > f1) widoczne += (f2 - f1) * wagaOkapu;
    }
    let ao = widoczne / sumaPelna;
    if (!(ao >= 0)) ao = 0;                               // także NaN
    if (ao > 1) ao = 1;
    return ao;
  }

  let aoNajmniejsze = 1, aoSuma = 0;

  for (let ci = 0; ci < czesci.length; ci++) {
    const c = czesci[ci];
    const pos = c.pos, nor = c.nor, dane = c.dane;
    const drobna = drobne.includes(c.warstwa);
    // warstwa drobna liczy się z mapy pełnej; pozostałe — z mapy bez drobnych (plus osobny, słabszy wpływ drobnych)
    const M = drobna || !saDrobne ? mapyZ : mapyBez;
    const zDrobnymi = !drobna && saDrobne && wagaDrobnych > 0;
    const wewn = M.saWewn && wewnetrzne.includes(c.warstwa);
    const podNakladka = M.saNakladki && !nakladki.includes(c.warstwa) && !wewn;
    const minWarstwy = wewnetrzne.includes(c.warstwa) ? aoMinWewn : aoMin;
    const n = pos.length / 3;
    for (let vi = 0; vi < n; vi++) {
      const a3 = vi * 3;
      let nx = nor[a3], ny = nor[a3 + 1], nz = nor[a3 + 2];
      const dl = Math.sqrt(nx * nx + ny * ny + nz * nz);
      if (!(dl > 1e-6)) { nx = 0; ny = 0; nz = 1; } else { nx /= dl; ny /= dl; nz /= dl; }
      if (nx !== pnx || ny !== pny || nz !== pnz) ustawNormalna(nx, ny, nz);

      const px = pos[a3] + nx * odsunPoziom, py = pos[a3 + 1] + ny * odsunPoziom;
      const pz = pos[a3 + 2] + nz * odsunPion;

      // wybór mapy: wnętrze zakopane pod pancerzem liczy się bez pancerza
      let ktora = 0;                                        // 0 pełna, 1 samo wnętrze, 2 bez nakładek
      let h0 = probkaWysokosci(M.pelna, px, py);
      if (wewn && h0 - pz > tol) {
        const hw = probkaWysokosci(M.wewn, px, py);
        if (h0 - hw > tol) {
          // Zakopany czy tylko pod okapem? Ściana pod okapem ma kawałek dalej (po swojej normalnej) otwarty rów —
          // ta liczy się z pancerzem. Lico poziome pod płytą i ściana głęboko pod pancerzem — bez pancerza.
          let zakopany = true;
          const nh = Math.sqrt(nx * nx + ny * ny);
          if (nh > 0.3) {
            const qx = pos[a3] + (nx / nh) * rZakopania, qy = pos[a3 + 1] + (ny / nh) * rZakopania;
            zakopany = probkaWysokosci(M.pelna, qx, qy) - probkaWysokosci(M.wewn, qx, qy) > tol;
          }
          if (zakopany) { ktora = 1; h0 = hw; }
        }
      }
      if (podNakladka && ktora === 0 && h0 - pz > tol) {
        // przykryty tylko nakładką (bez niej odsłonięty) → jak gdyby nakładki nie było
        const hb = probkaWysokosci(M.bezNakladek, px, py);
        if (!(hb - pz > tol)) { ktora = 2; h0 = hb; }
      }
      let ao = niebo(ktora === 0 ? M.pelna : ktora === 1 ? M.wewn : M.bezNakladek, px, py, pz, nz, h0);
      if (zDrobnymi) {
        // wpływ elementów drobnych: osobno i słabiej (tylko w ich pobliżu)
        const ki = Math.floor((pos[a3] - bounds.min[0]) / OCZKO_D), kj = Math.floor((pos[a3 + 1] - bounds.min[1]) / OCZKO_D);
        if (ki >= 0 && kj >= 0 && ki < dnx && kj < dny && przyDrobnych[kj * dnx + ki] === 1) {
          const mz = ktora === 0 ? mapyZ.pelna : ktora === 1 ? mapyZ.wewn : mapyZ.bezNakladek;
          const b = niebo(mz, px, py, pz, nz, probkaWysokosci(mz, px, py));
          if (b < ao) ao += (b - ao) * wagaDrobnych;
        }
      }
      if (moc !== 1) ao = Math.pow(ao, moc);
      ao = minWarstwy + (1 - minWarstwy) * ao;
      dane[vi * 4 + 1] = ao;
      if (ao < aoNajmniejsze) aoNajmniejsze = ao;
      aoSuma += ao;
    }
  }
  return { wierzcholki: ileW, min: aoNajmniejsze, srednia: aoSuma / ileW, mapa: { nx: mapaPelna.nx, ny: mapaPelna.ny, krok } };
}
