// Budowa dróg dronami (`src/game/cityBuilder/budowaDrog.js`): kolejka zadań, para dronów, front kładzenia, powrót,
// odwołanie; dopasowanie krawędzi planu do położonej drogi i plan bez dróg w budowie (obraz gruntu).
import test from 'node:test';
import assert from 'node:assert/strict';
import { utworzMiasto, wykonaj, lamanaDrogi, planGruntu } from '../src/game/cityBuilder/miastoBudowy.js';
import {
  BUDOWA_DROG, utworzBudoweDrog, dodajZadanie, usunZadanie, krokBudowyDrog, pozycjaDrona, frontZadania, tPolozenia,
  drogaNaLamanej, stanBezDrog, liczbyBudowyDrog, zmienZadanie, stareDrogiRonda, dodajStareDrogi, dopasujZadanie,
  stanObrazuDrog, zadanieRonda
} from '../src/game/cityBuilder/budowaDrog.js';
import { geometriaBudowyDrog, osBudowy, osRonda, punktOsi, rzutNaOs, szerokoscW } from '../src/game/cityBuilder/geometriaBudowyDrog.js';
import { utworzSiatkiBudowy } from '../src/game/cityBuilder/siatkiBudowyDrog.js';
import { gruntMiasta } from '../src/game/cityPlan/grunt/gruntMiasta.js';
import { widokGruntu } from '../src/game/cityBuilder/poziomyDrog.js';
import { przejsciaStanu } from '../src/game/cityBuilder/przejsciaDrog.js';
import { rondaStanu } from '../src/game/cityBuilder/rondaDrog.js';
import { dodatkiDrog } from '../src/game/cityBuilder/dodatkiDrog.js';
import { polSzerokosci } from '../src/game/cityBuilder/katalogBudowy.js';

const odcinek = (x0, y0, x1, y1, z = 0) => [[x0, y0, z], [x1, y1, z]];
function doWarunku(B, f, krok = 0.1, maks = 5000) {
  const ev = [];
  for (let n = 0; n < maks && !f(ev); n++) krokBudowyDrog(B, krok, ev);
  assert.ok(f(ev), 'warunek nie spełniony');
  return ev;
}

test('zadanie: para dronów leci z cytadeli, kładzie wzdłuż osi z prędkością v, wraca; koniec po L / v', () => {
  const B = utworzBudoweDrog({ cytadela: { x: 0, y: 0 } });
  const id = dodajZadanie(B, { p: odcinek(400, 0, 700, 0), pol: 5 });
  const ev = [];
  krokBudowyDrog(B, 0.1, ev);
  assert.deepEqual(ev.map((e) => e.typ), ['start']);
  const z = B.zadania[0];
  assert.ok(z.tB > B.czas, 'kładzenie po przylocie');
  assert.equal(z.drony.length, BUDOWA_DROG.naZadanie);
  // przed przylotem nic nie leży; po przylocie front rośnie z prędkością v
  assert.equal(frontZadania(z, z.tB - 0.5), 0);
  assert.ok(Math.abs(frontZadania(z, z.tB + 10) - 10 * BUDOWA_DROG.v) < 1e-9);
  assert.equal(tPolozenia(z, 140), z.tB + 140 / BUDOWA_DROG.v);
  const tKonca = z.tB + z.L / BUDOWA_DROG.v;
  doWarunku(B, () => B.czas >= z.tB + 5);
  // drony nad swoimi połowami jezdni, zawis nad drogą, kładą
  const p = B.drony.filter((d) => d.zad === id).map((d) => pozycjaDrona(B, d, B.czas, [0, 0, 0, 0, 0, 0]).slice());
  assert.equal(p.length, 2);
  for (const q of p) { assert.equal(q[4], 1); assert.ok(Math.abs(q[2] - BUDOWA_DROG.zawis) < 1e-6); assert.ok(Math.abs(Math.abs(q[1]) - 2.5) < 1e-6); }
  assert.ok(p[0][1] * p[1][1] < 0, 'po obu stronach osi');
  const e2 = doWarunku(B, (e) => e.some((q) => q.typ === 'koniec'));
  assert.ok(B.czas >= tKonca - 1e-6 && B.czas < tKonca + 0.2);
  assert.equal(B.zadania.length, 0);
  assert.ok(e2.length >= 1);
  doWarunku(B, () => B.drony.every((d) => d.stan === 'dok'));
  assert.deepEqual(liczbyBudowyDrog(B).drony, { dok: BUDOWA_DROG.drony, lot: 0, kladzie: 0, powrot: 0 });
});

test('kolejka: najwyżej drony / naZadanie dróg naraz, następna rusza, gdy para wraca; odwołanie odsyła drony', () => {
  const B = utworzBudoweDrog({ cytadela: { x: 0, y: 0 } });
  const ids = [0, 1, 2, 3].map((k) => dodajZadanie(B, { p: odcinek(200, k * 60, 600, k * 60), pol: 4 }));
  krokBudowyDrog(B, 0.1, []);
  const ruszyly = B.zadania.filter((z) => z.tB !== null).length;
  assert.equal(ruszyly, BUDOWA_DROG.drony / BUDOWA_DROG.naZadanie);
  assert.equal(B.zadania.find((z) => z.id === ids[3]).tB, null, 'czwarta czeka');
  // odwołanie drugiej: jej drony wracają i biorą czwartą
  usunZadanie(B, ids[1]);
  assert.ok(B.drony.filter((d) => d.stan === 'powrot').length >= 2);
  krokBudowyDrog(B, 0.1, []);
  assert.notEqual(B.zadania.find((z) => z.id === ids[3]).tB, null, 'czwarta ruszyła');
  doWarunku(B, () => B.zadania.length === 0 && B.drony.every((d) => d.stan === 'dok'));
});

test('plan: krawędzie położonej drogi (także po przecięciu inną drogą), plan bez dróg w budowie, cofnięcie — brak', () => {
  const m = utworzMiasto({ ziarno: 417 });
  const E = m.stan.wezly.find((q) => q.wylot === 'E');
  const pkt = [[E.x, E.y], [E.x + 520, E.y]];
  assert.ok(wykonaj(m, { typ: 'droga', ksztalt: 'prosta', punkty: pkt, klasa: 'ulica' }).ok);
  const r = drogaNaLamanej(m.stan, lamanaDrogi('prosta', pkt));
  assert.ok(r && r.kr.size >= 1);
  assert.ok(Math.abs(r.os[0][0] - E.x) < 0.5 && Math.abs(r.os[r.os.length - 1][0] - (E.x + 520)) < 0.5, 'oś od początku do końca');
  // plan bez drogi w budowie: mniej krawędzi, węzeł styku przy bramie cytadeli bez zmian (brama)
  const bez = stanBezDrog(m.stan, r.kr);
  assert.equal(bez.krawedzie.length, m.stan.krawedzie.length - r.kr.size);
  assert.equal(bez.wezly.length, m.stan.wezly.length);
  // przecięcie: droga w poprzek dzieli tamtą — oś zadania dalej obejmuje obie części
  const X = E.x + 260;
  assert.ok(wykonaj(m, { typ: 'droga', ksztalt: 'prosta', punkty: [[X, E.y - 200], [X, E.y + 200]], klasa: 'ulica' }).ok);
  const r2 = drogaNaLamanej(m.stan, r.os);
  assert.ok(r2 && r2.kr.size >= 2, `po przecięciu ${r2 && r2.kr.size}`);
  const poprzeczna = drogaNaLamanej(m.stan, [[X, E.y - 200, 0], [X, E.y + 200, 0]]);
  assert.ok(poprzeczna && [...poprzeczna.kr].every((i) => !r2.kr.has(i)), 'drogi rozłączne');
  // węzeł skrzyżowania bez drogi w budowie: dwa ramiona poprzecznej zostają (nie brama)
  const bez2 = stanBezDrog(m.stan, r2.kr);
  assert.ok(bez2.wezly.every((w, i) => w === m.stan.wezly[i] || w.brama === 'poziom'));
  // cofnięcie obu: drogi nie ma
  assert.ok(wykonaj(m, { typ: 'cofnij' }).ok && wykonaj(m, { typ: 'cofnij' }).ok);
  assert.equal(drogaNaLamanej(m.stan, r.os), null);
});

// ------------------------------------------------------------------------------------------------ nowe kładzenie

/** Grunt stanu miasta (drogi, ronda, dodatki) w oknie — jak strona budowy. */
function gruntStanu(m, stan, okno) {
  const s = widokGruntu(stan), przejscia = przejsciaStanu(s), ronda = rondaStanu(s);
  return [...gruntMiasta(planGruntu(m, { okno, przejscia, ronda, stan: s }), { okno, bezTerenu: true }).kawalki, ...dodatkiDrog(s, { okno, przejscia, ronda }).kawalki];
}
const osieStanu = (st) => st.krawedzie.map((k) => [st.wezly[k.a].x, st.wezly[k.a].y, st.wezly[k.b].x, st.wezly[k.b].y, polSzerokosci(k.klasa)]);
function siatkaDrogi(ksztalt, punkty) {
  const m = utworzMiasto({ ziarno: 417 }), E = m.stan.wezly.find((q) => q.wylot === 'E');
  const pkt = punkty.map(([x, y]) => [E.x + x, E.y + y]);
  assert.ok(wykonaj(m, { typ: 'droga', ksztalt: 'prosta', punkty: [[E.x, E.y], [E.x + 700, E.y]], klasa: 'ulica' }).ok);
  const w = wykonaj(m, { typ: 'droga', ksztalt, punkty: pkt, klasa: 'ulica' });
  assert.ok(w.ok, w.blad);
  const r = drogaNaLamanej(m.stan, lamanaDrogi(ksztalt, pkt)), bez = stanBezDrog(m.stan, r.kr);
  const x = r.os.map((p) => p[0]), y = r.os.map((p) => p[1]), okno = { x0: Math.min(...x) - 90, y0: Math.min(...y) - 90, x1: Math.max(...x) + 90, y1: Math.max(...y) + 90 };
  const po = gruntStanu(m, m.stan, okno), przed = gruntStanu(m, bez, okno), os = osBudowy(r.os);
  return { m, r, os, po, g: geometriaBudowyDrog({ po, przed, os, pol: r.pol, stare: osieStanu(bez) }) };
}
const poleTr = (P, a, b, c) => Math.abs((P[3 * b] - P[3 * a]) * (P[3 * c + 1] - P[3 * a + 1]) - (P[3 * c] - P[3 * a]) * (P[3 * b + 1] - P[3 * a + 1])) / 2;

for (const [nazwa, ksztalt, punkty] of [['ukos 60°', 'prosta', [[110, 0], [205, 164.54]]], ['ukos 45° przez drogę', 'prosta', [[244, -156], [584, 184]]], ['łuk', 'luk', [[240, 0], [252, -126], [347, -214]]]]) {
  test(`siatka drogi w budowie (${nazwa}): cały pas pokryty gotową nawierzchnią, czoło prostopadłe do osi, bez NaN`, () => {
    const { os, g, r } = siatkaDrogi(ksztalt, punkty);
    assert.ok(g && g.v > 200);
    for (const t of [g.pozycje, g.bud, g.pow, g.szer.d]) assert.ok(t.every(Number.isFinite));
    // pas drogi w połowie długości: jezdnia i chodniki od brzegu do brzegu, równo po obu stronach
    const p4 = szerokoscW(g.szer, os.L * 0.75);
    assert.ok(Math.abs(p4[1] - r.pol) < 0.4 && Math.abs(p4[2] + r.pol) < 0.4, `szerokość ${p4}`);
    // powierzchnia nawierzchni ≥ pas osi (bez dziur na ukosie i łuku)
    let pole = 0;
    for (let i = 0; i < g.indeksy.length; i += 3) { const a = g.indeksy[i]; if (g.normalne[3 * a + 2] > 0.5 && !g.bud[4 * a + 2]) pole += poleTr(g.pozycje, a, g.indeksy[i + 1], g.indeksy[i + 2]); }
    assert.ok(pole > 0.98 * os.L * 2 * r.pol, `pole ${pole.toFixed(0)} wobec ${(os.L * 2 * r.pol).toFixed(0)}`);
    // punkty o tym samym s leżą na prostej prostopadłej do osi
    const e = [0, 0], q = [0, 0, 0, 0, 0];
    for (const s of [30, os.L / 2, os.L - 20]) for (const b of [-r.pol, -4, 4, r.pol]) {
      punktOsi(os, s, q); rzutNaOs(os, q[0] - q[4] * b, q[1] + q[3] * b, e);
      assert.ok(Math.abs(e[0] - s) < 0.05 && Math.abs(e[1] - b) < 0.05, `s ${s} bok ${b} → ${e}`);
    }
  });
}

test('nowe kładzenie: belki pary stykają się na osi i sięgają brzegów, droga stygnie przed podmianą gruntu', () => {
  const { os, g, r } = siatkaDrogi('prosta', [[110, 0], [205, 164.54]]);
  const B = utworzBudoweDrog({ cytadela: { x: 0, y: 0 } });
  const id = dodajZadanie(B, { p: r.os, pol: r.pol });
  zmienZadanie(B, id, { geometria: g });
  krokBudowyDrog(B, 0.1, []);
  const z = B.zadania[0];
  assert.ok(z.od < 0 && z.do > z.L, 'zakres z narożami i zakończeniem');
  doWarunku(B, () => B.czas > z.tB + 9);
  const poz = B.drony.filter((d) => d.zad === id).map((d) => pozycjaDrona(B, d, B.czas, [0, 0, 0, 0, 0, 0, 0]).slice());
  const e = [0, 0], boki = poz.map((p) => { rzutNaOs(os, p[0], p[1], e); return [e[1] - p[5], e[1] + p[5], e[0]]; }).sort((a, b) => a[0] - b[0]);
  assert.ok(Math.abs(boki[0][1] - boki[1][0]) < 0.05, 'bez szczeliny na osi');
  assert.ok(boki[0][0] < -r.pol + 0.5 && boki[1][1] > r.pol - 0.5, `brzegi ${boki}`);
  assert.ok(Math.abs(boki[0][2] - boki[1][2]) < 0.05, 'wspólna linia pracy');
  const tK = z.tB + (z.do - z.od) / BUDOWA_DROG.v;
  doWarunku(B, () => B.czas > tK + 0.5);
  assert.equal(B.zadania.length, 1, 'stygnie');
  assert.ok(B.drony.every((d) => d.stan !== 'kladzie'), 'drony już wracają');
  doWarunku(B, () => B.zadania.length === 0);
  assert.ok(Math.abs(B.czas - tK - BUDOWA_DROG.ogon) < 0.2);
});

test('zmiana siatki w toku nie cofa czoła; dawny styl kładzie od węzła do węzła', () => {
  const { g, r } = siatkaDrogi('prosta', [[110, 0], [205, 164.54]]);
  const B = utworzBudoweDrog({}), id = dodajZadanie(B, { p: r.os, pol: r.pol }), z = B.zadania[0];
  krokBudowyDrog(B, 0.1, []);
  doWarunku(B, () => B.czas > z.tB + 4);
  const przed = z.od + (B.czas - z.tB) * BUDOWA_DROG.v;
  zmienZadanie(B, id, { geometria: g });
  assert.ok(Math.abs(z.od + (B.czas - z.tB) * BUDOWA_DROG.v - przed) < 0.05);
  const D = utworzBudoweDrog({ styl: 'dawny' }), i2 = dodajZadanie(D, { p: r.os, pol: r.pol });
  zmienZadanie(D, i2, { geometria: g });
  assert.deepEqual([D.zadania[0].od, D.zadania[0].szer, D.zadania[0].ogon], [0, null, 0]);
});

test('rondo w budowie: stare skrzyżowanie stoi do końca, plan bez pierścienia nie ma wyspy, siatka obiega pierścień', () => {
  const m = utworzMiasto({ ziarno: 417 }), E = m.stan.wezly.find((q) => q.wylot === 'E');
  assert.ok(wykonaj(m, { typ: 'droga', ksztalt: 'prosta', punkty: [[E.x, E.y], [E.x + 700, E.y]], klasa: 'ulica' }).ok);
  const przedP = { wezly: m.stan.wezly, krawedzie: m.stan.krawedzie, ronda: m.stan.ronda };
  const w = wykonaj(m, { typ: 'rondo', x: E.x + 400, y: E.y });
  assert.ok(w.ok, w.blad);
  const r = m.stan.ronda[0], kr = new Set(m.stan.krawedzie.map((k, i) => (k.pierscien === r.id ? i : -1)).filter((i) => i >= 0));
  const stare = stareDrogiRonda(przedP, m.stan, r);
  assert.equal(stare.length, 1);
  assert.ok(Math.abs(stare[0].b[0] - stare[0].a[0]) > 2 * r.a - 1, 'cała droga pod rondem');
  const bez = dodajStareDrogi(stanBezDrog(m.stan, kr), stare);
  assert.equal((bez.ronda || []).length, 0);
  const os = osBudowy(osRonda(r, Math.PI / 2), true), okno = { x0: r.x - 200, y0: r.y - 200, x1: r.x + 200, y1: r.y + 200 };
  const g = geometriaBudowyDrog({ po: gruntStanu(m, m.stan, okno), przed: gruntStanu(m, bez, okno), os, pol: 13, stare: osieStanu(bez) });
  assert.ok(Math.abs(g.do - g.od - os.L) < 1e-6);
  for (const s of [0, os.L * 0.3, os.L * 0.6, os.L - 1]) { const p = szerokoscW(g.szer, s); assert.ok(p[1] > 12 && p[2] < -12, `s ${s}: ${p}`); }
});

test('siatki zadań: jedna na wywołanie, bez zmian planu nie liczą się ponownie, polecenie obok odświeża', () => {
  const m = utworzMiasto({ ziarno: 417 }), E = m.stan.wezly.find((q) => q.wylot === 'E'), B = utworzBudoweDrog({ cytadela: m.stan.cytadela });
  let wywolania = 0;
  const S = utworzSiatkiBudowy({ kawalki: (st, okno) => { wywolania++; return gruntStanu(m, st, okno); } }), zad = new Map();
  const poloz = (p) => { assert.ok(wykonaj(m, { typ: 'droga', ksztalt: 'prosta', punkty: p, klasa: 'ulica' }).ok); const r = drogaNaLamanej(m.stan, p); zad.set(dodajZadanie(B, { p: r.os, pol: r.pol }), { kr: r.kr, p: r.os, pol: r.pol }); };
  poloz([[E.x, E.y], [E.x + 600, E.y]]);
  poloz([[E.x + 300, E.y], [E.x + 300, E.y + 250]]);
  for (const z of zad.values()) Object.assign(z, dopasujZadanie(m.stan, z));
  S.zmiana(zad);
  assert.ok(S.licz(m.stan, zad, B)); assert.ok(S.licz(m.stan, zad, B)); assert.ok(!S.licz(m.stan, zad, B));
  const w = wywolania;
  S.zmiana(zad); assert.ok(!S.licz(m.stan, zad, B)); assert.equal(wywolania, w);
  const obraz = S.doObrazu(zad, B, [1, 1, 1, 1]);
  assert.ok(obraz.length === 2 && obraz.every((q) => q.g && q.g.v > 100));
  // koniec pierwszej drogi: druga liczy się od nowa (dostaje naroża skrzyżowania z gotową drogą)
  zad.delete([...zad.keys()][0]); S.zmiana(zad);
  assert.ok(S.licz(m.stan, zad, B));
});

test('rondo: zadanie od przerwy między wlotami, dopasowanie po poleceniu, cofnięcie odwołuje', () => {
  const m = utworzMiasto({ ziarno: 417 }), E = m.stan.wezly.find((q) => q.wylot === 'E');
  assert.ok(wykonaj(m, { typ: 'droga', ksztalt: 'prosta', punkty: [[E.x, E.y], [E.x + 700, E.y]], klasa: 'ulica' }).ok);
  const przed = { wezly: m.stan.wezly, krawedzie: m.stan.krawedzie, ronda: m.stan.ronda };
  assert.ok(wykonaj(m, { typ: 'rondo', x: E.x + 400, y: E.y }).ok);
  const z = zadanieRonda(przed, m.stan);
  assert.ok(z.zamkniete && z.stare.length === 1 && Math.abs(Math.abs(z.p[0][1] - E.y) - 80) < 1, 'start z dala od wlotów');
  assert.equal((stanObrazuDrog(m.stan, [z]).ronda || []).length, 0);
  assert.equal(stanObrazuDrog(m.stan, [z], z).ronda.length, 1);
  assert.ok(wykonaj(m, { typ: 'cofnij' }).ok);
  assert.equal(dopasujZadanie(m.stan, z), null);
});

test('droga na zboczu: siatka, czoło i drony idą po wysokości miasta, most prosto między końcami', () => {
  const wys = (x, y) => 0.06 * x + 4 * Math.sin(y / 40);
  const { m, r, g } = siatkaDrogi('prosta', [[110, 0], [205, 164.54]]);
  const bez = stanBezDrog(m.stan, r.kr), x = r.os.map((p) => p[0]), y = r.os.map((p) => p[1]), okno = { x0: Math.min(...x) - 90, y0: Math.min(...y) - 90, x1: Math.max(...x) + 90, y1: Math.max(...y) + 90 };
  const t = geometriaBudowyDrog({ po: gruntStanu(m, m.stan, okno), przed: gruntStanu(m, bez, okno), os: osBudowy(r.os, false, wys), pol: r.pol, stare: osieStanu(bez), wysokosc: wys });
  assert.ok(t.v > g.v, "teren dzieli siatkę drobniej");
  assert.ok(Math.abs(t.od - g.od) < 4 && Math.abs(t.do - g.do) < 0.5, `zakres ${t.od} … ${t.do} wobec ${g.od} … ${g.do}`);
  let maks = 0;
  for (let i = 0; i < t.v; i++) { const d = t.pozycje[3 * i + 2] - wys(t.pozycje[3 * i], t.pozycje[3 * i + 1]); assert.ok(d > -0.01 && d < 0.5, `nad gruntem ${d}`); maks = Math.max(maks, t.normalne[3 * i + 2]); }
  assert.ok(maks <= 1);
  const B = utworzBudoweDrog({ wysokosc: wys }), id = dodajZadanie(B, { p: r.os, pol: r.pol }), i2 = dodajZadanie(B, { p: [[0, 300, 6], [200, 300, 6]], pol: 8 });
  zmienZadanie(B, id, { geometria: t });
  krokBudowyDrog(B, 0.1, []);
  const z = B.zadania[0], w = B.zadania.find((q) => q.id === i2);
  doWarunku(B, () => B.czas > Math.max(z.tB, w.tB) + 6);
  for (const d of B.drony.filter((q) => q.stan === 'kladzie')) {
    const p = pozycjaDrona(B, d, B.czas), q = [0, 0, 0, 0, 0];
    if (d.zad === id) { const e = [0, 0]; rzutNaOs(z.os, p[0], p[1], e); punktOsi(z.os, e[0], q); assert.ok(Math.abs(p[2] - wys(q[0], q[1]) - BUDOWA_DROG.zawis) < 0.05); } else {
      const u = p[0] / 200; assert.ok(Math.abs(p[2] - BUDOWA_DROG.zawis - (wys(0, 300) * (1 - u) + wys(200, 300) * u + 6)) < 0.05);
    }
  }
});

test('droga bez siatki albo z siatką tylko przy końcach (tunel): drony przechodzą całą oś, belka na szerokość pasa', () => {
  const { m, r } = siatkaDrogi('prosta', [[110, 0], [205, 164.54]]);
  const bez = stanBezDrog(m.stan, r.kr), okno = { x0: r.os[0][0] - 90, y0: r.os[0][1] - 90, x1: r.os[0][0] + 90, y1: r.os[0][1] + 60 };
  const os = osBudowy(r.os), g = geometriaBudowyDrog({ po: gruntStanu(m, m.stan, okno), przed: gruntStanu(m, bez, okno), os, pol: r.pol, stare: osieStanu(bez) });
  assert.ok(g.od <= 0 && g.do >= os.L);
  const p = szerokoscW(g.szer, os.L - 5);
  assert.ok(p[1] > 10 && p[2] < -10, `${p}`);
  const B = utworzBudoweDrog({}), id = dodajZadanie(B, { p: r.os, pol: r.pol });
  krokBudowyDrog(B, 0.1, []);
  const z = B.zadania[0];
  doWarunku(B, () => B.czas > z.tB + 3);
  const q = pozycjaDrona(B, B.drony.find((d) => d.zad === id), B.czas);
  assert.ok(q.every(Number.isFinite) && q[4] === 1 && q[5] === r.pol / 2);
  doWarunku(B, () => B.zadania.length === 0);
  const S = utworzSiatkiBudowy({ kawalki: () => [] }), zad = new Map([[dodajZadanie(B, { p: r.os, pol: r.pol }), { kr: r.kr, p: r.os, pol: r.pol }]]);
  assert.ok(S.licz(m.stan, zad, B)); assert.ok(!S.licz(m.stan, zad, B), 'pusta siatka nie liczy się w kółko');
  assert.equal(S.doObrazu(zad, B, [1, 1, 1, 1])[0].g, null);
});
