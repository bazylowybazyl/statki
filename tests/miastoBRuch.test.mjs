// Statki Palma Nova: rozkład (`src/game/miastoB/ruch.js`, `ruchPlan.js`), egzemplarze ruchome zestawu (`ruchome.js`), światła, ślady i cień (`ruch.js`, `ruchomeCien.js`).
// Pełną kontrolę prześwitów co sekundę przez cały okres robi `node scripts/miastoB-ruch.mjs` (test długi na końcu).
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { allocatedBytes, untilSteady } from './helpers/alokacje.mjs';
import { DLUGI } from './helpers/dlugie.mjs';
import { kadrGry, kadrPunkt, scenaB, wgslSiatek } from '../scripts/miastoB-scena.mjs';
import { naEgzemplarz } from '../src/game/miastoB/park.js';
import { nowaPozaStatku, OKRES, POZA, pozaDoTablicy, pozaNaSciezce, STATKI, utworzRuch } from '../src/game/miastoB/ruch.js';
import { JACHTY_ROZKLADU, PAS_KANALU, stanowiskaMariny, WOLNE } from '../src/game/miastoB/ruchPlan.js';

import { wczytajRuch } from '../src/3d/miastoB/ruch.js';
import { WYMIARY } from '../src/3d/miastoB/hologramyKsztalty.js';
import { miejscaHologramow } from '../src/3d/miastoB/hologramyRuch.js';
import { cienStatkowCpu, cienieStatkow } from '../src/3d/miastoB/ruchomeCien.js';
import { BITY_NUMERU, PAS } from '../src/3d/miastoB/zestawListy.js';

const S = await scenaB(), { z, uklad: U, W } = S, R = utworzRuch(U), wy = nowaPozaStatku(), po = nowaPozaStatku(), HW = U.dane.woda;
const kazdy = (f) => { for (const id of R.idy) for (let i = 0; i < R.ile(id); i++) f(id, i, R.rodzaj(id), R.statek(id, i)); };

test('rozkład: okresy dzielą 40 minut, każdy postój mieści się w okresie, flota jak w projekcie', () => {
  for (const L of R.linie) { const k = OKRES / L.T; assert.ok(Math.abs(k - Math.round(k)) < 1e-9, L.nazwa); for (const s of L.sciezki) { assert.ok(s.luz > -.01, `${L.nazwa}: luz ${s.luz}`); for (const [a, b] of s.postoje) assert.ok(b > a && b <= s.T + 1e-6, L.nazwa); } }
  const ile = Object.fromEntries(Object.keys(STATKI).map((r) => [r, R.linie.filter((L) => L.rodzaj === r).reduce((s, L) => s + L.ile, 0)])); assert.equal(ile.liniowiec, 5); assert.equal(ile.jacht, 10); assert.ok(ile.prom >= 60 && ile.taksowka >= 60 && ile.motorowka >= 20, JSON.stringify(ile));
  const m = stanowiskaMariny(U.dane), zajete = new Set([...Object.values(JACHTY_ROZKLADU).flat(), ...WOLNE]); assert.equal(m.length, 36); assert.equal(zajete.size, 13, 'jacht rozkładu ma własne stanowisko, puste są trzy');
  assert.equal(z.modele.filter((q) => /^jacht_\d$/.test(q.id)).reduce((s, q) => s + (S.pliki.miejsca.get(q.id)?.length ?? 0), 0), 36 - zajete.size, 'na stałe stoją pozostałe');
});

test('ruch bez skoków: położenie, prędkość i kurs są ciągłe, także na styku okresu, a tablica i pola dają to samo', () => {
  const q = new Float64Array(POZA.ILE), dt = 1 / 60; let naj = 0;
  kazdy((id, i, rodzaj, st) => {
    const T = st.S.T, t0 = [], v = STATKI[rodzaj].v; for (let k = 0; k < 60; k++) t0.push(k / 60 * T + .37); t0.push(T - .5 * dt - st.faza % T, T - st.faza % T);
    for (const t of t0) {
      R.poza(id, i, t, wy); const a = { ...wy }; R.poza(id, i, t + dt, po); const d = Math.hypot(po.x - a.x, po.g - a.g, po.h - a.h), obr = Math.acos(Math.min(1, po.xx * a.xx + po.xg * a.xg + po.xh * a.xh)); naj = Math.max(naj, d / dt / v); assert.ok(d < v * 1.9 * dt + .02, `${id} ${i} t ${t}: skok ${d.toFixed(2)} m`); assert.ok(obr < .9 * dt + 1e-4, `${id} ${i} t ${t}: obrót ${obr}`);
      R.poza(id, i, t + 2 * dt, wy); const przysp = Math.hypot(wy.x - 2 * po.x + a.x, wy.g - 2 * po.g + a.g, wy.h - 2 * po.h + a.h) / dt / dt; assert.ok(przysp < 26, `${id} ${i} t ${t}: przyspieszenie ${przysp.toFixed(1)}`);
      for (const [x, y] of [['x', 'x'], ['y', 'y'], ['z', 'z'], ['x', 'y'], ['x', 'z'], ['y', 'z']]) { const s = a[x + 'x'] * a[y + 'x'] + a[x + 'g'] * a[y + 'g'] + a[x + 'h'] * a[y + 'h']; assert.ok(Math.abs(s - (x === y ? 1 : 0)) < 1e-9, `${id}: osie ${x}${y}`); }
      q[0] = t + st.faza; pozaDoTablicy(st.S, q); pozaNaSciezce(st.S, t + st.faza, po); assert.equal(q[0], po.x); assert.equal(q[7], po.yg); assert.equal(q[13], po.moc);
    }
  });
  assert.ok(naj > .9, 'ktoś naprawdę leci');
});

test('postoje: jacht stoi równo na swoim stanowisku i zanurza stępkę 8 m, liniowiec burtą przy „Mancie”, prom na płatku i przy pomoście', () => {
  const M = stanowiskaMariny(U.dane); let jachty = 0;
  kazdy((id, i, rodzaj, st) => { for (const [a, b, nr] of st.S.postoje) { if (b - a < 6) continue; pozaNaSciezce(st.S, (a + b) / 2, wy); assert.ok(wy.v < .05 && Math.abs(wy.xh) < .002 && Math.abs(wy.yh) < .002, `${id} ${i}: ${wy.v} m/s, dziób ${wy.xh}`); const dno = wy.h + STATKI[rodzaj].pudlo[2]; if (rodzaj === 'jacht' && nr === 0) { const m = M.find((q) => Math.hypot(q.x - wy.x, q.g - wy.g) < .5); assert.ok(m, 'stoi na stanowisku'); assert.ok(Math.abs(wy.xx - Math.cos(m.kurs * Math.PI / 180)) < 1e-3); jachty++; } if (wy.x < 40000 && rodzaj !== 'prom') assert.ok(Math.abs(dno - (HW - 8)) < .3, `${id}: dno ${dno}`); if (rodzaj === 'prom') assert.ok(Math.abs(dno - (HW - 3)) < .2 || Math.abs(dno - 42.9) < .2, `prom: dno ${dno}`); } });
  assert.equal(jachty, 10);
});

test('pas gracza w kanale jest wolny, nikt nie schodzi pod wodę ani w grunt', () => {
  const r = {}; kazdy((id, i, rodzaj, st) => { const p = STATKI[rodzaj].pudlo; for (let t = 0; t < st.S.T; t += Math.max(3, st.S.T / 150)) {
    R.poza(id, i, t, wy); if (wy.x > 38000) continue; U.rama(wy.x, wy.g, wy.h, r); const pol = Math.abs(wy.xg) * p[3] + Math.abs(wy.yg) * p[1]; if (r.y > -2100) assert.ok(Math.abs(r.y) - pol > 1090, `${id} ${i} t ${t}: ${(Math.abs(r.y) - pol).toFixed(0)} m od osi kanału`);
    if (U.woda.wObszarze(wy.x, wy.g) && wy.g > 0) { const w = U.woda.poziom(wy.x, wy.g), dno = wy.h + p[2]; assert.ok(dno > (w === null ? U.grunt(wy.x, wy.g) + 3 : w - STATKI[rodzaj].zanurzenie - 2), `${id} ${i} t ${t}: dno ${dno.toFixed(0)}, ${w === null ? 'grunt ' + U.grunt(wy.x, wy.g) : 'woda ' + w}`); }
  } }); assert.ok(PAS_KANALU.naWschod - STATKI.jacht.pudlo[1] > -1060);
});

test('hologramy: statki omijają napisy i bryły światła, a „Grot i Fok” przelatuje przez otwór tarczy w Kole', () => {
  const M = miejscaHologramow(U), os = U.dane.os * Math.PI / 180, [c, s] = [Math.cos(os), Math.sin(os)], walce = [[M.manta, 60, 40, 300, 800, 1190], [M.szpilka, 60, -230, 290, 1215, 1440], [M.wir, 0, 0, 220, 1040, 1660], [M.meduza, 0, 0, 180, 360, 1030], [M.park, 0, 0, 560, 700, 1690], [M.wachlarz, 0, 0, 270, 1640, 2090]]; let przeloty = 0;
  kazdy((id, i, rodzaj, st) => { const p = STATKI[rodzaj].pudlo; let bylo = null; for (let t = 0; t < st.S.T; t += .5) {
    R.poza(id, i, t, wy); for (const [m, dx, dg, r, h0, h1] of walce) assert.ok(Math.hypot(wy.x - m.x - dx, wy.g - m.g - dg) > r + p[1] || wy.h + p[4] < h0 || wy.h + p[2] > h1, `${id} ${i} t ${t}: w hologramie ${m.id ?? h0}`);
    const x = wy.x - M.kolo.x, g = wy.g - M.kolo.g, a = x * c + g * s, b = g * c - x * s, q = Math.hypot(b, wy.h - 640); if (bylo !== null && bylo * a < 0 && q < WYMIARY.tarcza + p[1]) { przeloty++; assert.ok(q + p[1] < WYMIARY.tarczaOtwor, `${id} ${i} t ${t}: ${q.toFixed(0)} m od środka tarczy`); } bylo = a;
  } }); assert.ok(przeloty >= 24, `${przeloty} przelotów`);
});

test('egzemplarze ruchome: ta sama poza co z modułów, park i Koło jadą co klatkę, kabiny bez pary znikają', () => {
  const Q = z.ruchome, D = new Float32Array(16), ramka = {}, k = kadrPunkt(U, [15560, 330, 600], [17850, 1470, 470], 60); W.oko.value.set(k.oko.x, k.oko.y, k.oko.z); z.klatka(k.oko, 57.3, k.widok); assert.ok(Q.n > 290);
  Q.statki.forEach((st, s) => { R.poza(st.id, st.nr, 57.3, wy); U.rama(wy.x, wy.g, wy.h, ramka); naEgzemplarz(wy, ramka, D); const o = st.i * 16; for (let c = 0; c < 3; c++) assert.ok(Math.abs(D[c] - Q.E.dane[o + c]) < .02, st.id); const znak = Math.sign(D[7] * Q.E.dane[o + 7] + D[4] * Q.E.dane[o + 4] + D[5] * Q.E.dane[o + 5] + D[6] * Q.E.dane[o + 6]) || 1; for (let c = 4; c < 8; c++) assert.ok(Math.abs(D[c] - znak * Q.E.dane[o + c]) < 1e-4, `${st.id}: kwaternion`); assert.ok(Math.abs(Q.pozy[s * 16 + 14] - wy.h) < 1e-6); });
  const przed = Q.E.poz.slice(); z.klatka(k.oko, 57.3 + 1 / 60, k.widok); let ruszone = 0; for (let i = 0; i < Q.n; i++) { const d = Math.hypot(Q.E.poz[i * 3] - przed[i * 3], Q.E.poz[i * 3 + 1] - przed[i * 3 + 1], Q.E.poz[i * 3 + 2] - przed[i * 3 + 2]); if (d > 1e-5) ruszone++; assert.ok(d < 3.2, `skok ${d} m w klatce`); } assert.ok(ruszone > 220, `rusza się ${ruszone}`);
  const idy = Q.modele.map((m) => z.modele[m].id), widac = (id) => idy.reduce((n, q, i) => n + (q === id && Q.E.skala[i] > 0 ? 1 : 0), 0); assert.equal(widac('gondola') + widac('gondola_towar'), 32); assert.ok(widac('gondola') > 15);
});

test('poziomy ruchomych: w każdej klatce dokładnie jedna postać albo para, która dzieli piksele', () => {
  const Q = z.ruchome, g = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); }, nr = Q.statki.find((q) => q.rodzaj === 'prom' && /Grot/.test(R.statek(q.id, q.nr).linia)).i, m = z.modele[Q.modele[nr]]; let par = 0, klatek = 0;
  for (let t = 0; t < 340; t += 1.7) {
    Q.ustaw(t);
    const oko = { x: Q.E.poz[nr * 3] - 3000, y: Q.E.poz[nr * 3 + 1] - 500, z: Q.E.poz[nr * 3 + 2] + 300 }; if (t % 17 < 1) Object.assign(oko, { x: oko.x + 2400, y: oko.y + 400 }); const l = Math.hypot(3000, 500, 300), widok = { przod: [3000 / l, 500 / l, -300 / l], fov: 60, aspect: 1.78, wiersze: 1080, gotowe: true }; z.klatka(oko, t, widok);
    const d = Math.max(0, Math.hypot(Q.E.poz[nr * 3] - oko.x, Q.E.poz[nr * 3 + 1] - oko.y, Q.E.poz[nr * 3 + 2] - oko.z) - Q.E.r[nr]), skala = z.siatki.find((q) => q.name.endsWith('bryły')) && 2.2 * .46631 / Math.tan(Math.PI / 6); let suma = 0;
    for (const [T, prog] of [[Q.L.pelne, 0], [Q.L.zProgiem, 1]]) for (const b of T) { const o = b / 4; for (let i = Q.L.rekordy[o + 4]; i < Q.L.rekordy[o + 4] + Q.L.rekordy[o + 1]; i++) { const e = Q.L.lista[i]; if ((e & (1 << BITY_NUMERU) - 1) !== nr + Q.od) continue; const p = e >>> BITY_NUMERU, od = p ? m.progi[p - 1] * skala : 0, kon = m.progi[p] * skala, a = od > 1 ? g(od * (1 - PAS), od * (1 + PAS), d) : 1, c = g(kon * (1 - PAS), kon * (1 + PAS), d); if (!prog) assert.ok(a > .999 && c < .001, `poziom ${p} bez odrzucania w pasie progu`); suma += a - c; par += prog; } }
    klatek++; assert.ok(Math.abs(suma - 1) < 1e-6, `t ${t}, ${d.toFixed(0)} m: suma ${suma}`);
  }
  assert.ok(klatek > 150); assert.ok(par > 4);
});

const RU = await wczytajRuch({ uklad: U, ctx: { zestaw: z }, W }), kadr = (k, t, noc = 0) => { W.oko.value.set(k.oko.x, k.oko.y, k.oko.z); z.klatka(k.oko, t, k.widok); RU.klatka(k.oko, t, { ...k.widok, noc }); };

test('światła, smugi i ślady: wszystko mieści się w spisie, smuga zaczyna się na dyszach, kilwater leży na lustrze za statkiem', () => {
  let slady = 0, smugi = 0; const T = RU.swiatla, Q = RU.slady, zW = U.rama(U.X0, 0, HW, {}).z;
  for (let t = 0; t < 2400; t += 41) for (const k of [kadrGry(U, 1500), kadrGry(U, 9000), kadrPunkt(U, [600, 200, 500], [1100, 1700, 20], 70), kadrPunkt(U, [20300, -250, 380], [22000, 1300, 20], 60)]) {
    kadr(k, t); assert.equal(RU.stan.brak, 0); assert.ok(RU.stan.rysunki <= 2); slady += RU.stan.sladow;
    for (let i = 0; i < RU.stan.swiatel; i++) { const o = i * 16; for (let c = 0; c < 15; c++) assert.ok(Number.isFinite(T[o + c])); if (T[o + 11] === 1) { smugi++; const d = Math.hypot(T[o] - T[o + 4], T[o + 1] - T[o + 5], T[o + 2] - T[o + 6]); assert.ok(d < 260, `odcinek smugi ${d}`); } }
    for (let j = 0; j < RU.stan.sladow * 28; j++) { const o = j * 8; assert.ok(Math.abs(Q[o + 2] - zW) < 1); assert.ok(Math.abs(Math.hypot(Q[o + 4], Q[o + 5]) - 1) < .02); assert.ok(Q[o + 3] > .5 && Q[o + 3] < 200); }
  }
  assert.ok(slady > 200 && smugi > 3000, `${slady} śladów, ${smugi} odcinków smug`);
  // jacht w locie: pierwszy punkt smugi tuż za rufą
  const st = z.ruchome.statki.findIndex((q) => q.rodzaj === 'jacht'), P = z.ruchome.pozy; let znalezione = false; for (let t = 0; t < 1200 && !znalezione; t += 13) { z.ruchome.ustaw(t); const s = st * 16; if (P[s + 12] < 80 || !P[s + 15]) continue; const oko = { x: P[s] - P[s + 3] * 900, y: P[s + 1] - P[s + 4] * 900, z: P[s + 2] + 200 }; kadr({ oko, widok: { przod: [P[s + 3], P[s + 4], -.2], fov: 60, aspect: 1.78, wiersze: 1080, gotowe: true } }, t); for (let i = 0; i < RU.stan.swiatel; i++) { const o = i * 16, a = (T[o] - P[s]) * P[s + 3] + (T[o + 1] - P[s + 1]) * P[s + 4] + (T[o + 2] - P[s + 2]) * P[s + 5]; if (T[o + 11] === 1 && Math.abs(a + 214) < 1) { znalezione = true; const b = (T[o + 4] - P[s]) * P[s + 3] + (T[o + 5] - P[s + 1]) * P[s + 4]; assert.ok(b < a - 5, 'smuga idzie do tyłu'); } } } assert.ok(znalezione, 'smuga jachtu');
});

test('cień statku: pod nadlatującym jachtem woda ciemnieje po stronie przeciwnej do Słońca, a daleko od niego nie', () => {
  const P = z.ruchome.pozy, L = W.slonce.value; let bylo = 0;
  for (let t = 0; t < 1200; t += 60) for (let i = 0; i < z.ruchome.statki.length; i++) {
    const s = i * 16; if (z.ruchome.statki[i].rodzaj !== 'jacht') continue; z.ruchome.ustaw(t); if (!P[s + 15] || P[s + 14] < 150 || P[s + 14] > 300) continue; const oko = { x: P[s] - 1500, y: P[s + 1], z: P[s + 2] + 500 }; kadr({ oko, widok: { przod: [.95, 0, -.31], fov: 60, aspect: 1.78, wiersze: 1080, gotowe: true } }, t); assert.ok(cienieStatkow().ile > 0);
    const h = -405, d = (P[s + 2] - h) / L.z, x = P[s] - L.x * d, y = P[s + 1] - L.y * d; assert.ok(cienStatkowCpu(x, y, h, L) < .35, `t ${t}: ${cienStatkowCpu(x, y, h, L)}`); assert.ok(cienStatkowCpu(x + 40, y + 9000, h, L) > .99); assert.ok(cienStatkowCpu(P[s], P[s + 1], P[s + 2] + 90, L) > .99, 'pokład w Słońcu'); bylo++;
  }
  assert.ok(bylo > 10, `sprawdzone chwile: ${bylo}`);
});

const Q = await wgslSiatek([...z.siatki, ...RU.siatki], W, U);
test('WGSL i pipeline’y: bez NaN, w limitach, w biegu nie powstaje żaden nowy', () => {
  for (const [n, q] of Object.entries(Q.wyn)) { assert.ok(!/NaN|Infinity|undefined/.test(q.f + q.v), n); assert.ok((q.f.match(/var<uniform>/g) ?? []).length <= 12, n); assert.ok((q.v.match(/var<storage, read> \w+/g) ?? []).length <= 8, n); assert.ok((q.f.match(/texture_\w+/g) ?? []).length <= 16, n); }
  assert.match(Q.wyn['RingStocznia:B:zestaw:bryły'].f, /mbCienStatkow/, 'budowle widzą cień statków');
  const { renderer, scena, cam } = Q, pu = renderer.backend.pipelineUtils, buduj = pu.createRenderPipeline; let nowe = 0; pu.createRenderPipeline = function (...a) { nowe++; return buduj.apply(this, a); };
  kadr(kadrGry(U, 3000), 0); for (const m of [...z.siatki, ...RU.siatki]) m.visible = true; renderer.render(scena, cam); const przed = nowe; for (let i = 0; i < 40; i++) { kadr(kadrGry(U, 1000 + i * 600), i * 37); renderer.render(scena, cam); } assert.equal(nowe, przed); assert.deepEqual(Q.A.zle, []); pu.createRenderPipeline = buduj;
  // ruchome dzielą materiały z nieruchomymi: te same obiekty materiału, więc te same pipeline’y
  const m = (n) => z.siatki.find((q) => q.name === 'RingStocznia:B:zestaw:' + n).material; assert.equal(m('ruchome'), m('bryły')); assert.equal(m('ruchome, próg'), m('bryły, próg'));
});

test('pętla klatki nie śmieci: światła i ślady zero, miejsca najwyżej kilkaset bajtów', async () => {
  const k = kadrGry(U, 9000), w = { ...k.widok, noc: 0 }; let t = 0; const f = () => { t += 1 / 240; RU.klatka(k.oko, t, w); }, ile = await untilSteady(() => allocatedBytes(f, 1000), (v) => v < 1.2e5); assert.ok(ile < 1.2e5, `${ile} bajtów na 1000 klatek`);
});

test('prześwity przez cały okres: budowle, kolejka, gondole, łodzie, statki między sobą', DLUGI, () => {
  const r = spawnSync(process.execPath, [fileURLToPath(new URL('../scripts/miastoB-ruch.mjs', import.meta.url)), '--krok', '1'], { encoding: 'utf8', maxBuffer: 1e8 }); assert.equal(r.status, 0, r.stdout.split('\n').filter((l) => l.startsWith('!!')).join('\n'));
});
