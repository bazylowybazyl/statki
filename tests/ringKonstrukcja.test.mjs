// Konstrukcja ringu Terra Novy: rytm i układ, siatki, wypiek światła, prześwit odnogi, lista kawałków w kadrze, shadery.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { zbuduj } from './helpers/swiatlaProbne.mjs';
import { planRingu } from './helpers/scenaToru.mjs';
import { allocatedBytes, untilSteady } from './helpers/alokacje.mjs';
import { zbudujDuzyUklad } from '../src/gra/duzyUklad.js';
import { utworzTraseSieci21 } from '../src/game/tor21/siec21.js';
import { PRZERWA_21 } from '../src/game/tor21/przerwa21.js';
import { DOL, LICO, PLECY, POWROT, PRZELECZ } from '../src/game/ringSzeroki/wymiary.js';
import { OTWARTY_TOR, otwartyTor, DOLNA_SCIANA, GRODZ_Z, MIASTA_RINGU, NOGA_KLAMRY, ODSUNIECIE_KLAMER, PROMIEN_RINGU, ZABUDOWA_RINGU, odsuniecieKlamer, przerwaSciany, ILE_KLAMER, ILE_PRZESEL, PASY, POLA_PLECOW, S_BRAMY, bramaPrzesla, rytmKonstrukcji, wRytmie, zebroKolei } from '../src/game/ringSzeroki/konstrukcja.js';
import { kluczPrzesla, modulyPrzesla } from '../src/game/ringSzeroki/konstrukcjaUklad.js';
import { modulyKonstrukcji } from '../src/game/ringSzeroki/konstrukcjaModuly.js';
import { TWORZYWA } from '../src/game/ringSzeroki/konstrukcjaTworzywa.js';
import { ODMIANY_ARKAD, OS_WIRNIKA, RW, odmianaArkady, wyposazenieArkady } from '../src/game/ringSzeroki/konstrukcjaMaszyny.js';
import './helpers/ladRingu.mjs';
import { ladKonstrukcji } from '../src/game/ringSzeroki/ladKonstrukcji.js';
import { zbudujPuleKonstrukcji } from '../src/3d/ringSzeroki/konstrukcjaPula.js';
import { utworzKonstrukcje } from '../src/3d/ringSzeroki/konstrukcja.js';
import { ustawTrybCieniCial3D } from '../src/3d/sunShadowMask.js';

const o = zbudujDuzyUklad(21).planets.find((p) => p.ringTN).ringTN.plan.orbita, R = rytmKonstrukcji(o.ladRingu.r), swiatlo = new Uint8Array(readFileSync(new URL('../assets/terra-nova/konstrukcja/swiatlo.bin', import.meta.url)));
const siatki = new Map(modulyKonstrukcji(R.krok / 1000).map((m) => [m.id, [0, 1, 2, 3].map(m.siatka)]));

const { poleKonstrukcji } = await import('../src/game/ringSzeroki/konstrukcjaZderzenia.js'), { konstrukcjaRingu } = await import('../src/okrety-szkielet/ring/konstrukcjaRingu.js'), POLE = poleKonstrukcji(o.ladRingu), Q = new Float64Array(4), odstep = (s, b, z) => { Q[0] = s; Q[1] = b; Q[2] = z; POLE.odstepT(Q); return Q[3]; };

test('Rytm domyka obwód, a oba przewroty odnogi wypadają w połowie przęsła, z dala od wież', () => {
  assert.equal(ILE_PRZESEL, ILE_KLAMER * 20); assert.ok(Math.abs(R.krok * ILE_PRZESEL - R.obwod) < 1e-3);
  for (const [i, s] of [[-5, PRZELECZ + 30], [9, POWROT]]) { assert.ok(bramaPrzesla(i)); assert.ok(Math.abs(R.s0 + (i + .5) * R.krok - s) < 60, `przęsło ${i}`); }
  let bram = 0, kolei = 0; for (let i = 0; i < ILE_PRZESEL; i++) { bram += bramaPrzesla(i); kolei += zebroKolei(i); } assert.equal(bram, 2); assert.equal(kolei, 12); assert.equal(S_BRAMY, 2060030);
  for (const q of POLA_PLECOW) assert.equal(q.length, 20); assert.equal(PASY.length, POLA_PLECOW.length); assert.equal(wRytmie(-1), 19);
});

test('Szablon przęsła zależy tylko od klucza i ma wszystkie moduły', () => {
  const S = new Map(); for (let i = 0; i < ILE_PRZESEL; i++) { const k = kluczPrzesla(i), t = JSON.stringify(modulyPrzesla(i, R.krok)); if (S.has(k)) assert.equal(S.get(k), t, 'przęsło ' + i); else S.set(k, t); }
  assert.ok(S.size < 175, 'szablonów ' + S.size); for (const t of S.values()) for (const m of JSON.parse(t)) assert.ok(m.modul.startsWith('tn:') || siatki.has(m.modul), m.modul);
});

test('Maszynownia: w każdej arkadzie rura wirnika i obręcze, sąsiednie arkady różnią się, jedna sterownia, bez skoku między szczegółowościami', () => {
  assert.equal(ODMIANY_ARKAD.length, 20); for (let k = 0; k < 19; k++) assert.notEqual(odmianaArkady(k), odmianaArkady(k + 1), 'arkady ' + k);      // obie arkady przy klamrze są takie same, tam staną generatory tarczy
  for (const typ of 'ABCDK') { const w = wyposazenieArkady(typ, R.krok / 1000), ile = (id) => w.filter((q) => q.modul === id).length; assert.equal(ile('komora'), 1); assert.equal(ile('sterownia'), typ === 'K' ? 0 : 1); assert.ok(ile('obrecz') >= 3, typ); assert.equal(ile('maszyny-' + typ), 1); for (const q of w) assert.ok(siatki.has(q.modul), q.modul); }
  // rura ma ten sam promień i oś z bliska i z daleka, więc zmiana poziomu jej nie przesuwa
  for (const [id, d] of [['komora', 0], ['komora', 1], ['maszyny-A', 2], ['maszyny-A', 3]]) { const g = siatki.get(id)[d]; let naj = 0; for (let v = 0; v < g.n; v++) if (TWORZYWA[g.mat[v]] === TWORZYWA[17]) naj = Math.max(naj, Math.hypot(g.pos[3 * v + 1] / 1000 - OS_WIRNIKA[0], g.pos[3 * v + 2] / 1000 - OS_WIRNIKA[1])); assert.ok(Math.abs(naj - RW) < .01, `${id} ${d}: ${naj}`); }
  for (const [id, P] of siatki) if (/^(komora|obrecz|zyroskop|naciagi|reaktor|wymiennik|rurociagi|suwnica|sterownia|generator)/.test(id)) assert.ok(P[0] && P[1] && !P[2] && !P[3], id); assert.ok(siatki.get('drobnica')[0] && !siatki.get('drobnica')[1]);
  const kreca = modulyPrzesla([...Array(20).keys()].find((k) => odmianaArkady(k) === 'B'), R.krok).filter((m) => m.obrot); assert.equal(kreca.length, 4); assert.ok(kreca.every((m) => m.modul === 'zyroskop'));
});

test('Źródło tarczy: przy każdej klamrze dwa generatory jak w lustrze, głowice co ok. 7 km nad lądem, impuls trafia w obie sąsiednie klamry', async () => {
  const { miejscaGlowic, GENERATOR } = await import('../src/game/ringSzeroki/konstrukcjaGenerator.js'), { sasiednieKlamry } = await import('../src/game/ringSzeroki/konstrukcja.js'), po = modulyPrzesla(40, R.krok).find((m) => m.modul === 'generator'), przed = modulyPrzesla(39, R.krok).find((m) => m.modul === 'generator');
  assert.ok(Math.abs(po.x - (R.krok - przed.x)) < 1 && po.lustro === 1 && przed.lustro === -1); const G = miejscaGlowic(); assert.ok(G.length > 22 && G.length < 34); for (const g of G) { assert.ok(g.p[1] < -8); assert.ok(g.os[1] * (-20 - g.p[1]) + g.os[2] * (-75 - g.p[2]) > 0, 'talerz patrzy do środka łuku, w stronę tarczy'); }
  assert.equal(modulyPrzesla(40, R.krok).filter((m) => m.modul === 'glowica').length, 2 * G.length); assert.deepEqual(sasiednieKlamry(47), [40, 60]); assert.deepEqual(sasiednieKlamry(-3), [1420, 0]);
  const x = R.s0 + 40 * R.krok + po.x; assert.ok(odstep(x, GENERATOR.b * 1000, -153500) < 0, 'stos jest twardy'); assert.ok(odstep(x, GENERATOR.b * 1000, -157500) > 2000);
});

test('Klamry omijają port, Palma Novę i wszystkie miasta, a przestawienie miasta przestawia tylko tę klamrę, która by w nim stała', () => {
  assert.equal(o.ladRingu.r, PROMIEN_RINGU); const stoi = (T) => Array.from(T, (d, j) => R.s0 + (20 * j + d) * R.krok), luz = (T, q) => Math.min(...stoi(T).map((s) => { const d = s - (q.od + q.do) / 2; return Math.abs(d - Math.round(d / R.obwod) * R.obwod) - (q.do - q.od) / 2; }));
  for (const q of ZABUDOWA_RINGU) assert.ok(luz(ODSUNIECIE_KLAMER, q) >= NOGA_KLAMRY, q.id); assert.equal(MIASTA_RINGU.length, 4); assert.equal(MIASTA_RINGU[0].id, 'wojskowe'); assert.equal(ODSUNIECIE_KLAMER.filter((d) => d).length, 0, 'przy dzisiejszych miejscach miast cały rozstaw jest równy');
  const T28 = odsuniecieKlamer([...ZABUDOWA_RINGU, { od: 27940000, do: 28060000 }]); assert.deepEqual([...T28].map((d, j) => d && j).filter(Boolean), [44], 'miasto na km 28 000 odsunęłoby jedną klamrę');
  let klamer = 0; for (let i = 0; i < ILE_PRZESEL; i++) { klamer += wRytmie(i) === 0; if (wRytmie(i) === 0) assert.equal(wRytmie(i - 1), 19); } assert.equal(klamer, ILE_KLAMER); assert.equal(wRytmie(0), 0, 'klamra nad koleją zostaje na miejscu');
  const T = odsuniecieKlamer([{ od: R.s0 - 30000, do: R.s0 + 90000 }]); assert.ok(T[0] !== 0 && T.filter((d) => d).length === 1); assert.ok(luz(T, { od: R.s0 - 30000, do: R.s0 + 90000 }) >= NOGA_KLAMRY); assert.throws(() => odsuniecieKlamer([{ od: 0, do: 4e6 }]));
});

test('Otwarty tor między miastami portu: gzyms zamiast zatoki, żebra bez palców, granice jak w torze', () => {
  assert.ok(Math.abs(OTWARTY_TOR.od - PRZERWA_21.od * o.krok) < 5 && Math.abs(OTWARTY_TOR.do - PRZERWA_21.do * o.krok) < 15); let ile = 0;
  for (let i = 0; i < ILE_PRZESEL; i++) { const w = modulyPrzesla(i, R.krok).map((m) => m.modul), t = otwartyTor(i); ile += t; assert.equal(w.includes('gzyms'), t); assert.equal(w.includes('sklepienie'), !t); if (t) assert.ok(!w.includes('zebro0'), 'palce sięgałyby w pustkę: ' + i); } assert.ok(ile > 40 && ile < 50);
  const s = (OTWARTY_TOR.od + OTWARTY_TOR.do) / 2 + 9000; assert.ok(odstep(s, 0, -7000) > 100); assert.ok(odstep(s, 0, -7600) < 0); assert.ok(odstep(s, 9000, -8000) > 3000, 'pod dawną zatoką jest pusto');
});

test('Miasto wojskowe: pod basenami doków grodź konstrukcji jest niska, w obrazie i w zderzeniach, a przy kolumnach sięga nad taras', async () => {
  const { BASENY_PRZERWY, BRZEG_GRODZI, WIERZCH_GRODZI } = await import('../src/game/ringSzeroki/konstrukcja.js'), { BASENY_X, NABRZEZE, S_WOJSKA } = await import('../src/game/ringSzeroki/doki.js');
  assert.ok(Math.abs(BASENY_PRZERWY.od + R.obwod - (S_WOJSKA - BASENY_X)) < 5 && Math.abs(BASENY_PRZERWY.do + R.obwod - (S_WOJSKA + BASENY_X)) < 5, 'środek miasta się przesunął');
  assert.ok(LICO - WIERZCH_GRODZI.podDokami < NABRZEZE.dnoDol - 500 && BRZEG_GRODZI.od > 5000 && BRZEG_GRODZI.do > 5000);
  // Okręt między pirsami: od dna basenu w górę nic nie stoi. Przy kolumnie grodź dalej zamyka ląd.
  for (let x = -61000; x <= 61000; x += 1500) for (const h of [200, 400, 650, 1200]) for (const z of [-147200, -146300, -145000, -141000]) assert.ok(odstep(S_WOJSKA + x, LICO - h, z) > 300, `x ${x} h ${h} z ${z}: ${odstep(S_WOJSKA + x, LICO - h, z)}`);
  assert.ok(odstep(S_WOJSKA - 66000, LICO - 400, -145500) < 0 && odstep(S_WOJSKA + 66000, LICO - 400, -145500) < 0); assert.ok(odstep(S_WOJSKA, LICO + 3000, -145500) < 0, 'obręcz pod dokami jest pełna');
  for (const [id, brzeg] of [['grodz', 0], ['grodz-od', BRZEG_GRODZI.od], ['grodz-do', BRZEG_GRODZI.do]]) for (const g of siatki.get(id)) for (let v = 0; v < g.n; v++) if (g.pos[3 * v] > brzeg + 300) assert.ok(g.pos[3 * v + 1] >= WIERZCH_GRODZI.podDokami - 1, `${id}: ${g.pos[3 * v + 1]}`);
});

test('Przerwa w dolnej ścianie na doki: całe przęsła, zakończenie po obu stronach, bez wież w środku, brama odnogi zostaje', () => {
  const m = MIASTA_RINGU.find((q) => q.id === 'km-5500'), P = [{ od: m.s - m.pol, do: m.s + m.pol }], jest = (i, id) => modulyPrzesla(i, R.krok, P, true).filter((q) => q.modul === id), i0 = Math.floor((P[0].od - R.s0) / R.krok), i1 = Math.floor((P[0].do - R.s0) / R.krok);
  for (let i = i0 - 3; i <= i1 + 3; i++) { const w = i >= i0 && i <= i1; assert.equal(przerwaSciany(i, P), w, 'przęsło ' + i); assert.equal(jest(i, 'sciana').length + jest(i, 'sciana-generator').length, w ? 0 : 1); assert.equal(jest(i, 'grodz').length, i > i0 && i < i1 ? 1 : 0); assert.equal(jest(i, 'grodz-od').length, i === i0 ? 1 : 0); assert.equal(jest(i, 'grodz-do').length, i === i1 ? 1 : 0); assert.equal(jest(i, 'trzon').length, w && i > i0 ? 0 : 1); assert.equal(jest(i, 'tn:baszta').length, w && i > i0 ? 0 : 2); }
  assert.deepEqual(jest(i0, 'koniec').map((q) => q.lustro), [1]); assert.deepEqual(jest(i1 + 1, 'koniec').map((q) => q.lustro), [-1]); let konce = 0; for (let i = 0; i < ILE_PRZESEL; i++) konce += jest(i, 'koniec').length; assert.equal(konce, 2);
  assert.ok(R.s0 + i0 * R.krok <= P[0].od && R.s0 + (i1 + 1) * R.krok >= P[0].do, 'doki dostają całe miejsce'); const na = [{ od: 2040000, do: 2080000 }]; assert.equal(przerwaSciany(-5, na), false, 'brama odnogi'); assert.equal(przerwaSciany(-4, na), true);
  const w = []; for (let i = 0; i < ILE_PRZESEL; i++) if (przerwaSciany(i)) w.push((R.s0 + (i + .5) * R.krok) % R.obwod); assert.equal(w.length, 5, 'doki miasta wojskowego zajmują pięć przęseł'); const wm = w.map((q) => (q - 41329000) / 1000).sort((p, q) => p - q); assert.ok(wm[0] - R.krok / 2000 < -62 && wm[4] + R.krok / 2000 > 62, 'przerwa ' + wm.map((q) => q | 0));
  for (const g of siatki.get('koniec')) for (let v = 0; v < g.n; v++) assert.ok(g.pos[3 * v] > -1 && g.pos[3 * v] < 6300 && g.pos[3 * v + 2] < GRODZ_Z + 400);
});

test('Siatki: skończone liczby, jednostkowe normalne, znane tworzywa, coraz mniej trójkątów', () => {
  for (const [id, P] of siatki) P.forEach((g, d) => {
    if (!g) return; assert.ok(g.trojkaty > 0, id); if (d && P[d - 1] && !(id === 'trzon' && d === 3)) assert.ok(g.trojkaty <= P[d - 1].trojkaty, `${id} poziom ${d}`);      // trzon na horyzoncie dostaje proste korony zamiast modeli wież
    for (const v of g.pos) if (!Number.isFinite(v)) assert.fail(id + ': pozycja'); for (const v of g.idx) if (v >= g.n) assert.fail(id + ': indeks'); for (const m of g.mat) if (!TWORZYWA[m]) assert.fail(id + ': tworzywo');
    for (let i = 0; i < g.n; i++) { const l = Math.hypot(g.nor[3 * i], g.nor[3 * i + 1], g.nor[3 * i + 2]); if (Math.abs(l - 1) > 1e-3) assert.fail(`${id}: normalna ${l}`); }
  });
});

test('Granice kawałków klamry są wspólne dla wszystkich poziomów, więc pas nie ma szpar', () => {
  for (let k = 0; k < 14; k++) for (const d of [0, 1, 2, 3]) {
    const a = siatki.get('klamra' + k)[d], b = siatki.get('klamra' + (k + 1) % 14)[0], sr = (g, koniec) => { const u = [], pas = (i) => g.mat[i] < 3; for (let i = 0; i < g.n; i++) if (pas(i)) u.push(g.uv[2 * i]); const x = koniec ? Math.max(...u) : Math.min(...u), p = [0, 0, 0]; let n = 0; for (let i = 0; i < g.n; i++) if (pas(i) && Math.abs(g.uv[2 * i] - x) < 1) { for (let j = 0; j < 3; j++) p[j] += g.pos[3 * i + j]; n++; } return p.map((v) => v / n); };
    assert.ok(Math.hypot(...sr(a, true).map((v, j) => v - sr(b, false)[j])) < 700, `kawałek ${k} poziom ${d}`);
  }
});

test('Wypiek światła pasuje do siatek, a pula mieści się w 12 MB', () => {
  const B = zbudujPuleKonstrukcji({ krok: R.krok, swiatlo }); assert.ok(B.wypiek, 'puść scripts/ring-konstrukcja/wypiek.mjs'); assert.ok(B.bajty < 12e6); assert.equal(B.trojkatow * 3, B.idx.length); for (const v of B.idx) if (v >= B.wierzcholkow) assert.fail('indeks'); assert.ok(B.trojkatow < 1 << 24);
});

test('Odnoga przejeżdża przez bramę, rogi i podpory z zapasem na największy okręt', () => {
  // Punkty brył w ramce platformy: `bok` w poprzek szyny, `nad` od szyny w stronę okrętu. Skrajnia: 2,3 km na boki i 4 km nad szyną.
  const oT = planRingu().orbita; oT.ladRingu = { r: oT.r, kat: oT.kat, seed: 1 }; const odn = utworzTraseSieci21(oT).siec.lad.odnoga, P = []; assert.ok(Math.abs(oT.r - R.r) < 1);
  for (let i = -6; i <= 11; i++) for (const m of modulyPrzesla(i, R.krok)) { if (m.modul.startsWith('tn:')) continue; const g = siatki.get(m.modul)[1], obr = m.modul === 'podpora'; if (!g) continue; for (let v = 0; v < g.n; v++) { const x0 = g.pos[3 * v], y = g.pos[3 * v + 1], z0 = g.pos[3 * v + 2], x = obr ? -z0 + m.x : x0 * m.lustro + m.x, z = obr ? x0 + m.z : z0 * m.sz + m.z; if (y < 3000 && z > -145000) continue; P.push([R.s0 + i * R.krok + x, y, z, m.modul]); } }
  const q = {}, a = {}, b = {}, c = {}; let zle = null, zbadane = 0; const koniec = odn.powrot + 60000;
  const kub = new Map(), kl = (s, z) => Math.floor(s / 8000) + ',' + Math.floor(z / 8000); for (const p of P) { const k = kl(p[0], p[2]); (kub.get(k) ?? kub.set(k, []).get(k)).push(p); }
  for (let u = odn.przewrot - 20000; u < koniec && !zle; u += 400) {
    odn.poza(u, 0, 0, q); odn.poza(u, 1000, 0, a); odn.poza(u, 0, 1000, b); const wx = (v) => [(v.x - q.x) / 1000, (v.y - q.y) / 1000, (v.z - q.z) / 1000], Bk = wx(a), Nd = wx(b), s = odn.naRing(u), ks = Math.floor(s / 8000), kz = Math.floor(q.z / 8000);
    for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (const p of kub.get((ks + i) + ',' + (kz + j)) ?? []) {
      const kat = oT.kat - p[0] / oT.r, d = [(oT.r + p[1]) * Math.cos(kat) - q.x, (oT.r + p[1]) * Math.sin(kat) - q.y, p[2] - q.z], bok = d[0] * Bk[0] + d[1] * Bk[1] + d[2] * Bk[2], nad = d[0] * Nd[0] + d[1] * Nd[1] + d[2] * Nd[2], wz = Math.sqrt(Math.max(0, d[0] ** 2 + d[1] ** 2 + d[2] ** 2 - bok * bok - nad * nad)); if (wz > 420) continue; zbadane++;
      if (Math.abs(bok) < 2300 && nad > 60 && nad < 4000) { zle = `u ${u} ${p[3]} bok ${bok.toFixed(0)} nad ${nad.toFixed(0)}`; }
    }
  }
  assert.ok(zbadane > 200, 'za mało punktów przy szynie: ' + zbadane); assert.equal(zle, null);
});

test('Ląd pod konstrukcją: taras przy ścianie, cofnięta krawędź i spód tylko w obrazie, dalej bez zmian', () => {
  const G = ladKonstrukcji(o), I = ladKonstrukcji(o, { obraz: true }), p = G.przekroj(3e6), a = G.probka(p, 1000, {}); assert.equal(a.h, 650); assert.ok(a.woda < 0); assert.equal(p.spod, LICO - PLECY); assert.equal(G.punkt(p, 0, 650, {}).z, DOL); const q = I.przekroj(3e6); assert.equal(q.spod, LICO - PLECY + 1000); assert.ok(I.punkt(q, 0, 650, {}).z > DOL + 4000);
});

ustawTrybCieniCial3D(true); const srodek = { x: 31e6, y: -56e6 }, K = utworzKonstrukcje({ lad: o.ladRingu, srodek, swiatlo });
const oko = (s, b, z) => { const a = o.ladRingu.kat - s / R.r; return { x: srodek.x + (R.r + b) * Math.cos(a), y: srodek.y + (R.r + b) * Math.sin(a), z }; }, przod = (s, t, b, z) => { const a = o.ladRingu.kat - s / R.r, d = Math.hypot(t, b, z); return [(Math.sin(a) * t + Math.cos(a) * b) / d, (-Math.cos(a) * t + Math.sin(a) * b) / d, z / d]; };

test('W każdym kadrze: budżet trójkątów i rysunków, nic nie wypada z list', () => {
  for (const [s, b, z, t, db, dz] of [[2117e3, 17800, -75e3, 1, -.15, 0], [432e3, 15500, -178e3, 1, -.5, .6], [2039e3, -12e3, -183e3, 1, .5, 1.2], [-13186e3, -15520, -75e3, 1, .06, 0], [0, 6e5, 3e5, .2, -1, -.5], [9e6, 12e6, 6e6, 0, -1, -.4], [0, 5e3, -30e3, -1, 0, 0]]) {
    K.ustaw(oko(s, b, z), { przod: przod(s, t, db, dz), fov: 50, aspect: 1.78, viewH: 1080 }); assert.equal(K.stan.brak, 0); assert.ok(K.stan.rysunki <= 6); assert.ok(K.stan.trojkaty < 400e3, `${s}: ${K.stan.trojkaty}`);
  }
});

test('Przelot 90 km/s i obrót kamery nie alokują', async () => {
  const cam = { przod: [1, 0, 0], fov: 50, aspect: 1.78, viewH: 1080 }, p = { x: 0, y: 0, z: -75000 }; const krok = (i) => { const s = 3e6 + (i % 4000) * 1500, a = o.ladRingu.kat - s / R.r; p.x = srodek.x + (R.r - 15000) * Math.cos(a); p.y = srodek.y + (R.r - 15000) * Math.sin(a); cam.przod[0] = Math.sin(a); cam.przod[1] = -Math.cos(a); K.ustaw(p, cam); };
  const b = await untilSteady(() => allocatedBytes(krok, 400) / 400, (x) => x < 400, { warm: () => { for (let i = 0; i < 400; i++) krok(i); }, rounds: 20 }); assert.ok(b < 400, `${b} B na klatkę`);
});

test('Shadery: bryły, próg, linie i skorupa budują się, próg i skorupa odrzucają piksele', () => {
  const S = Object.fromEntries(K.siatki.map((m) => [m.name.split(', ')[1], zbuduj(m)])); for (const n of ['bryły', 'próg', 'linie', 'skorupa']) assert.ok(S[n]?.fragmentShader.length > 2000, n); assert.match(S['próg'].fragmentShader, /discard/); assert.match(S.skorupa.fragmentShader, /discard/); assert.doesNotMatch(S['bryły'].fragmentShader, /discard/);
  for (const n of ['bryły', 'próg', 'linie']) { assert.match(S[n].vertexShader, /konstrMiejsca/); assert.match(S[n].fragmentShader, /konstrCienZewn/); }
});

test('Tarcza: kształt między ścianą a portem, przelot okrętu daje jedną falę w miejscu przejścia, dalekie skoki nie', async () => {
  const { tarczaRingu } = await import('../src/game/ringSzeroki/tarczaRingu.js'), k = o.ladRingu, T = tarczaRingu(k), S0 = R.s0; assert.ok(Math.abs(T.bok(S0, -75000) + 45200) < 300); assert.ok(Math.abs(T.bok(S0 + R.klamra / 2, -75000) + 40200) < 600); assert.ok(Number.isNaN(T.bok(S0, -152000)));
  const A = {}, w = (s, b, z) => { const a = k.kat - s / k.r; return [(k.r + b) * Math.cos(a), (k.r + b) * Math.sin(a), z]; };
  for (const [i, b] of [-60000, -50000, -46000, -44000, -43000].entries()) { T.wyzeruj(); T.sledz(A, ...w(S0 + i * 100, b, -75000), 900); assert.equal(T.ile, i === 3 ? 1 : 0, 'krok ' + i); if (T.ile) { const e = T.kolejka[0]; assert.ok(Math.abs(e.b + 45200) < 500 && Math.abs(Math.hypot(e.ns, e.nb, e.nz) - 1) < 1e-9 && e.nb > .99 && e.promien === 900); } }
  T.wyzeruj(); T.sledz(A, ...w(S0 + 5e5, -60000, -75000), 900); assert.equal(T.ile, 0, 'skok na drugi koniec nie jest przelotem');
  const krok = (i) => { T.wyzeruj(); const a = k.kat - (S0 + (i % 50) * 90) / k.r, q = k.r - 45200 + ((i & 1) ? 300 : -300); T.sledz(A, q * Math.cos(a), q * Math.sin(a), -75000, 900); }, b = await untilSteady(() => allocatedBytes(krok, 4000) / 4000, (x) => x < 40, { warm: () => { for (let i = 0; i < 4000; i++) krok(i); }, rounds: 20 }); assert.ok(b < 140, `${b} B na okręt`);
});

test('Fala tarczy: jeden materiał na warstwie DIST, gaśnie po swoim czasie i nie rysuje się w spoczynku', async () => {
  const { FALA_TARCZY, utworzFaleTarczy } = await import('../src/3d/ringSzeroki/konstrukcjaTarcza.js'), F = utworzFaleTarczy(), oko = { x: 4000, y: 0, z: 0 }; F.klatka(.016, oko, 1080, true); assert.ok(!F.czynna); F.start(0, 0, 0, 1, 0, 0, 900); F.klatka(.05, oko, 1080, true); assert.ok(F.czynna); assert.equal(F.siatki.filter((m) => m.visible).length, 1); F.klatka(FALA_TARCZY.czas, oko, 1080, true); assert.ok(!F.czynna);
  assert.equal(new Set(F.siatki.map((m) => m.material)).size, 1); const s = zbuduj(F.siatki[0]); assert.match(s.fragmentShader, /vTarczaP/);
});


test('Bryły zderzeń leżą na siatkach obrazu: nic, co widać, nie jest dziurą', () => {
  for (const i of [0, 3, 20, 26, -5, 9]) for (const m of modulyPrzesla(i, R.krok)) {
    const g = m.modul.startsWith('tn:') || m.modul === 'sklepienie' || /^(komora|obrecz|zyroskop|naciagi|reaktor|wymiennik|rurociagi|suwnica|sterownia|maszyny|drobnica|generator|glowica)/.test(m.modul) ? null : siatki.get(m.modul)[1]; if (!g) continue; const obr = m.modul === 'podpora';
    for (let v = 0; v < g.n; v++) { const x0 = g.pos[3 * v], z0 = g.pos[3 * v + 2], d = odstep(R.s0 + i * R.krok + (obr ? -z0 + m.x : x0 * m.lustro + m.x), g.pos[3 * v + 1], obr ? x0 + m.z : z0 * m.sz + m.z); if (d > 1000) assert.fail(`przęsło ${i} ${m.modul}: ${d.toFixed(0)} m od bryły w ${x0.toFixed()},${g.pos[3 * v + 1].toFixed()},${z0.toFixed()}`); }
  }
});

test('Tor główny, rondo i cała odnoga są wolne od brył dla wielkiego okrętu na platformie', () => {
  const oT = planRingu().orbita; oT.ladRingu = { r: oT.r, kat: oT.kat, seed: 1 }; const L = utworzTraseSieci21(oT).siec.lad, F = poleKonstrukcji(oT.ladRingu), q = {}; let luz = Infinity, gdzie = '';
  for (const [nazwa, od, po, krok] of [['odnoga', 0, L.odnoga.dl, 350], ['rondo', 0, L.rondo.dl, 700], ['glowny', 0, L.glowny.dl, 9100]]) for (let u = od; u < po; u += krok) for (const bok of [-520, 0, 520]) for (const nad of [120, 900]) {
    L[nazwa].poza(u, bok, nad, q); Q[0] = (oT.kat - Math.atan2(q.y, q.x)) * oT.r; Q[1] = Math.hypot(q.x, q.y) - oT.r; Q[2] = q.z; F.odstepT(Q); if (Q[3] < luz) { luz = Q[3]; gdzie = `${nazwa} ${u} bok ${bok} nad ${nad}`; } }
  assert.ok(luz > 250, `${luz.toFixed(0)} m, ${gdzie}`);
});

test('Okręt odbija się od klamry, ściany, pleców i kolumny, a w wolnym miejscu nic go nie rusza', async () => {
  const k = o.ladRingu, G = konstrukcjaRingu({ x: 0, y: 0 }, k), obrys = { x0: -900, x1: 900, y0: -300, y1: 300, z0: -200, z1: 200 }, M = new Float64Array(9), b = { radius: 980, pos: { x: 0, y: 0, z: 0 }, vel: { x: 0, y: 0, z: 0 } }, ok = { model: { bodies: [b], D: { _refreshRot: () => M } }, d: { obrys } };
  const postaw = (s, bok, z, vb, vz) => { const a = k.kat - s / k.r, c = Math.cos(a), t = Math.sin(a), q = k.r + bok; M.set([t, c, 0, -c, t, 0, 0, 0, 1]); b.pos.x = q * c; b.pos.y = q * t; b.pos.z = z; b.vel.x = vb * c; b.vel.y = vb * t; b.vel.z = vz; };
  for (const [co, s, bok, z, vb, vz] of [['klamra nad lądem', R.s0, -50000, -75000, 900, 0], ['plecy', R.s0 + 25.5 * R.krok, 4500, -60000, -900, 0], ...(DOLNA_SCIANA ? [['dolna ściana', R.s0 + 6.3 * R.krok, 0, -152700, 0, 900], ['kolumna', R.s0 + 7 * R.krok, -9000, -153700, 0, 900]] : [['grodź', R.s0 + 6.3 * R.krok, 0, -146500, 0, 900]]), ['klamra na plecach', R.s0 + 5400, 6500, -90000, -900, 0]]) {
    postaw(s, bok, z, vb, vz); assert.equal(G.kontakt(ok), true, co); for (let i = 0; i < 20 && G.kontakt(ok); i++); const v = Math.hypot(b.vel.x, b.vel.y, b.vel.z); assert.ok(v < 700, `${co}: prędkość ${v}`); const x = b.pos.x, y = b.pos.y; assert.equal(G.kontakt(ok), false, co + ': wypchnięty'); assert.ok(Math.hypot(b.pos.x - x, b.pos.y - y) < 1e-6);
  }
  for (const [s, bok, z] of [[R.s0 + 3 * R.krok, -9500, -75000], [R.s0, -20000, -75000], [R.s0 + 5 * R.krok, 25000, -75000], [0, 0, 3000]]) { postaw(s, bok, z, 500, 0); const v0 = b.vel.x; assert.equal(G.kontakt(ok), false); assert.equal(b.vel.x, v0); }
  const krok = (i) => { postaw(R.s0, -50050 - (i % 7), -75000, 900, 0); G.kontakt(ok); }, bajty = await untilSteady(() => allocatedBytes(krok, 600) / 600, (x) => x < 200, { warm: () => { for (let i = 0; i < 600; i++) krok(i); }, rounds: 25 }); assert.ok(bajty < 400, `${bajty} B na styk`);
});
