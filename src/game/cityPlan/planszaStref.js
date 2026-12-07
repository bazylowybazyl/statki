// PLANSZA STREF — odosobnione strefy zabudowy do oglądania i strojenia wypełniania (`zabudowaStrefy.js`): koło,
// elipsa, prostokąt z łukiem ronda (przykład użytkownika: kąt prosty z jednej strony, ćwiartka elipsy ronda z drugiej),
// klin, L, wklęsły wielokąt, wycinek pierścienia, prostokąt z otworem, pełny blok oczek. Te same kształty co w teście
// `tests/zabudowaStrefy.test.mjs` (tu rozstawione w kratce 3 × 3). Czysty JS, bez three i DOM.
//
// Czytają ją: podgląd 2D `scripts/miasto/plansza-stref.mjs`, widok „Plansza kształtów” strony złożonej
// (`dema/miasto-razem.html?plansza=1` — grunt z `gruntPlanszy`, zabudowa z `ukladPlanszy`).
import { prostokat, kolo, elipsa, wielokat, wycinekPierscienia, roznica, odsuniecie, ramkaKsztaltu, naWielokaty, naTrojkaty } from './ksztalty.js';
import { Bufor } from './grunt/bufor.js';
import { WYS, R } from './grunt/przekroje.js';

/** Rozstaw kratki planszy [m] i połowa boku planszy (z marginesem). */
export const PLANSZA = Object.freeze({ rozstaw: 1300, polowa: 2050, chodnik: 6 });

/** Siatka oczek 3 × 3 bloku (oczko 250 × 180 m) obróconego o `obrot` wokół (x, y). */
const siatkaBloku = (x, y, obrot) => {
  const ux = Math.cos(obrot), uy = Math.sin(obrot), vx = -uy, vy = ux;
  const oczka = [];
  for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) oczka.push([x + i * 250 * ux + j * 180 * vx, y + i * 250 * uy + j * 180 * vy]);
  return { u: [ux, uy], oczka, kwartal: [224, 154] };
};

/** Strefy planszy: [{ id, nazwa, ksztalt, siatka?, regularna? }] — środki w kratce 3 × 3 co `PLANSZA.rozstaw`. */
export function strefyPlanszy() {
  const S = PLANSZA.rozstaw, m = (k) => [((k % 3) - 1) * S, (1 - Math.floor(k / 3)) * S];
  const lista = [
    ['kolo', 'koło', (x, y) => ({ ksztalt: kolo(x, y, 300) })],
    ['elipsa', 'elipsa', (x, y) => ({ ksztalt: elipsa(x, y, 0.4, 380, 220) })],
    ['luk', 'prostokąt z łukiem ronda', (x, y) => ({ ksztalt: roznica(prostokat(x, y, 0, 724, 514), elipsa(x + 362, y + 257, 0, 260, 200)), siatka: siatkaBloku(x, y, 0) })],
    ['klin', 'klin', (x, y) => ({ ksztalt: wielokat([[x - 300, y - 180], [x + 320, y - 180], [x - 300, y + 180]]) })],
    ['L', 'L', (x, y) => ({ ksztalt: wielokat([[x - 300, y - 280], [x + 300, y - 280], [x + 300, y - 60], [x - 80, y - 60], [x - 80, y + 280], [x - 300, y + 280]]) })],
    ['wklesly', 'wklęsły wielokąt', (x, y) => ({ ksztalt: wielokat([[x - 280, y - 230], [x + 240, y - 170], [x + 100, y + 10], [x + 280, y + 230], [x - 160, y + 190], [x - 100, y - 10]]) })],
    ['wycinek', 'wycinek pierścienia', (x, y) => ({ ksztalt: wycinekPierscienia(x - 150, y - 250, 220, 520, 0.2, 1.9) })],
    ['otwor', 'prostokąt z otworem', (x, y) => ({ ksztalt: roznica(prostokat(x, y, 0.3, 724, 514), kolo(x, y, 160)), siatka: siatkaBloku(x, y, 0.3) })],
    ['blok', 'pełny blok', (x, y) => ({ ksztalt: prostokat(x, y, 0.2, 724, 514), siatka: siatkaBloku(x, y, 0.2), regularna: true })]
  ];
  return lista.map(([id, nazwa, f], k) => ({ id, nazwa, ...f(...m(k)) }));
}

/** Środek ramki strefy [m] i jej większy bok — kadr widoku. */
export function kadrStrefy(s) {
  const r = ramkaKsztaltu(s.ksztalt);
  return { x: (r.x0 + r.x1) / 2, y: (r.y0 + r.y1) / 2, szer: Math.max(r.x1 - r.x0, (r.y1 - r.y0) * 1.6) + 260 };
}

/**
 * PLANSZA POZIOMÓW ZABUDOWY (`poziomyZabudowy.js`: 1 niska, 2 średnia, 3 wysoka, 4 MEGA): te same strefy — pełny blok
 * oczek, prostokąt z łukiem ronda, koło (osiedle okrągłe) — w czterech kolumnach, po jednej na poziom. Strefa ma `poziom`
 * i `grupa` (`p1`…`p4` — kadr poziomu); łuk ronda ma `zblizenie` — kadr poziomu to jego zbliżenie (kwartały oczek i pierzeja
 * gięta; cała kolumna 3 × ~700 m w kadrze 16 : 10 byłaby niewiele bliżej niż cała plansza). Środki w kratce 4 × 3 co
 * `POZIOMY_PLANSZY.rozstaw` [m].
 */
export const POZIOMY_PLANSZY = Object.freeze({ rozstaw: Object.freeze([980, 760]) });
export function strefyPoziomow() {
  const [sx, sy] = POZIOMY_PLANSZY.rozstaw;
  const out = [];
  for (let lv = 1; lv <= 4; lv++) {
    const x = (lv - 2.5) * sx;
    const rzedy = [
      ['blok', 'pełny blok', (y) => ({ ksztalt: prostokat(x, y, 0, 724, 514), siatka: siatkaBloku(x, y, 0), regularna: true })],
      ['luk', 'prostokąt z łukiem ronda', (y) => ({ ksztalt: roznica(prostokat(x, y, 0, 724, 514), elipsa(x + 362, y + 257, 0, 260, 200)), siatka: siatkaBloku(x, y, 0) })],
      ['kolo', 'koło', (y) => ({ ksztalt: kolo(x, y, 300) })]
    ];
    rzedy.forEach(([id, nazwa, f], r) => out.push({ id: `p${lv}-${id}`, nazwa: `${nazwa} — poziom ${lv}`, poziom: lv, grupa: `p${lv}`, ...(id === 'luk' ? { zblizenie: true } : {}), ...f((1 - r) * sy) }));
  }
  return out;
}

/**
 * Kadr planszy: strefa o danym `id`, grupa stref (`grupa`, np. poziom — strefy grupy z `zblizenie`, a bez nich cała
 * grupa) albo — dla każdego innego id — cała plansza (ramka wszystkich stref).
 */
export function kadrPlanszy(strefy, id) {
  const s = strefy.find((z) => z.id === id);
  if (s) return kadrStrefy(s);
  const g = strefy.filter((z) => z.grupa === id);
  const zb = g.filter((z) => z.zblizenie);
  const lista = zb.length ? zb : g.length ? g : strefy;
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const z of lista) { const r = ramkaKsztaltu(z.ksztalt); x0 = Math.min(x0, r.x0); y0 = Math.min(y0, r.y0); x1 = Math.max(x1, r.x1); y1 = Math.max(y1, r.y1); }
  return { x: (x0 + x1) / 2, y: (y0 + y1) / 2, szer: Math.max(x1 - x0, (y1 - y0) * 1.6) + 260 };
}

/**
 * GRUNT PLANSZY w formacie `gruntMiasta` (kawałki dla `zbudujSiatkiGruntu`): pod całą planszą bruk, wokół każdej strefy
 * chodnik 6 m z krawężnikiem po zewnętrznym obrysie, na strefie płyta — wszystko po prawdziwym obrysie kształtu
 * (łuk, nie schodki: `naTrojkaty` / `naWielokaty`, tolerancja 0,05 m).
 */
export function gruntPlanszy(strefy) {
  const B = new Bufor(1000);
  const H = PLANSZA.polowa;
  // bruk pod planszą (kwadraty 500 m — bez długich trójkątów)
  for (let x = -H; x < H; x += 500) for (let y = -H; y < H; y += 500) {
    const P = [[x, y], [x + 500, y], [x + 500, y + 500], [x, y + 500]];
    B.zacznij('grunt', x + 250, y + 250).pedzel(R.bruk);
    B.quadPoziomy(P, WYS.teren, P.map((q) => q[0]), P.map((q) => q[1]));
  }
  const plat = (ksztalt, rodzaj, z, x, y) => {
    const { pozycje: pz, indeksy: iz } = naTrojkaty(ksztalt, { tol: 0.05 });
    if (!iz.length) return;
    B.zacznij('grunt', x, y).pedzel(rodzaj);
    const v = [];
    for (let q = 0; q < pz.length; q += 2) v.push(B.v(pz[q], pz[q + 1], z, 0, 0, 1, pz[q], pz[q + 1]));
    for (let q = 0; q < iz.length; q += 3) B.t(v[iz[q]], v[iz[q + 1]], v[iz[q + 2]]);
  };
  for (const s of strefy) {
    const { x, y } = kadrStrefy(s);
    const zewn = odsuniecie(s.ksztalt, -PLANSZA.chodnik);
    plat(s.ksztalt, R.plyta, WYS.plyta, x, y);
    plat(roznica(zewn, s.ksztalt), R.chodnik, WYS.chodnik, x, y);
    // krawężnik: lico po zewnętrznym obrysie chodnika (wnętrze po lewej — lico na zewnątrz)
    B.pedzel(R.kraweznik);
    for (const pr of naWielokaty(zewn, { tol: 0.05 })) {
      const p = pr.p;
      for (let q = 0; q < p.length; q++) {
        const a = p[q], b = p[(q + 1) % p.length];
        B.sciana(a[0], a[1], b[0], b[1], 0, WYS.chodnik, 0, WYS.chodnik, -1);
      }
    }
  }
  const kawalki = B.wynik();
  return { wersja: 1, kawalek: 1000, kawalki, pasy: [], laczniki: [], chodniki: [], przejscia: [], liniaStopu: [], filary: [], torKolei: [], wiadukty: [], lacznice: [], polaczenia: [], liczby: { trojkaty: B.trojkaty, odrzucone: B.odrzucone, kawalki: kawalki.length, strefy: strefy.length } };
}
