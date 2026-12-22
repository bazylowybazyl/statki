// Bryły wnętrza gryzu w architekturze Terra Novy (rama i jednostki: `uklad.js`). Każda funkcja dokłada swoją część do
// wspólnej siatki. Kształt i barwy ze stoczni R01 i ringu Terra Novy: obłe porcelanowe korpusy, złote kołnierze, łuki
// w kilku warstwach z turkusową listwą. Treść jest przemysłowa: wymienniki, turbiny, piece, zbiorniki, składy i roboty
// w równych ciągach (`maszyny.js`, `roboty.js`). Miasta ani ogrodów przy lawie nie ma (decyzja użytkownika 2026-12-22).
import { FxRandom } from '../../../render/fxRandomCore.js';
import { cewka, cokol, czerpnia, kasety, kolumna, piec, radiator, turbina, wentylator, wymiennik, zbiornik } from './maszyny.js';
import { RUCH } from './roboty.js';
import { BETA, RODZAJ as K, TARASY, UKLAD, krawedzTarasu, promienSciany, wysokoscDna, zaBrzegiem } from './uklad.js';
import { Bryly, GORA, OKRES, kierunek, lukPt, pt, styczna, v3, zaokraglony } from './zestaw.js';

const TAU = Math.PI * 2, { dod, ode, n: norm, x: razy } = v3;
const punkt = (phi, rho, y) => [Math.cos(phi) * rho, y, -Math.sin(phi) * rho];
const mieszaj = (a, b, t) => a + (b - a) * t;

// ── Drobne formy ──

/** Bęben z R01: cokół z żebrami, gładki korpus, złoty kołnierz, pas żaluzji, zaokrąglony wieniec i ciemny dach. */
export function beben(B, P, r, h, { ziarno = 0, osie = {}, obrot = 0, seg = 28 } = {}) {
  const q = [pt(1.16 * r, -0.12 * h, K.SATYNA, { b: 0.7 }), pt(1.16 * r, 0.06 * h, K.PORCELANA, { b: 0.5 }), pt(1.02 * r, 0.075 * h, K.SATYNA, { b: 1 })];
  for (let i = 0; i < 3; i++) {
    const y = (0.12 + i * 0.05) * h;
    q.push(pt(1.02 * r, y, K.ZLOTO, { b: 0.7 }), pt(1.09 * r, y + 0.006 * h, K.ZLOTO, { b: 0.7 }), pt(1.09 * r, y + 0.022 * h, K.ZLOTO), pt(1.02 * r, y + 0.028 * h, K.PORCELANA, { b: 0.8 }));
  }
  q.push(pt(1.0 * r, 0.30 * h, K.PORCELANA, { b: 0.55 }), pt(0.97 * r, 0.70 * h, K.LISTWA, { p: 1 }), pt(0.97 * r, 0.712 * h, K.ZLOTO, { b: 0.8 }),
    pt(1.09 * r, 0.725 * h, K.ZLOTO, { b: 0.6 }), pt(1.09 * r, 0.75 * h, K.ZLOTO), pt(1.0 * r, 0.757 * h, K.ZALUZJE, { b: 0.5 }), pt(1.0 * r, 0.86 * h, K.LISTWA, { p: 1.1 }),
    pt(1.02 * r, 0.872 * h, K.PORCELANA, { b: 1 }), ...lukPt(1.08 * r, 0.925 * h, 0.1 * r, 0.05 * h, -60, 90, 4, K.PORCELANA, { b: 0.35 }),
    pt(0.93 * r, 0.975 * h, K.ZLOTO), pt(0.93 * r, 0.955 * h, K.GRAFIT, { p: 0 }), pt(0, 0.955 * h, K.GRAFIT));
  return B.obrot(q, seg, { srodek: P, ziarno, kwadrat: 4, obrot, ...osie });
}

/** Łuk bramy w płaszczyźnie (bok, góra): superelipsa z prostymi nogami. */
function lukBramy(P, bok, gora, r, h, noga, n = 26) {
  const w = [dod(dod(P, bok, r), gora, -noga)];
  for (let i = 0; i <= n; i++) {
    const a = Math.PI * i / n, c = Math.cos(a), s = Math.sin(a);
    w.push(dod(dod(P, bok, r * Math.sign(c) * Math.abs(c) ** 0.72), gora, h * Math.abs(s) ** 0.72));
  }
  w.push(dod(dod(P, bok, -r), gora, -noga));
  return w;
}
/** Brama TN: porcelanowy łuk, dwa złote żebra i turkusowa listwa od środka. */
export function brama(B, P, bieg, gora, r, h, { ziarno = 0, glebokosc = 0.35, noga = 0.1 } = {}) {
  const bok = norm(razy(gora, bieg)), g = r * glebokosc;
  const po = (rr, hh, szer, gl, k, o = {}) => {
    const drogaP = lukBramy(P, bok, gora, rr, hh, noga * r);
    const srodek = dod(P, gora, 0.2 * h);
    const ramy = Bryly.ramy(drogaP, (i, Q) => { const q = ode(Q, srodek); return norm(q); });
    for (const q of ramy) q.X = bieg.slice();
    return B.ciag(zaokraglony(gl, szer, Math.min(szer, gl) * 0.3, 2, k, o), ramy, { ziarno, zamknij: true });
  };
  po(r * 1.12, h * 1.1, r * 0.24, g * 1.15, K.PORCELANA, { b: 0.45 });
  for (const s of [-0.62, 0.62]) {
    const Q = dod(P, bieg, s * g), stare = P; P = Q; po(r * 1.16, h * 1.15, r * 0.2, g * 0.14, K.ZLOTO, { b: 0.5 }); P = stare;
  }
  po(r * 0.95, h * 0.955, r * 0.07, g * 0.5, K.JON, { p: 1.5 });
  return B;
}

/** Płatek (korona wiązki, skrzydła stacji): `os(t)` → { P, N } (N — ku środkowi kwiatu), `szer(t)`. */
export function platek(B, os, szer, bok, { ziarno = 0, n = 22, grub = 0.0011, wklesly = 0.32, przod = K.SATYNA, tyl = K.PORCELANA, zyla = 1.2, blask = 0.5 } = {}) {
  const xs = [1, 0.88, 0.5, 0.07, -0.07, -0.5, -0.88, -1], ramy = [];
  let s = 0;
  for (let i = 0; i <= n; i++) {
    const o = os(i / n);
    if (i) s += v3.dl(ode(o.P, ramy[i - 1].P));
    ramy.push({ P: o.P, X: bok, Y: o.N, s });
  }
  const f = i => {
    const t = i / n, w = Math.max(1e-5, szer(t)), g = grub * (1.25 - 0.75 * t), q = [];
    const dno = x => wklesly * x * x * w;
    xs.forEach((x, j) => q.push(pt(x * w, dno(x) + g / 2, j === 0 || j === 6 ? K.ZLOTO : j === 3 ? K.JON : przod, { g: j > 0 && j < 7, p: j === 3 ? zyla : przod === K.SATYNA ? 0.004 : 0, b: blask * (1 - t * 0.7) })));
    xs.slice().reverse().forEach((x, j) => q.push(pt(x * w, dno(x) - g / 2, j === 0 || j === 6 ? K.ZLOTO : tyl, { g: j > 0 && j < 7, b: blask * (1 - t) })));
    return q;
  };
  return B.ciag(f, ramy, { ziarno, zamknij: true });
}

// ── Elektrownia na dnie ──

export function elektrownia(B) {
  const [y1, y2, y3] = UKLAD.poklady, { wylotR: rw } = UKLAD;
  // Trzy kondygnacje i krater wylotu, od cokołu w lawie do gardzieli.
  const profil = [
    pt(0.139, -0.006, K.ZAR, { p: 1 }), pt(0.1365, 0.008, K.ZAR, { p: 0.35, b: 0.3 }), pt(0.1335, 0.014, K.ZLOTO, { b: 0.6 }), pt(0.1335, 0.0165, K.SATYNA, { p: 0.004, b: 0.2 }),
    pt(0.1305, 0.034, K.LISTWA, { p: 1.4 }), pt(0.1305, 0.0353, K.ZLOTO, { b: 1 }), pt(0.1332, 0.0362, K.ZLOTO, { b: 0.7 }), pt(0.1332, 0.0385, K.PORCELANA, { b: 0.6 }),
    ...lukPt(0.1312, 0.0428, 0.0034, 0.0034, -50, 90, 6, K.PORCELANA, { b: 0.2 }),
    pt(0.1296, y1 + 0.0007, K.PORCELANA), pt(0.1296, y1, K.PLAC, { b: 0.4 }), pt(0.1135, y1, K.GRAFIT, { p: 0.005, b: 0.2 }), pt(0.1085, y1, K.PLAC, { b: 0.45 }),
    pt(0.0985, y1, K.SATYNA, { b: 1 }), pt(0.0985, y1 + 0.001, K.ZALUZJE, { p: OKRES / 3, b: 1 }), pt(0.0968, y2 - 0.0028, K.LISTWA, { p: 1.3 }), pt(0.0968, y2 - 0.0021, K.ZLOTO, { b: 1 }), pt(0.0992, y2 - 0.0016, K.PORCELANA, { b: 0.5 }),
    ...lukPt(0.0984, y2 - 0.0004, 0.0016, 0.0014, -40, 90, 5, K.PORCELANA, { b: 0.1 }),
    pt(0.0966, y2, K.PLAC, { b: 0.4 }), pt(0.0800, y2, K.GRAFIT, { p: 0.0045, b: 0.25 }), pt(0.0755, y2, K.PLAC, { b: 0.5 }),
    pt(0.0675, y2, K.SATYNA, { b: 1 }), pt(0.0675, y2 + 0.0009, K.ZALUZJE, { p: OKRES / 3, b: 1 }), pt(0.0660, y3 - 0.0026, K.LISTWA, { p: 1.3 }), pt(0.0660, y3 - 0.002, K.ZLOTO, { b: 1 }), pt(0.0684, y3 - 0.0015, K.PORCELANA, { b: 0.5 }),
    ...lukPt(0.0676, y3 - 0.0004, 0.0016, 0.0014, -40, 90, 5, K.PORCELANA, { b: 0.1 }),
    pt(0.0660, y3, K.GRAFIT, { p: 0.008, b: 0.3 }), pt(0.0535, y3, K.ZLOTO, { b: 0.6 }), pt(0.0535, y3 + 0.0012, K.PORCELANA, { b: 0.4 }), pt(0.0515, y3 + 0.0012, K.SZKLO, { b: 0.7 }),
    ...lukPt(0.0445, y3 + 0.001, 0.007, 0.0078, 0, 180, 14, K.SZKLO, { b: 0.7 }),
    pt(0.0372, y3 + 0.0012, K.PORCELANA, { b: 0.6 }), pt(0.0352, y3 + 0.0014, K.PORCELANA, { b: 0.6 }), ...lukPt(0.0337, y3 + 0.0012, 0.0013, 0.0013, 20, 180, 5, K.ZLOTO, { b: 0.7 }),
    pt(0.0322, 0.0722, K.SATYNA, { p: 0.004, b: 0.7 }), pt(0.0215, 0.0716, K.ZLOTO, { b: 0.9 }), pt(0.0205, 0.0722, K.JON, { p: 1.2 }), pt(0.0178, 0.0722, K.ZLOTO, { b: 0.9 }), pt(rw, 0.071, K.JON, { p: 0.7 }), pt(rw, 0.066, K.GRAFIT, { p: 0, b: 0.4 }),
    pt(rw, 0.05, K.JON, { p: 1 }), pt(rw, 0.047, K.GRAFIT, { p: 0, b: 0.3 }), pt(rw, 0.032, K.JON, { p: 1.6 }), pt(0.0001, 0.032, K.GRAFIT)
  ];
  B.obrot(profil, 288, { ziarno: 0.13 });

  // Przypory cokołu, co ósma przy moście pominięta.
  for (let i = 0; i < 48; i++) {
    const a = (i + 0.5) / 48 * TAU;
    B.plyta([[0.1295, -0.004], [0.1455, -0.004], [0.1425, 0.014], [0.1362, 0.031], [0.1345, 0.0375], [0.1295, 0.0375]], [0, 0, 0], kierunek(a), GORA, 0.0019,
      K.PORCELANA, K.ZLOTO, { ziarno: 0.2 + i * 0.01, blask: 0.35 });
  }
  koronaWiazki(B);
  zabudowaElektrowni(B, y1, y2, y3);
}

/** Kwiat wokół wiązki: sześć wysokich płatków i sześć niższych, szerszych, za nimi. */
function koronaWiazki(B) {
  const y0 = UKLAD.poklady[2];
  for (let i = 0; i < 12; i++) {
    const wysoki = i % 2 === 0, a = (i + 0.5) / 12 * TAU, X = kierunek(a), bok = styczna(a);
    const H = wysoki ? 0.098 : 0.062, r0 = wysoki ? 0.0555 : 0.0605, brzuch = wysoki ? 0.021 : 0.024, zwrot = wysoki ? 0.026 : 0.004;
    const r = t => r0 + brzuch * Math.sin(Math.PI * Math.min(1, t * 0.92)) - zwrot * t * t * t;
    const os = t => {
      const d = 0.002, dr = (r(t + d) - r(t - d)) / (2 * d * H), l = Math.sqrt(1 + dr * dr);
      return { P: [X[0] * r(t), y0 - 0.002 + H * t, X[2] * r(t)], N: [-X[0] / l, dr / l, -X[2] / l] };
    };
    platek(B, os, t => (wysoki ? 0.0128 : 0.0142) * (0.42 + 0.95 * Math.sin(Math.PI * (0.1 + 0.82 * t))) * (1 - t ** 5 * 0.995), bok,
      { ziarno: 0.3 + i * 0.03, n: 26, grub: 0.0016, zyla: wysoki ? 1.6 : 1.1, blask: 0.8 });
    // Porcelanowe gniazdo płatka.
    beben(B, punkt(a, r0 + 0.001, y0), 0.0046, 0.0075, { ziarno: i / 12, seg: 20 });
  }
}

/** Pokłady elektrowni: wieniec wymienników, bramy mostów z kolumnami, na średnim pokładzie pierścień plazmy w cewkach. */
function zabudowaElektrowni(B, y1, y2) {
  const most = a => { const k = TAU / UKLAD.mosty; return Math.abs(a - k * Math.round(a / k)); };
  for (let i = 0; i < 90; i++) {
    const a = (i + 0.5) / 90 * TAU, X = kierunek(a);
    if (most(a) < 0.125) continue;
    if (i % 15 === 7) { kolumna(B, punkt(a, 0.1232, y1), 0.0027, 0.021, { ziarno: i / 90, X: X.map(q => -q) }); continue; }
    if (i % 15 === 3 || i % 15 === 11) { B.roboty.push({ rodzaj: RUCH.RAMIE, a: [...punkt(a, 0.1236, y1), i * 0.37 % 1], b: [a, 0.85, 17 + i % 5], s: 0.85 }); continue; }
    cokol(B, punkt(a, 0.1236, y1), styczna(a), X, 0.0046, 0.0088, 0.0012, { ziarno: i / 90 });
    wymiennik(B, punkt(a, 0.1291, y1 + 0.0033), X.map(q => -q), GORA, 0.0108, 0.0023, { ziarno: i / 90 });
  }
  // Kolektory po obu stronach toru, od mostu do mostu.
  for (let i = 0; i < UKLAD.mosty; i++) for (const [ro, rr] of [[0.1168, 0.00095], [0.0998, 0.0011]])
    B.rura(Array.from({ length: 33 }, (_, j) => punkt((i + mieszaj(0.115, 0.885, j / 32)) / UKLAD.mosty * TAU, ro, y1 + rr * 1.1)), rr, 8, K.BURSZTYN, { ziarno: 0.3, blask: 0.3 });
  for (let i = 0; i < 60; i++) {
    const a = (i + 0.5) / 60 * TAU;
    if (most(a) < 0.1) continue;
    cokol(B, punkt(a, 0.1045, y1), styczna(a), kierunek(a), 0.0066, 0.0044, 0.003, { ziarno: i / 60, blask: 0.7 });
    for (const s of [-1, 1]) wentylator(B, dod(punkt(a, 0.1045, y1 + 0.003), styczna(a), s * 0.0016), GORA, kierunek(a), 0.0012, { ziarno: i / 60, seg: 12, zar: i % 3 === 0 });
  }
  for (let i = 0; i < UKLAD.mosty; i++) {
    const a = i / UKLAD.mosty * TAU;
    brama(B, punkt(a, 0.1262, y1), kierunek(a), GORA, 0.0074, 0.0125, { ziarno: 0.4 + i * 0.05, glebokosc: 0.5 });
    for (const s of [-1, 1]) beben(B, punkt(a + s * 0.105, 0.1215, y1), 0.0044, 0.024, { ziarno: 0.1 * i + (s > 0 ? 0.05 : 0), obrot: a });
  }
  // Pierścień plazmy: świecąca rura w cewkach, co trzecia grubsza i osadzona w cokole.
  const R = 0.0868, yR = y2 + 0.0088;
  B.obrot([...lukPt(R, yR, 0.0031, 0.0031, -90, 270, 16, K.JON, { p: 0.95 })], 180, { ziarno: 0.5 });
  for (let i = 0; i < 48; i++) {
    const a = (i + 0.5) / 48 * TAU, duza = i % 3 === 1, P = punkt(a, R, yR);
    cewka(B, P, kierunek(a), GORA, duza ? 0.0072 : 0.0062, duza ? 0.0030 : 0.0019, duza ? 0.0052 : 0.0030, { ziarno: i / 48 });
    if (duza) cokol(B, punkt(a, R, y2), styczna(a), kierunek(a), 0.0064, 0.0148, 0.0034, { ziarno: i / 48, blask: 0.6 });
  }
  for (let i = 0; i < 48; i++) {
    const a = i / 48 * TAU;
    kolumna(B, punkt(a, 0.0715, y2), 0.0013, i % 4 ? 0.0062 : 0.0096, { ziarno: i / 48, seg: 10, pierscieni: 2, rura: false });
  }
  // Wózki krążą po torze dolnego pokładu.
  for (let i = 0; i < 28; i++) B.roboty.push({ rodzaj: RUCH.WOZEK, a: [(i + 0.3 * (i % 3)) / 28 * TAU, 0.1110 + (i % 2 ? 0.00125 : -0.00125), (i % 2 ? 1 : -1) * 0.0075, 4], b: [0, 0, 0], s: 0.8, tygiel: i % 4 === 0 });
}

/** Dwanaście czerpni w lawie między mostami; przewody idą w cokół elektrowni. */
export function czerpnie(B, b) {
  for (let i = 0; i < 12; i++) {
    const a = (i + 0.5) / 12 * TAU, wolne = krawedzTarasu(TARASY[0], a) - 0.1455;
    if (wolne < 0.034) continue;
    const r = Math.min(0.0125, wolne * 0.24), rho = 0.1455 + Math.min(0.036, wolne * 0.5);
    czerpnia(B, punkt(a, rho, wysokoscDna(a, rho, b) + 0.35 * r), kierunek(a), r, punkt(a, 0.1335, 0.0295), { ziarno: i / 12 });
  }
}

/** Sześć pomostów transportowych z elektrowni na dolny taras: filary w lawie, łuki pod torem, bramy nad nim, rurociągi po bokach. */
export function mosty(B) {
  const y1 = UKLAD.poklady[0];
  for (let i = 0; i < UKLAD.mosty; i++) {
    const a = i / UKLAD.mosty * TAU, X = kierunek(a), bok = styczna(a), r0 = 0.1255, r1 = krawedzTarasu(TARASY[0], a) + 0.004, dl = r1 - r0;
    const h = t => mieszaj(y1, TARASY[0].h, t * t * (3 - 2 * t)) + 0.006 * Math.sin(Math.PI * t) * Math.min(1, dl / 0.08);
    const os = Array.from({ length: 41 }, (_, j) => punkt(a, r0 + dl * j / 40, h(j / 40)));
    const p = 0.0052, q = [
      pt(0.0030, -0.0052, K.SATYNA, { p: 0.004, b: 0.1 }), pt(p, -0.0022, K.LISTWA, { p: 1.2 }), pt(p, -0.0016, K.PORCELANA, { b: 0.8 }),
      ...lukPt(p, -0.0002, 0.0011, 0.0013, -60, 110, 4, K.PORCELANA, { b: 0.2 }), pt(p - 0.0009, 0.0003, K.GRAFIT, { p: 2 * p - 0.0018, b: 0.35 }), pt(-p + 0.0009, 0.0003, K.PORCELANA),
      ...lukPt(-p, -0.0002, 0.0011, 0.0013, 70, 240, 4, K.PORCELANA, { b: 0.2 }), pt(-p, -0.0016, K.LISTWA, { p: 1.2 }), pt(-p, -0.0022, K.SATYNA, { p: 0.004, b: 0.6 }), pt(-0.0030, -0.0052, K.SATYNA, { p: 0.004, b: 0.1 })];
    B.ciag(q, Bryly.ramy(os, GORA), { ziarno: 0.5 + i * 0.07, zamknij: true });
    // Filary i łuki przęseł.
    const przesla = Math.max(1, Math.round(dl / 0.026));
    for (let j = 1; j < przesla; j++) {
      const t = j / przesla, y = h(t) - 0.005;
      B.obrot([pt(0.0075, -0.006, K.ZAR, { p: 1 }), pt(0.0062, 0.010, K.ZLOTO, { b: 0.5 }), pt(0.0062, 0.012, K.PORCELANA, { b: 0.4 }), pt(0.0034, 0.022, K.PORCELANA, { g: true, b: 0.2 }), pt(0.0030, y - 0.006, K.ZLOTO, { b: 0.6 }), pt(0.0036, y - 0.005, K.PORCELANA, { b: 0.6 }), pt(0.0042, y + 0.001, K.PORCELANA), pt(0, y + 0.001)],
        22, { srodek: punkt(a, r0 + dl * t, 0), ziarno: 0.1 * j, kwadrat: 3.4, obrot: a });
    }
    for (let j = 0; j < przesla; j++) {
      const t0 = j / przesla, t1 = (j + 1) / przesla, L = dl / przesla, obrys = [], N = 14;
      const x = t => r0 + dl * t, gora = t => h(t) - 0.0035;
      for (let e = 0; e <= 6; e++) { const t = mieszaj(t0, t1, e / 6); obrys.push([x(t), gora(t)]); }
      for (let e = 0; e <= N; e++) {
        const f = 1 - e / N, t = mieszaj(t0, t1, f), g = 2 * f - 1;
        obrys.push([x(t), gora(t) - 0.0022 - Math.min(0.012, L * 0.42) * (1 - Math.sqrt(Math.max(0, 1 - g * g * 0.985)))]);
      }
      for (const s of [-1, 1]) B.plyta(obrys, dod([0, 0, 0], bok, s * 0.0034), X, GORA, 0.0012, K.PORCELANA, K.ZLOTO, { ziarno: 0.33, blask: 0.4 });
    }
    const bram = Math.max(1, Math.round(dl / 0.021));
    for (let j = 0; j < bram; j++) {
      const t = (j + 0.75) / (bram + 0.5), d = 0.01, T = norm(ode(punkt(a, r0 + dl * (t + d), h(t + d)), punkt(a, r0 + dl * (t - d), h(t - d))));
      brama(B, punkt(a, r0 + dl * t, h(t)), T, razy(T, norm(razy(GORA, T))).map(q => q), 0.0061, 0.0085, { ziarno: 0.6 + j * 0.04 });
    }
    for (const s of [-1, 1]) B.rura(os.map(P => dod(dod(P, bok, s * 0.0076), GORA, -0.0028)), 0.00125, 12, K.BURSZTYN, { ziarno: 0.2, blask: 0.35 });
    for (let j = 0; j < 4; j++) B.roboty.push({ rodzaj: RUCH.WAHADLO, a: [a, r0 - 0.004, r1 - 0.002, (j + 0.13 * i) / 4], b: [(j % 2 ? 1 : -1) * p * 0.45, TARASY[0].h, 0.006 * Math.min(1, dl / 0.08)], s: 1.15, tygiel: j % 2 === 0 });
  }
}

// ── Ściany ──

const SEG_TARASU = 432;
/** Tarasy maszyn. Plecy każdego wchodzą w skałę, spód jest żebrowanym wspornikiem. */
export function tarasy(B, b) {
  TARASY.forEach((t, nr) => {
    const kraw = [], szer = [];
    let L = 0;
    for (let i = 0; i <= SEG_TARASU; i++) {
      const phi = i / SEG_TARASU * TAU, r = krawedzTarasu(t, phi);
      kraw.push(punkt(phi, r, t.h)); szer.push(promienSciany(phi, t.h, b) - r);
      if (i) L += v3.dl(ode(kraw[i], kraw[i - 1]));
    }
    const skala = Math.round(L / OKRES) * OKRES / L;
    let s = 0;
    const ramy = kraw.map((P, i) => {
      if (i) s += v3.dl(ode(P, kraw[i - 1])) * skala;
      return { P, X: kierunek(i / SEG_TARASU * TAU), Y: GORA, s };
    });
    const wspornik = Math.min(0.036, 0.4 * (nr ? t.h - TARASY[nr - 1].h : t.h));
    B.ciag(i => {
      // Dwa rurociągi leżą na półce nad komorami, jeden na pokładzie pod ścianą. W przerwie tarasu maleją do zera.
      const W = szer[i], T = W + 0.016, tyl = Math.max(0.006, W - 0.0075), m = Math.min(1, Math.max(0, (W - 0.014) / 0.008));
      const rura = (x, y, r) => lukPt(x, y + r * m * 0.8, r * m, r * m, -40, 220, 6, K.BURSZTYN, { b: 0.25 }), q = [
        pt(T, 0.0211, K.PLAC, { b: 0.3 }), ...rura(tyl + 0.0098, 0.0208, 0.0016), pt(tyl + 0.0083, 0.0206, K.PLAC, { b: 0.3 }), ...rura(tyl + 0.0062, 0.0206, 0.0012), pt(tyl + 0.0050, 0.0205, K.PLAC, { b: 0.4 }), pt(tyl + 0.0035, 0.0205, K.PORCELANA), pt(tyl + 0.0035, 0.0214, K.PORCELANA), ...lukPt(tyl + 0.0017, 0.0199, 0.0014, 0.0014, 90, 220, 4, K.PORCELANA, { b: 0.4 }),
        pt(tyl + 0.0016, 0.0188, K.LISTWA, { p: 1.1 }), pt(tyl + 0.0016, 0.0182, K.ZALUZJE, { p: OKRES / 3, b: 0.55 }), pt(tyl, 0.0014, K.SATYNA, { b: 1 }), pt(tyl, 0, K.PLAC, { b: 0.55 }), ...rura(tyl - 0.0022 * m, 0, 0.0012), pt(tyl - 0.0036 * m, 0, K.PLAC, { b: 0.5 }),
        pt(Math.min(tyl - 0.0036 * m, 0.0112), 0, K.GRAFIT, { p: 0.0046, b: 0.25 }), pt(Math.min(tyl - 0.0036 * m, 0.0066), 0, K.PLAC, { b: 0.45 }), pt(0.0036, 0, K.PORCELANA), pt(0.0036, 0.0009, K.PORCELANA),
        ...lukPt(0.0026, -0.0013, 0.0026, 0.0024, 78, 188, 5, K.PORCELANA, { b: 0.12 }),
        pt(0.0004, -0.0036, K.LISTWA, { p: 1.5 }), pt(0.0006, -0.0043, K.ZLOTO, { b: 1 }), pt(-0.0001, -0.0047, K.ZLOTO, { b: 0.7 }), pt(-0.0001, -0.0062, K.ZLOTO, { b: 0.5 }),
        pt(0.0016, -0.0066, K.ZALUZJE, { p: OKRES / 6, b: 0.35 }), pt(0.0028, -0.0160, K.LISTWA, { p: 1.0 }), pt(0.0026, -0.0165, K.PORCELANA, { b: 1 }), pt(0.0016, -0.0169, K.PORCELANA, { b: 0.8 }), pt(0.0016, -0.0182, K.ZLOTO, { b: 0.6 })];
      for (let j = 0; j <= 7; j++) { const f = j / 7; q.push(pt(0.0034 + (T - 0.0034) * f, -0.0186 - wspornik * f ** 1.7, K.SATYNA, { g: j > 0 && j < 7, p: 0.004, b: 0.5 * (1 - f) })); }
      return q;
    }, ramy, { ziarno: 0.17 * nr });
    // Wsporniki pod tarasem.
    const ile = Math.round(L / 0.0195);
    for (let i = 0; i < ile; i++) {
      const phi = (i + 0.5) / ile * TAU, r = krawedzTarasu(t, phi), W = promienSciany(phi, t.h, b) - r + 0.012, q = [[0.0036, -0.0178], [W, -0.0178]];
      for (let j = 0; j <= 8; j++) { const f = 1 - j / 8; q.push([0.0036 + (W - 0.0036) * f, -0.0202 - (wspornik + 0.004) * f ** 1.5]); }
      B.plyta(q.reverse(), punkt(phi, r, t.h), kierunek(phi), GORA, 0.0013, K.SATYNA, K.ZLOTO, { ziarno: 0.5, blask: 0.2 });
    }
    strefaMaszyn(B, t, nr, b);
  });
}

/** Kolejność sektorów na odcinku między szlakami. Każdy taras zaczyna od innego miejsca, ciąg się nie zmienia. */
const CIAG = ['wymienniki', 'piece', 'kolumny', 'radiatory', 'sklad', 'turbiny', 'zbiorniki'];
const SEKTOR = 0.031;

/** Maszyny jednego tarasu: równe sektory między szlakami, front każdego przy torze wózków, zaplecze przy rurociągu. */
function strefaMaszyn(B, t, nr, b) {
  const los = new FxRandom(0x51a0 + nr * 977), krok = TAU / UKLAD.mosty;
  for (let odc = 0; odc < UKLAD.mosty; odc++) {
    const srodek = (odc + 0.5) * krok, rs = BETA * Math.sin(Math.acos((BETA - t.h) / BETA)) - 0.02;
    const ile = Math.max(1, Math.floor((krok * rs - 0.040) / SEKTOR));
    for (let j = 0; j < ile; j++) {
      const phi = srodek + (j - (ile - 1) / 2) * SEKTOR / rs, r = krawedzTarasu(t, phi), W = Math.min(promienSciany(phi, t.h, b) - r, promienSciany(phi, t.h + 0.015, b) - r);
      const x0 = 0.0132, x1 = W - 0.0075 - 0.0042, gl = x1 - x0;
      if (gl < 0.0055) continue;
      sektor(B, CIAG[(j + nr * 3 + odc * 2) % CIAG.length], { t, phi, x0, gl: Math.min(gl, 0.021), los, wys: 1 + 0.25 * nr });
    }
  }
}

/** Jeden sektor. Punkt (u, x): u wzdłuż tarasu, x w głąb od toru; oba w jednostkach ramy. */
function sektor(B, rodzaj, { t, phi, x0, gl, los, wys }) {
  const r0 = krawedzTarasu(t, phi) + x0, bok = styczna(phi), glab = kierunek(phi), naZew = glab.map(q => -q), z = los.next();
  const Q = (u, x, y = 0) => { const a = phi + u / r0; return punkt(a, krawedzTarasu(t, a) + x0 + x, t.h + y); };
  const ramie = (u, x, kat, s) => B.roboty.push({ rodzaj: RUCH.RAMIE, a: [...Q(u, x), los.next()], b: [phi + kat, s, 14 + los.next() * 7], s });
  // Odejście do rurociągu pod ścianą.
  const przylacze = (u, x, y, r) => B.rura([Q(u, x, y), Q(u, mieszaj(x, gl + 0.0012, 0.55), y + 0.0012), Q(u, gl + 0.0012, y * 0.75), Q(u, gl + 0.0020, 0.0012)], r, 7, K.BURSZTYN, { ziarno: z });
  if (rodzaj === 'wymienniki') {
    const dl = Math.min(gl, 0.0165), r = 0.00225;
    for (let i = 0; i < 5; i++) {
      const u = (i - 2) * 0.0056;
      cokol(B, Q(u, dl / 2), bok, glab, 0.0040, dl * 0.8, 0.0011, { ziarno: z });
      wymiennik(B, Q(u, 0, 0.0032), glab, GORA, dl, r, { ziarno: (z + i * 0.13) % 1 });
      if (wys > 1.2) wymiennik(B, Q(u + 0.0028, 0.001, 0.0071), glab, GORA, dl * 0.94, r * 0.94, { ziarno: (z + i * 0.17) % 1 });
      przylacze(u, dl * 0.96, 0.0036, 0.0006);
    }
  } else if (rodzaj === 'piece') {
    const r = Math.min(0.0049, gl * 0.42);
    for (const s of [-1, 1]) {
      piec(B, Q(s * 0.0088, gl * 0.56), r, r * 1.75, { ziarno: (z + s * 0.2 + 1) % 1, X: naZew });
      ramie(s * 0.0024, 0.0016, Math.PI + s * 0.5, 1.15);
      przylacze(s * 0.0088, gl * 0.56 + r, r * 0.9, 0.0008);
    }
    ramie(0, gl * 0.7, Math.PI, 1);
  } else if (rodzaj === 'kolumny') {
    for (let i = 0; i < 4; i++) kolumna(B, Q((i - 1.5) * 0.0070, gl * (i % 2 ? 0.36 : 0.62)), 0.00235, (0.0145 + 0.0042 * ((i * 2 + 1) % 4)) * wys, { ziarno: (z + i * 0.21) % 1, X: glab, pierscieni: 3 + i % 2 });
    B.rura([-1.6, -0.8, 0, 0.8, 1.6].map(i => Q(i * 0.0070, gl * 0.5, 0.0105)), 0.0007, 8, K.BURSZTYN, { ziarno: z });
    for (const i of [-1, 0, 1]) cokol(B, Q(i * 0.0070, gl * 0.1), bok, glab, 0.0042, 0.0026, 0.0026, { ziarno: (z + i * 0.3 + 1) % 1, blask: 0.7 });
  } else if (rodzaj === 'radiatory') {
    for (const s of [-1, 1]) radiator(B, Q(s * 0.0077, gl * 0.5), bok, glab, 0.0130, Math.min(gl * 0.92, 0.0135), 0.0118 * wys, { ziarno: (z + s * 0.2 + 1) % 1, plyt: 8 });
  } else if (rodzaj === 'sklad') {
    const d = Math.min(gl, 0.0130);
    for (const s of [-1, 1]) kasety(B, Q(s * 0.0098, d / 2 + 0.0004), bok, glab, 0.0092, d, 0.0062, los, { kolumn: 3, rzedow: 4 });
    ramie(0, d * 0.22, Math.PI, 1.25); ramie(0, d * 0.82, 0, 1.25);
  } else if (rodzaj === 'turbiny') {
    const r = Math.min(0.0042, gl * 0.36), dl = Math.min(gl * 0.96, 0.0145);
    for (let i = -1; i <= 1; i++) {
      cokol(B, Q(i * 0.0098, dl * 0.55), bok, glab, 0.0070, dl * 0.62, 0.0022, { ziarno: (z + i * 0.3 + 1) % 1, blask: 0.7 });
      turbina(B, Q(i * 0.0098, dl, 0.0022 + r * 1.02), naZew, GORA, dl, r, { ziarno: (z + i * 0.3 + 1) % 1 });
    }
  } else {
    const r = Math.min(0.0037, gl * 0.23), rzedy = gl > 4.4 * r ? 2 : 1;
    for (let k = 0; k < rzedy; k++) for (let i = 0; i < 3; i++) {
      const u = (i - 1) * 0.0098 + (k ? 0.0024 : -0.0024), x = rzedy > 1 ? gl * (0.25 + 0.5 * k) : gl * 0.5;
      zbiornik(B, Q(u, x), r, { ziarno: (z + i * 0.2 + k * 0.4) % 1, X: glab });
      if (k === rzedy - 1) przylacze(u, x, r * 2.1, 0.0006);
    }
  }
}

/** Wózki na torach tarasów i drony między tarasami a elektrownią. */
export function ruchome(B) {
  const los = new FxRandom(0x0b07);
  TARASY.forEach((t, nr) => {
    const ile = 44 + nr * 14;
    for (let i = 0; i < ile; i++) B.roboty.push({ rodzaj: RUCH.WOZEK, a: [(i + los.next() * 0.6) / ile * TAU, 0.0089 + (i % 2 ? 0.00115 : -0.00115), (i % 2 ? 1 : -1) * (0.0021 + 0.0006 * (i % 5) / 4) / (0.26 + 0.05 * nr), nr], b: [0, 0, 0], s: 0.95, tygiel: los.next() < 0.35 });
  });
  for (let i = 0; i < 64; i++) {
    const nr = i % TARASY.length, t = TARASY[nr], k = TAU / UKLAD.mosty;
    let phi = 0;
    for (let p = 0; p < 12; p++) { phi = (Math.floor(los.next() * 6) + 0.2 + 0.6 * los.next()) * k; if (krawedzTarasu(t, phi) < BETA * Math.sin(Math.acos((BETA - t.h) / BETA))) break; }
    B.roboty.push({ rodzaj: RUCH.DRON, a: [...punkt(phi, krawedzTarasu(t, phi) + 0.0055, t.h), los.next()], b: punkt(phi + (los.next() - 0.5) * 0.5, 0.1205, UKLAD.poklady[0] + 0.006), s: 1.1 });
  }
}

const splajn = (p, t) => {
  const n = p.length - 1, x = Math.min(n - 1e-6, Math.max(0, t * n)), i = Math.floor(x), f = x - i;
  const a = p[Math.max(0, i - 1)], b = p[i], c = p[i + 1], d = p[Math.min(n, i + 2)];
  return b.map((q, j) => q + 0.5 * f * (c[j] - a[j] + f * (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j] + f * (3 * (b[j] - c[j]) + d[j] - a[j]))));
};

/** Sześć szlaków: łęk rusza za bramą mostu, dotyka krawędzi kolejnych tarasów, przechodzi przez brzeg i kończy się przy windzie. */
export function leki(B, b) {
  for (let i = 0; i < UKLAD.mosty; i++) {
    const phi = i / UKLAD.mosty * TAU, X = kierunek(phi), bok = styczna(phi);
    const kr = TARASY.map(t => [krawedzTarasu(t, phi) - 0.0028, t.h + 0.0012]), g = TARASY.length - 1, m = zaBrzegiem(phi, 0, b), st = zaBrzegiem(phi, 0.034 - 0.0205, b);
    const wezly = [[kr[0][0] + 0.0215, kr[0][1] - 0.006], [mieszaj(kr[0][0] + 0.018, kr[1][0], 0.42), mieszaj(kr[0][1], kr[1][1], 0.5)], kr[1], kr[2], kr[g],
      [mieszaj(kr[g][0], m.rho, 0.5), mieszaj(kr[g][1], m.y, 0.6)], [m.rho - 0.004, m.y + 0.0075], [m.rho + 0.010, m.y + 0.0105], [st.rho, st.y + 0.0045]];
    const N = 132, os = Array.from({ length: N + 1 }, (_, j) => splajn(wezly, j / N));
    const ramy = Bryly.ramy(os.map(q => punkt(phi, q[0], q[1])), X.map(q => -q));
    // „Góra” przekroju patrzy do środka gryzu, a za brzegiem w niebo. Znak wybiera się raz, inaczej łęk skręca się na brzegu.
    const znak = v3.il(razy(ramy[N >> 1].T, bok), X) > 0 ? -1 : 1;
    for (const r of ramy) { r.Y = norm(razy(r.T, bok)).map(q => q * znak); r.X = bok; }
    const f = j => {
      const t = j / N, k = 1 + 0.9 * Math.max(0, 0.07 - t) / 0.07 + 0.5 * Math.max(0, t - 0.95) / 0.05, w = 0.0042 * k, d = 0.0040 * k, bl = 0.22;
      return [pt(w, -d, K.PORCELANA, { b: bl }), pt(w, d * 0.3, K.PORCELANA, { b: bl }), pt(w * 0.86, d * 0.72, K.PORCELANA, { g: true, b: bl }), pt(w * 0.42, d * 0.8, K.ZLOTO, { b: 0.8 }), pt(w * 0.38, d * 0.42, K.ZLOTO, { b: 1 }),
        pt(w * 0.15, d * 0.42, K.JON, { p: 1.2 }), pt(-w * 0.15, d * 0.42, K.ZLOTO, { b: 1 }), pt(-w * 0.38, d * 0.42, K.ZLOTO, { b: 1 }), pt(-w * 0.42, d * 0.8, K.PORCELANA, { b: bl }), pt(-w * 0.86, d * 0.72, K.PORCELANA, { g: true, b: bl }),
        pt(-w, d * 0.3, K.PORCELANA, { b: bl }), pt(-w, -d, K.SATYNA, { b: bl })];
    };
    B.ciag(f, ramy, { ziarno: 0.07 * i, zamknij: true, denka: K.ZLOTO });
    // Rozpory do skały i para bębnów na każdym tarasie, między którymi przechodzi łęk.
    for (let j = 8; j < 86; j += 13) {
      const q = os[j], R = promienSciany(phi, q[1] - 0.004, b) + 0.012;
      B.rura([punkt(phi, q[0] + 0.002, q[1]), punkt(phi, (q[0] + R) / 2, q[1] + 0.003), punkt(phi, R, q[1] - 0.004)], 0.0012, 10, K.SATYNA, { ziarno: 0.4 });
    }
    TARASY.forEach((t, nr) => {
      for (const s of [-1, 1]) {
        const a = phi + s * 0.0115 / krawedzTarasu(t, phi);
        beben(B, punkt(a, krawedzTarasu(t, a) + 0.0088, t.h), 0.0043, 0.026, { ziarno: 0.08 * i + 0.02 * nr + 0.4 * (s + 1), obrot: phi, seg: 24 });
      }
    });
  }
}

// ── Nad otworem ──

/** Pierścienie prowadzące wiązkę (wysokości z promienia elektrowni). */
export function pierscienie(B, look) {
  for (let i = 0; i < look.beamRings; i++) {
    const f = i / (look.beamRings - 1), y = mieszaj(look.beamRingFrom, look.beamRingTo, f), ri = mieszaj(look.beamRingR0, look.beamRingR1, f);
    if (y < 0.17) continue;     // dolny odcinek otaczają płatki
    const r = ri + 0.0035, h = 0.0026;
    B.obrot([pt(r + 0.0034, -h * 0.5, K.ZLOTO, { b: 0.3 }), pt(r + 0.0034, h * 0.5, K.PORCELANA, { b: 0.3 }), pt(r + 0.0014, h, K.PORCELANA, { g: true, b: 0.3 }), pt(r - 0.0022, h, K.ZLOTO, { b: 0.5 }), pt(r - 0.0034, h * 0.5, K.JON, { p: 1.7 }),
      pt(r - 0.0034, -h * 0.5, K.ZLOTO, { b: 0.5 }), pt(r - 0.0022, -h, K.PORCELANA, { b: 0.3 }), pt(r + 0.0014, -h, K.PORCELANA, { g: true, b: 0.3 }), pt(r + 0.0034, -h * 0.5, K.ZLOTO)], 72, { srodek: [0, y, 0], ziarno: 0.1 * i });
  }
}

/** Odbiornik wiązki: pierścień chłodziwa pod szkłem, czasza, iglica i dwanaście skrzydeł. */
export function odbiornik(B) {
  const y = UKLAD.odbiornikH, R = UKLAD.odbiornikR, S = [0, y, 0];
  B.obrot([pt(R + 0.0072, -0.0024, K.ZALUZJE, { b: 0.7 }), pt(R + 0.0072, 0.0022, K.ZLOTO, { b: 0.6 }), pt(R + 0.0078, 0.0026, K.PORCELANA, { b: 0.3 }), pt(R + 0.0062, 0.0038, K.SZKLO, { b: 0.8 }),
    ...lukPt(R, 0.0036, 0.0056, 0.0034, 0, 180, 9, K.SZKLO, { b: 0.8 }), pt(R - 0.0062, 0.0038, K.PORCELANA, { b: 0.4 }), pt(R - 0.0074, 0.0024, K.ZLOTO, { b: 0.8 }), pt(R - 0.0074, 0.0012, K.JON, { p: 1.5 }), pt(R - 0.0074, -0.0012, K.ZLOTO, { b: 0.8 }),
    pt(R - 0.0074, -0.0026, K.PORCELANA, { b: 0.3 }), pt(R - 0.004, -0.0048, K.SATYNA, { p: 0.004, b: 0.2 }), pt(R + 0.004, -0.0048, K.PORCELANA, { b: 0.3 }), pt(R + 0.0072, -0.0024, K.PORCELANA)], 216, { srodek: S, ziarno: 0.61 });
  for (let i = 0; i < 24; i++) beben(B, punkt((i + 0.5) / 24 * TAU, R, y - 0.0052), 0.0031, 0.0125, { ziarno: i / 24, seg: 20, obrot: (i + 0.5) / 24 * TAU });
  // Czasza, na której kończy się wiązka, i porcelanowa kopuła nad nią.
  B.obrot([pt(0.0208, -0.0172, K.PORCELANA, { b: 0.5 }), pt(0.0222, -0.0150, K.ZLOTO, { b: 0.5 }), pt(0.0222, -0.0132, K.PORCELANA, { b: 0.3 }), pt(0.0196, -0.004, K.PORCELANA, { g: true }), pt(0.0135, 0.0045, K.LISTWA, { p: 1.1 }), pt(0.0131, 0.0053, K.ZLOTO, { b: 1 }),
    pt(0.0142, 0.006, K.ZLOTO), pt(0.0142, 0.0072, K.ZALUZJE, { b: 0.6 }), pt(0.0118, 0.0125, K.PORCELANA, { b: 0.3 }), pt(0.0082, 0.0162, K.PORCELANA, { g: true }), pt(0.0036, 0.0186, K.ZLOTO, { b: 0.5 }), pt(0.0026, 0.0196, K.PORCELANA, { b: 0.4 }), pt(0.0006, 0.036, K.LAMPA, { p: 0.5 }), pt(0, 0.0372)], 72, { srodek: S, ziarno: 0.7 });
  B.obrot([pt(0.0004, -0.0085, K.JON, { p: 1.4 }), pt(0.004, -0.0088, K.ZLOTO, { b: 1 }), pt(0.0056, -0.0092, K.SATYNA, { p: 0.004, b: 0.9 }), pt(0.0135, -0.0118, K.SATYNA, { g: true, p: 0.004, b: 0.7 }), pt(0.0208, -0.0172, K.SATYNA)], 72, { srodek: S, ziarno: 0.72 });
  for (let i = 0; i < 6; i++) {
    const a = i / 6 * TAU, bok = styczna(a), os = [0.0118, 0.022, 0.033, 0.0436].map((r, j) => punkt(a, r, y + 0.0015 + 0.003 * Math.sin(Math.PI * j / 3)));
    B.ciag(zaokraglony(0.0042, 0.0026, 0.0008, 2, (sx, sy) => sy > 0 ? K.PORCELANA : K.SATYNA, { b: 0.3 }), Bryly.ramy(os, GORA), { ziarno: 0.3, zamknij: true });
    B.rura(os.map(P => dod(dod(P, bok, 0), GORA, -0.0022)), 0.0007, 8, K.JON, { par: 1.1 });
  }
  for (let i = 0; i < 12; i++) {
    const a = (i + 0.5) / 12 * TAU, dl = i % 2 ? 0.034 : 0.048, X = kierunek(a);
    platek(B, t => { const r = R + 0.007 + dl * t, h = 0.014 * t * t, st = 0.028 * t / dl; const l = Math.sqrt(1 + st * st); return { P: [X[0] * r, y + h, X[2] * r], N: [-X[0] * st / l, 1 / l, -X[2] * st / l] }; },
      t => 0.0088 * (0.45 + 0.75 * Math.sin(Math.PI * (0.12 + 0.75 * t))) * (1 - t ** 6 * 0.97), styczna(a), { ziarno: i / 12, n: 16, grub: 0.0009, wklesly: 0.12, przod: K.SZKLO, zyla: 0.9, blask: 0.8 });
  }
}

/** Sześć wind za brzegiem gryzu: stacja na gruncie, lina prosto w górę i dok na orbicie. */
export function windy(B, b) {
  for (let i = 0; i < 6; i++) {
    const phi = i / 6 * TAU, m = zaBrzegiem(phi, 0.034, b), X0 = kierunek(phi);
    const u = [X0[0] * Math.sin(m.kat), Math.cos(m.kat), X0[2] * Math.sin(m.kat)], P = punkt(phi, m.rho, m.y), bok = styczna(phi), na = norm(razy(bok, u));
    const osie = { X: bok, Y: u, Z: na }, w = (x, z, y) => dod(dod(dod(P, bok, x), na, z), u, y);
    B.obrot([pt(0.0225, -0.012, K.SATYNA, { b: 0.3 }), pt(0.0215, 0.0040, K.LISTWA, { p: 1.1 }), pt(0.0215, 0.0046, K.ZLOTO, { b: 0.9 }), pt(0.0222, 0.0050, K.PORCELANA, { b: 0.4 }), ...lukPt(0.0212, 0.0064, 0.0014, 0.0014, -30, 90, 4, K.PORCELANA, { b: 0.2 }),
      pt(0.0198, 0.0076, K.PLAC, { b: 0.45 }), pt(0.0145, 0.0076, K.GRAFIT, { p: 0.0035, b: 0.3 }), pt(0.0110, 0.0076, K.PLAC, { b: 0.4 }), pt(0, 0.0076)], 96, { srodek: P, ziarno: 0.1 * i, ...osie });
    beben(B, w(0, 0, 0.0076), 0.0072, 0.030, { ziarno: 0.15 * i, osie, seg: 40 });
    for (let k = 0; k < 6; k++) {
      const a = (k + 0.5) / 6 * TAU, kier = [0, 1, 2].map(j => bok[j] * Math.cos(a) + na[j] * Math.sin(a)), st = [0, 1, 2].map(j => -bok[j] * Math.sin(a) + na[j] * Math.cos(a));
      if (k % 2) radiator(B, dod(w(0, 0, 0.0076), kier, 0.0166), st, kier, 0.0078, 0.0052, 0.0125, { ziarno: 0.1 * k, gora: u, plyt: 6 });
      else zbiornik(B, dod(w(0, 0, 0.0076), kier, 0.0166), 0.0030, { ziarno: 0.1 * k, gora: u, X: kier });
    }
    B.obrot([pt(0.0040, 0.0362, K.PORCELANA, { b: 0.7 }), pt(0.0036, 0.0420, K.ZLOTO, { b: 0.5 }), pt(0.0016, 0.0455, K.PORCELANA, { b: 0.3 }), pt(0.0008, 0.0620, K.ZLOTO), pt(0.0005, 0.0640)], 24, { srodek: P, ziarno: 0.4, ...osie });
    const H = UKLAD.dokH;
    B.rura([w(0, 0, 0.05), w(0, 0, H * 0.33), w(0, 0, H * 0.66), w(0, 0, H + 0.03)], 0.00042, 8, K.JON, { par: 0.9 });
    // Dok: pierścień, trzon, przeciwwaga.
    const D = w(0, 0, H), r = 0.0135;
    B.obrot([pt(r + 0.0032, -0.0016, K.ZALUZJE, { b: 0.7 }), pt(r + 0.0032, 0.0016, K.PORCELANA, { b: 0.3 }), pt(r + 0.0012, 0.0030, K.PORCELANA, { g: true }), pt(r - 0.0020, 0.0028, K.ZLOTO, { b: 0.7 }), pt(r - 0.0030, 0.0012, K.JON, { p: 1.3 }), pt(r - 0.0030, -0.0012, K.ZLOTO, { b: 0.7 }), pt(r - 0.0020, -0.0028, K.SATYNA, { p: 0.004 }), pt(r + 0.0012, -0.0030, K.PORCELANA), pt(r + 0.0032, -0.0016, K.PORCELANA)], 72, { srodek: D, ziarno: 0.2 * i, ...osie });
    beben(B, w(0, 0, H - 0.007), 0.0034, 0.016, { ziarno: 0.3, osie, seg: 24 });
    beben(B, w(0, 0, H + 0.026), 0.0028, 0.011, { ziarno: 0.6, osie, seg: 20 });
    for (let k = 0; k < 4; k++) {
      const a = (k + 0.5) / 4 * TAU, kier = [0, 1, 2].map(j => bok[j] * Math.cos(a) + na[j] * Math.sin(a));
      B.rura([dod(D, kier, 0.003), dod(D, kier, r - 0.002)], 0.0009, 8, K.SATYNA);
      const st = [0, 1, 2].map(j => -bok[j] * Math.sin(a) + na[j] * Math.cos(a));
      platek(B, q => ({ P: dod(D, kier, r + 0.0028 + 0.019 * q), N: u }), q => 0.0042 * (0.5 + 0.7 * Math.sin(Math.PI * (0.12 + 0.75 * q))) * (1 - q ** 6 * 0.97), st, { ziarno: 0.2 * k, n: 12, grub: 0.0007, wklesly: 0.08, przod: K.SZKLO, zyla: 0.9, blask: 0.5 });
    }
  }
}

/** Całość dla gryzu o promieniu b. `look` — wymiary promienia (`createPlantLook`). */
export function zbudujTerraNova(b, look) {
  const B = new Bryly();
  B.roboty = [];
  elektrownia(B); czerpnie(B, b); mosty(B); ruchome(B); tarasy(B, b); leki(B, b); pierscienie(B, look); odbiornik(B); windy(B, b);
  return B;
}
