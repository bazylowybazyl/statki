// Osiedla z drogami w mieście: siatka jezdni i chodników bez szpar, półki pod drogami na zboczu, podłogi domów, grunt strefy z drogami.
import test from 'node:test';
import assert from 'node:assert/strict';
import { gruntStrefy, planGruntu, strefaMiasta, utworzMiasto, wykonaj } from '../src/game/cityBuilder/miastoBudowy.js';
import { ZABUDOWA_DOMYSLNA } from '../src/game/cityBuilder/katalogBudowy.js';
import { drogiOsiedla, siecOsiedla, wersjaDrog } from '../src/game/cityBuilder/drogiOsiedli.js';
import { budynkiPoziomu, krok, utworzWzrost, zastosujZmiany } from '../src/game/cityBuilder/wzrostBudowy.js';
import { WYS_OSIEDLA, siatkaDrog, siatkaStrefy } from '../src/game/cityBuilder/osiedleSiatka.js';
import { plytaBezDrog } from '../src/game/cityBuilder/osiedlePlyta.js';
import { naTrojkaty } from '../src/game/cityPlan/ksztalty.js';
import { WYS_WYPELNIEN, brylyOsiedla, przeszkodyDrog } from '../src/game/cityBuilder/osiedleGrunt.js';
import { odlegloscOdStopek } from '../src/game/cityPlan/wypelnienia.js';
import { KATALOG_DRZEW } from '../src/game/cityPlan/lasy.js';
import { TARASY } from '../src/game/cityBuilder/tarasyOsiedla.js';
import { Linia, Zajete, prostokat4, punktProgu, rzutBudynku } from '../src/game/cityBuilder/osiedleGeometria.js';
import { NAD_GRUNTEM, podlogaBudynku } from '../src/game/cityBuilder/podlogaBudynku.js';
import { PoleZabudowy, brylyZabudowy } from '../src/game/cityBuilder/terenBudowy.js';
import { polozNaTerenie } from '../src/game/cityBuilder/naTerenie.js';
import { przejsciaStanu } from '../src/game/cityBuilder/przejsciaDrog.js';
import { rondaStanu } from '../src/game/cityBuilder/rondaDrog.js';
import { gruntMiasta } from '../src/game/cityPlan/grunt/gruntMiasta.js';
import { WYS, RODZAJE } from '../src/game/cityPlan/grunt/przekroje.js';

const O = 26, TYPY = ['mieszkaniowa', 'handlowa', 'biurowa', 'przemyslowa'];
/** Miasto z drogami osiedli: ulica z łukiem i przecznicą albo rondo, po cztery typy stref. */
function miasto(rodzaj, osiedla = true) {
  const m = utworzMiasto({ ziarno: 417, zabudowa: ZABUDOWA_DOMYSLNA, osiedla }), rob = (p) => { const r = wykonaj(m, p); if (!r.ok && !/mają już ten typ/.test(r.blad)) throw new Error(r.blad); };
  if (rodzaj === 'rondo') {
    const X = 27 * O, L = 20 * O;
    for (const [a, b] of [[[7 * O, 0], [X, 0]], [[X, 0], [X + L, 0]], [[X, 0], [X, L]], [[X, 0], [X, -L]]]) rob({ typ: 'droga', ksztalt: 'prosta', klasa: 'ulica', punkty: [a, b] });
    rob({ typ: 'rondo', x: X, y: 0, ksztalt: 'kolo' });
    TYPY.forEach((strefa, i) => { const sx = i < 2 ? 1 : -1, sy = i % 2 ? 1 : -1; for (const [x, y] of [[X + sx * L * 0.6, sy * 60], [X + sx * 60, sy * L * 0.6]]) rob({ typ: 'wylej', strefa, x, y }); });
  } else {
    rob({ typ: 'droga', ksztalt: 'prosta', klasa: 'aleja', punkty: [[7 * O, 0], [30 * O, 0]] });
    rob({ typ: 'droga', ksztalt: 'luk', klasa: 'ulica', punkty: [[30 * O, 0], [42 * O, 4 * O], [49 * O, 16 * O]] });
    for (const [strefa, x, y] of [['mieszkaniowa', 18 * O, 60], ['handlowa', 18 * O, -60], ['mieszkaniowa', 41 * O, 6 * O], ['przemyslowa', 44 * O, O]]) rob({ typ: 'wylej', strefa, x, y });
  }
  return m;
}
/** Najwyższy rodzaj powierzchni w punkcie: funkcja (x, y) → nazwa albo null. */
function odGory(kawalki, K = 4) {
  const G = new Map();
  for (const k of kawalki) for (let i = 0; i < k.indeksy.length; i += 3) {
    const I = [k.indeksy[i], k.indeksy[i + 1], k.indeksy[i + 2]];
    if (k.normalne[3 * I[0] + 2] < 0.5) continue;
    const T = I.map((j) => [k.pozycje[3 * j] + k.ox, k.pozycje[3 * j + 1] + k.oy, k.pozycje[3 * j + 2]]), xs = T.map((q) => q[0] / K), ys = T.map((q) => q[1] / K);
    T.rodzaj = RODZAJE[k.pow[4 * I[0]]];
    for (let u = Math.floor(Math.min(...xs)); u <= Math.max(...xs); u++) for (let v = Math.floor(Math.min(...ys)); v <= Math.max(...ys); v++) { const kl = `${u},${v}`; if (G.has(kl)) G.get(kl).push(T); else G.set(kl, [T]); }
  }
  return (x, y) => {
    let naj = null, z = -Infinity;
    for (const T of G.get(`${Math.floor(x / K)},${Math.floor(y / K)}`) || []) {
      const [A, B, C] = T, d = (B[0] - A[0]) * (C[1] - A[1]) - (C[0] - A[0]) * (B[1] - A[1]);
      if (Math.abs(d) < 1e-9) continue;
      const u = ((B[0] - x) * (C[1] - y) - (C[0] - x) * (B[1] - y)) / d, v = ((C[0] - x) * (A[1] - y) - (A[0] - x) * (C[1] - y)) / d, w = 1 - u - v;
      if (Math.min(u, v, w) < -1e-4) continue;
      const h = u * A[2] + v * B[2] + w * C[2];
      if (h > z) { z = h; naj = T.rodzaj; }
    }
    return naj;
  };
}
const osiedla = (m) => m.stan.strefy.map((s) => { const { strefa, budynki } = strefaMiasta(m, s.klucz); return { strefa, budynki, D: drogiOsiedla(m.stan, strefa, budynki) }; });

test('siatka dróg: jezdnia i chodniki bez szpar, nic nie wchodzi do domów, latarnie stoją na chodniku', () => {
  const JEZDNIA = new Set(['jezdnia', 'beton', 'zebra', 'kreska', 'farba']), rodzaje = new Set();
  let probki = 0, latarnie = 0;
  for (const rodzaj of ['rondo', 'luk']) {
    const m = miasto(rodzaj);
    for (const { strefa, budynki, D } of osiedla(m)) {
      const W = siatkaDrog(D, { typ: strefa.typ, klasaUlicy: (w) => m.stan.krawedzie[w.e].klasa, budynki, ziarno: 417 }), gora = odGory(W.kawalki), wjazdy = new Set(D.wjazdy.map((w) => w.wezel)), domy = new Zajete();
      for (const b of budynki) for (const q of rzutBudynku(b)) domy.dodaj(q, b);
      for (const k of W.kawalki) {
        for (const v of k.pozycje) assert.ok(Number.isFinite(v));
        for (let i = 0; i < k.pow.length; i += 4) rodzaje.add(RODZAJE[k.pow[i]]);
        for (let i = 0; i < k.pozycje.length; i += 9) { const x = k.pozycje[i] + k.ox, y = k.pozycje[i + 1] + k.oy; assert.ok(!domy.trafia(prostokat4(x, y, 0, 0.02, 0.02), -0.6), `droga w domu ${x.toFixed(1)}, ${y.toFixed(1)}`); }
      }
      for (const o of D.odcinki) {
        if (o.rodzaj !== 'droga' || o.klasa === 'podjazd') continue;
        const L = new Linia(o.pkt), h = o.szer / 2, wj = wjazdy.has(o.a) || wjazdy.has(o.b);
        for (let s = 0.35; s < L.L; s += 1.9) for (const t of [-h + 0.12, -h / 2, 0.03, h / 2, h - 0.12]) {
          const [x, y] = L.obok(s, t), g = gora(x, y);
          probki++;
          assert.ok(g, `${rodzaj} ${strefa.typ}: szpara w jezdni ${x.toFixed(1)}, ${y.toFixed(1)}`);
          if (Math.abs(t) < h - 0.2 && !wj) assert.ok(JEZDNIA.has(g), `${rodzaj} ${strefa.typ}: ${g} na jezdni ${x.toFixed(1)}, ${y.toFixed(1)}`);
        }
        for (let s = 0.35; s < L.L; s += 2.7) for (const z of [1, -1]) { const [x, y] = L.obok(s, z * (h + o.chodnik / 2)); assert.ok(gora(x, y), `${rodzaj} ${strefa.typ}: szpara w chodniku ${x.toFixed(1)}, ${y.toFixed(1)}`); }
      }
      for (const p of W.propy) { if (p.rodzina === 'latarnia') { latarnie++; assert.ok(['sciezka', 'kraweznik'].includes(gora(p.x, p.y)), `latarnia poza chodnikiem: ${gora(p.x, p.y)}`); } assert.ok(!domy.trafia(prostokat4(p.x, p.y, 0, 0.3, 0.3), 0), `${p.rodzina} w domu`); }
    }
  }
  assert.ok(probki > 5000 && latarnie > 40, `${probki} próbek, ${latarnie} latarń`);
  // tylko istniejące powierzchnie gruntu: na planecie nie ma już wolnego miejsca na tekstury
  assert.deepEqual([...rodzaje].filter((r) => !['jezdnia', 'beton', 'kraweznik', 'sciezka', 'kreska', 'zebra', 'farba'].includes(r)), []);
});

test('plac do zawracania: podjazdy i dojścia zaczynają się przy krawężniku, a nie na jezdni', () => {
  let place = 0;
  for (const rodzaj of ['luk', 'rondo']) for (const { strefa, budynki, D } of osiedla(miasto(rodzaj))) {
    if (!D.place.length) continue;
    const W = siatkaDrog(D, { typ: strefa.typ, budynki }), gora = odGory(W.kawalki);
    for (const q of D.place) { place++; for (let a = 0; a < 60; a++) for (const r of [1, 3, 5, q.r - 0.7]) { if (r > q.r - 0.6) continue; const n = gora(q.x + r * Math.cos(a * 0.1047), q.y + r * Math.sin(a * 0.1047)); assert.ok(n === 'jezdnia' || n === 'farba', `${strefa.typ}: na placu leży „${n}”`); } }
  }
  assert.ok(place >= 3, `tylko ${place} placów`);
});

test('osiedle leży na poziomie ulicy: ludzie i auta stoją na nawierzchni, a chodnik jest równy z placem, trawnikiem i działką domu', () => {
  const Z = WYS_OSIEDLA, { trawnik: T, plac: P } = WYS_WYPELNIEN, LUDZIE = 0.15, AUTA = 0.05, DZIALKA = NAD_GRUNTEM + 0.14;
  assert.ok(Z.chodnik - LUDZIE < 0.04 && Z.jezdnia - AUTA < 0.03, 'nogi i koła nie mogą znikać w ziemi');
  assert.ok(Z.obnizony > Z.jezdnia && Z.chodnik > Z.obnizony && Z.dojscie > Z.chodnik && Z.naUlicy > WYS.plyta && Z.chodnikUlicy > WYS.plyta);
  // chodnik nad placem o fugę, nad trawnikiem o niski krawężnik; działka domu nad wszystkim, co może na nią wejść
  assert.ok(Z.chodnik > P.trawnik && Z.chodnik - P.trawnik < 0.015 && Z.chodnik > T.fartuch + 0.02 && Z.chodnik - T.trawnik < 0.05);
  for (const [nazwa, z] of [['chodnik', Z.dojscie], ['plac', P.trawnik], ['opaska', T.fartuch + 0.02], ['taras', TARASY.nawierzchnia]]) assert.ok(DZIALKA > z + 0.01 && NAD_GRUNTEM + 0.12 > z - 0.007, `${nazwa} zakrywa działkę domu`);
});

test('grunt strefy: drogi z latarniami tylko w osiedlu z drogami i tylko z podanym stanem miasta', () => {
  const m = miasto('luk'), dawne = miasto('luk', false), s = m.stan.strefy.find((q) => q.typ === 'mieszkaniowa'), { strefa, budynki } = strefaMiasta(m, s.klucz);
  assert.ok(wersjaDrog(s.klucz) > 0);
  const bez = gruntStrefy(strefa, budynki, { ziarno: 417 }), z = gruntStrefy(strefa, budynki, { ziarno: 417, stan: m.stan });
  assert.ok(!bez.liczby.drogi && z.liczby.drogi.latarnie > 3);
  assert.equal(z.propy.filter((p) => p.rodzina === 'latarnia').length, z.liczby.drogi.latarnie);
  const d = dawne.stan.strefy.find((q) => q.typ === 'mieszkaniowa'), w = strefaMiasta(dawne, d.klucz);
  assert.equal(wersjaDrog(d.klucz), 0);
  assert.equal(gruntStrefy(w.strefa, w.budynki, { ziarno: 417, stan: dawne.stan }).liczby.drogi, undefined);
});

test('drzewa rosną też w wąskich pasach między działkami: z dala od domów i dróg, z koroną na miarę pasa', () => {
  const m = miasto('rondo'), korona = (p) => KATALOG_DRZEW.wg[p.gatunek].wpisy.map((i) => KATALOG_DRZEW.wpisy[i]).find((w) => w.wariant === p.wariant).rKorony * p.skala; let wPasach = 0;
  for (const s of m.stan.strefy) {
    if (s.typ !== 'mieszkaniowa') continue;
    const { strefa, budynki } = strefaMiasta(m, s.klucz), domy = budynki.flatMap((b) => rzutBudynku(b)), drogi = przeszkodyDrog(siecOsiedla(strefa, budynki), s.klucz, strefa.przejazdy).map((q) => prostokat4(q.x, q.y, q.obrot, ...q.rzut));
    for (const p of gruntStrefy(strefa, budynki, { ziarno: 417, stan: m.stan, gatunki: KATALOG_DRZEW }).propy) {
      if (p.rodzina !== 'las') continue;
      const d = odlegloscOdStopek(domy, p.x, p.y), g = Math.min(d, odlegloscOdStopek(drogi, p.x, p.y));
      assert.ok(g >= 2.09, `pień ${g.toFixed(2)} m od działki albo drogi`);
      if (d < 4.2) { wPasach++; assert.ok(korona(p) < d + 1.4, `korona ${korona(p).toFixed(1)} m przy działce odległej o ${d.toFixed(1)} m`); }
    }
  }
  assert.ok(wPasach > 20, `drzew w pasach ${wPasach}`);
});

test('podłoga domu: próg przy chodniku, dawny układ na środku, taras na najwyższym gruncie', () => {
  const b = { x: 100, y: 50, obrot: 0, dl: 40, gl: 20 }, h = (x, y) => 0.1 * y;
  assert.equal(podlogaBudynku(b, h), 5);
  const prog = punktProgu(b);
  assert.ok(Math.abs(prog[1] - 39.4) < 1e-6, 'front domu jest po stronie −y');
  assert.ok(Math.abs(podlogaBudynku({ ...b, podloga: 'ulica' }, h) - 3.94 - NAD_GRUNTEM) < 1e-6);
  assert.ok(Math.abs(podlogaBudynku({ ...b, podloga: 'osiedle' }, h) - 3.94 - NAD_GRUNTEM) < 1e-6);
  assert.ok(Math.abs(podlogaBudynku({ ...b, podloga: 'gora' }, h) - 6) < 1e-6);
  assert.equal(podlogaBudynku({ ...b, podloga: 'osiedle', z: 2 }, h), 2);
  const m = miasto('luk');
  for (const { budynki } of osiedla(m)) for (const q of budynki) assert.equal(q.podloga, q.rzad ? 'osiedle' : 'ulica');
});

test('zbocze: droga osiedla jest równa w poprzek, a odległości od zabudowy się nie zmieniają', () => {
  const m = miasto('luk'), stok = (x, y) => 0.07 * x + 0.05 * y, teren = { baza: stok, wysokosc: stok, punkt: (x, y) => ({ z: stok(x, y), woda: 999 }), pamiec: new Map() };
  const strefy = m.stan.strefy.map((s) => strefaMiasta(m, s.klucz).strefa), wszystko = brylyZabudowy(m.stan, strefy, teren), bez = wszystko.filter((b) => !b.wStrefie);
  assert.ok(wszystko.length > bez.length + 10);
  const A = new PoleZabudowy(), B = new PoleZabudowy();
  A.ustaw(bez, teren); B.ustaw(wszystko, teren);
  assert.deepEqual(A.d, B.d);
  assert.deepEqual(A.r, B.r);
  let przed = 0, po = 0, n = 0;
  for (const { strefa, D } of osiedla(m)) {
    assert.ok(brylyOsiedla(strefa, stok).every((b) => b.wStrefie && b.wys));
    for (const o of D.odcinki) {
      if (o.rodzaj !== 'droga' || o.klasa === 'podjazd' || o.klasa === 'wjazd' || o.dl < 40) continue;
      const L = new Linia(o.pkt), h = o.szer / 2;
      for (let s = 12; s < L.L - 12; s += 9) { const a = L.obok(s, h), b = L.obok(s, -h); n++; przed += Math.abs(A.wysokosc(...a) - A.wysokosc(...b)); po += Math.abs(B.wysokosc(...a) - B.wysokosc(...b)); }
    }
  }
  assert.ok(n > 60 && po < 0.45 * przed, `przechył jezdni: ${(przed / n).toFixed(2)} → ${(po / n).toFixed(2)} m na ${n} przekrojach`);
  // zdjęcie stref oddaje stary grunt
  assert.ok(B.ustaw(bez, teren) && B.zmianaWysokosci);
  for (let i = 0; i < A.f.length; i += 977) assert.ok(Math.abs(A.f[i] - B.f[i]) < 1e-4);
});

test('stok: trawnik, chodnik, jezdnia i ulica zachowują kolejność z płaskiego projektu, a ziemia planety nie wystaje', () => {
  const m = miasto('luk'), stok = (x, y) => 0.07 * x + 0.05 * y + 5 * Math.sin(x / 31) * Math.cos(y / 27), teren = { baza: stok, wysokosc: stok, punkt: (x, y) => ({ z: stok(x, y), woda: 999 }), pamiec: new Map() }, pole = new PoleZabudowy(), G = new Map(), KR = 1.7;
  const strefy = m.stan.strefy.map((s) => strefaMiasta(m, s.klucz));
  pole.ustaw(brylyZabudowy(m.stan, strefy.map((s) => s.strefa), teren), teren);
  const wys = (x, y) => pole.wysokosc(x, y), kawalki = strefy.flatMap(({ strefa, budynki }) => gruntStrefy(strefa, budynki, { ziarno: 417, stan: m.stan, handel: true }).kawalki);
  kawalki.push(...gruntMiasta(planGruntu(m, { R: 1500, przejscia: przejsciaStanu(m.stan), ronda: rondaStanu(m.stan) }), { okno: { x0: -1500, y0: -1500, x1: 1500, y1: 1500 }, bezTerenu: true }).kawalki);
  for (const k0 of kawalki) {
    const k = polozNaTerenie(k0, wys), P = k.pozycje, I = k.indeksy;
    for (let t = 0; t < I.length; t += 3) {
      const [a, b, c] = [I[t], I[t + 1], I[t + 2]]; if (k.plaskie.normalne[3 * a + 2] < 0.7) continue;
      const [ax, ay, bx, by, cx, cy] = [a, b, c].flatMap((q) => [P[3 * q] + k.ox, P[3 * q + 1] + k.oy]), D = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy); if (Math.abs(D) < 1e-9) continue;
      for (let j = Math.ceil(Math.min(ay, by, cy) / KR); j <= Math.max(ay, by, cy) / KR; j++) for (let i = Math.ceil(Math.min(ax, bx, cx) / KR); i <= Math.max(ax, bx, cx) / KR; i++) {
        const x = i * KR, y = j * KR, u = ((by - cy) * (x - cx) + (cx - bx) * (y - cy)) / D, v = ((cy - ay) * (x - cx) + (ax - cx) * (y - cy)) / D, w = 1 - u - v; if (u < -1e-6 || v < -1e-6 || w < -1e-6) continue;
        const f = u * k.plaskie.z[a] + v * k.plaskie.z[b] + w * k.plaskie.z[c], h = u * P[3 * a + 2] + v * P[3 * b + 2] + w * P[3 * c + 2], q = i * 65536 + j, s = G.get(q); if (f > 0.6) continue;
        if (!s) G.set(q, [f, h, h, x, y]); else { if (f > s[0]) { s[0] = f; s[1] = h; } if (h > s[2]) s[2] = h; }
      }
    }
  }
  let zle = 0, ziemia = 0, stromo = 0;
  for (const [, hWierzch, hMax, x, y] of G.values()) { if (hMax > hWierzch + 0.002) zle++; if (wys(x, y) - 0.09 > hMax) ziemia++; if (Math.abs(wys(x + 4, y) - wys(x - 4, y)) > 0.8) stromo++; }
  assert.ok(G.size > 60000 && stromo > 5000, `${G.size} próbek, ${stromo} na stromym`);
  assert.equal(zle, 0, `niższa warstwa wystaje w ${zle} z ${G.size} próbek`); assert.equal(ziemia, 0, `ziemia planety wystaje w ${ziemia} próbkach`);
});

test('płyta strefy nie leży pod drogą osiedla ani jej chodnikiem, a poza nimi niczego jej nie brakuje', () => {
  const m = miasto('luk'), PLYTA = { mieszkaniowa: 'trawnik', przemyslowa: 'jezdnia' };
  for (const s of m.stan.strefy) {
    if (!PLYTA[s.typ]) continue;
    const { strefa, budynki } = strefaMiasta(m, s.klucz), D = drogiOsiedla(m.stan, strefa, budynki), W = siatkaStrefy(m.stan, strefa, budynki, 417), pelna = naTrojkaty(strefa.ksztalt, { tol: 0.05 }), P = plytaBezDrog(pelna, W.dziury);
    const kawalek = (t) => ({ ox: 0, oy: 0, pozycje: Array.from({ length: t.pozycje.length / 2 }, (_, i) => [t.pozycje[2 * i], t.pozycje[2 * i + 1], 0]).flat(), normalne: Array.from({ length: t.pozycje.length / 2 }, () => [0, 0, 1]).flat(), pow: Array.from({ length: t.pozycje.length / 2 }, () => [1, 0, 0, 0]).flat(), indeksy: t.indeksy });
    const zostalo = odGory([kawalek(P)]), bylo = odGory([kawalek(pelna)], 40), pole = (t) => { let a = 0; for (let i = 0; i < t.indeksy.length; i += 3) { const [q, r, u] = [0, 1, 2].map((k) => [t.pozycje[2 * t.indeksy[i + k]], t.pozycje[2 * t.indeksy[i + k] + 1]]); a += ((r[0] - q[0]) * (u[1] - q[1]) - (r[1] - q[1]) * (u[0] - q[0])) / 2; } return a; };
    const drogi = D.odcinki.filter((o) => o.rodzaj === 'droga' && o.klasa !== 'podjazd').map((o) => ({ L: new Linia(o.pkt), o }));
    let pod = 0, obok = 0, chodnikow = 0;
    for (const { L, o } of drogi) for (let u = 1; u < L.L - 1; u += 2.3) {
      for (const t of [-0.95, 0, 0.95]) { const [x, y] = L.obok(u, (t * o.szer) / 2); pod++; assert.ok(!zostalo(x, y), `${s.typ}: płyta pod jezdnią ${x.toFixed(1)}, ${y.toFixed(1)}`); }
      if (u > 14 && u < L.L - 14) for (const z of [1, -1]) { const [x, y] = L.obok(u, z * (o.szer / 2 + o.chodnik - 0.25)); if (drogi.some((q) => q.o !== o && q.L.rzut(x, y).d < q.o.szer / 2 + q.o.chodnik + 6)) continue; chodnikow++; assert.ok(!zostalo(x, y), `${s.typ}: płyta pod chodnikiem ${x.toFixed(1)}, ${y.toFixed(1)}`); }
      // zewnętrzny brzeg chodnika zawsze leży na płycie: spod chodnika nie widać dziury
      for (const z of [1, -1]) { const [x, y] = L.obok(u, z * (o.szer / 2 + o.chodnik + 0.05)); if (!bylo(x, y) || drogi.some((q) => q.o !== o && q.L.rzut(x, y).d < q.o.szer / 2 + q.o.chodnik)) continue; obok++; assert.ok(zostalo(x, y), `${s.typ}: dziura obok chodnika ${x.toFixed(1)}, ${y.toFixed(1)}`); }
    }
    assert.ok(pod > 200 && obok > 100 && chodnikow > 60, `${pod}, ${obok} i ${chodnikow} próbek`);
    // pole: pełna płyta minus jezdnie z chodnikami
    const ubylo = pole(pelna) - pole(P), jezdnie = drogi.reduce((a, { L, o }) => a + L.L * (o.szer + 2 * o.chodnik - 0.12), 0);
    assert.ok(ubylo > 0.8 * jezdnie && ubylo < 1.25 * jezdnie, `${s.typ}: ubyło ${Math.round(ubylo)} m², jezdnie ${Math.round(jezdnie)} m²`);
  }
});

test('wzrost: drogi leżą przed pierwszym domem, a ulepszenie strefy nie odcina domów, które jeszcze stoją', () => {
  const m = utworzMiasto({ ziarno: 417, zabudowa: ZABUDOWA_DOMYSLNA, osiedla: true }), W = m.stan.wzrost = utworzWzrost({ cytadela: m.stan.cytadela, ziarno: 417 });
  const wejscie = (b) => ({ x: b.x, y: b.y, obrot: b.obrot, dl: b.dl, gl: b.gl, h: 20, rzad: b.rzad, klocek: b.klocek, b }), opcje = { uklad: (k, p) => budynkiPoziomu(m, k, p)?.map(wejscie) };
  const rob = (p) => { const r = wykonaj(m, p); assert.ok(r.ok, r.blad); zastosujZmiany(W, { usuniete: r.zmiany.strefy.usuniete, dodane: r.zmiany.strefy.dodane.map((k) => ({ klucz: k, typ: strefaMiasta(m, k).strefa.typ, budynki: budynkiPoziomu(m, k, 1, k).map(wejscie), sufit: 3, poziom: 1, gotowa: false, z: null })) }); };
  rob({ typ: 'droga', klasa: 'aleja', ksztalt: 'prosta', punkty: [[182, 0], [800, 0]] });
  rob({ typ: 'wylej', strefa: 'mieszkaniowa', x: 500, y: 60 });
  const k = Object.keys(W.strefy)[0], z = W.strefy[k], strefa = strefaMiasta(m, k).strefa;
  // jak strona: drogi ze wszystkich domów, których jeszcze nie rozebrano
  const siec = () => siecOsiedla(strefa, z.e.filter((q) => q.st !== 6).map((q) => q.b)), dlugosc = (D) => D.odcinki.filter((o) => o.klasa === 'glowna' || o.klasa === 'wjazd').reduce((a, o) => a + o.dl, 0);
  assert.ok(z.e.every((q) => q.st !== 2), 'jeszcze nic nie stoi');
  const pierwsza = dlugosc(siec());
  assert.ok(pierwsza > 600, `drogi przed domami: ${Math.round(pierwsza)} m`);
  let przejscia = 0, wTrakcie = false;
  for (let t = 0; t < 3000 && z.poziom < 3; t++) {
    for (const e of krok(W, 1, [], opcje)) { if (e.typ === 'przejscie') { przejscia++; wTrakcie = true; } if (e.typ === 'poziom') wTrakcie = false; }
    if (!wTrakcie || t % 30) continue;
    const D = siec(), stoja = z.e.filter((q) => q.st === 2 || q.st === 4), z2 = stoja.filter((q) => D.budynki[q.b.id]?.auto && D.budynki[q.b.id].drzwi);
    // kilku domom garaż zasłania na chwilę sąsiad, który dopiero czeka na rozbiórkę
    assert.ok(z2.length >= 0.85 * stoja.length, `przejście ${przejscia}: dojazd ma ${z2.length} z ${stoja.length} stojących domów`);
    assert.ok(dlugosc(D) > 0.95 * pierwsza, `drogi skróciły się z ${Math.round(pierwsza)} do ${Math.round(dlugosc(D))} m`);
  }
  assert.equal(z.poziom, 3);
  assert.equal(przejscia, 2);
});
