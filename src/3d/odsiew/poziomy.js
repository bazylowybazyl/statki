// Poziomy szczegółu z GRUP po co najwyżej 128 trójkątów, z progiem błędu na grupę. Czysty JS: bez three i bez strony.
//
// Grupa ma dwa progi [m]: `blad` (własny) i `rodzic` (poziomu, który ją zastępuje). Rysuje się wtedy, gdy
// blad ≤ t < rodzic, gdzie t to błąd dopuszczalny w odległości obiektu (piksele / piksele na metr). W każdej chwili dokładnie jeden
// poziom każdej części modelu spełnia ten warunek, niezależnie od reszty. Wybór na karcie: `dema/planeta-seamless/gestyLas.js`.
//
// Bryły (trójkąty) dzieli `grupyBryly`: rekord grupy i warunek są te same dla każdego modelu, więc pasują też do ringu.
// Kartki (liście) mają własną drabinę `poziomyKartek`: nie da się ich uprościć jak bryły.

export const TROJKATY = 128, KARTKI = 64;
export const BEZ_RODZICA = 1e9;

/** Porządek Mortona: numery punktów `p` [x, y, z, …] (krok `co`) tak, że sąsiedzi w przestrzeni są sąsiadami na liście. */
export function porzadekMortona(p, co, numery) {
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (const i of numery) for (let k = 0; k < 3; k++) { const v = p[i * co + k]; if (v < lo[k]) lo[k] = v; if (v > hi[k]) hi[k] = v; }
  const bok = Math.max(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) || 1;
  const rozsun = v => { v = (v | v << 16) & 0x030000ff; v = (v | v << 8) & 0x0300f00f; v = (v | v << 4) & 0x030c30c3; return (v | v << 2) & 0x09249249; };
  const klucz = new Map();
  for (const i of numery) {
    let m = 0;
    for (let k = 0; k < 3; k++) m |= rozsun(Math.min(1023, Math.floor((p[i * co + k] - lo[k]) / bok * 1023))) << k;
    klucz.set(i, m >>> 0);
  }
  return [...numery].sort((a, b) => klucz.get(a) - klucz.get(b) || a - b);
}

/** Kula obejmująca punkty (środek pudła, promień do najdalszego). `punkt(i, k)` daje współrzędną k punktu i, `zapas(i)` jego promień. */
export function kula(ile, punkt, zapas = () => 0) {
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < ile; i++) for (let k = 0; k < 3; k++) { const v = punkt(i, k); lo[k] = Math.min(lo[k], v); hi[k] = Math.max(hi[k], v); }
  const s = lo.map((v, k) => (v + hi[k]) / 2);
  let r = 0;
  for (let i = 0; i < ile; i++) r = Math.max(r, Math.sqrt(s.reduce((a, c, k) => a + (punkt(i, k) - c) ** 2, 0)) + zapas(i));
  return [...s, r];
}

/**
 * Bryła jednego poziomu w grupach: trójkąty `indeks` (już w porządku, w jakim mają trafić do grup) po co najwyżej 128.
 * Zwraca grupy { od, ile, blad, rodzic, kula } z numerami pierwszego trójkąta liczonymi od `przesuniecie`.
 */
export function grupyBryly(polozenia, co, indeks, blad, rodzic, przesuniecie = 0) {
  const wynik = [];
  for (let od = 0; od < indeks.length / 3; od += TROJKATY) {
    const ile = Math.min(TROJKATY, indeks.length / 3 - od);
    wynik.push({ od: od + przesuniecie, ile, blad, rodzic, kula: kula(ile * 3, (i, k) => polozenia[indeks[od * 3 + i] * co + k]) });
  }
  return wynik;
}

// ------------------------------------------------------------------------------------------------ kartki

// Ile powierzchni zasłaniają kartki widziane z kilku stron. Raster liczy krycie tekstury, więc suma dwóch półprzezroczystych
// kartek nie daje więcej niż pełne zasłonięcie. Kierunki stałe, bo wynik ma być powtarzalny.
const STRONY = [[1, 0, 0.25], [0, 1, 0.25], [-0.7, 0.7, 0.35], [0.1, 0.1, 1]];
export function pokrycie(kartki, bok = 48) {
  let suma = 0;
  // `kadr` — kartki wyznaczające granice rastra: porównanie dwóch zestawów wymaga wspólnych.
  const { srodek, polBoku, krycie, u, v, ile, kadr = kartki } = kartki;
  for (const s of STRONY) {
    const L = Math.sqrt(s[0] ** 2 + s[1] ** 2 + s[2] ** 2), n = s.map(x => x / L);
    const a = Math.abs(n[2]) < 0.9 ? [n[1], -n[0], 0] : [0, n[2], -n[1]], La = Math.sqrt(a[0] ** 2 + a[1] ** 2 + a[2] ** 2);
    for (let k = 0; k < 3; k++) a[k] /= La;
    const b = [n[1] * a[2] - n[2] * a[1], n[2] * a[0] - n[0] * a[2], n[0] * a[1] - n[1] * a[0]];
    const rzut = (p, i, o) => p[3 * i] * o[0] + p[3 * i + 1] * o[1] + p[3 * i + 2] * o[2];
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (let i = 0; i < kadr.ile; i++) {
      const x = rzut(kadr.srodek, i, a), y = rzut(kadr.srodek, i, b), r = kadr.zakres?.[i] ?? kadr.polBoku[i];
      x0 = Math.min(x0, x - r); x1 = Math.max(x1, x + r); y0 = Math.min(y0, y - r); y1 = Math.max(y1, y + r);
    }
    const skala = bok / Math.max(x1 - x0, y1 - y0), przeswit = new Float32Array(bok * bok).fill(1);
    for (let i = 0; i < ile; i++) {
      const h = polBoku[i] * skala, X = (rzut(srodek, i, a) - x0) * skala, Y = (rzut(srodek, i, b) - y0) * skala;
      const ux = rzut(u, i, a), uy = rzut(u, i, b), vx = rzut(v, i, a), vy = rzut(v, i, b), det = ux * vy - uy * vx;
      if (Math.abs(det) < 0.05) continue;
      const rx = (Math.abs(ux) + Math.abs(vx)) * h, ry = (Math.abs(uy) + Math.abs(vy)) * h;
      for (let y = Math.max(0, Math.floor(Y - ry)); y <= Math.min(bok - 1, Y + ry); y++) for (let x = Math.max(0, Math.floor(X - rx)); x <= Math.min(bok - 1, X + rx); x++) {
        const dx = x + 0.5 - X, dy = y + 0.5 - Y;
        // Kępka liści na kartce jest mniej więcej okrągła: krycie spada od środka ku brzegowi.
        const p = (dx * vy - dy * vx) / det / h, q = (dy * ux - dx * uy) / det / h, r2 = p * p + q * q;
        if (r2 < 1) przeswit[y * bok + x] *= 1 - Math.min(0.98, krycie[i] * 1.9 * (1 - r2 * r2));
      }
    }
    let zaslona = 0;
    for (const p of przeswit) zaslona += 1 - p;
    suma += zaslona / (skala * skala);
  }
  return suma;
}

/**
 * Drabina kartek. Wejście: `ile` kartek w tablicach { srodek, u, v (po 3), polBoku, krycie }. Zestaw czterech grup (256 kartek)
 * oddaje co drugą kartkę, a zostające rosną tak, żeby zasłaniały tyle samo co cały zestaw. Każdy zestaw ma własny próg, więc
 * korona nie przełącza się cała naraz.
 *
 * MORFING: grupa zna wzrost kartek na następnym poziomie (`wzrost`) i które z nich znikną (`znika`). Między `blad` a `rodzic`
 * zostające rosną, a znikające maleją do zera, więc w chwili przełączenia obie grupy wyglądają tak samo.
 *
 * Zwraca { kartki: [{ zrodlo, polBoku, znika }], grupy: [{ od, ile, blad, rodzic, wzrost, kula, poziom }] }.
 */
export function poziomyKartek(we, { udzialBledu = 0.1, najmniej = 14, los = i => { const x = Math.sin(i * 91.7 + 4.1) * 43758.5453; return x - Math.floor(x); } } = {}) {
  const kartki = [], grupy = [];
  const { srodek } = we;
  const zloz = (lista, poziom, blad) => {
    const g = { lista, poziom, blad, rodzic: BEZ_RODZICA, wzrost: 1, znikaja: null };
    grupy.push(g);
    return g;
  };
  // Lista elementów to { i: numer kartki źródłowej, h: połowa boku }.
  const potnij = (elementy, poziom, blad) => {
    const n = Math.ceil(elementy.length / KARTKI), wynik = [];
    for (let k = 0; k < n; k++) wynik.push(zloz(elementy.slice(Math.floor(k * elementy.length / n), Math.floor((k + 1) * elementy.length / n)), poziom, blad));
    return wynik;
  };
  const probka = elementy => {
    const ile = elementy.length, w = tab => { const o = new Float32Array(ile * 3); elementy.forEach((e, n) => { for (let k = 0; k < 3; k++) o[3 * n + k] = tab[3 * e.i + k]; }); return o; };
    return { ile, srodek: w(srodek), u: w(we.u), v: w(we.v), krycie: Float32Array.from(elementy, e => we.krycie[e.i]) };
  };
  const wszystkie = porzadekMortona(srodek, 3, Array.from({ length: we.ile }, (_, i) => i)).map(i => ({ i, h: we.polBoku[i] }));
  let biezace = potnij(wszystkie, 0, 0);
  for (let poziom = 1; poziom < 24; poziom++) {
    const razem = biezace.reduce((s, g) => s + g.lista.length, 0);
    if (razem <= najmniej) break;
    const srodki = new Float32Array(biezace.length * 3);
    biezace.forEach((g, n) => { for (let k = 0; k < 3; k++) srodki[3 * n + k] = g.lista.reduce((s, e) => s + srodek[3 * e.i + k], 0) / g.lista.length; });
    const kolej = porzadekMortona(srodki, 3, biezace.map((_, n) => n)), nastepne = [];
    for (let z = 0; z < kolej.length; z += 4) {
      const zestaw = kolej.slice(z, z + 4).map(n => biezace[n]), lista = zestaw.flatMap(g => g.lista);
      const ustawione = porzadekMortona(srodek, 3, lista.map(e => e.i)), poNumerze = new Map(lista.map(e => [e.i, e]));
      // Co druga w porządku przestrzennym, żeby zostające były równo rozłożone.
      const faza = los(poziom * 131 + z) < 0.5 ? 0 : 1, zostaja = ustawione.filter((_, n) => n % 2 === faza || ustawione.length === 1).map(i => poNumerze.get(i));
      const calosc = probka(lista), czesc = probka(zostaja);
      // Ten sam kadr rastra dla obu, inaczej porównywałby różne podziałki.
      const bokow = e => Float32Array.from(e, x => x.h), H = bokow(lista), h = bokow(zostaja), kadr = { ...calosc, zakres: H.map(x => x * 2.1) };
      const cel = pokrycie({ ...calosc, polBoku: H, kadr }), przy = g => pokrycie({ ...czesc, polBoku: h.map(x => x * g), kadr });
      let a = 1, b = 1.75;
      for (let k = 0; k < 9; k++) { const s = (a + b) / 2; if (przy(s) < cel) a = s; else b = s; }
      const wzrost = (a + b) / 2, sredni = zostaja.reduce((s, e) => s + e.h, 0) / zostaja.length * wzrost * 2;
      const blad = Math.max(Math.max(...zestaw.map(g => g.blad)) * 1.06 + 1e-4, sredni * udzialBledu * (0.82 + 0.36 * los(poziom * 17 + z * 3 + 5)));
      const zostajace = new Set(zostaja.map(e => e.i));
      for (const g of zestaw) { g.rodzic = blad; g.wzrost = wzrost; g.znikaja = g.lista.map(e => !zostajace.has(e.i)); }
      nastepne.push(...potnij(zostaja.map(e => ({ i: e.i, h: e.h * wzrost })), poziom, blad));
    }
    biezace = nastepne;
  }
  const wynik = grupy.map(g => {
    const od = kartki.length;
    g.lista.forEach((e, n) => kartki.push({ zrodlo: e.i, polBoku: e.h, znika: !!g.znikaja?.[n] }));
    // Kula obejmuje kartki także po wzroście, do chwili przełączenia.
    const najwiekszy = e => e.h * Math.max(1, g.wzrost) * Math.SQRT2;
    return { od, ile: g.lista.length, blad: g.blad, rodzic: g.rodzic, wzrost: g.wzrost, poziom: g.poziom,
      kula: kula(g.lista.length, (i, k) => srodek[3 * g.lista[i].i + k], i => najwiekszy(g.lista[i])) };
  });
  return { kartki, grupy: wynik };
}
