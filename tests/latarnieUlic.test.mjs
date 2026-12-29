// Latarnie dróg głównych: słup na chodniku po obu stronach, ramię nad jezdnię, nigdy w bramie osiedla ani na jezdni drogi poprzecznej, most liczony z jezdni.
import test from 'node:test';
import assert from 'node:assert/strict';
import { LATARNIE_ULIC, latarnieUlic } from '../src/game/cityBuilder/latarnieUlic.js';
import { latarnieDrog, latarniePropow } from '../src/game/cityBuilder/swiatloMiasta.js';
import { PRZEKROJE, R, krawedzJezdni } from '../src/game/cityPlan/grunt/przekroje.js';
import { gruntMiasta } from '../src/game/cityPlan/grunt/gruntMiasta.js';
import { dodatkiDrog } from '../src/game/cityBuilder/dodatkiDrog.js';
import { drogiOsiedla } from '../src/game/cityBuilder/drogiOsiedli.js';
import { planGruntu, strefaMiasta, utworzMiasto, wykonaj } from '../src/game/cityBuilder/miastoBudowy.js';

const w = (x, y, z) => ({ x, y, ...(z ? { z } : {}) }), J = krawedzJezdni(PRZEKROJE.ulica), prosta = { wezly: [w(0, 0), w(300, 0)], krawedzie: [{ a: 0, b: 1, klasa: 'ulica' }] };
const odOsi = (stan, p) => Math.min(...stan.krawedzie.map((e) => { const a = stan.wezly[e.a], b = stan.wezly[e.b], dx = b.x - a.x, dy = b.y - a.y, t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy))); return Math.hypot(p.x - a.x - dx * t, p.y - a.y - dy * t) - krawedzJezdni(PRZEKROJE[e.klasa]); }));

test('prosta ulica: tyle latarni, ile było źródeł światła, słup za krawężnikiem, klosz nad jezdnią', () => {
  const L = latarnieUlic(prosta); assert.equal(L.length, latarnieDrog(prosta).reduce((n, q) => n + q.zrodla.length / 12, 0));
  for (const p of L) { assert.equal(p.klasa, 'ulica'); assert.ok(Math.abs(Math.abs(p.y) - J - LATARNIE_ULIC.odJezdni) < 0.02); assert.ok(Math.abs(p.z - 0.15) < 1e-9); }
  const z = latarniePropow(L).flatMap((q) => Array.from({ length: q.zrodla.length / 12 }, (_, i) => [...q.zrodla.subarray(i * 12, i * 12 + 3)]));
  assert.equal(z.length, L.length); for (const [, y, h] of z) assert.ok(Math.abs(y) < J && Math.abs(y) > J - 2 && h > 7.5, `klosz ${y} ${h}`);
});
test('skrzyżowanie: żadna latarnia nie stoi na jezdni, także szerokiej drogi poprzecznej', () => {
  const S = { wezly: [w(-200, 0), w(0, 0), w(200, 0), w(0, -200), w(0, 200)], krawedzie: [{ a: 0, b: 1, klasa: 'ulica' }, { a: 1, b: 2, klasa: 'ulica' }, { a: 3, b: 1, klasa: 'arteria' }, { a: 1, b: 4, klasa: 'arteria' }] };
  const L = latarnieUlic(S); assert.ok(L.length > 30, `${L.length}`); for (const p of L) assert.ok(odOsi(S, p) > 0.4, `(${p.x}, ${p.y}): ${odOsi(S, p)}`);
  for (let i = 0; i < L.length; i++) for (let j = 0; j < i; j++) assert.ok(Math.hypot(L[i].x - L[j].x, L[i].y - L[j].y) >= LATARNIE_ULIC.odstep - 0.05);
});
test('miasto: przy ulicy z osiedlami latarnie omijają bramy, po obu stronach coś stoi', () => {
  const m = utworzMiasto({ ziarno: 417 }), E = m.stan.wezly.find((q) => q.wylot === 'E');
  wykonaj(m, { typ: 'droga', ksztalt: 'prosta', punkty: [[E.x, E.y], [E.x + 1040, E.y]], klasa: 'ulica' });
  for (const [s, y] of [['mieszkaniowa', 40], ['handlowa', -40]]) wykonaj(m, { typ: 'wylej', x: E.x + 520, y: E.y + y, strefa: s });
  const ujscia = m.stan.strefy.flatMap((s) => { const q = strefaMiasta(m, s.klucz); return drogiOsiedla(m.stan, q.strefa, q.budynki)?.wjazdy ?? []; }), bez = latarnieUlic(m.stan), L = latarnieUlic(m.stan, { ujscia });
  assert.ok(ujscia.some((q) => q.rodzaj === 'droga')); assert.ok(L.length > bez.length * 0.85, `zostało ${L.length} z ${bez.length}`);
  for (const q of ujscia.filter((u) => u.rodzaj === 'droga')) {
    const e = m.stan.krawedzie[q.e], a = m.stan.wezly[e.a], b = m.stan.wezly[e.b], x = a.x + (b.x - a.x) * q.t, y = a.y + (b.y - a.y) * q.t, l = Math.hypot(b.x - a.x, b.y - a.y), n = [-(b.y - a.y) / l, (b.x - a.x) / l].map((v) => v * (q.lewa ? 1 : -1));
    for (const p of L) if ((p.x - x) * n[0] + (p.y - y) * n[1] > 0 && Math.abs((p.x - x) * n[0] + (p.y - y) * n[1]) < 12) assert.ok(Math.abs((p.x - x) * -n[1] + (p.y - y) * n[0]) > LATARNIE_ULIC.brama - 0.05, 'latarnia w bramie');
  }
  assert.deepEqual(latarnieUlic(m.stan, { ujscia }), L, 'powtarzalne');
});
test('most: wysokość z jezdni, nie z doliny; tunel bez latarni', () => {
  const most = { wezly: [w(0, 0, 12), w(200, 0, 12)], krawedzie: [{ a: 0, b: 1, klasa: 'ulica' }] }, dolina = (x) => -30 * Math.sin((Math.PI * x) / 200);
  const teren = { baza: (x) => dolina(x), punkt: (x) => ({ z: dolina(x) }) };
  for (const p of latarnieUlic(most, { teren, wysokosc: (x) => dolina(x) })) assert.ok(Math.abs(p.z + dolina(p.x) - 12.15) < 0.01, `x ${p.x}: ${p.z + dolina(p.x)}`);
  assert.equal(latarnieUlic({ wezly: [w(0, 0, -9), w(200, 0, -9)], krawedzie: most.krawedzie }).length, 0);
});
// Osie dróg nie znają łuków naroży ani pasów dla pieszych, więc ten test pyta siatkę, którą widzi gracz. Pada też wtedy, gdy ktoś zmieni kształt skrzyżowania w `gruntMiasta`.
test('prawdziwa siatka gruntu: każdy słup stoi na chodniku, nie na jezdni, łuku naroża ani pasach', () => {
  const D = 900, dr = (klasa, a, b) => ({ typ: 'droga', klasa, ksztalt: 'prosta', punkty: [a.map((v) => v + D), b.map((v) => v + D)] }), rondo = { typ: 'rondo', x: D, y: D, ksztalt: 'kolo' };
  const uklady = { 'ulica × ulica': [dr('ulica', [-260, 0], [260, 0]), dr('ulica', [0, -260], [0, 260])], 'ulica × arteria': [dr('arteria', [-300, 0], [300, 0]), dr('ulica', [0, -260], [0, 260])],
    'arteria × aleja': [dr('arteria', [-300, 0], [300, 0]), dr('aleja', [0, -300], [0, 300])], 'dojazd skosem': [dr('ulica', [-260, 0], [260, 0]), dr('dojazd', [-150, -190], [150, 190])],
    'T do arterii': [dr('arteria', [-300, 0], [300, 0]), dr('ulica', [0, 0], [0, 260])], 'rondo na alei': [dr('aleja', [-380, 0], [380, 0]), dr('ulica', [0, -330], [0, 330]), rondo], 'zwężenie': [dr('aleja', [-300, 0], [0, 0]), dr('ulica', [0, 0], [300, 0])] };
  const zle = new Set([R.jezdnia, R.zebra, R.farba, R.kreska]), licza = new Set([...zle, R.chodnik]);
  for (const [nazwa, polecenia] of Object.entries(uklady)) {
    const M = utworzMiasto(); for (const c of polecenia) assert.notEqual(wykonaj(M, c).ok, false, nazwa);
    const L = latarnieUlic(M.stan).filter((q) => Math.hypot(q.x - D, q.y - D) < 260), na = L.map(() => new Set());
    for (const k of [...gruntMiasta(planGruntu(M)).kawalki, ...dodatkiDrog(M.stan).kawalki]) for (let i = 0; i < k.indeksy.length; i += 3) {
      const v = [k.indeksy[i], k.indeksy[i + 1], k.indeksy[i + 2]], rodzaj = Math.round(k.pow[v[0] * 4]); if (!licza.has(rodzaj) || k.normalne[v[0] * 3 + 2] < 0.5) continue;
      const [ax, bx, cx] = v.map((q) => k.pozycje[q * 3] + k.ox), [ay, by, cy] = v.map((q) => k.pozycje[q * 3 + 1] + k.oy), x0 = Math.min(ax, bx, cx), x1 = Math.max(ax, bx, cx), y0 = Math.min(ay, by, cy), y1 = Math.max(ay, by, cy);
      L.forEach(({ x, y }, n) => { if (x < x0 || x > x1 || y < y0 || y > y1) return; const a = (bx - ax) * (y - ay) - (by - ay) * (x - ax), b = (cx - bx) * (y - by) - (cy - by) * (x - bx), c = (ax - cx) * (y - cy) - (ay - cy) * (x - cx); if ((a >= 0 && b >= 0 && c >= 0) || (a <= 0 && b <= 0 && c <= 0)) na[n].add(rodzaj); });
    }
    assert.ok(L.length > 15, `${nazwa}: ${L.length}`);
    L.forEach((q, n) => { assert.ok(![...na[n]].some((k) => zle.has(k)), `${nazwa}: słup na jezdni (${(q.x - D).toFixed(1)}, ${(q.y - D).toFixed(1)})`); assert.ok(na[n].has(R.chodnik), `${nazwa}: słup poza chodnikiem (${(q.x - D).toFixed(1)}, ${(q.y - D).toFixed(1)})`); });
  }
});
test('skrzyżowanie: latarnie w rogach patrzą na środek, na małym stają dwie po przekątnej', () => {
  const krzyz = (a, b) => ({ wezly: [w(-200, 0), w(0, 0), w(200, 0), w(0, -200), w(0, 200)], krawedzie: [{ a: 0, b: 1, klasa: a }, { a: 1, b: 2, klasa: a }, { a: 3, b: 1, klasa: b }, { a: 1, b: 4, klasa: b }] });
  const rogi = (S, r) => latarnieUlic(S).filter((p) => Math.hypot(p.x, p.y) < r);
  const D4 = rogi(krzyz('ulica', 'ulica'), 20); assert.equal(D4.length, 4); for (const p of D4) assert.ok(Math.cos(p.kat) * -p.x + Math.sin(p.kat) * -p.y > 0.99 * Math.hypot(p.x, p.y), 'ramię nad środek');
  const M2 = rogi(krzyz('dojazd', 'dojazd'), 12); assert.equal(M2.length, 2); assert.ok(M2[0].x * M2[1].x < 0 && M2[0].y * M2[1].y < 0, 'po przekątnej');
  assert.ok(rogi(krzyz('ulica', 'arteria'), 30).every((p) => p.klasa === 'arteria'), 'róg świeci jak szersza z dróg');
});
test('portal tunelu: słup odsunięty od bramy osiedla nie wchodzi pod strop', () => {
  // droga schodzi od x = 0 tak, że strop zaczyna się przy x = 47, a latarnia rytmu wypada przy 45: brama w tym miejscu wypycha ją o 10 m, w głąb albo na zewnątrz
  const S = { wezly: [w(-150, 0), w(0, 0), w(200, 0, -23)], krawedzie: [{ a: 0, b: 1, klasa: 'ulica' }, { a: 1, b: 2, klasa: 'ulica' }] }, teren = { punkt: () => ({ z: 0 }), baza: () => 0 }, portal = 5.4 / 23 * 200;
  let przesuniete = 0;
  for (let t = 0.2; t < 0.25; t += 0.01) for (const lewa of [true, false]) for (const p of latarnieUlic(S, { teren, ujscia: [{ e: 1, t, lewa, rodzaj: 'droga' }] })) { assert.ok(p.x < portal, `x ${p.x} za portalem ${portal.toFixed(1)} przy bramie ${t.toFixed(2)}`); if (p.x > 30 && p.x < 44) przesuniete++; }
  assert.ok(przesuniete > 0, 'któraś latarnia uciekła przed bramę');
});
