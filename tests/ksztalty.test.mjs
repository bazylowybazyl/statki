// Kształty stref (src/game/cityPlan/ksztalty.js): odległość ze znakiem (także dokładna elipsa wobec gęstego
// próbkowania krawędzi), pierścienie obrysu (punkty na krawędzi, odchylenie cięciw ≤ tol, ostre naroża, orientacja,
// otwory, prosta = 2 punkty), pola i obwody wobec wzorów, odsunięcie, trójkąty, test „prostokąt w kształcie”,
// powtarzalność i zapis JSON. Bez pomiaru czasu ściany.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  prostokat, kolo, elipsa, wielokat, wycinekPierscienia, pas, suma, czesc, roznica, odsuniecie,
  odlKsztaltu, wKsztalcie, ramkaKsztaltu, naWielokaty, poleKsztaltu, obwodKsztaltu, naTrojkaty,
  prostokatWKsztalcie, odcinkiKrawedzi, odlElipsy
} from '../src/game/cityPlan/ksztalty.js';

const blisko = (a, b, eps, opis) => assert.ok(Math.abs(a - b) <= eps, `${opis}: ${a} ≠ ${b} (±${eps})`);
const wzgl = (a, b, eps, opis) => assert.ok(Math.abs(a - b) <= eps * Math.abs(b), `${opis}: ${a} ≠ ${b} (±${eps} wzgl.)`);

const poleShoelace = (p) => {
  let s = 0;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) s += p[j][0] * p[i][1] - p[i][0] * p[j][1];
  return s / 2;
};
const poleWielokatow = (w) => w.reduce((a, r) => a + poleShoelace(r.p), 0);

/** Sprawdza pierścienie: punkty na krawędzi, cięciwy w tolerancji (próbki co 2% cięciwy), znak pola = zewn. */
function sprawdzObrys(k, tol = 0.25, opis = '') {
  const w = naWielokaty(k, { tol });
  for (const r of w) {
    assert.ok(r.p.length >= 3, `${opis}: pierścień ma ${r.p.length} punktów`);
    assert.equal(poleShoelace(r.p) > 0, r.zewn, `${opis}: orientacja pierścienia (zewn = przeciwnie do zegara)`);
    for (let i = 0; i < r.p.length; i++) {
      const a = r.p[i], b = r.p[(i + 1) % r.p.length];
      assert.ok(Math.abs(odlKsztaltu(k, a[0], a[1])) < 1e-6, `${opis}: punkt ${a} poza krawędzią`);
      for (let t = 0.02; t < 1; t += 0.02) {
        const d = Math.abs(odlKsztaltu(k, a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t));
        assert.ok(d <= tol * 1.0001, `${opis}: cięciwa ${a}–${b} odstaje o ${d} > ${tol}`);
      }
    }
  }
  return w;
}
const maPunkt = (w, x, y, eps) => w.some((r) => r.p.some((q) => Math.hypot(q[0] - x, q[1] - y) < eps));

// Ramanujan (druga przybliżona formuła) — obwód elipsy, błąd względny ~1e-10 przy a / b ≈ 2,4
const obwodRamanujan = (a, b) => {
  const h = ((a - b) / (a + b)) ** 2;
  return Math.PI * (a + b) * (1 + 3 * h / (10 + Math.sqrt(4 - 3 * h)));
};

// ---------------------------------------------------------------------------------------------------------------

test('odległość ze znakiem: prymitywy w punktach kontrolnych', () => {
  const p = prostokat(10, 5, Math.PI / 2, 40, 20); // obrót 90°: dł. bok wzdłuż y
  blisko(odlKsztaltu(p, 10, 5), -10, 1e-12, 'środek prostokąta');
  blisko(odlKsztaltu(p, 10, 25), 0, 1e-12, 'krótki bok');
  blisko(odlKsztaltu(p, 25, 5), 5, 1e-12, 'przy długim boku na zewnątrz');
  blisko(odlKsztaltu(p, 23, 29), 5, 1e-12, 'za narożnikiem (3, 4, 5)');
  assert.equal(wKsztalcie(p, 10, 5), true);
  assert.equal(wKsztalcie(p, 10, 25.001), false);

  const k = kolo(-3, 4, 5);
  blisko(odlKsztaltu(k, 0, 0), 0, 1e-12, 'koło na krawędzi');
  blisko(odlKsztaltu(k, -3, 4), -5, 1e-12, 'środek koła');

  const w = wielokat([[0, 0], [0, 10], [10, 10], [10, 0]]); // obieg zgodny z zegarem
  blisko(odlKsztaltu(w, 5, 5), -5, 1e-12, 'kwadrat — środek');
  blisko(odlKsztaltu(w, 13, 14), 5, 1e-12, 'kwadrat — za narożnikiem');
  blisko(odlKsztaltu(w, 5, -2), 2, 1e-12, 'kwadrat — pod spodem');

  const wy = wycinekPierscienia(0, 0, 10, 20, 0, Math.PI / 2);
  blisko(odlKsztaltu(wy, 15 * Math.cos(0.7), 15 * Math.sin(0.7)), -5, 1e-12, 'wycinek — środek pierścienia');
  blisko(odlKsztaltu(wy, 15, -3), 3, 1e-12, 'wycinek — pod promieniem kat0');
  blisko(odlKsztaltu(wy, 0, 0), 10, 1e-12, 'wycinek — środek okręgów');
  blisko(odlKsztaltu(wy, -3, 24), 5, 1e-12, 'wycinek — za narożnikiem (0, 20)');
  blisko(odlKsztaltu(wy, 30 * Math.cos(1), 30 * Math.sin(1)), 10, 1e-12, 'wycinek — nad łukiem zewnętrznym');
  const pel = wycinekPierscienia(0, 0, 10, 20, 1, 1 + 2 * Math.PI);
  blisko(odlKsztaltu(pel, -12, 0), -2, 1e-12, 'pełny pierścień');

  const pa = pas([[0, 0], [100, 0], [100, 50]], 5);
  blisko(odlKsztaltu(pa, 50, 3), -2, 1e-12, 'pas — w środku');
  blisko(odlKsztaltu(pa, -8, 0), 3, 1e-12, 'pas — za zaokrąglonym końcem');
  blisko(odlKsztaltu(pa, 100, 60), 5, 1e-12, 'pas — za drugim końcem');
});

test('odległość ze znakiem: działania (suma = min, część i różnica = max, odsunięcie)', () => {
  const a = kolo(0, 0, 10), b = kolo(15, 0, 10);
  blisko(odlKsztaltu(suma(a, b), 7.5, 20), Math.min(odlKsztaltu(a, 7.5, 20), odlKsztaltu(b, 7.5, 20)), 1e-12, 'suma');
  blisko(odlKsztaltu(czesc(a, b), 7.5, 0), -2.5, 1e-12, 'część — środek soczewki');
  blisko(odlKsztaltu(roznica(a, b), -5, 0), -5, 1e-12, 'różnica — daleko od b');
  blisko(odlKsztaltu(roznica(a, b), 3, 0), -2, 1e-12, 'różnica — w a, przy b');
  blisko(odlKsztaltu(roznica(a, b), 8, 0), 3, 1e-12, 'różnica — w b');
  blisko(odlKsztaltu(odsuniecie(a, 3), 0, 9), 2, 1e-12, 'odsunięcie do środka');
  blisko(odlKsztaltu(odsuniecie(a, -3), 0, 12), -1, 1e-12, 'odsunięcie na zewnątrz');
  assert.equal(wKsztalcie(roznica(prostokat(0, 0, 0, 100, 60), kolo(0, 0, 10)), 0, 0), false, 'otwór');
  assert.equal(odlKsztaltu(suma(), 0, 0), Infinity, 'pusta suma');
  assert.throws(() => odlKsztaltu({ t: 'trojkat' }, 0, 0), /nieznany rodzaj/);
});

test('elipsa: dokładna odległość wobec gęstego próbkowania krawędzi', () => {
  const ex = 10, ey = -5, ob = 0.4, A = 60, B = 25;
  const k = elipsa(ex, ey, ob, A, B);
  const c = Math.cos(ob), s = Math.sin(ob);
  const pkt = (t) => [ex + A * Math.cos(t) * c - B * Math.sin(t) * s, ey + A * Math.cos(t) * s + B * Math.sin(t) * c];
  const odlWzorcowa = (x, y) => {
    const N = 20000;
    let best = Infinity, bt = 0;
    for (let i = 0; i < N; i++) {
      const t = (i / N) * 2 * Math.PI, [qx, qy] = pkt(t), d = (qx - x) ** 2 + (qy - y) ** 2;
      if (d < best) { best = d; bt = t; }
    }
    // dokładnienie złotym podziałem wokół najlepszej próbki
    let lo = bt - (2 * Math.PI) / N, hi = bt + (2 * Math.PI) / N;
    const f = (t) => { const [qx, qy] = pkt(t); return (qx - x) ** 2 + (qy - y) ** 2; };
    for (let it = 0; it < 100; it++) {
      const m1 = lo + (hi - lo) * 0.381966, m2 = hi - (hi - lo) * 0.381966;
      if (f(m1) < f(m2)) hi = m2; else lo = m1;
    }
    const d = Math.sqrt(f((lo + hi) / 2));
    const u = (x - ex) * c + (y - ey) * s, v = -(x - ex) * s + (y - ey) * c;
    return (u / A) ** 2 + (v / B) ** 2 < 1 ? -d : d;
  };
  const lok = (u, v) => [ex + u * c - v * s, ey + u * s + v * c];
  const punkty = [
    lok(0, 0), lok(20, 0), lok(-50, 0), lok(0, 10), lok(0, -24.9), lok(30, 12), lok(-45, -10), lok(59.9, 0.5),
    lok(61, 0), lok(80, 40), lok(-100, -3), lok(0, 40), lok(35, 21), lok(36, 20), lok(50, -14), lok(-58, 6), lok(5, 1e-9)
  ];
  for (const [x, y] of punkty) blisko(odlKsztaltu(k, x, y), odlWzorcowa(x, y), 1e-7, `elipsa w (${x.toFixed(2)}, ${y.toFixed(2)})`);
  // funkcja rdzenia: koło i odcinek jako przypadki skrajne
  blisko(odlElipsy(5, 5, 3, 4), 0, 1e-12, 'koło jako elipsa');
  blisko(odlElipsy(5, 0, 7, 0), 2, 1e-12, 'elipsa spłaszczona do odcinka');
  blisko(odlKsztaltu(elipsa(0, 0, 0, 20, 50), 0, 49), -1, 1e-9, 'b > a (dłuższa półoś wzdłuż y)');
});

test('pole i obwód: koło, elipsa, prostokąt, wycinek pierścienia', () => {
  const k = kolo(3, 4, 50);
  wzgl(poleKsztaltu(k), Math.PI * 2500, 1e-7, 'pole koła πr²');
  wzgl(obwodKsztaltu(k), 2 * Math.PI * 50, 1e-7, 'obwód koła 2πr');
  const e = elipsa(-20, 7, 0.4, 60, 25);
  wzgl(poleKsztaltu(e), Math.PI * 60 * 25, 1e-7, 'pole elipsy πab');
  wzgl(obwodKsztaltu(e), obwodRamanujan(60, 25), 1e-7, 'obwód elipsy (Ramanujan)');
  sprawdzObrys(e, 0.25, 'elipsa');
  wzgl(poleKsztaltu(prostokat(1, 2, 0.7, 40, 20)), 800, 1e-12, 'pole prostokąta');
  wzgl(obwodKsztaltu(prostokat(1, 2, 0.7, 40, 20)), 120, 1e-12, 'obwód prostokąta');
  const wy = wycinekPierscienia(5, 5, 20, 50, 0.2, 2.0);
  wzgl(poleKsztaltu(wy), 0.5 * 1.8 * (2500 - 400), 1e-7, 'pole wycinka pierścienia');
  wzgl(obwodKsztaltu(wy), 1.8 * (50 + 20) + 2 * 30, 1e-7, 'obwód wycinka pierścienia');
  sprawdzObrys(wy, 0.25, 'wycinek');
  const wy300 = wycinekPierscienia(0, 0, 10, 50, 0, (300 * Math.PI) / 180); // > 180°
  wzgl(poleKsztaltu(wy300), 0.5 * ((300 * Math.PI) / 180) * 2400, 1e-7, 'wycinek 300°');
  // mniejsza tolerancja — więcej punktów, ten sam wynik
  wzgl(poleKsztaltu(k, { tol: 0.02 }), Math.PI * 2500, 1e-8, 'pole koła przy tol 0,02');
});

test('różnica: prostokąt minus ćwiartka elipsy przy narożniku — pole, ostre naroża styku prostej z łukiem', () => {
  const k = roznica(prostokat(0, 0, 0, 100, 60), elipsa(50, 30, 0, 30, 20));
  wzgl(poleKsztaltu(k), 6000 - (Math.PI * 30 * 20) / 4, 1e-7, 'pole');
  const w = sprawdzObrys(k, 0.25, 'prostokąt − elipsa');
  assert.equal(w.length, 1);
  for (const [x, y] of [[50, 10], [20, 30], [-50, -30], [50, -30], [-50, 30]]) {
    assert.ok(maPunkt(w, x, y, 1e-6), `naroże (${x}, ${y})`);
  }
  // obrócony: prostokąt 0,3 rad, elipsa w jego narożu pod innym kątem — naroże wyznaczone niezależnie bisekcją
  const ob = 0.3, c = Math.cos(ob), s = Math.sin(ob);
  const naroz = [50 * c - 30 * s, 50 * s + 30 * c];
  const el = elipsa(naroz[0], naroz[1], 0.7, 28, 17);
  const k2 = roznica(prostokat(0, 0, ob, 100, 60), el);
  const w2 = sprawdzObrys(k2, 0.25, 'obrócony');
  // styk z bokiem x' = 50 (prawy bok w układzie prostokąta): punkt boku, w którym elipsa ma odległość 0
  const bok = (t) => [50 * c - t * s, 50 * s + t * c];
  let lo = -30, hi = 30;
  for (let it = 0; it < 200; it++) { const m = (lo + hi) / 2; if (odlKsztaltu(el, ...bok(m)) > 0) lo = m; else hi = m; }
  const styk = bok((lo + hi) / 2);
  assert.ok(maPunkt(w2, styk[0], styk[1], 0.05), `styk prostej z łukiem ${styk}`);
  assert.ok(maPunkt(w2, styk[0], styk[1], 1e-6), 'styk prostej z łukiem — dokładnie');
});

test('kształt z otworem, wiele części, orientacja i liczba pierścieni', () => {
  const k = roznica(prostokat(0, 0, 0, 100, 60), kolo(0, 0, 10));
  const w = sprawdzObrys(k, 0.25, 'otwór');
  assert.equal(w.length, 2);
  assert.equal(w.filter((r) => r.zewn).length, 1, 'jeden zewnętrzny');
  assert.equal(w.filter((r) => !r.zewn).length, 1, 'jeden otwór');
  assert.ok(poleShoelace(w.find((r) => !r.zewn).p) < 0, 'otwór zgodnie z zegarem');
  assert.equal(w.find((r) => r.zewn).p.length, 4, 'prostokąt: 4 punkty');
  wzgl(poleKsztaltu(k), 6000 - Math.PI * 100, 1e-7, 'pole z otworem');
  // dwie części i wyspa w otworze
  const k2 = suma(roznica(kolo(0, 0, 50), kolo(0, 0, 30)), kolo(0, 0, 10), prostokat(200, 0, 0.2, 40, 30));
  const w2 = sprawdzObrys(k2, 0.25, 'wyspa');
  assert.equal(w2.filter((r) => r.zewn).length, 3);
  assert.equal(w2.filter((r) => !r.zewn).length, 1);
  wzgl(poleKsztaltu(k2), Math.PI * (2500 - 900 + 100) + 1200, 1e-7, 'pole z wyspą');
});

test('wielokąty: wklęsły (wzór shoelace), L, klin — punkty = wierzchołki', () => {
  const zeby = [[0, 30], [10, 10], [20, 30], [30, 10], [40, 30], [40, 0], [0, 0]]; // zgodnie z zegarem
  const kz = wielokat(zeby);
  wzgl(poleKsztaltu(kz), Math.abs(poleShoelace(zeby)), 1e-12, 'wklęsły — pole');
  const wz = sprawdzObrys(kz, 0.25, 'zęby');
  assert.equal(wz.length, 1);
  assert.equal(wz[0].p.length, 7, 'tyle punktów, ile wierzchołków');
  for (const [x, y] of zeby) assert.ok(maPunkt(wz, x, y, 1e-6), `wierzchołek (${x}, ${y})`);

  const L = [[0, 0], [60, 0], [60, 20], [20, 20], [20, 50], [0, 50]];
  const kL = wielokat(L);
  wzgl(poleKsztaltu(kL), 1800, 1e-12, 'L — pole');
  wzgl(obwodKsztaltu(kL), 220, 1e-12, 'L — obwód');
  const wL = sprawdzObrys(kL, 0.25, 'L');
  assert.equal(wL[0].p.length, 6);

  const kat = (5 * Math.PI) / 180;
  const klin = [[0, 0], [100, 0], [100, 100 * Math.tan(kat)]];
  const kk = wielokat(klin);
  wzgl(poleKsztaltu(kk), Math.abs(poleShoelace(klin)), 1e-12, 'klin 5° — pole');
  const wk = sprawdzObrys(kk, 0.25, 'klin');
  assert.equal(wk[0].p.length, 3);
  assert.ok(maPunkt(wk, 0, 0, 1e-6), 'ostry wierzchołek klina');
  // klin z wycinka koła (r0 = 0) i klin między dwoma prostokątami
  const wyk = wycinekPierscienia(3, 4, 0, 50, 0.3, 0.5);
  wzgl(poleKsztaltu(wyk), 0.5 * 0.2 * 2500, 1e-7, 'wycinek-klin');
  assert.ok(maPunkt(sprawdzObrys(wyk, 0.25, 'wycinek-klin'), 3, 4, 1e-6), 'wierzchołek wycinka');
});

test('odsunięcie: koło π(r − d)², prostokąt na zewnątrz (zaokrąglone rogi), L do środka', () => {
  const k = kolo(3, 4, 50);
  wzgl(poleKsztaltu(odsuniecie(k, 7)), Math.PI * 43 * 43, 1e-7, 'koło − 7');
  wzgl(poleKsztaltu(odsuniecie(k, -5)), Math.PI * 55 * 55, 1e-7, 'koło + 5');
  const p = odsuniecie(prostokat(0, 0, 0.5, 40, 20), -5);
  wzgl(poleKsztaltu(p), 800 + 2 * 5 * 60 + Math.PI * 25, 1e-6, 'prostokąt na zewnątrz');
  sprawdzObrys(p, 0.25, 'prostokąt na zewnątrz');
  // L do środka o 3: ramiona 14 m, wklęsły róg zaokrąglony łukiem r = 3 wokół (20, 20)
  const L = wielokat([[0, 0], [60, 0], [60, 20], [20, 20], [20, 50], [0, 50]]);
  wzgl(poleKsztaltu(odsuniecie(L, 3)), 54 * 14 + 14 * 30 + 9 - (9 * Math.PI) / 4, 1e-6, 'L do środka');
  const wL = sprawdzObrys(odsuniecie(L, 3), 0.25, 'L do środka');
  for (const [x, y] of [[3, 3], [57, 3], [57, 17], [17, 47], [3, 47]]) assert.ok(maPunkt(wL, x, y, 1e-6), `naroże (${x}, ${y})`);
});

test('ostre naroża: prostokąt, część wspólna kół, pas z załamaniem; prosta = 2 punkty', () => {
  const p = prostokat(10, 5, 0.3, 40, 20);
  const w = sprawdzObrys(p, 0.25, 'prostokąt');
  assert.equal(w.length, 1);
  assert.equal(w[0].p.length, 4);
  const c = Math.cos(0.3), s = Math.sin(0.3);
  for (const [u, v] of [[20, 10], [-20, 10], [-20, -10], [20, -10]]) {
    assert.ok(maPunkt(w, 10 + u * c - v * s, 5 + u * s + v * c, 1e-6), `narożnik (${u}, ${v})`);
  }
  const soczewka = czesc(kolo(0, 0, 30), kolo(40, 0, 30));
  const ws = sprawdzObrys(soczewka, 0.25, 'soczewka');
  const yn = Math.sqrt(900 - 400);
  assert.ok(maPunkt(ws, 20, yn, 1e-6) && maPunkt(ws, 20, -yn, 1e-6), 'naroża soczewki');
  wzgl(poleKsztaltu(soczewka), 2 * 900 * Math.acos(40 / 60) - 20 * Math.sqrt(3600 - 1600), 1e-7, 'pole soczewki');
  // pas prosty: 2·pol·L + π·pol²; załamanie 90°: wklęsłe naroże po wewnętrznej stronie
  const pa = pas([[0, 0], [100, 0]], 7);
  wzgl(poleKsztaltu(pa), 1400 + Math.PI * 49, 1e-7, 'pas prosty');
  const pz = pas([[0, 0], [100, 0], [100, 80]], 7);
  // prostokąty ramion (nakładka 7 × 7 przy załamaniu raz), dwa półkola końców, ćwiartka koła po zewnętrznej stronie
  wzgl(poleKsztaltu(pz), 2 * 7 * 180 - 49 + Math.PI * 49 + (Math.PI * 49) / 4, 1e-6, 'pas z załamaniem');
  const wz = sprawdzObrys(pz, 0.25, 'pas z załamaniem');
  assert.ok(maPunkt(wz, 93, 7, 1e-6), 'wklęsłe naroże pasu');
});

test('wąskie pasmo (1 m, węższe niż komórka kratki) — pole i końce dokładne', () => {
  for (const rot of [0, 0.3, 1.1]) {
    const c = Math.cos(rot), s = Math.sin(rot), P = (u, v) => [u * c - v * s, u * s + v * c];
    const k = roznica(prostokat(0, 0, rot, 100, 41), prostokat(...P(0, 15.5), rot, 120, 30), prostokat(...P(0, -15.5), rot, 120, 30));
    wzgl(poleKsztaltu(k), 100, 1e-7, `pasmo 1 m, obrót ${rot}`);
    const w = sprawdzObrys(k, 0.25, 'pasmo');
    assert.equal(w.length, 1);
    assert.equal(w[0].p.length, 4, 'pasmo = prostokąt 100 × 1');
  }
});

test('naTrojkaty: pole = pole wielokątów, bez zdegenerowanych, przeciwnie do zegara, otwory puste', () => {
  const otwory = [];
  for (let i = -2; i <= 2; i++) for (let j = -1; j <= 1; j++) otwory.push(kolo(i * 35, j * 30, 6 + ((i + j + 9) % 3)));
  const przypadki = [
    roznica(prostokat(0, 0, 0.2, 200, 120), ...otwory),
    roznica(prostokat(0, 0, 0, 100, 60), elipsa(50, 30, 0, 30, 20)),
    wielokat([[0, 30], [10, 10], [20, 30], [30, 10], [40, 30], [40, 0], [0, 0]]),
    suma(roznica(kolo(0, 0, 50), kolo(0, 0, 30)), kolo(0, 0, 10)),
    pas([[0, 0], [100, 0], [100, 80], [20, 60]], 7)
  ];
  for (const k of przypadki) {
    const { pozycje, indeksy } = naTrojkaty(k);
    assert.ok(pozycje instanceof Float64Array && indeksy instanceof Uint32Array);
    assert.equal(indeksy.length % 3, 0);
    let s = 0;
    for (let i = 0; i < indeksy.length; i += 3) {
      const a = indeksy[i], b = indeksy[i + 1], c = indeksy[i + 2];
      const A = ((pozycje[2 * b] - pozycje[2 * a]) * (pozycje[2 * c + 1] - pozycje[2 * a + 1]) -
        (pozycje[2 * b + 1] - pozycje[2 * a + 1]) * (pozycje[2 * c] - pozycje[2 * a])) / 2;
      assert.ok(A > 1e-9, `trójkąt ${i / 3} zdegenerowany albo odwrócony (pole ${A})`);
      s += A;
      // środek trójkąta w kształcie (otwory nie są pokryte)
      const cx = (pozycje[2 * a] + pozycje[2 * b] + pozycje[2 * c]) / 3, cy = (pozycje[2 * a + 1] + pozycje[2 * b + 1] + pozycje[2 * c + 1]) / 3;
      assert.ok(odlKsztaltu(k, cx, cy) < 0.25, `środek trójkąta (${cx}, ${cy}) poza kształtem`);
    }
    const w = naWielokaty(k);
    wzgl(s, poleWielokatow(w), 1e-9, 'suma pól trójkątów = pole wielokątów');
    wzgl(s, poleKsztaltu(k), 1e-2, 'suma pól trójkątów ≈ pole kształtu (tolerancja obrysu)');
    // wierzchołki = punkty pierścieni (krawędź zgodna z naWielokaty)
    assert.equal(pozycje.length / 2, w.reduce((a, r) => a + r.p.length, 0));
  }
});

test('prostokatWKsztalcie: łuk elipsy, otwór, zapas, obrót', () => {
  const k = roznica(prostokat(0, 0, 0, 100, 60), elipsa(50, 30, 0, 30, 20), kolo(-20, 0, 8));
  assert.equal(prostokatWKsztalcie(k, -40, -20, 0, 10, 10), true, 'w środku');
  assert.equal(prostokatWKsztalcie(k, -20, 0, 0, 30, 4), false, 'przez otwór');
  assert.equal(prostokatWKsztalcie(k, -20, 0, 0, 30, 30), false, 'otwór cały w prostokącie');
  assert.equal(prostokatWKsztalcie(k, -20, 0, 0, 4, 4), false, 'w otworze');
  assert.equal(prostokatWKsztalcie(k, 60, 0, 0, 4, 4), false, 'środek poza kształtem');
  assert.equal(prostokatWKsztalcie(k, -46, 0, 0, 8.2, 4), false, 'wystaje za bok o 0,1 m');
  assert.equal(prostokatWKsztalcie(k, -45.9, 0, 0, 8, 4), true, 'przy boku, 0,1 m od niego');
  // nad otworem: dół prostokąta 2 m nad kołem (y = 8)
  assert.equal(prostokatWKsztalcie(k, -20, 12, 0, 10, 4, 1.9), true, 'zapas 1,9 m < 2 m');
  assert.equal(prostokatWKsztalcie(k, -20, 12, 0, 10, 4, 2.1), false, 'zapas 2,1 m > 2 m');
  // prostokąt styczny do łuku elipsy: róg na normalnej do elipsy w punkcie (50 − 30 cos t, 30 − 20 sin t)
  const t = 0.8, px = 50 - 30 * Math.cos(t), py = 30 - 20 * Math.sin(t);
  let nx = -Math.cos(t) / 30, ny = -Math.sin(t) / 20;
  const nl = Math.hypot(nx, ny); nx /= nl; ny /= nl; // normalna elipsy na zewnątrz łuku (w stronę kształtu)
  const ob = Math.atan2(ny, nx); // długi bok wzdłuż normalnej, krótki bok styczny do łuku
  const naOdl = (d) => [px + nx * (d + 6), py + ny * (d + 6)]; // środek prostokąta 12 × 4: bok przy łuku w odl. d
  assert.equal(prostokatWKsztalcie(k, ...naOdl(0.15), ob, 12, 4), true, 'styczny 0,15 m od łuku');
  assert.equal(prostokatWKsztalcie(k, ...naOdl(-0.05), ob, 12, 4), false, 'wchodzi w łuk na 0,05 m');
  assert.equal(prostokatWKsztalcie(k, ...naOdl(1.2), ob, 12, 4, 1), true, 'zapas 1 m przy odległości 1,2 m');
  assert.equal(prostokatWKsztalcie(k, ...naOdl(0.8), ob, 12, 4, 1), false, 'zapas 1 m przy odległości 0,8 m');
  // każdy przyjęty prostokąt jest w kształcie (próbki boków i wnętrza co ≤ 0,25 m)
  let ziarno = 7;
  const los = () => ((ziarno = (ziarno * 16807) % 2147483647) / 2147483647);
  let przyjete = 0;
  for (let i = 0; i < 400; i++) {
    const x = -50 + 100 * los(), y = -30 + 60 * los(), o = los() * Math.PI, dl = 4 + 16 * los(), gl = 2 + 8 * los(), z = los() < 0.5 ? 0 : 1.5;
    if (!prostokatWKsztalcie(k, x, y, o, dl, gl, z)) continue;
    przyjete++;
    const c = Math.cos(o), s = Math.sin(o);
    for (let u = -dl / 2; u <= dl / 2 + 1e-9; u += dl / Math.ceil(dl / 0.25)) {
      for (let v = -gl / 2; v <= gl / 2 + 1e-9; v += gl / Math.ceil(gl / 0.25)) {
        assert.ok(odlKsztaltu(k, x + u * c - v * s, y + u * s + v * c) <= -z + 1e-9, `przyjęty prostokąt wystaje (${x}, ${y})`);
      }
    }
  }
  assert.ok(przyjete > 40, `za mało przyjętych prostokątów (${przyjete})`);
});

test('powtarzalność i zapis JSON: ten sam wynik z kopii kształtu', () => {
  const k = roznica(
    prostokat(1000, -400, 0.35, 750, 540),
    pas([[700, -500], [1100, -300], [1200, -150]], 13),
    pas([[900, -700], [950, -100]], 30),
    elipsa(1250, -450, 0.4, 45, 28),
    kolo(800, -250, 35),
    wycinekPierscienia(1100, -600, 20, 60, 1, 2.5)
  );
  const k2 = JSON.parse(JSON.stringify(k));
  const k3 = JSON.parse(JSON.stringify(k));
  assert.deepEqual(naWielokaty(k2), naWielokaty(k3), 'dwa niezależne liczenia');
  assert.deepEqual(naWielokaty(k), naWielokaty(k2), 'kształt z JSON');
  assert.deepEqual(naWielokaty(k), naWielokaty(k), 'drugie wywołanie (pamięć podręczna)');
  assert.equal(poleKsztaltu(k), poleKsztaltu(k2));
  assert.deepEqual(naTrojkaty(k), naTrojkaty(k3));
  for (const [x, y] of [[1000, -400], [1250, -430], [900, -300], [1300, -200]]) assert.equal(odlKsztaltu(k, x, y), odlKsztaltu(k2, x, y));
  assert.deepEqual(ramkaKsztaltu(k), ramkaKsztaltu(k2));
  assert.ok(Object.isFrozen(k) && Object.isFrozen(k.b) && Object.isFrozen(k.b[0].p[0]), 'konstruktory zamrażają dane');
  // strefa bloku: obrys w tolerancji, pole zgodne z gęstym próbkowaniem przynależności
  sprawdzObrys(k, 0.25, 'blok');
  const R = ramkaKsztaltu(k);
  let ile = 0;
  for (let x = R.x0 + 1; x < R.x1; x += 2) for (let y = R.y0 + 1; y < R.y1; y += 2) if (wKsztalcie(k, x, y)) ile++;
  wzgl(poleKsztaltu(k), ile * 4, 2e-3, 'pole bloku wobec próbkowania co 2 m');
  for (const r of naWielokaty(k)) for (const [x, y] of r.p) assert.ok(x >= R.x0 && x <= R.x1 && y >= R.y0 && y <= R.y1, 'punkt w ramce');
});

test('odcinkiKrawedzi: proste po 2 punkty, łuk elipsy jednym odcinkiem; ramka', () => {
  const k = roznica(prostokat(0, 0, 0, 100, 60), elipsa(50, 30, 0, 30, 20));
  const [r] = odcinkiKrawedzi(k);
  assert.equal(r.zewn, true);
  assert.deepEqual(r.odcinki.map((o) => o.rodzaj).sort(), ['luk', 'prosta', 'prosta', 'prosta', 'prosta']);
  for (const o of r.odcinki) if (o.rodzaj === 'prosta') assert.equal(o.p.length, 2);
  const luk = r.odcinki.find((o) => o.rodzaj === 'luk');
  const konce = [luk.p[0], luk.p[luk.p.length - 1]].map((q) => q.map((v) => Math.round(v * 1e6) / 1e6));
  assert.deepEqual(konce.sort(), [[20, 30], [50, 10]].sort());
  const [rk] = odcinkiKrawedzi(kolo(0, 0, 10));
  assert.equal(rk.odcinki.length, 1);
  assert.equal(rk.odcinki[0].rodzaj, 'luk');
  const R = ramkaKsztaltu(elipsa(10, 20, Math.PI / 2, 30, 5));
  blisko(R.x0, 5, 1e-9, 'ramka elipsy x0'); blisko(R.x1, 15, 1e-9, 'x1'); blisko(R.y0, -10, 1e-9, 'y0'); blisko(R.y1, 50, 1e-9, 'y1');
  const pusta = czesc(kolo(0, 0, 1), kolo(10, 0, 1));
  assert.deepEqual(naWielokaty(pusta), []);
  assert.equal(poleKsztaltu(pusta), 0);
  assert.equal(prostokatWKsztalcie(pusta, 0, 0, 0, 0.1, 0.1), false);
});
