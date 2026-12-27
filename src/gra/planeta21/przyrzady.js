// PRZYRZĄDY LOTU NAD PLANETĄ (prośba użytkownika 2026-12-23: „znacznik wysokości i pochylenia względem terenu taki, jak mają
// samoloty”). Jeden ekran jak w kabinie: taśma prędkości, sztuczny horyzont z drabinką pochylenia i skalą przechyłu, taśma
// wysokości z gruntem podchodzącym od dołu i wskaźnik wznoszenia. Zielona linia na horyzoncie to nachylenie gruntu pod
// okrętem. Rysunek 2D z migawki lotu (`fiz.atmosfera`), bez DOM: kanwę i czas podaje `wskazniki.js`.
const DEG = 180 / Math.PI;
export const EKRAN = Object.freeze({ w: 470, h: 178 });
const T = Object.freeze({ tlo: '#0a1626', niebo0: '#123a68', niebo1: '#3f7fb8', ziemia0: '#7a5533', ziemia1: '#33231a', biel: '#eef4fb', cien: '#93a8c0',
  linia: '#5f7893', okret: '#ffc24d', teren: '#7dffb0', alarm: '#ff7a5c', ogien: '#ffb36b' });
const PX = 2.5;                      // piksele na stopień pochylenia
const SRODEK = { x: 214, y: 82, w: 216, h: 148 }, PR = { x: 8, w: 76 }, WY = { x: 342, w: 84 }, PI = { x: 434, w: 28 };

/** Ładny krok podziałki: 1, 2 albo 5 × 10ⁿ, żeby na `zakres` wypadło najwyżej `ile` kresek. */
export function krokSkali(zakres, ile) {
  const s = zakres / ile, p = 10 ** Math.floor(Math.log10(s)), m = s / p;
  return (m <= 1 ? 1 : m <= 2 ? 2 : m <= 5 ? 5 : 10) * p;
}
const cyfry = (x, n = 0) => x.toFixed(n).replace('.', ',').replace('-', '−');
/** Wysokość do okienka: metry do 10 km, wyżej kilometry. */
export function wysokosc(h) { const a = Math.abs(h); return a < 9995 ? cyfry(Math.round(h)) + ' m' : cyfry(h / 1000, a < 99950 ? 2 : 1) + ' km'; }

/**
 * Odczyty przyrządów z migawki lotu `s`; `poziom` — wysokość powierzchni odniesienia ciała bez morza.
 * Kąty w stopniach. `grunt` — nachylenie gruntu pod okrętem, znane nisko nad lądem: { dziob, bok } i kąty okrętu względem niego.
 */
export function odczyty(s, poziom = 0) {
  const kat = s.kat * DEG, przechyl = s.przechyl * DEG, h = s.h - poziom;
  const znany = !s.gaz && !s.woda && !s.rozbity && s.nad < 4500 && s.nad > 0;
  const dziob = (s.stokX || 0) * DEG, bok = (s.stokY || 0) * DEG;
  // `przechyl` rośnie w prawo, `stokY` to grunt wznoszący się w lewo, czyli przechylony w prawo o tyle samo
  return { kat, przechyl, h, v: s.predkosc, mach: s.mach, vz: s.vz, przeswit: s.gaz || s.nad > 60000 ? null : Math.max(0, s.zapas),
    grunt: znany ? { dziob, bok, wzgledem: { kat: kat - dziob, przechyl: przechyl - bok } } : null };
}

export function utworzPrzyrzady({ podpisPochylenia = 'dziób' } = {}) {
  let t = NaN, kat = 0, przechyl = 0, skala = 0, dziob = 0, bok = 0;
  const wygladz = (x, cel, k) => x + (cel - x) * k;
  function tekst(g, napis, x, y, px, barwa = T.biel, gdzie = 'left', waga = 600) {
    g.font = `${waga} ${px}px Consolas, ui-monospace, monospace`;
    g.textAlign = gdzie; g.textBaseline = 'middle'; g.fillStyle = barwa;
    g.fillText(napis, x, y);
  }
  function kreska(g, x0, y0, x1, y1, barwa = T.biel, w = 1) { g.strokeStyle = barwa; g.lineWidth = w; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); }

  function horyzont(g, o) {
    const S = SRODEK;
    g.save();
    g.beginPath(); g.rect(S.x - S.w / 2, S.y - S.h / 2, S.w, S.h); g.clip();
    g.translate(S.x, S.y);
    g.rotate(-przechyl / DEG);
    g.translate(0, kat * PX);
    const n = g.createLinearGradient(0, -150, 0, 0), z = g.createLinearGradient(0, 0, 0, 150);
    n.addColorStop(0, T.niebo0); n.addColorStop(1, T.niebo1); z.addColorStop(0, T.ziemia0); z.addColorStop(1, T.ziemia1);
    g.fillStyle = n; g.fillRect(-300, -700, 600, 700);
    g.fillStyle = z; g.fillRect(-300, 0, 600, 700);
    kreska(g, -300, 0, 300, 0, T.biel, 1.6);
    for (let k = -90; k <= 90; k += 5) {
      const y = -k * PX;
      if (!k || Math.abs(y + kat * PX) > 50) continue;      // wyżej jest skala przechyłu
      const w = k % 10 ? 13 : 30;
      kreska(g, -w, y, w, y, T.biel, k % 10 ? 1 : 1.4);
      if (k % 10 === 0) { tekst(g, cyfry(Math.abs(k)), -w - 4, y, 9, T.biel, 'right'); tekst(g, cyfry(Math.abs(k)), w + 4, y, 9); }
    }
    if (o.grunt) {
      // Płaszczyzna gruntu: wyżej na lewym końcu, gdy zbocze wznosi się w lewo.
      g.save(); g.translate(0, -dziob * PX); g.rotate(bok / DEG);
      g.setLineDash([7, 4]); kreska(g, -300, 0, 300, 0, T.teren, 1.8); g.setLineDash([]);
      for (let x = -96; x <= 96; x += 12) kreska(g, x, 1, x - 5, 7, T.teren, 1);
      g.restore();
    }
    g.restore();
    // skala przechyłu i jej wskaźnik
    const cy = S.y + 6, R = 74;
    g.save(); g.translate(S.x, cy);
    for (const k of [-60, -45, -30, -20, -10, 0, 10, 20, 30, 45, 60]) {
      const f = (k - 90) / DEG, d = k % 30 ? 5 : 9;
      kreska(g, Math.cos(f) * R, Math.sin(f) * R, Math.cos(f) * (R - d), Math.sin(f) * (R - d), T.biel, k ? 1.2 : 2);
    }
    g.rotate(Math.max(-75, Math.min(75, przechyl > 180 ? przechyl - 360 : przechyl)) / DEG);
    g.fillStyle = T.okret; g.beginPath(); g.moveTo(0, -R + 10); g.lineTo(-5, -R + 19); g.lineTo(5, -R + 19); g.closePath(); g.fill();
    g.restore();
    // okręt: nieruchomy znak na środku
    g.lineJoin = 'round';
    for (const [b, w] of [['#0009', 5], [T.okret, 2.6]]) {
      g.strokeStyle = b; g.lineWidth = w; g.beginPath();
      g.moveTo(S.x - 46, S.y); g.lineTo(S.x - 18, S.y); g.lineTo(S.x - 9, S.y + 8); g.lineTo(S.x, S.y); g.lineTo(S.x + 9, S.y + 8); g.lineTo(S.x + 18, S.y); g.lineTo(S.x + 46, S.y);
      g.stroke();
    }
  }

  function tasma(g, P, wartosc, zakres, wLewo, napis, dol) {
    const y0 = SRODEK.y - SRODEK.h / 2, h = SRODEK.h, py = v => SRODEK.y - (v - wartosc) / zakres * h, krok = krokSkali(zakres, 5);
    g.save(); g.beginPath(); g.rect(P.x, y0, P.w, h); g.clip();
    g.fillStyle = T.tlo; g.fillRect(P.x, y0, P.w, h);
    if (dol !== undefined) {
      const y = py(dol);
      g.fillStyle = T.ziemia0; g.fillRect(P.x, y, P.w, y0 + h - y + 1);
      for (let x = P.x - 20; x < P.x + P.w; x += 8) kreska(g, x, y + 10, x + 8, y, '#0005', 2);
      kreska(g, P.x, y, P.x + P.w, y, T.teren, 1.8);
    }
    const brzeg = wLewo ? P.x : P.x + P.w, w = wLewo ? 1 : -1;
    for (let v = Math.ceil((wartosc - zakres / 2) / krok * 2) * krok / 2; v <= wartosc + zakres / 2; v += krok / 2) {
      const duza = Math.abs(v / krok - Math.round(v / krok)) < 0.01, y = py(v);
      kreska(g, brzeg, y, brzeg + w * (duza ? 9 : 5), y, T.linia, 1);
      if (duza) tekst(g, napis(v), brzeg + w * 12, y, 10, T.cien, wLewo ? 'left' : 'right', 500);
    }
    g.restore();
  }
  function okienko(g, P, napis, barwa = T.biel) {
    g.fillStyle = '#02070e'; g.strokeStyle = barwa; g.lineWidth = 1.2;
    g.beginPath(); g.rect(P.x - 1, SRODEK.y - 11, P.w + 2, 22); g.fill(); g.stroke();
    tekst(g, napis, P.x + P.w / 2, SRODEK.y + 1, 14, barwa, 'center', 700);
  }

  /** Klatka: `g` — kontekst 2D w jednostkach `EKRAN`, `s` — migawka lotu, `czas` — sekundy obrazu. */
  function rysuj(g, s, czas, { poziom = 0, alarm = false } = {}) {
    const o = odczyty(s, poziom), dt = Number.isFinite(t) ? Math.max(0, Math.min(0.5, czas - t)) : 1, k = 1 - Math.exp(-dt / 0.05);
    t = czas;
    // Przez ±180° najkrótszą drogą. Migawka ma 60 Hz, a wygładzenie zdejmuje schodki na szybkim ekranie.
    przechyl += (((o.przechyl - przechyl) % 360 + 540) % 360 - 180) * k;
    kat = wygladz(kat, o.kat, k);
    if (o.grunt) { const q = 1 - Math.exp(-dt / 0.25); dziob = wygladz(dziob, o.grunt.dziob, q); bok = wygladz(bok, o.grunt.bok, q); }
    // Zakres taśmy maleje z prześwitem, więc grunt zawsze widać, a nad samą ziemią liczy się każdy metr.
    const cel = Math.max(60, Math.min(90000, o.przeswit === null ? 40000 : 2.35 * o.przeswit + 30));
    skala = skala > 0 ? skala * Math.exp(Math.log(cel / skala) * (1 - Math.exp(-dt / 0.3))) : cel;
    g.clearRect(0, 0, EKRAN.w, EKRAN.h);
    horyzont(g, o);
    const jednostka = skala > 20000;
    tasma(g, PR, o.v, Math.max(200, 0.8 * o.v), false, v => v < -0.5 ? '' : cyfry(Math.round(v)));
    tasma(g, WY, o.h, skala, true, v => jednostka ? cyfry(v / 1000, 0) + ' km' : cyfry(Math.round(v)), o.przeswit === null ? undefined : o.h - o.przeswit);
    okienko(g, PR, cyfry(Math.round(o.v)));
    okienko(g, WY, wysokosc(o.h), alarm ? T.alarm : T.biel);
    // Wysokościomierz radiowy jak w kabinie: tyle metrów zostało do gruntu.
    if (o.przeswit !== null && o.przeswit < 2500) {
      const napis = cyfry(o.przeswit, o.przeswit < 10 ? 1 : 0), b = SRODEK.y + SRODEK.h / 2 - 14;
      g.fillStyle = '#02070ecc'; g.fillRect(SRODEK.x - 34, b - 12, 68, 23);
      tekst(g, napis, SRODEK.x, b, 19, alarm ? T.alarm : T.teren, 'center', 700);
    }
    // wznoszenie: słupek od środka, pierwiastek mieści i 2 m/s, i 5 km/s
    const w = Math.sign(o.vz) * Math.min(1, Math.sqrt(Math.abs(o.vz) / 1600)), H = SRODEK.h / 2;
    g.fillStyle = T.tlo; g.fillRect(PI.x, SRODEK.y - H, PI.w, 2 * H);
    g.fillStyle = alarm ? T.alarm : o.vz < 0 ? T.ogien : T.teren;
    g.fillRect(PI.x + 9, SRODEK.y - Math.max(0, w) * H, 10, Math.abs(w) * H);
    for (const v of [100, 400, 1600]) for (const z of [-1, 1]) { const y = SRODEK.y - z * Math.sqrt(v / 1600) * H; kreska(g, PI.x, y, PI.x + 6, y, T.linia, 1); }
    kreska(g, PI.x, SRODEK.y, PI.x + PI.w, SRODEK.y, T.biel, 1.4);
    // podpisy pod przyrządami
    const y = 168;
    tekst(g, o.mach >= 0.3 ? 'Ma ' + cyfry(o.mach, 1) : 'm/s', PR.x + PR.w / 2, y, 11, T.cien, 'center');
    tekst(g, (o.vz >= 0.5 ? '+' : '') + cyfry(Math.round(o.vz)), PI.x + PI.w / 2 + 2, y, 10, alarm ? T.alarm : T.cien, 'center');
    if (o.przeswit === null) tekst(g, s.gaz ? 'nad 1 barem' : 'n.p.m.', WY.x + WY.w / 2, y, 11, T.cien, 'center');
    else tekst(g, 'grunt ' + wysokosc(o.przeswit), WY.x + WY.w / 2 - 4, y, 10, T.teren, 'center');
    const p = o.grunt ? o.grunt.wzgledem : { kat: o.kat, przechyl: o.przechyl }, zn = v => (v >= 0.5 ? '+' : '') + cyfry(Math.round(v)) + '°';
    tekst(g, (o.grunt ? 'do gruntu  ' : '') + podpisPochylenia + ' ' + zn(p.kat) + '  przechył ' + zn(p.przechyl), SRODEK.x, y, 11, o.grunt ? T.teren : T.cien, 'center');
  }
  return { rysuj };
}
