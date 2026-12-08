// City builder — PLANSZA POŁĄCZEŃ DRÓG: każdy rodzaj połączenia (ślepy koniec, zakręt, przejście klas, T i krzyż tej
// samej i różnych klas, kąt ostry, rozwidlenie Y, wloty rond, skrzyżowania blisko siebie, łuk w prostą) w komórce 700 m
// na północny wschód od cytadeli. `planszaPolaczen()` → [{ id, opis, polecenia, widok: { x, y, zoom } }]; `ZABLOKOWANE`
// — przypadki, które polecenie odrzuca z opisem (wzorzec w opisie błędu). Test: `tests/cityBuilder.test.mjs`; obraz:
// strona `dema/budowa-miasta.html` — `import('/tests/helpers/planszaPolaczen.mjs')`, polecenia przez `__budowa.wykonaj`,
// widok `__budowa.setView(widok)` (zrzuty i arkusz: reguła obszaru, „Weryfikacja”).
export function planszaPolaczen() {
  const C = (i, j) => [900 + 700 * i, 900 + 700 * j];
  const d = (p, kl) => ({ typ: 'droga', ksztalt: 'prosta', punkty: p, klasa: kl });
  const out = [];
  const dodaj = (id, opis, i, j, polecenia, widok = {}) => {
    const [cx, cy] = C(i, j);
    out.push({ id, opis, polecenia: polecenia(cx, cy), widok: { x: cx + (widok.dx || 0), y: cy + (widok.dy || 0), zoom: widok.zoom || 2.2 } });
  };
  // 1. ślepe końce czterech klas
  dodaj('k01', 'ślepy koniec: dojazd, ulica, aleja, arteria', 0, 0, (x, y) => [
    d([[x - 300, y + 140], [x + 100, y + 140]], 'dojazd'), d([[x - 300, y + 60], [x + 100, y + 60]], 'ulica'),
    d([[x - 300, y - 40], [x + 100, y - 40]], 'aleja'), d([[x - 300, y - 150], [x + 100, y - 150]], 'arteria')
  ], { dx: 60, dy: -10, zoom: 1.9 });
  // 2. zakręty 90°: ta sama klasa i różne
  dodaj('k02', 'zakręt 90°: ulica / ulica', 1, 0, (x, y) => [d([[x - 300, y], [x, y]], 'ulica'), d([[x, y], [x, y + 300]], 'ulica')], { dx: -20, dy: 20 });
  dodaj('k03', 'zakręt 90°: arteria / arteria', 2, 0, (x, y) => [d([[x - 300, y], [x, y]], 'arteria'), d([[x, y], [x, y + 300]], 'arteria')], { dx: -30, dy: 30 });
  dodaj('k04', 'zakręt 90°: dojazd / arteria', 3, 0, (x, y) => [d([[x - 300, y], [x, y]], 'dojazd'), d([[x, y], [x, y + 300]], 'arteria')], { dx: -20, dy: 40 });
  dodaj('k05', 'zakręt 45°: ulica / aleja', 4, 0, (x, y) => [d([[x - 300, y], [x, y]], 'ulica'), d([[x, y], [x + 220, y + 220]], 'aleja')], { dx: 0, dy: 40 });
  // 3. przejścia klas w linii
  dodaj('k06', 'przejścia w linii: dojazd → ulica → aleja → arteria', 5, 0, (x, y) => [
    d([[x - 300, y], [x - 150, y]], 'dojazd'), d([[x - 150, y], [x, y]], 'ulica'), d([[x, y], [x + 150, y]], 'aleja'), d([[x + 150, y], [x + 300, y]], 'arteria')
  ], { dx: 0, dy: 0, zoom: 1.6 });
  // 4. T i krzyż tej samej klasy
  for (const [k, kl, i] of [['k07', 'dojazd', 0], ['k08', 'ulica', 1], ['k09', 'aleja', 2], ['k10', 'arteria', 3]]) {
    dodaj(k, `T i krzyż: ${kl} / ${kl}`, i, 1, (x, y) => [
      d([[x - 300, y], [x + 300, y]], kl), d([[x - 140, y], [x - 140, y + 260]], kl), d([[x + 140, y - 260], [x + 140, y + 260]], kl)
    ], { zoom: 1.6 });
  }
  // 5. T i krzyż różnych klas
  dodaj('k11', 'T i krzyż: arteria / dojazd', 4, 1, (x, y) => [
    d([[x - 300, y], [x + 300, y]], 'arteria'), d([[x - 140, y], [x - 140, y + 260]], 'dojazd'), d([[x + 140, y - 260], [x + 140, y + 260]], 'dojazd')
  ], { zoom: 1.6 });
  dodaj('k12', 'T i krzyż: ulica (główna) / aleja (dochodząca)', 5, 1, (x, y) => [
    d([[x - 300, y], [x + 300, y]], 'ulica'), d([[x - 140, y], [x - 140, y + 260]], 'aleja'), d([[x + 140, y - 260], [x + 140, y + 260]], 'aleja')
  ], { zoom: 1.6 });
  dodaj('k13', 'T i krzyż: aleja / ulica', 6, 1, (x, y) => [
    d([[x - 300, y], [x + 300, y]], 'aleja'), d([[x - 140, y], [x - 140, y + 260]], 'ulica'), d([[x + 140, y - 260], [x + 140, y + 260]], 'ulica')
  ], { zoom: 1.6 });
  dodaj('k14', 'T i krzyż: arteria / aleja', 6, 0, (x, y) => [
    d([[x - 300, y], [x + 300, y]], 'arteria'), d([[x - 140, y], [x - 140, y + 260]], 'aleja'), d([[x + 140, y - 260], [x + 140, y + 260]], 'aleja')
  ], { zoom: 1.6 });
  // 6. kąty ostre i rozwidlenie Y
  const pod = (x, y, kat, L) => [x + Math.cos(kat) * L, y + Math.sin(kat) * L];
  dodaj('k15', 'kąt ostry 35°: ulica z ulicy', 0, 2, (x, y) => [d([[x - 300, y], [x + 300, y]], 'ulica'), d([[x - 100, y], pod(x - 100, y, (35 * Math.PI) / 180, 300)], 'ulica')], { dx: 0, dy: 40 });
  dodaj('k16', 'kąt ostry 40°: aleja z alei', 1, 2, (x, y) => [d([[x - 300, y], [x + 300, y]], 'aleja'), d([[x - 100, y], pod(x - 100, y, (40 * Math.PI) / 180, 300)], 'aleja')], { dx: 0, dy: 40 });
  dodaj('k17', 'kąt ostry 30°: dojazd z arterii', 2, 2, (x, y) => [d([[x - 300, y], [x + 300, y]], 'arteria'), d([[x - 100, y], pod(x - 100, y, (30 * Math.PI) / 180, 300)], 'dojazd')], { dx: 0, dy: 40 });
  dodaj('k18', 'rozwidlenie Y: ulica w dwie ulice (±30°)', 3, 2, (x, y) => [
    d([[x - 300, y], [x, y]], 'ulica'), d([[x, y], pod(x, y, (30 * Math.PI) / 180, 280)], 'ulica'), d([[x, y], pod(x, y, (-30 * Math.PI) / 180, 280)], 'ulica')
  ], { dx: 30, dy: 0 });
  dodaj('k19', 'rozwidlenie Y: aleja w dwie aleje (±30°)', 4, 2, (x, y) => [
    d([[x - 300, y], [x, y]], 'aleja'), d([[x, y], pod(x, y, (30 * Math.PI) / 180, 280)], 'aleja'), d([[x, y], pod(x, y, (-30 * Math.PI) / 180, 280)], 'aleja')
  ], { dx: 40, dy: 0, zoom: 1.8 });
  // 7. rondo z wlotami czterech klas
  dodaj('k20', 'rondo: wloty aleja, arteria, ulica, dojazd', 5, 2, (x, y) => [
    d([[x - 330, y], [x, y]], 'aleja'), d([[x, y], [x + 330, y]], 'arteria'), d([[x, y], [x, y + 300]], 'ulica'), d([[x, y - 300], [x, y]], 'dojazd'),
    { typ: 'rondo', x, y, ksztalt: 'kolo' }
  ], { zoom: 1.5 });
  dodaj('k21', 'rondo eliptyczne: aleja na wylot, ulica', 6, 2, (x, y) => [
    d([[x - 330, y], [x + 330, y]], 'aleja'), d([[x, y - 300], [x, y + 300]], 'ulica'), { typ: 'rondo', x, y, ksztalt: 'elipsa' }
  ], { zoom: 1.5 });
  // 8. skrzyżowania blisko siebie
  dodaj('k22', 'dwa T 40 m od siebie (ulica z alei, naprzemiennie)', 0, 3, (x, y) => [
    d([[x - 300, y], [x + 300, y]], 'aleja'), d([[x - 20, y], [x - 20, y + 250]], 'ulica'), d([[x + 20, y], [x + 20, y - 250]], 'ulica')
  ]);
  dodaj('k23', 'dwa T 50 m od siebie po jednej stronie (ulica z ulicy)', 1, 3, (x, y) => [
    d([[x - 300, y], [x + 300, y]], 'ulica'), d([[x - 25, y], [x - 25, y + 250]], 'ulica'), d([[x + 25, y], [x + 25, y + 250]], 'ulica')
  ]);
  dodaj('k24', 'krzyż przy krzyżu 60 m (aleja × ulice)', 2, 3, (x, y) => [
    d([[x - 300, y], [x + 300, y]], 'aleja'), d([[x - 30, y - 250], [x - 30, y + 250]], 'ulica'), d([[x + 30, y - 250], [x + 30, y + 250]], 'ulica')
  ]);
  // 9. łuk wchodzący w prostą
  dodaj('k25', 'łuk stycznie w prostą (aleja)', 3, 3, (x, y) => [
    d([[x, y], [x + 300, y]], 'aleja'), { typ: 'droga', ksztalt: 'luk', punkty: [[x - 250, y - 250], [x - 73, y - 177], [x, y]], klasa: 'aleja' }
  ], { dx: -40, dy: -40 });
  dodaj('k26', 'łuk pod kątem w prostą (ulica w ulicę)', 4, 3, (x, y) => [
    d([[x - 300, y], [x + 300, y]], 'ulica'), { typ: 'droga', ksztalt: 'luk', punkty: [[x, y], [x + 60, y + 150], [x - 20, y + 300]], klasa: 'ulica' }
  ], { dx: 0, dy: 40 });
  return out;
}

/** Przypadki odrzucane przez polecenie (id → wzorzec opisu błędu ostatniego polecenia przypadku). */
export const ZABLOKOWANE = Object.freeze({ k15: /ostry kąt/, k16: /ostry kąt/, k17: /ostry kąt/, k22: /za blisko/ });
