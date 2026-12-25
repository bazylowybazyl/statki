// TABLICE SZYBKIEJ KOLEI (moduł czysty): gdzie stoją ekrany stacji i zjazdów w mieście A i co na nich jest. To nie propaganda, tylko informacja: dokąd jedzie kolej, jak długo i ilu czeka.
// Powierzchnie podaje obraz pokładu (`lewa.ekrany()`: znak stacji, hala, pawilony) i obraz toru (`miejscaEkranow()`: tarcze portali i czoła komór), rysuje je `src/3d/propaganda/ekranyKolei.js`.
//
// Każda tablica to jeden prostokąt w osiach ringu i kawałek wspólnego obrazu (`POLA`). Treść zmienia się najwyżej raz na sekundę i tylko wtedy, gdy naprawdę jest inna (`klucz`).

/** Wspólny obraz tablic: rozmiar i pola [x, y, szerokość, wysokość] w pikselach. Proporcje pól są takie jak ekranów, więc litery nie są rozciągnięte. */
export const OBRAZ_TABLIC = Object.freeze({ W: 2048, H: 1232 });
export const POLA = Object.freeze({
  odjazdy: Object.freeze([0, 0, 2048, 683]),            // znak stacji 420 × 140 m
  cel: Object.freeze([0, 688, 1108, 191]),              // tarcza portalu 660 × 114 m
  wylot: Object.freeze([0, 884, 1360, 196]),            // czoło komory 1800 × 260 m
  'perony-lewo': Object.freeze([1112, 688, 930, 180]),  // hala 124 × 24 m
  'perony-prawo': Object.freeze([1366, 884, 677, 131]),
  zejscie: Object.freeze([0, 1084, 980, 144])         // pawilon 68 × 10 m
});
/** [m] tablica rysuje się do tej odległości i tyle stoi przed swoją ścianą z bliska. */
export const TABLICE = Object.freeze({ zasieg: 60000, przed: .6 });

/** Które pole pokazuje ekran o nazwie z zestawu; `ku` — zwrot wzdłuż ringu (+1 patrzy ku Bramie). Ekran bez pola zostaje zgaszony. */
export function polePowierzchni(nazwa, modul, ku) {
  if (nazwa === 'cel') return modul.startsWith('komora') ? 'wylot' : 'cel';
  if (nazwa === 'kierunek') return ku > 0 ? 'perony-lewo' : 'perony-prawo';
  return POLA[nazwa] ? nazwa : null;
}

/**
 * `o` — orbita trasy, `poklad` — [{ modul, odcinek, s, lista: [{ nazwa, srodek: [x, y, z], ku: [x, y], szer, wys }] }], `tor` — [{ id, odcinek, s, bok, z, lustro, strona, u: [od, do], x, y: [od, do], zz: [dół, góra], nazwa }].
 * → grupy po jednej na odcinek szyn: [{ odcinek, x, y (początek w osiach ringu), sx, sy, sz, promien, pos, nor, uv, metry, idx, ile }]. `pos` jest względem początku grupy, już obrócone, `uv` w pikselach obrazu / rozmiar, `metry` — położenie na ekranie.
 */
export function ukladTablic({ o, poklad = [], tor = [] }) {
  const wg = new Map(), dodaj = (odcinek, s, srodek, ku, szer, wys, pole) => { if (!pole) return; (wg.get(odcinek) ?? wg.set(odcinek, []).get(odcinek)).push({ s, srodek, ku, szer, wys, pole }); };
  for (const m of poklad) for (const e of m.lista) dodaj(m.odcinek, m.s, e.srodek, e.ku, e.szer, e.wys, polePowierzchni(e.nazwa, m.modul, e.ku[0]));
  for (const e of tor) { const sr = (e.y[0] + e.y[1]) / 2; dodaj(e.odcinek, e.s, [e.x, e.bok + (e.lustro ? -sr : sr), e.z + (e.zz[0] + e.zz[1]) / 2], [e.strona, 0], e.u[1] - e.u[0], e.zz[1] - e.zz[0], polePowierzchni(e.nazwa, e.id, e.strona)); }
  const grupy = [];
  for (const [odcinek, lista] of wg) {
    const s0 = lista.reduce((a, q) => a + q.s, 0) / lista.length, a0 = o.kat - s0 / o.r, x0 = o.r * Math.cos(a0), y0 = o.r * Math.sin(a0), pos = [], nor = [], uv = [], metry = [], idx = []; let n = 0;
    for (const q of lista) {
      const a = o.kat - q.s / o.r, c = Math.cos(a), t = Math.sin(a), R = o.r + q.srodek[1], [kx, ky] = q.ku, P = POLA[q.pole];
      // osie miejsca w świecie: wzdłuż toru (t, −c), w stronę kosmosu (c, t); czyta się w prawo od patrzącego na ekran
      const cx = R * c + q.srodek[0] * t - x0, cy = R * t - q.srodek[0] * c - y0, nx = kx * t + ky * c, ny = -kx * c + ky * t, rx = -ny, ry = nx;
      for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        pos.push(cx + rx * i * q.szer / 2, cy + ry * i * q.szer / 2, q.srodek[2] + j * q.wys / 2); nor.push(nx, ny, 0); metry.push(i * q.szer / 2, j * q.wys / 2);
        uv.push((P[0] + (i > 0 ? P[2] - .5 : .5)) / OBRAZ_TABLIC.W, 1 - (P[1] + (j > 0 ? .5 : P[3] - .5)) / OBRAZ_TABLIC.H);
      }
      idx.push(n, n + 1, n + 2, n, n + 2, n + 3); n += 4;
    }
    const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity]; for (let i = 0; i < pos.length; i++) { lo[i % 3] = Math.min(lo[i % 3], pos[i]); hi[i % 3] = Math.max(hi[i % 3], pos[i]); }
    grupy.push({ odcinek, s: s0, x: x0, y: y0, sx: (lo[0] + hi[0]) / 2, sy: (lo[1] + hi[1]) / 2, sz: (lo[2] + hi[2]) / 2, promien: Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) / 2 + 60, pos, nor, uv, metry, idx, ile: lista.length });
  }
  return grupy;
}

const minuty = (t) => { const s = Math.ceil(Math.max(0, t)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; }, okolo = (t) => minuty(Math.max(5, Math.round(t / 5) * 5));
const wersaliki = (t) => String(t).toLocaleUpperCase('pl');
/**
 * Co jest na tablicach: `cele` — [{ nazwa, czas [s], wybrany }] z najbliższej stacji, `kolejka` — { przede, czas, faza } albo null.
 * → { klucz, odjazdy: [[lewa, prawa, akcent]…], cel: [nazwa, czas], wylot: nazwa }. Kolejka z zapowiedzią co 5 s, więc obraz nie zmienia się co klatkę.
 */
export function trescTablic({ cele = [], kolejka = null }) {
  const w = cele.find((c) => c.wybrany) ?? cele[0] ?? { nazwa: 'Palma Nova', czas: NaN }, czas = (t) => (Number.isFinite(t) ? minuty(t) : ''), k = kolejka;
  const krotko = (c) => wersaliki(c.nazwa.split(',')[0]), odjazdy = (cele.length ? cele : [w]).slice(0, 2).map((c) => [krotko(c), czas(c.czas), false]);
  odjazdy.push(k?.faza ? ['TWOJA PLATFORMA', k.przede || k.czas > 1 ? okolo(k.czas) : 'STOI', true] : k?.przede ? ['KOLEJKA', String(k.przede), false] : ['WOLNY TOR', '', false]);
  const t = { odjazdy, cel: [krotko(w), czas(w.czas)], wylot: krotko(w) }; t.klucz = JSON.stringify(t); return t;
}
