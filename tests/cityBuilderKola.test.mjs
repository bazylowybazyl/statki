// City builder — KOŁA (src/game/cityBuilder/agenciKola.js): auto skręca fizycznie. Tylna oś toczy się tylko wzdłuż auta, przednia wzdłuż swoich kół, kierownica nie przeskakuje, a kto stoi, ten nie
// zmienia kursu. Sprawdzane na każdym jeżdżącym modelu, na prawdziwych skrzyżowaniach i w ruchu miasta, wprost z bufora, który dostaje obraz.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { KOLA, prowadz, postawNaTorze, odPrzodu, jedzNaKolach, zakretOsiedla } from '../src/game/cityBuilder/agenciKola.js';
import { AGENCI, POJAZDY } from '../src/game/cityBuilder/agenciLiczby.js';
import { utworzSiecPasow, naElemencie, gladkoNaElemencie, RUCH, SKRZ } from '../src/game/cityBuilder/agenciSiec.js';
import { PRZEKROJE } from '../src/game/cityPlan/grunt/przekroje.js';
import { POLA, F, utworzBufor, zajmij, zwolnij, nowyStan, wpisz, GDZIE_JEST } from '../src/game/cityBuilder/agenciBufor.js';
import { wczytajMiasto } from '../src/game/cityBuilder/miastoBudowy.js';
import { utworzAgentow, krokAgentow } from '../src/game/cityBuilder/agenciMiasta.js';
import { zlozTor } from '../src/game/cityBuilder/agenciOsiedla.js';
import { zasiedl } from '../dema/agenci-miasta/ludzie.js';
import { sieciOsiedli } from '../dema/agenci-miasta/osiedla.js';

const plik = (n) => readFileSync(new URL(`../dema/agenci-miasta/miasta/${n}.json`, import.meta.url), 'utf8');
const JEZDZACE = POJAZDY.map((p, i) => [p, i]).filter(([p]) => p.osie), DLUGIE = JEZDZACE.filter(([p]) => p.dl > 8).map(([, i]) => i);
/** Największy skok kąta kół na krok. */
const SKOK = Math.max(KOLA.naSekunde, KOLA.naSekundeDlugi) * AGENCI.krok + 1e-6;
/** O ile metrów w bok przesunęły się obie osie między pozami `a` i `b` = [x, y, —, kurs, skręt]. */
function poslizg([przod, tyl], a, b) {
  const os = (d, skret) => { const k = (a[3] + b[3]) / 2 + skret, x = b[0] - a[0] + d * (Math.cos(b[3]) - Math.cos(a[3])), y = b[1] - a[1] + d * (Math.sin(b[3]) - Math.sin(a[3])); return Math.abs(y * Math.cos(k) - x * Math.sin(k)); };
  return Math.max(os(tyl, 0), os(przod, (a[4] + b[4]) / 2));
}
/** Przejazd auta po torze `tor(s)` = [x, y, —, kierunek x, y]: woła `co(poza, s)` po każdym kroku. */
function jedz(typ, tor, od, doo, v, co) {
  let a = [0, 0, 0, 0, 0];
  postawNaTorze(typ, tor(od), a);
  for (let s = od; s < doo;) {
    const ds = (typeof v === 'function' ? v(s) : v) * AGENCI.krok, b = [0, 0, 0, 0, 0];
    s += ds;
    assert.ok(prowadz(typ, a[0], a[1], a[3], a[4], tor(s), ds, b), 'auto nie gubi toru');
    assert.ok(poslizg(POJAZDY[typ].osie, a, b) < 0.01, `${POJAZDY[typ].model}: oś zjechała w bok`);
    assert.ok(Math.abs(b[4] - a[4]) < SKOK && Math.abs(b[4] - a[4]) <= KOLA.naMetr * ds + 1e-6, 'kierownica nie przeskakuje');
    a = b;
    if (co) co(a, s);
  }
  return a;
}
/** Prosta, łuk w lewo o promieniu `R` i kącie `kat`, prosta. */
const luk = (R, kat, L0 = 40) => (s) => { const f = Math.min(kat, Math.max(0, s - L0) / R), d = Math.max(0, s - L0 - R * kat); return [Math.min(s, L0) + R * Math.sin(f) + d * Math.cos(f), R * (1 - Math.cos(f)) + d * Math.sin(f), 0, Math.cos(f), Math.sin(f)]; };
/** Jak daleko od toru jest punkt prowadzący auta. */
const odToru = (typ, p, c) => { const d = POJAZDY[typ].dl / 2 - odPrzodu(typ), x = p[0] + Math.cos(p[3]) * d - c[0], y = p[1] + Math.sin(p[3]) * d - c[1]; return Math.sqrt(x * x + y * y); };

test('każdy pojazd bierze zakręt na kołach i trzyma się toru, od parkingu po arterię', () => {
  for (const [, typ] of JEZDZACE) for (const [v, R] of [[2, 9], [5, 11], [6.5, 17], [9, 27], [14, 65], [21, 150], [30, 400]]) {
    const tor = luk(R, Math.PI / 2, 40 + 3 * v);
    let naj = 0;
    const kon = jedz(typ, tor, 0, 40 + 3 * v + R * 1.6 + 60 + 4 * v, v, (p, s) => { naj = Math.max(naj, odToru(typ, p, tor(s))); });
    assert.ok(naj < 0.65, `${POJAZDY[typ].model} ${v} m/s, promień ${R} m: ${naj.toFixed(2)} m od toru`);
    assert.ok(Math.abs(kon[3] - Math.PI / 2) < 0.01 && Math.abs(kon[4]) < 0.01, 'po zakręcie jedzie prosto');
  }
});

test('tylna oś ścina zakręt, a skręt kół zgadza się z promieniem', () => {
  for (const [P, typ] of JEZDZACE) {
    const R = 20, tor = luk(R, Math.PI * 1.5);
    let r = 0, kat = 0, n = 0;
    jedz(typ, tor, 0, 40 + R * 4.5, 4, (p, s) => { if (s < 40 + R * 3 || s > 40 + R * 4.4) return; const x = p[0] + Math.cos(p[3]) * P.osie[1] - 40, y = p[1] + Math.sin(p[3]) * P.osie[1] - R; r += Math.sqrt(x * x + y * y); kat += p[4]; n++; });
    r /= n; kat /= n;
    assert.ok(r < R - 0.05, `tylna oś jedzie po mniejszym łuku: ${r.toFixed(2)} m`);
    assert.ok(Math.abs(kat - Math.atan((P.osie[0] - P.osie[1]) / r)) < 0.01, `koła ${kat.toFixed(3)} rad`);
  }
});

test('kto stoi, ten nie zmienia kursu ani kąta kół, nawet gdy tor pod nim się przesunie', () => {
  const o = [0, 0, 0, 0, 0];
  for (const [, typ] of JEZDZACE) { prowadz(typ, 5, 7, 0.4, 0.2, [6, 8.5, 0, 1, 0], 0, o); assert.deepEqual([o[0], o[1], o[3], o[4]], [5, 7, 0.4, 0.2]); }
});

test('kto zjechał z toru, wraca spokojnie: bez kołysania i bez przelatywania na drugą stronę', () => {
  for (const [P, typ] of JEZDZACE) for (const [v, bok] of [[3, 2], [8, 2], [13, 1.5]]) {
    let a = [0, bok, 0, 0, 0], za = 0;
    for (let s = P.dl / 2; s < 90;) { const b = [0, 0, 0, 0, 0]; s += v * 0.1; prowadz(typ, a[0], a[1], a[3], a[4], [s, 0, 0, 1, 0], v * 0.1, b); assert.ok(poslizg(P.osie, a, b) < 0.01); a = b; za = Math.max(za, -(a[1] + Math.sin(a[3]) * P.osie[0])); }
    assert.ok(za < 0.25, `${P.model} ${v} m/s: ${za.toFixed(2)} m na drugą stronę`); assert.ok(Math.abs(a[1]) < 0.05 && Math.abs(a[3]) < 0.01);
  }
});

test('tor przez skrzyżowanie nie ma załamań i leży na pasach, a logika jazdy dalej liczy po łamanej', () => {
  const S = utworzSiecPasow(wczytajMiasto(plik('srednie')).stan), a = new Float64Array(5), b = new Float64Array(5), c = new Float64Array(5), kat = (p, q) => Math.abs(Math.atan2(p[3] * q[4] - p[4] * q[3], p[3] * q[3] + p[4] * q[4]));
  for (let e = 0; e < S.nE; e++) {
    if (e >= S.nP && S.ukryty[e - S.nP]) continue;
    for (let s = 0; s < S.L[e]; s += 0.1) {
      gladkoNaElemencie(S, e, s, a); gladkoNaElemencie(S, e, Math.min(S.L[e], s + 0.1), b); naElemencie(S, e, s, c);
      assert.ok(kat(a, b) < 0.09, `element ${e}, ${s.toFixed(1)} m: kierunek przeskakuje o ${kat(a, b).toFixed(2)} rad`);
      assert.ok(Math.hypot(a[0] - c[0], a[1] - c[1]) < 1.1, 'blisko osi pasa');
    }
    if (e < S.nP) continue;
    // styk z pasem przed i za skrzyżowaniem
    gladkoNaElemencie(S, S.lacZ[e - S.nP], S.L[S.lacZ[e - S.nP]], a); gladkoNaElemencie(S, e, 0, b); assert.ok(kat(a, b) < 0.01 && Math.hypot(a[0] - b[0], a[1] - b[1]) < 0.01);
    gladkoNaElemencie(S, e, S.L[e], a); gladkoNaElemencie(S, S.lacDo[e - S.nP], 0, b); assert.ok(kat(a, b) < 0.01 && Math.hypot(a[0] - b[0], a[1] - b[1]) < 0.01);
  }
});

test('autobus, ciężarówka i straż skręcają w prawo bez wjeżdżania tylnymi kołami na krawężnik', () => {
  const S = utworzSiecPasow(wczytajMiasto(plik('duze')).stan), P = new Float64Array(5);
  let zakretow = 0;
  for (const [c, l] of S.laczniki.entries()) {
    const typS = S.skrz[l.j].typ, kl = (e) => PRZEKROJE[S.luki[S.lukPasa[e]].klasa], A = kl(l.z);
    if (l.ruch !== RUCH.prawo || (typS !== SKRZ.zwykle && typS !== SKRZ.swiatla) || S.nrPasa[l.z] !== A.n - 1 || S.nrPasa[l.do] !== kl(l.do).n - 1 || c % 5) continue;
    zakretow++;
    const e = S.nP + c, Lz = S.L[l.z], L = S.L[e], tor = (s) => (s < Lz ? gladkoNaElemencie(S, l.z, s, P) : s < Lz + L ? gladkoNaElemencie(S, e, s - Lz, P) : gladkoNaElemencie(S, l.do, s - Lz - L, P));
    // krawężnik naroża to łuk o promieniu `R`; jego środek leży pół metra za końcem ramienia
    gladkoNaElemencie(S, l.z, Lz, P);
    const R = Math.min(A.R, kl(l.do).R), od = A.w / 2 + A.mo + R, x0 = P[0] + 0.5 * P[3] + P[4] * od, y0 = P[1] + 0.5 * P[4] - P[3] * od;
    for (const typ of DLUGIE) {
      const { osie, szer } = POJAZDY[typ]; let naj = 9;
      jedz(typ, tor, Lz - 25, Lz + L + 20, (s) => (s < Lz + L - 6 ? S.v[e] : S.v[e] + 0.12 * (s - Lz - L + 6)), (p, s) => { if (s < Lz || s > Lz + L + 8) return; const u = szer / 2 - 0.15, x = p[0] + Math.cos(p[3]) * osie[1] + Math.sin(p[3]) * u - x0, y = p[1] + Math.sin(p[3]) * osie[1] - Math.cos(p[3]) * u - y0; naj = Math.min(naj, Math.sqrt(x * x + y * y) - R); });
      assert.ok(naj > -0.05, `${POJAZDY[typ].model}: tylne koło ${(-naj).toFixed(2)} m za krawężnikiem`);
    }
  }
  assert.ok(zakretow > 15, `${zakretow} zakrętów`);
});

test('nowy agent na tym samym miejscu bufora nie dziedziczy kursu ani skrętu kół po poprzednim', () => {
  const B = utworzBufor(4), co = { klasa: 1, grupa: 0, cel: 0, model: 1, ziarno: 1, numer: 1 }, o = [0, 0, 0, 0, 0, NaN], q = zajmij(B, co);
  for (let i = 0; i < 40; i++) { nowyStan(B, i); const f = i * 0.05; jedzNaKolach(B, q, 1, [10 * Math.sin(f), 10 * (1 - Math.cos(f)), 0, Math.cos(f), Math.sin(f)], i * 0.5, o); wpisz(B, q, GDZIE_JEST.ulica, o[0], o[1], NaN, o[3], i * 0.5, o[4], 0); }
  assert.ok(Math.abs(B.teraz[q * POLA + F.skret]) > 0.1, 'na łuku koła są skręcone');
  zwolnij(B, q); assert.equal(zajmij(B, { ...co, numer: 2 }), q);
  nowyStan(B, 41); jedzNaKolach(B, q, 1, [500, 300, 0, 0, 1], 0, o);
  assert.equal(o[4], 0); assert.ok(Math.abs(o[3] - Math.PI / 2) < 1e-6 && Math.abs(o[0] - 500) < 1e-6 && Math.abs(o[1] - 300) < 5);
});

test('róg drogi osiedla to łuk, po którym auto naprawdę skręci, a autobus wychodzi przed nim ku osi jezdni', () => {
  const rog = (zn) => [{ P: [[0, 0], [60, 0], [60, 60 * zn]], w: 1.4 }];
  for (const dl of [4.8, 12]) for (const zn of [1, -1]) {
    const Z = zakretOsiedla(dl), { pkt: T } = zlozTor(rog(zn), 5, Z), n = T.length / 3;
    let R = Infinity, naLewo = 0;
    for (let i = 1; i < n - 1; i++) { const a = Math.atan2(T[i * 3 + 1] - T[i * 3 - 2], T[i * 3] - T[i * 3 - 3]), b = Math.atan2(T[i * 3 + 4] - T[i * 3 + 1], T[i * 3 + 3] - T[i * 3]), k = Math.abs(Math.atan2(Math.sin(b - a), Math.cos(b - a))); if (k > 0.12) R = Math.min(R, (T[i * 3 + 5] - T[i * 3 - 1]) / 2 / k); if (T[i * 3] < 53) naLewo = Math.max(naLewo, T[i * 3 + 1] + 1.4); }
    assert.ok(R > Z.R * 0.9, `promień ${R.toFixed(1)} m`);
    assert.ok(dl < 8 ? naLewo < 1e-6 : naLewo > 0.5 && (zn > 0 || naLewo < 1.5), `w lewo ${naLewo.toFixed(2)} m`);
  }
});

test('ciężarówka wyjeżdża z placu huty pełnym łukiem, choć do zakrętu ma krótką prostą', () => {
  // plac 12 m, płot 3,3 m za krawężnikiem, jezdnia 8 m: razem niecałe 20 m prostej przed skrętem
  const dl = POJAZDY[6].dl, Z = zakretOsiedla(dl);
  for (const zn of [1, -1]) {
    const { pkt: T } = zlozTor([{ P: [[0, 19.7], [0, 0]], w: 0 }, { P: [[0, 0], [60 * zn, 0]], w: 2 }], 5, Z), n = T.length / 3;
    let kat = 0, droga = 0;
    for (let i = 1; i < n - 1; i++) { const a = Math.atan2(T[i * 3 + 1] - T[i * 3 - 2], T[i * 3] - T[i * 3 - 3]), b = Math.atan2(T[i * 3 + 4] - T[i * 3 + 1], T[i * 3 + 3] - T[i * 3]), k = Math.abs(Math.atan2(Math.sin(b - a), Math.cos(b - a))); if (k > 0.12) { kat += k; droga += (T[i * 3 + 5] - T[i * 3 - 1]) / 2; } }
    assert.ok(droga / kat > 0.75 * Z.R, `promień ${(droga / kat).toFixed(1)} m`);
  }
});

/** Miasto w godzinach szczytu z buforem do rysowania. */
function miasto(nazwa, ludzi, s) {
  const m = wczytajMiasto(plik(nazwa)), { G, krok } = zasiedl(m, ludzi), M = utworzAgentow({ czas: G.czas, siecOsiedla: sieciOsiedli(m), bufor: true });
  const idz = (ile, dt, co) => { for (let i = 0; i < Math.round(ile / dt); i++) { krok(dt); krokAgentow(M, dt, G, m); if (co) co(); } };
  idz(s, 1);
  return { M, idz };
}
test('ruch miasta: żadna oś nie jedzie w bok, kierownica nie przeskakuje, a stojące auto się nie obraca', () => {
  const { M, idz } = miasto('srednie', 5000, 215);
  let krokow = 0, skretow = 0, gubi = 0;
  idz(45, 0.1, () => {
    const B = M.bufor, stoja = new Set(M.postoje.map((p) => p.dane.slot));
    for (let q = 0; q < B.n; q++) {
      const P = POJAZDY[B.model[q]];
      if (B.klasa[q] !== 1 || B.ukryty[q] || !P.osie || stoja.has(q)) continue;
      const o = q * POLA, poza = (T) => [T[o], T[o + 1], 0, T[o + F.kurs], T[o + F.skret]], a = poza(B.poprz), b = poza(B.teraz), droga = B.teraz[o + F.droga] - B.poprz[o + F.droga];
      krokow++;
      if (Math.hypot(b[0] - a[0], b[1] - a[1]) > 5) { gubi++; continue; }
      assert.ok(poslizg(P.osie, a, b) < 0.01, `${P.model}: poślizg ${(poslizg(P.osie, a, b) * 100).toFixed(1)} cm`);
      assert.ok(Math.abs(b[4] - a[4]) < SKOK, `${P.model}: koła przeskoczyły o ${(Math.abs(b[4] - a[4]) * 57.3).toFixed(1)}°`);
      if (droga < 1e-6) assert.ok(Math.abs(b[3] - a[3]) < 1e-6 && Math.hypot(b[0] - a[0], b[1] - a[1]) < 1e-6, 'stoi, a się rusza');
      if (Math.abs(b[4]) > 0.2) skretow++;
    }
  });
  assert.ok(krokow > 30000 && skretow > 500, `${krokow} położeń, ${skretow} w skręcie`); assert.equal(gubi, 0);
});

test('koła nie zależą od długości klatki', () => {
  const a = miasto('male', 1000, 260), b = miasto('male', 1000, 260);
  a.idz(12, 0.1); b.idz(12, 0.5);
  assert.ok(a.M.A.n > 5); assert.deepEqual(Array.from(a.M.bufor.teraz.slice(0, a.M.bufor.n * POLA)), Array.from(b.M.bufor.teraz.slice(0, b.M.bufor.n * POLA)));
});

test('moduł kół jest czysty: bez three, DOM i losowania z gry', () => {
  const s = readFileSync(new URL('../src/game/cityBuilder/agenciKola.js', import.meta.url), 'utf8').replace(/\/\/.*|\/\*[\s\S]*?\*\//g, '');
  assert.ok(!/\bthree\b|document|window|Math\.random|Math\.hypot|Date\.now|performance/.test(s));
});
