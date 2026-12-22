// Maszyny wnętrza gryzu w bryłach Terra Novy. Przy lawie pracują tylko urządzenia i roboty (decyzja użytkownika
// 2026-12-22: „urządzenia przemysłowe i strefa robotyczna”), więc nie ma tu domów, okien, parków ani ulic.
// Każda funkcja dokłada jedną maszynę: P — punkt podstawy, `gora` — jej pion, `os` — oś leżącego korpusu.
import { RODZAJ as K } from './uklad.js';
import { Bryly, GORA, lukPt, pt, v3, zaokraglony } from './zestaw.js';

const { dod, n: norm, x: razy } = v3;
const TAU = Math.PI * 2;
const prostopadle = (os, gora) => ({ X: gora, Y: os, Z: norm(razy(gora, os)) });
/** Złoty kołnierz wystający z korpusu o promieniu r na wysokości y. */
const kolnierz = (r, y, g, dalej, o = {}, wys = 1.1) => [pt(r, y, K.ZLOTO, { b: 0.5 }), pt(r * wys, y + g * 0.15, K.ZLOTO, { b: 0.5 }), pt(r * wys, y + g * 0.85, K.ZLOTO, { b: 0.3 }), pt(r, y + g, dalej, o)];

/** Zamknięty cokół o zaokrąglonych rogach: maszyna nie stoi na nogach. */
export function cokol(B, P, bok, wGlab, w, d, h, { ziarno = 0, gora = GORA, k = K.ZALUZJE, dach = K.GRAFIT, blask = 0.3 } = {}) {
  const q = zaokraglony(w, d, Math.min(w, d) * 0.22, 1, k, { b: blask }), m = zaokraglony(w * 0.94, d * 0.94, Math.min(w, d) * 0.2, 1, K.PORCELANA, { b: 0.1 });
  const rama = y => ({ P: dod(P, gora, y), X: bok, Y: wGlab, s: y });
  B.ciag(q, [rama(0), rama(h * 0.82)], { ziarno, zamknij: true, pion: true });
  B.ciag(i => i ? m : q.map(a => ({ ...a, k: K.PORCELANA })), [rama(h * 0.82), rama(h)], { ziarno, zamknij: true, pion: true });
  return B.wielokat(m.map(a => [a.x, a.y]), dod(P, gora, h), bok, wGlab, gora, dach, ziarno, 0, 0.1);
}

/** Wentylator w porcelanowej obręczy, leżący na dachu albo w ścianie. */
export function wentylator(B, P, gora, X, r, { ziarno = 0, seg = 14, zar = false } = {}) {
  return B.obrot([pt(1.12 * r, 0, K.PORCELANA, { b: 0.4 }), pt(1.08 * r, 0.34 * r, K.ZLOTO, { b: 0.4 }), pt(0.94 * r, 0.36 * r, K.SATYNA, { p: 0.0005, b: 0.4 }), pt(0.86 * r, 0.14 * r, zar ? K.ZAR : K.SATYNA, { p: zar ? 2.45 : 0.0005 }),
    pt(0.34 * r, 0.16 * r, K.JON, { p: 1 }), pt(0.26 * r, 0.2 * r, K.PORCELANA), pt(0.12 * r, 0.3 * r, K.PORCELANA, { g: true }), pt(0, 0.33 * r)], seg, { srodek: P, X, Y: gora, Z: norm(razy(X, gora)), ziarno });
}

/** Leżący wymiennik ciepła: szkło jonowe w czole, złote kołnierze, żebrowany płaszcz. A — środek czoła, `os` w głąb. */
export function wymiennik(B, A, os, gora, dl, r, { ziarno = 0, seg = 14 } = {}) {
  return B.obrot([pt(0, 0.22 * r, K.JON, { p: 1.1 }), pt(0.42 * r, 0.22 * r, K.GRAFIT, { b: 0.5 }), pt(0.52 * r, 0, K.ZLOTO, { b: 0.6 }), pt(0.7 * r, 0, K.PORCELANA, { b: 0.3 }), pt(r, 0.36 * r, K.PORCELANA, { g: true, b: 0.2 }),
    ...kolnierz(r, 0.2 * dl, 0.05 * dl, K.SATYNA, { p: -0.0006, b: 0.2 }), ...kolnierz(r, 0.68 * dl, 0.05 * dl, K.PORCELANA, { b: 0.2 }), pt(r, dl - 0.42 * r, K.PORCELANA, { g: true }), pt(0.62 * r, dl, K.PORCELANA, { g: true }), pt(0, dl)],
  seg, { srodek: A, ...prostopadle(os, gora), ziarno });
}

/** Kolumna procesowa z obejmami i rurą zrzutową. Bez okien: pasy żaluzji i żeber. */
export function kolumna(B, P, r, h, { ziarno = 0, gora = GORA, X = [1, 0, 0], seg = 14, pierscieni = 3, rura = true, szczyt = K.JON } = {}) {
  const q = [pt(1.36 * r, -0.03 * h, K.SATYNA, { b: 0.5 }), pt(1.36 * r, 0.05 * h, K.PORCELANA, { g: true, b: 0.4 }), pt(r, 0.11 * h, K.ZALUZJE, { b: 0.5 })], pasy = [K.PORCELANA, K.SATYNA, K.ZALUZJE, K.PORCELANA];
  for (let i = 0; i < pierscieni; i++) q.push(...kolnierz(r, (0.3 + 0.5 * i / Math.max(1, pierscieni - 1)) * h, 0.022 * h, pasy[i % 4], { p: pasy[i % 4] === K.SATYNA ? -0.0007 : 0, b: 0.25 }, 1.24));
  q.push(pt(r, 0.88 * h, K.PORCELANA, { g: true }), pt(0.82 * r, 0.945 * h, K.PORCELANA, { g: true }), pt(0.5 * r, 0.97 * h, K.ZLOTO, { b: 0.4 }), pt(0.46 * r, h, szczyt, { p: 1.1 }), pt(0, h));
  const Z = norm(razy(X, gora));
  B.obrot(q, seg, { srodek: P, X, Y: gora, Z, ziarno });
  if (rura) B.rura([[0.6, 0.93], [1.28, 0.955], [1.46, 0.9], [1.46, 0.02]].map(([x, y]) => dod(dod(P, X, x * r), gora, y * h)), 0.17 * r, 6, K.BURSZTYN, { ziarno });
  return B;
}

/** Zbiornik kulisty na zamkniętym fartuchu. */
export function zbiornik(B, P, r, { ziarno = 0, gora = GORA, X = [1, 0, 0], seg = 16 } = {}) {
  const y = 1.12 * r;
  return B.obrot([pt(0.86 * r, -0.05 * r, K.SATYNA, { b: 0.6, p: 0.0007 }), pt(0.76 * r, 0.42 * r, K.ZLOTO, { b: 0.7 }), ...lukPt(0, y, r, r, -42, -7, 4, K.PORCELANA, { b: 0.35 }), pt(1.07 * r, y - 0.07 * r, K.ZLOTO, { b: 0.4 }), pt(1.07 * r, y + 0.07 * r, K.ZLOTO, { b: 0.3 }),
    ...lukPt(0, y, r, r, 7, 72, 6, K.PORCELANA), pt(0.3 * r, y + 1.0 * r, K.ZLOTO, { b: 0.3 }), pt(0.24 * r, y + 1.12 * r, K.JON, { p: 0.9 }), pt(0, y + 1.12 * r)], seg, { srodek: P, X, Y: gora, Z: norm(razy(X, gora)), ziarno });
}

/** Radiator: rząd równoległych płyt o łagodnie ściętym czole na wspólnym cokole. `wGlab` — długość płyt, `bok` — rząd. */
export function radiator(B, P, bok, wGlab, w, d, h, { ziarno = 0, gora = GORA, plyt = 8 } = {}) {
  cokol(B, P, bok, wGlab, w, d, h * 0.16, { ziarno, gora, blask: 0.6 });
  const obrys = [[-0.44, 0.15], [0.44, 0.15], [0.44, 0.84], [0.36, 0.96], [0.2, 1], [-0.12, 0.9], [-0.36, 0.66], [-0.44, 0.44]].map(([x, y]) => [x * d, y * h]);
  for (let i = 0; i < plyt; i++) B.plyta(obrys, dod(P, bok, ((i + 0.5) / plyt - 0.5) * w * 0.9), wGlab, gora, w * 0.3 / plyt, K.SATYNA, K.ZLOTO, { ziarno: (ziarno + i * 0.07) % 1, par: -0.0009, blask: 0.35 });
  return B;
}

/** Turbina zwrócona gardzielą wzdłuż `os`: łopatki za kołnierzem i pierścień jonowy. A — tył korpusu. */
export function turbina(B, A, os, gora, dl, r, { ziarno = 0, seg = 20 } = {}) {
  return B.obrot([pt(0, 0, K.PORCELANA), pt(0.6 * r, 0, K.PORCELANA, { g: true }), pt(0.88 * r, 0.12 * dl, K.PORCELANA, { g: true, b: 0.2 }), ...kolnierz(0.9 * r, 0.3 * dl, 0.05 * dl, K.SATYNA, { p: -0.0007, b: 0.2 }), pt(0.9 * r, 0.62 * dl, K.PORCELANA, { b: 0.3 }), pt(1.02 * r, 0.8 * dl, K.PORCELANA, { g: true, b: 0.3 }),
    pt(1.16 * r, 0.95 * dl, K.ZLOTO, { b: 0.5 }), pt(1.12 * r, dl, K.PORCELANA, { b: 0.6 }), pt(1.0 * r, dl, K.JON, { p: 1.25 }), pt(0.93 * r, 0.93 * dl, K.GRAFIT, { b: 0.3 }), pt(0.86 * r, 0.86 * dl, K.SATYNA, { p: 0.0006, b: 0.5 }), pt(0.3 * r, 0.8 * dl, K.ZLOTO, { b: 0.6 }), pt(0.26 * r, 0.92 * dl, K.PORCELANA), pt(0.12 * r, 1.0 * dl, K.PORCELANA, { g: true }), pt(0, 1.03 * dl)],
  seg, { srodek: A, ...prostopadle(os, gora), ziarno });
}

/** Piec tyglowy: lustro stopu w porcelanowej czaszy, trzy szczęki trzymają nad nim pierścień grzewczy. */
export function piec(B, P, r, h, { ziarno = 0, gora = GORA, X = [1, 0, 0], seg = 24 } = {}) {
  const Z = norm(razy(X, gora)), osie = { X, Y: gora, Z };
  B.obrot([pt(1.18 * r, -0.05 * h, K.SATYNA, { b: 0.4 }), pt(1.18 * r, 0.09 * h, K.ZLOTO, { b: 0.7 }), pt(0.92 * r, 0.12 * h, K.ZALUZJE, { b: 0.9 }), pt(0.92 * r, 0.42 * h, K.ZLOTO, { b: 0.7 }), pt(1.04 * r, 0.45 * h, K.PORCELANA, { b: 0.4 }), pt(1.2 * r, 0.6 * h, K.PORCELANA, { g: true, b: 0.2 }), pt(1.18 * r, 0.72 * h, K.PORCELANA, { g: true }),
    pt(1.06 * r, 0.77 * h, K.ZLOTO, { b: 0.8 }), pt(0.95 * r, 0.76 * h, K.GRAFIT, { b: 1 }), pt(0.88 * r, 0.66 * h, K.ZAR, { p: 2.8 }), pt(0, 0.66 * h)], seg, { srodek: P, ...osie, ziarno });
  for (let i = 0; i < 3; i++) {
    const a = (i + 0.25) / 3 * TAU, kier = [0, 1, 2].map(j => X[j] * Math.cos(a) + Z[j] * Math.sin(a));
    B.plyta([[1.12, 0.02], [1.62, 0.02], [1.6, 0.6], [1.34, 0.98], [0.86, 1.12], [0.8, 1.02], [1.2, 0.86], [1.32, 0.56], [1.24, 0.42]].map(([x, y]) => [x * r, y * h]), P, kier, gora, 0.3 * r, K.PORCELANA, K.ZLOTO, { ziarno, blask: 0.45 });
  }
  return B.obrot([pt(0.92 * r, 1.0 * h, K.ZLOTO, { b: 0.6 }), pt(0.98 * r, 1.05 * h, K.PORCELANA, { g: true, b: 0.3 }), pt(0.9 * r, 1.12 * h, K.PORCELANA, { g: true }), pt(0.74 * r, 1.12 * h, K.ZLOTO, { b: 0.6 }), pt(0.68 * r, 1.05 * h, K.JON, { p: 1.1 }), pt(0.74 * r, 1.0 * h, K.GRAFIT, { b: 0.8 }), pt(0.92 * r, 1.0 * h)], seg, { srodek: P, ...osie, ziarno });
}

/** Skład kaset: równa kratka zaokrąglonych skrzyń w kilku warstwach. */
export function kasety(B, P, bok, wGlab, w, d, h, los, { gora = GORA, rzedow = 3, kolumn = 4 } = {}) {
  const barwy = [K.PORCELANA, K.PORCELANA, K.SATYNA, K.ZLOTO, K.GRAFIT];
  for (let i = 0; i < kolumn; i++) for (let j = 0; j < rzedow; j++) {
    const warstw = 1 + (los.next() * 2.99 | 0), k = barwy[los.next() * 5 | 0], a = w / kolumn, c = d / rzedow;
    const Q = dod(dod(P, bok, (i + 0.5 - kolumn / 2) * a), wGlab, (j + 0.5 - rzedow / 2) * c);
    const q = zaokraglony(a * 0.84, c * 0.84, Math.min(a, c) * 0.13, 1, k, { p: k === K.SATYNA ? 0.0006 : 0, b: 0.2 }), y = h * warstw / 3;
    B.ciag(q, [0, y].map(s => ({ P: dod(Q, gora, s), X: bok, Y: wGlab, s })), { ziarno: los.next(), zamknij: true, pion: true });
    B.wielokat(q.map(e => [e.x, e.y]), dod(Q, gora, y), bok, wGlab, gora, k, los.next());
  }
  return B;
}

/** Cewka magnetyczna: zamknięty porcelanowy pierścień w płaszczyźnie X, Y wokół rury plazmy. */
export function cewka(B, P, X, Y, r, gr, szer, { ziarno = 0, n = 22 } = {}) {
  const Z = norm(razy(X, Y)), ramy = [];
  for (let i = 0; i <= n; i++) {
    const a = i / n * TAU, N = [0, 1, 2].map(j => X[j] * Math.cos(a) + Y[j] * Math.sin(a));
    ramy.push({ P: dod(P, N, r), X: Z, Y: N, s: r * a });
  }
  const w = szer / 2, g = gr / 2;
  return B.ciag([pt(w, -g, K.PORCELANA, { b: 0.7 }), pt(w, 0.55 * g, K.PORCELANA, { g: true, b: 0.3 }), pt(0.66 * w, g, K.ZLOTO, { b: 0.3 }), pt(0.3 * w, 1.25 * g, K.ZLOTO, { b: 0.3 }), pt(-0.3 * w, 1.25 * g, K.PORCELANA, { b: 0.2 }), pt(-0.66 * w, g, K.PORCELANA, { g: true, b: 0.3 }), pt(-w, 0.55 * g, K.PORCELANA, { b: 0.4 }), pt(-w, -g, K.ZLOTO, { b: 0.9 })],
    ramy, { ziarno, zamknij: true });
}

/** Czerpnia: dzwon zanurzony w lawie, na wieńcu cztery turbiny, rurociąg do elektrowni. `cel` — koniec rury, `X` — od osi gryzu. */
export function czerpnia(B, P, X, r, cel, { ziarno = 0 } = {}) {
  const Z = norm(razy(X, GORA));
  B.obrot([pt(1.3 * r, -0.9 * r, K.ZAR, { p: 1.3 }), pt(1.16 * r, 0.28 * r, K.ZLOTO, { b: 0.6 }), pt(1.16 * r, 0.36 * r, K.ZALUZJE, { b: 0.7, p: r * 0.3 }), pt(1.04 * r, 0.86 * r, K.ZLOTO, { b: 0.6 }), pt(1.12 * r, 0.9 * r, K.PORCELANA, { b: 0.5 }), pt(1.14 * r, 1.0 * r, K.PORCELANA, { g: true, b: 0.2 }), pt(1.0 * r, 1.12 * r, K.PORCELANA, { g: true }),
    pt(0.92 * r, 1.12 * r, K.GRAFIT, { b: 0.4 }), pt(0.34 * r, 1.12 * r, K.PORCELANA, { b: 0.6 }), pt(0.3 * r, 1.5 * r, K.ZLOTO, { b: 0.5 }), pt(0.2 * r, 1.62 * r, K.JON, { p: 1.1 }), pt(0, 1.62 * r)], 40, { srodek: P, X, Y: GORA, Z, ziarno, kwadrat: 3.2 });
  for (let i = 0; i < 4; i++) {
    const a = (i + 0.5) / 4 * TAU, k = [0, 1, 2].map(j => X[j] * Math.cos(a) + Z[j] * Math.sin(a));
    turbina(B, dod(dod(P, k, 0.66 * r), GORA, 0.95 * r), GORA, X, 0.5 * r, 0.24 * r, { ziarno: i / 4, seg: 18 });
  }
  const A = dod(dod(P, X, -0.8 * r), GORA, 0.62 * r);
  for (const s of [-1, 1]) {
    const p = Array.from({ length: 9 }, (_, i) => { const t = i / 8; return [0, 1, 2].map(j => A[j] + (cel[j] - A[j]) * t + Z[j] * s * 0.3 * r + (j === 1 ? 0.55 * r * Math.sin(Math.PI * t) : 0)); });
    B.rura(p, 0.16 * r, 10, K.BURSZTYN, { ziarno, blask: 0.3 });
  }
  return B;
}
