// OBWÓD toru szybkiego ruchu: zwrotnica przed miastem B, łuk z przechyłem 90° na prawą burtę, pas powrotny i zjazd przed Bramę miasta A.
// Droga (`obwod21.js`), jazda (`trasa21.js`), okręt w prawdziwej scenie fizyki (`naped/tor.js`), ruch na pasach (`ruch21.js`), wygięcie
// przęseł w obrazie (`luk21.js`).
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { planOrbity21 } from '../src/game/ringStocznia/orbita21.js';
import { wymiaryStoczni } from '../src/game/ringStocznia/ukladStoczni.js';
import { LACZNICA, LACZNICE, RAMIE_PRZESEL } from '../src/game/tor21/lacznice21.js';
import { IGLICA, PRZECHYL, Y_DOLNY, Y_POWROTU, Z_DOLNY } from '../src/game/tor21/obwod21.js';
import { PRZERWA_21 } from '../src/game/tor21/przerwa21.js';
import { PAS_GRACZA, PASY_RUCHU, USTEPOWANIE } from '../src/game/tor21/ruch21.js';
import { PRZESLO_STARTU, RUCH_OBWODU, RUCH_TORU, S_OBWODU, S_POWROTU, Z_TORU, naObwodzie, utworzTrase21 } from '../src/game/tor21/trasa21.js';
import { STALE_MIEJSCA, utworzLuk, wygnijPunkt } from '../src/3d/tor21/luk21.js';
import { MODELE_SZKIELETU, plikiModelu } from '../src/okrety-szkielet/modele.js';
import { daneToru, rozkazToru, zbierzTor } from '../src/okrety-szkielet/naped/tor.js';
import { DT, ScenaSzkieletu, daneModelu } from '../src/okrety-szkielet/scena.js';
import { parsujGlb } from '../src/okrety-szkielet/obraz/glb.js';
import { utworzNapedSceny } from '../src/okrety-szkielet/naped/wpiecie.js';
import { ROZJAZD, krokRozjazdu, opisRozjazdu, utworzStanRozjazdu, utworzZnak } from '../src/gra/tor/rozjazd.js';

const DEG = Math.PI / 180, dl = Math.hypot, M = wymiaryStoczni(undefined, 'C');
const plan = (R, x = 0, y = 0) => planOrbity21({ R, x, y }, { x: 1.5e8, y: 9.5e6, R: 7e6 }, M);
const PLANETY = [['Planeta 21', 5675000], ['Ziemia', 6371000]];

test('łącznice mają w Blenderze (lacznice.py) te same liczby co w grze', () => {
  const t = readFileSync('scripts/blender/tor21/koncepcje/trasa/lacznice.py', 'utf8'), L = LACZNICA; assert.ok(t.includes(`LACZNICE = (${LACZNICE.join(', ')})`) && t.includes(`RAMIE_PRZESEL = ${RAMIE_PRZESEL}`));
  assert.deepEqual(/^RAMIE, PROSTO, BOK, GORA, NAD = (.+)$/m.exec(t)[1].split(', ').map(Number), [L.ramie, L.prosto, L.bok, L.gora, L.nad]);
});

test('obwód zgadza się z rachunkiem z Blendera (obwod.py), więc szyny leżą pod okrętem', () => {
  const O = utworzTrase21(plan(5675000).orbita, { rozjazdy: true }).obwod;      // R ringu 6025 km jak w scenach Blendera
  for (const [w, ma] of [[O.L1, 285148.4818], [O.L2, 188639.2635], [O.uPowrotu, 725787.7453]]) assert.ok(Math.abs(w - ma) < .01, `${w} zamiast ${ma}`);
});

for (const [nazwa, R] of PLANETY) {
  const o = plan(R).orbita, T = utworzTrase21(o, { rozjazdy: true }), O = T.obwod, wy = {};

  test(`${nazwa}: droga jest gładka, zaczyna się na pasie głównym, kończy pas powrotny i zjazd nad kanałem miasta A`, () => {
    const p = O.poza(0, 0, 0, {}), q = T.poza(T.sRozjazdu, 0, 0, {});
    assert.ok(dl(p.x - q.x, p.y - q.y, p.z - q.z) < 1e-3 && Math.abs(p.kurs - q.kurs) < 1e-9 && p.przechyl === 0);
    const w = O.poza(O.uPowrotu, 0, 0, {}); assert.ok(Math.abs(dl(w.x, w.y) - o.r - Y_POWROTU) < .01 && Math.abs(w.z - Z_TORU) < 1e-3 && Math.abs(w.przechyl) < 1e-6);
    const k = O.poza(O.koniec, 0, 0, {}); assert.ok(Math.abs(k.z) < 1 && Math.abs(k.kat) < 1e-3 && Math.abs(O.naRing(O.koniec) - T.sA - 9000) < 1, 'zjazd kończy się na wysokości kanału, 9 km przed Bramą');
    const krok = 36000 / 240, a = O.poza(0, 0, 0, {}), b = {}; let tempo = 0, skok = 0, najnizej = 0, pion = 0, poprz = null, przech = 0;
    for (let u = krok; u < O.koniec; u += krok) {
      O.poza(u, 0, 0, b); const d = [b.x - a.x, b.y - a.y, b.z - a.z], l = dl(...d), m = (a.kurs + b.kurs) / 2, n = (a.kat + b.kat) / 2;
      assert.ok(Math.abs(l / krok - 1) < 1e-6, `droga w ${u}`); assert.ok((d[0] * Math.cos(m) * Math.cos(n) + d[1] * Math.sin(m) * Math.cos(n) + d[2] * Math.sin(n)) / l > 1 - 1e-9, `dziób wzdłuż drogi w ${u}`);
      const t = [b.kurs - a.kurs, b.kat - a.kat, b.przechyl - a.przechyl].map((v) => v * 240); tempo = Math.max(tempo, Math.abs(t[2])); if (poprz) skok = Math.max(skok, ...t.map((v, i) => Math.abs(v - poprz[i]))); poprz = t;
      najnizej = Math.min(najnizej, dl(b.x, b.y) - o.r); pion = Math.max(pion, Math.abs(b.kat)); przech = Math.max(przech, b.przechyl); Object.assign(a, b);
    }
    assert.ok(Math.abs(przech - PRZECHYL * DEG) < 1e-6, 'pełne 90° na prawą burtę'); assert.ok(tempo < 60 * DEG && skok < 1.2 * DEG, `obrót ${tempo / DEG}°/s, skok tempa ${skok / DEG}`);
    assert.ok(najnizej > -185000 && pion < 9 * DEG, `${najnizej}`);
  });

  test(`${nazwa}: przechył kładzie okręt na prawą burtę, a planeta wchodzi nad głowę`, () => {
    const u = O.uProstuje / 2 + 20000, p = O.poza(u, 0, 0, {}), g = O.poza(u, 0, 100, {}), l = O.poza(u, 100, 0, {}), r = dl(p.x, p.y);
    const gora = [(g.x - p.x) / 100, (g.y - p.y) / 100, (g.z - p.z) / 100], lewo = [(l.x - p.x) / 100, (l.y - p.y) / 100, (l.z - p.z) / 100], przod = [Math.cos(p.kurs), Math.sin(p.kurs)];
    assert.ok(Math.abs(dl(...gora) - 1) < 1e-6 && lewo[2] > .99, 'lewa burta patrzy w górę, więc okręt leży na prawej');
    // góra okrętu patrzy w prawo od kierunku jazdy: tam, dokąd skręca tor
    assert.ok(gora[0] * przod[1] - gora[1] * przod[0] > .99);
    const w = O.poza(60000, 0, 100, {}), v = O.poza(60000, 0, 0, {}); assert.ok(-((w.x - v.x) * v.x + (w.y - v.y) * v.y) / dl(v.x, v.y) / 100 > .7, 'na początku łuku góra okrętu pochyla się ku planecie'); assert.ok(r < o.r);
  });

  test(`${nazwa}: szyna obwodu mija pasy od planety z zapasem, a iglica opuszczona chowa się w szynie głównej`, () => {
    for (let u = 0; u < 90000; u += 500) {
      O.poza(u, 0, 0, wy); const bok = dl(wy.x, wy.y) - o.r, h = wy.z - Z_TORU, pol = 524 * Math.cos(wy.przechyl) + 846 * Math.sin(wy.przechyl), dol = 846 * Math.cos(wy.przechyl) + 524 * Math.sin(wy.przechyl);
      for (const [y, z, szer, gora] of [[-1550, 0, 300, 300], [-2200, 0, 300, 300], [Y_POWROTU, 0, 1000, 700], [-5150, -1450, 300, 300]]) if (Math.abs(bok - y) < szer + pol) assert.ok(h - dol > z + gora, `nad pasem ${y} w ${u}: ${h - dol}`);
      if (u < IGLICA) { O.poza(u, 0, 0, wy, 0); assert.ok(Math.abs(dl(wy.x, wy.y) - o.r) < 1e-3 && Math.abs(wy.z - Z_TORU) < 1e-6 && wy.przechyl === 0); }
    }
    assert.ok(Math.abs(dl(O.poza(IGLICA, 0, 0, wy).x, wy.y) - o.r) >= 1000, 'koniec iglicy stoi już obok skrajni pasa głównego');
  });

  test(`${nazwa}: jazda — z wyborem „prosto” obwodem przed Bramę miasta A, z wyborem „zjazd” do Korony, na zwrotnicy ta sama prędkość`, () => {
    const jedz = (wybor) => { const st = { s: T.sStart, v: 0, wybor }, sl = []; let t = 0; while (!T.krok(st, 1 / 60) && t < 200) { t += 1 / 60; sl.push([t, st.s, st.v]); } return { st, t, sl }; };
    const a = jedz('prosto'), b = jedz('zjazd'), na = (q) => q.sl.find(([, s]) => s >= T.sRozjazdu);
    assert.ok(naObwodzie(a.st.s) && a.st.s === T.koniecJazdy(a.st.s) && b.st.s === T.sKorony && a.st.v === RUCH_TORU.koniec && b.st.v === RUCH_TORU.koniec);
    assert.ok(a.t > 54 && a.t < 66, `obwód ${a.t}`); assert.ok(b.t > 46 && b.t < 53, `do miasta B ${b.t}`);
    assert.ok(Math.abs(na(a)[2] - RUCH_OBWODU.rozjazd) < 400 && na(a)[2] === na(b)[2], 'kierunek można zmieniać do samej zwrotnicy bez szarpnięcia');
    let hamuje = 0, pcha = 0, luk = 0; for (let i = 1; i < a.sl.length; i++) { const p = (a.sl[i][2] - a.sl[i - 1][2]) * 60; hamuje = Math.min(hamuje, p); pcha = Math.max(pcha, p); if (naObwodzie(a.sl[i][1]) && a.sl[i][1] - S_OBWODU < O.uProstuje) luk = Math.max(luk, a.sl[i][2]); }
    assert.ok(hamuje > -40000 && pcha <= 22001 && luk <= RUCH_OBWODU.rozjazd + 1, `${hamuje} ${pcha} ${luk}`); assert.ok(Math.max(...a.sl.filter(([, s]) => naObwodzie(s)).map((q) => q[2])) > 89000, 'na pasie powrotnym znowu 90 km/s');
    // bez pierwszeństwa tempem ruchu
    const st = { s: 300 * o.krok, v: 45000, wybor: 'prosto', priorytet: false }; for (let i = 0; i < 300; i++) { T.krok(st, 1 / 60); assert.ok(st.v < T.ruch.predkosc('wewnetrzny', st.s) + 1500); }
  });

  test(`${nazwa}: miejsca na obwodzie znają swój punkt ringu`, () => {
    assert.ok(Math.abs(T.sRingu(S_OBWODU + O.uPowrotu) - O.sPowrotu) < 50); assert.equal(T.sRingu(123456), 123456);
    assert.ok(T.przeslo(S_OBWODU + O.koniec) === 164 && T.przeslo(S_OBWODU) === 800); T.os(S_OBWODU + 200000, wy); assert.ok(Number.isFinite(wy.z) && Number.isFinite(wy.kat));
  });

  test(`${nazwa}: statki na pasach jadą płynnie, nie wpadają na siebie i ustępują graczowi`, () => {
    for (const [pas, P] of Object.entries(T.ruch.pasy)) {
      const zb = (t, a, b) => { const w = []; T.ruch.pojazdy(pas, t, a, b, (s, r, i, v, u) => w.push({ s, r, i, v, u })); return w.sort((x, y) => x.s - y.s); }, dlugi = P.wielki ? 2400 : 950, a = P.od * o.krok, b = P.do * o.krok; let ile = 0;
      for (let t = 0; t < 60; t += 7.3) {
        const w = zb(t, a, b); ile += w.length; for (let i = 1; i < w.length; i++) assert.ok(w[i].s - w[i - 1].s > dlugi, `${pas}: odstęp ${w[i].s - w[i - 1].s}`);
        const s0 = w[w.length >> 1], po = zb(t + 1 / 60, a, b).find((q) => q.i === s0.i && Math.abs(q.s - s0.s) < 3000); assert.ok(po && Math.abs((po.s - s0.s) * 60 - P.zwrot * s0.v) < 400, `${pas}: ${(po?.s - s0.s) * 60} i ${s0.v}`);
      }
      assert.ok(ile / 9 > (P.wielki ? 25 : 28), `${pas}: tylko ${ile / 9} statków`);
    }
    const Z = T.ruch.zjechal, s = 400 * o.krok; assert.ok(T.ruch.pasy.wewnetrzny.slot.some((q) => q.ustepuje));
    assert.equal(Z(s, USTEPOWANIE.zaczyna + 1), 0); assert.equal(Z(s, USTEPOWANIE.wolny - 1), 1); assert.equal(Z(s, 0), 1); assert.equal(Z(s, -USTEPOWANIE.wrocil - 1), 0); assert.equal(Z(s, 5000, false), 0, 'bez pierwszeństwa nikt nie zjeżdża');
    assert.equal(Z(PAS_GRACZA.od * o.krok, 1e6), 1); assert.equal(Z(PAS_GRACZA.do * o.krok, 1e6), 1); assert.equal(Z(s, NaN), 0);
  });

  test(`${nazwa}: łącznice odchodzą z dolnego pasa do dworców i wracają, a statki jadą nimi bez skoku`, () => {
    const Q = T.lacznice, R = Q.R, K = o.krok, w = (s) => { R[0] = s; return [Q.gdzie(), ...R.slice(1)]; }; assert.equal(Q.srodki.length, LACZNICE.length);
    for (const [i, c] of Q.srodki.entries()) {
      const a = w(c); assert.equal(a[0], i); assert.ok(Math.abs(a[1] - (Y_DOLNY + LACZNICA.bok)) < 1e-6 && Math.abs(a[2] - (Z_DOLNY + LACZNICA.gora)) < 1e-6 && a[3] === 0);
      const kon = (LACZNICA.ramie + LACZNICA.prosto) * K; assert.equal(w(c - kon - 1)[0], -1); assert.equal(w(c + kon + 1)[0], -1); assert.ok(RAMIE_PRZESEL + .5 >= LACZNICA.ramie + LACZNICA.prosto);
      let p = w(c - kon - 500); for (let s = c - kon; s < c + kon + 500; s += 500) { const q = w(s); assert.ok(Math.abs(q[1] - p[1] - (q[3] + p[3]) * 250) < .5 && Math.abs(q[2] - p[2] - (q[4] + p[4]) * 250) < 3, `skok w ${s}`); assert.ok(Math.abs(q[3]) < .25 && Math.abs(q[3] - p[3]) < .009, `ostro w ${s}`); p = q; }
      // cały rozjazd mieści się między miastami i z dala od szyny obwodu, która schodzi na pas powrotny
      assert.ok(c - kon > PRZERWA_21.od * K + 3e4 && c + kon < T.obwod.sPowrotu - 4e4, `łącznica ${i}`);
    }
    const L = utworzLuk({ trasa: T, opis: { obwod: { luk: Array.from({ length: 384 }, () => ['wiraz-szyna']), zjazd: [['wiraz-szyna']], lacznice: LACZNICE.map((srodek) => ({ srodek, przesla: Array.from({ length: 2 * RAMIE_PRZESEL + 1 }, () => ['wiraz-szyna']) })) } }, czesci: new Map([['wiraz-szyna', { id: 'wiraz-szyna', rodzaj: 'szyny', pudlo: [-946, -500, -900, 946, 500, 50], dodatki: { fala: [0, 3] } }]]) }), E = L.elementy.slice(L.odLacznic), p = [0, 0, 0], q = [0, 0, 0];
    assert.equal(E.length, LACZNICE.length * (2 * RAMIE_PRZESEL + 1)); assert.ok(E.every((e) => e.lacznica >= 0 && !e.iglica));
    for (let i = 1; i < E.length; i++) if (E[i].lacznica === E[i - 1].lacznica) { wygnijPunkt(E[i - 1], [946 * E[i - 1].skala, 200, -300], p); wygnijPunkt(E[i], [-946 * E[i].skala, 200, -300], q); assert.ok(dl(...p.map((v, k) => v - q[k])) < 2.2, `styk łącznicy ${i}: ${dl(...p.map((v, k) => v - q[k]))}`); }
    assert.ok(T.ruch.pasy.dolny.slot.filter((q) => q.zjezdza).length >= 5); assert.equal(utworzTrase21(o, {}).lacznice, null);
  });

  test(`${nazwa}: wygięte przęsła schodzą się i leżą na drodze, po której jedzie okręt`, () => {
    const czesci = new Map([['wiraz-szyna', { id: 'wiraz-szyna', rodzaj: 'szyny', pudlo: [-946, -452, -846, 946, 527, -466], dodatki: { fala: [0, 3] } }], ['zjazd-slup', { id: 'zjazd-slup', pudlo: [-200, -400, 0, 200, 400, 1000] }]]);
    const L = utworzLuk({ trasa: T, opis: { obwod: { luk: Array.from({ length: 384 }, () => ['wiraz-szyna']), zjazd: [['wiraz-szyna']], podpora: { czesc: 'zjazd-slup', gora: 735, dol: -1000, najnizszy: 150 } } }, czesci }), p = [0, 0, 0], q = [0, 0, 0]; let naj = 0, styk = 0;
    assert.ok(L.elementy.length > 430 && L.bufor.length === 8 * (STALE_MIEJSCA + L.elementy.length) && L.slupy.length > 15);
    const P = T.powrot, mosty = L.elementy.filter((e) => e.most), obwod = L.elementy.filter((e) => !e.most); let najM = 0, stykM = 0;
    for (const e of obwod) for (const x of [-946, -500, 300, 946]) for (const [y, z] of [[0, 0], [500, -600], [-450, -500]]) {
      const X = x * e.skala; wygnijPunkt(e, [X, y, z], p); const u = Math.max(0, e.u + X); if (e.u < O.koniec) O.poza(Math.min(O.koniec, u), y, z, wy); else if (y || z) continue; else { O.pozaPustej(e.u + x, z, wy); assert.ok(dl(p[0] - wy.x, p[1] - wy.y, p[2] - wy.z) < 3, 'przęsło za końcem leży na szynie, z zakładką do 3 m'); continue; } naj = Math.max(naj, dl(p[0] - wy.x, p[1] - wy.y, p[2] - wy.z));
    }
    // za końcem drogi szyna biegnie dalej i opada: tam staje pusta platforma
    const zaKoncem = L.elementy.filter((e) => e.u > O.koniec); assert.equal(zaKoncem.length, 2); O.poza(O.koniec, 0, 0, wy); const z0 = wy.z, x0 = wy.x, y0 = wy.y; O.pozaPustej(O.koniec + 2 * o.krok, 0, wy); assert.ok(z0 - wy.z > 450 && z0 - wy.z < 550 && Math.abs(wy.kat) < 1e-3, 'opada o ' + (z0 - wy.z));
    // portal pasów przy Bramie: usta 3,9 km przed krawędzią miasta A, więc szyna kończy się co najmniej kilometr wcześniej
    assert.ok(9000 - dl(wy.x - x0, wy.y - y0) > 3910 + 1000, `do portalu Bramy ${9000 - dl(wy.x - x0, wy.y - y0) - 3910} m`);
    const luk = obwod.filter((e) => !e.zjazd); for (let i = 1; i < luk.length; i++) for (const [y, z] of [[500, -600], [-450, -500]]) { wygnijPunkt(luk[i - 1], [946 * luk[i - 1].skala, y, z], p); wygnijPunkt(luk[i], [-946 * luk[i].skala, y, z], q); styk = Math.max(styk, dl(...p.map((v, k) => v - q[k]))); }
    assert.ok(naj < 1.2, `odejście od drogi ${naj} m`); assert.ok(styk < 2.2, `uskok na styku ${styk} m`);
    // most powrotu z miasta B: przęsła leżą osią X w stronę rosnącej drogi ringu, tak jak szyny obu pasów, z którymi się stykają
    assert.equal(mosty.length, L.ileMostu); assert.ok(L.iglicaMostu(1) && mosty.some((e) => e.ruchoma) && mosty.some((e) => !e.ruchoma));
    for (const e of mosty) for (const x of [-946, -300, 500, 946]) for (const [y, z] of [[0, 0], [500, -600], [-450, -500]]) { const X = x * e.skala; wygnijPunkt(e, [X, y, z], p); P.poza(e.w - x * e.dlugosc, y, z, wy); najM = Math.max(najM, dl(p[0] - wy.x, p[1] - wy.y, p[2] - wy.z)); }
    for (let i = 1; i < mosty.length; i++) for (const [y, z] of [[500, -600], [-450, -500]]) { wygnijPunkt(mosty[i - 1], [-946 * mosty[i - 1].skala, y, z], p); wygnijPunkt(mosty[i], [946 * mosty[i].skala, y, z], q); stykM = Math.max(stykM, dl(...p.map((v, k) => v - q[k]))); }
    assert.ok(najM < 3.5 && stykM < 3, `most: od drogi ${najM.toFixed(2)} m, uskok ${stykM.toFixed(2)} m`); assert.ok(L.iglicaMostu(0)); for (const e of mosty) if (e.ruchoma) assert.ok(Math.abs(e.z - Z_TORU) < 1e-6 && Math.abs(e.roll) < 1e-9);
    assert.ok(L.iglica(0) && !L.iglica(0)); const e = L.elementy[5]; assert.ok(Math.abs(e.z - Z_TORU) < 1e-6 && e.roll === 0 && Math.abs(dl(e.x, e.y) - o.r) < 1e-3); assert.ok(L.iglica(1));
  });
}

test('bez rozjazdów: dwa pasy ze stałym tempem i dawną gęstością, start „na obwodzie” wraca do wyrzutni', () => {
  const T = utworzTrase21(plan(6371000).orbita, { start: 100150 }), n = (k) => { let i = 0; T.ruch.pojazdy(k, 50, 300 * T.o.krok, 300 * T.o.krok + 960000, () => i++); return i; };
  assert.deepEqual(Object.keys(T.ruch.pasy), ['wewnetrzny', 'zewnetrzny']); assert.ok(Math.abs(n('wewnetrzny') - 64) < 4 && Math.abs(n('zewnetrzny') - 32) < 4, `${n('wewnetrzny')} i ${n('zewnetrzny')} statków na 960 km`);
  for (const [k, v] of [['wewnetrzny', 25500], ['zewnetrzny', 28000]]) for (const p of [170, 500, 900]) assert.ok(Math.abs(T.ruch.predkosc(k, p * T.o.krok) - v) < 1e-6);
  assert.ok(T.ruch.pasy.wewnetrzny.slot.every((q) => !q.ustepuje)); assert.equal(T.sStart, 158.4672 * T.o.krok); assert.ok(Number.isFinite(T.czasPrzejazdu()));
});

test('zwrotnica w obrazie: iglica leży w położeniu „do miasta”, nie rusza się pod okrętem, a z postoju platforma czeka, aż stanie', () => {
  const T = utworzTrase21(plan(6371000).orbita, { rozjazdy: true }), Q = utworzStanRozjazdu(), dt = 1 / 60, st = { trzyma: true, s: T.sRozjazdu - 3000, v: 0, wybor: 'zjazd' }, kroki = (ile, q = st) => { for (let i = 0; i < ile; i++) krokRozjazdu(Q, q, T, dt, false); return Q.iglica; };
  assert.deepEqual([Q.iglica, Q.wybor], [0, 'zjazd']); assert.equal(kroki(300, null), 0, 'bez platformy leży'); kroki(1); assert.ok(!Q.zablokowany && !Q.czekaj);
  for (const [kierunek, polozenie] of [['prosto', 1], ['zjazd', 0], ['prosto', 1]]) {      // E w obie strony
    st.wybor = krokRozjazdu(Q, st, T, dt, true); assert.equal(st.wybor, kierunek); assert.equal(krokRozjazdu(Q, st, T, dt, true), null, 'trzymany klawisz nie przełącza drugi raz'); kroki(1); assert.ok(Q.czekaj, 'W czeka na iglicę');
    let n = 0; while (Q.czekaj && n++ < 600) kroki(1); assert.ok(Q.iglica === polozenie && Math.abs(n * dt - ROZJAZD.ruch) < .1);
  }
  // zatrzymanie na iglicy: w obie strony zostaje tak, jak stała, a opada dopiero, gdy okręt zejdzie z platformy
  st.s = S_OBWODU + 20000; assert.equal(kroki(1200), 1); assert.equal(kroki(300, { trzyma: false }), 0); st.wybor = 'zjazd'; for (const m of [20000, IGLICA + 5000]) { st.s = T.sRozjazdu + m; assert.equal(kroki(1200), 0); }
  // w drodze z miasta B zwrotnicy nie ma: E nic nie robi, a iglica leży
  const z = { trzyma: true, s: S_POWROTU + 5000, v: 9000, wybor: 'prosto' }; assert.equal(kroki(300, z), 0); assert.equal(krokRozjazdu(Q, z, T, dt, true), null); assert.ok(Q.zablokowany && Q.widac === 0);
  // mała prędkość i pełny napęd: wybór blokuje się, zanim zabraknie czasu na iglicę
  const w = { trzyma: true, s: T.sRozjazdu - 120000, v: 2000, wybor: 'prosto' }, P = utworzStanRozjazdu(); let ostatni = NaN; while (w.s < T.sRozjazdu && !naObwodzie(w.s)) { const e = krokRozjazdu(P, w, T, dt, P.zablokowany && !P.klawisz); if (!P.zablokowany) ostatni = 0; else { ostatni += dt; assert.equal(e, null, 'po blokadzie E nic nie robi'); } T.krok(w, dt); } assert.ok(ostatni >= ROZJAZD.ruch, `od blokady do zwrotnicy ${ostatni} s`);
  assert.ok(naObwodzie(w.s), 'wybrany powrót prowadzi na obwód');
});

test('tablica przed zwrotnicą mówi, dokąd prowadzi każda droga i co zrobi E', () => {
  const Q = utworzStanRozjazdu(), wy = {}; Q.widac = 1; Q.zostalo = 6.2;
  assert.deepEqual({ ...opisRozjazdu(Q, wy) }, { widac: 1, id: 'rozjazd', zjazd: true, sekundy: 7, uwaga: 'E  zawróć do miasta' }); Q.zlecony = 'prosto'; assert.equal(opisRozjazdu(Q, wy).uwaga, 'E  jedź do Palma Nova'); assert.equal(wy.zjazd, false);
  Q.zablokowany = true; assert.equal(opisRozjazdu(Q, wy).uwaga, 'wracasz do miasta'); Q.zlecony = null; assert.equal(opisRozjazdu(Q, wy).uwaga, 'jedziesz do Palma Nova');
  const element = () => ({ style: {}, klasy: {}, classList: { toggle(k, v) { this.w = v; } }, textContent: '', czesci: {}, querySelector(s) { return (this.czesci[s] ??= element()); }, appendChild() {} }), znak = utworzZnak({ createElement: element, body: element() });
  const plyta = (k) => znak.el.innerHTML.match(new RegExp(`data-k="${k}">.*?<b class="nazwa">(.*?)</b><small>(.*?)</small>`)).slice(1); assert.deepEqual([plyta('zjazd'), plyta('prosto')], [['Palma Nova', 'jedziesz dalej, prosto'], ['Powrót', 'do miasta, z którego jedziesz']]);
  znak.pokaz(wy); const swieci = (k) => znak.el.czesci[`[data-k=${k}]`].classList.w; assert.deepEqual([swieci('zjazd'), swieci('prosto')], [true, false]); assert.match(znak.el.czesci['.uwaga'].textContent, /jedziesz do Palma Nova/);
});

// ── Prawdziwa scena fizyki ──
const plik = (u) => { const b = readFileSync(`.${u}`); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length); }, json = (u) => JSON.parse(readFileSync(`.${u}`, 'utf8'));
let atlas = null;
function modelAtlasa() {
  if (atlas) return atlas; const k = 'atlas', p = plikiModelu(k), rz = existsSync(`.${p.rzadki.szkielet}`) ? { sj: json(p.rzadki.szkielet), pj: json(p.rzadki.plyty) } : null;
  return (atlas = daneModelu(json(p.szkielet), json(p.plyty), parsujGlb(plik(p.glb)), { uklad: MODELE_SZKIELETU[k].uklad, klucz: k, nazwa: MODELE_SZKIELETU[k].nazwa, rzadki: rz }));
}
function naTorze(start, kierunek) {
  const sc = new ScenaSzkieletu({ atlas: modelAtlasa() }, { szkielet: 'rzadki', masy: 'gra', zgniot: 'wgryzanie', trybKukiel: 'dzialajace', zderzenia: 'kruche', gracz: 'atlas', kukly: [] });
  sc.wnetrznosci.ustaw(true); sc.ustawTarcze(true); sc.naped = utworzNapedSceny(sc);
  const p = plan(6371000, 1.2e8, 3e7), a = p.orbita.kat - .2, d = daneToru(p.orbita, p.srodek, { X: p.srodek.x + p.orbita.r * Math.cos(a), Y: p.srodek.y + p.orbita.r * Math.sin(a) }, start, 0, true);
  assert.ok(rozkazToru(sc, 'trasa', d).ok && rozkazToru(sc, 'start').ok && rozkazToru(sc, 'jedz').ok); if (kierunek) assert.equal(rozkazToru(sc, 'kierunek', kierunek).wybor, kierunek);
  return { sc, d, T: utworzTrase21(d, { start, rozjazdy: true }), tor: sc.tor };
}

test('okręt w scenie fizyki: cały obwód dokładnie na osi, przechył 90°, puszczenie przed Bramą bez szarpnięcia', () => {
  const { sc, d, T, tor } = naTorze(780, 'prosto'), wy = {}; let blad = 0, obrot = 0, przech = 0, v0 = 0, przysp = 0, n = 0;
  while (tor.trzyma && n++ < 80 * 60) {
    sc.krok(); if (!tor.trzyma) break;
    const r = sc.gracz.model.ramaM, R = r.R, c = sc.gracz.d.com, z = [0, 3, 6].map((q, i) => r.o[i] - R[q] * c[0] - R[q + 1] * c[1] - R[q + 2] * c[2]); T.poza(tor.s, 0, 0, wy);
    blad = Math.max(blad, dl(z[0] - wy.x - d.x, z[1] - wy.y - d.y, z[2] - wy.z - d.z)); obrot = Math.max(obrot, Math.abs(R[0] - Math.cos(wy.kurs) * Math.cos(wy.kat)), Math.abs(R[6] - Math.sin(wy.kat)), Math.abs(R[7] - Math.cos(wy.kat) * Math.sin(wy.przechyl)));
    przech = Math.max(przech, Math.atan2(R[7], R[8])); const w = sc.gracz.model.bodies[0].vel, v = dl(w.x, w.y, w.z); if (n > 2) przysp = Math.max(przysp, Math.abs(v - v0) / DT); v0 = v;
  }
  assert.ok(blad < 1e-3 && obrot < 1e-6, `na osi ${blad} m, obrót ${obrot}`); assert.ok(Math.abs(przech - Math.PI / 2) < 1e-3, `przechył ${przech / DEG}`); assert.ok(przysp < 42000, `przyspieszenie ${przysp}`);
  assert.ok(naObwodzie(tor.s) && Math.abs(v0 - 500) < 60, `puszczony z ${v0} m/s`);
  const b = sc.gracz.model.bodies[0]; for (let i = 0; i < 240; i++) { const va = dl(b.vel.x, b.vel.y, b.vel.z); sc.krok(); assert.ok(Math.abs(dl(b.vel.x, b.vel.y, b.vel.z) - va) < 2, 'bez szarpnięcia po puszczeniu'); }
  assert.ok(Math.abs(b.pos.z) < 60, `zostaje na wysokości kanału: ${b.pos.z}`);
});

test('okręt w scenie fizyki: bez wyboru jedzie do miasta B, a rozkaz „kierunek” wybiera obwód, S i W na łuku zatrzymują i ruszają okręt położony na burcie', () => {
  const a = naTorze(790); for (let i = 0; i < 60 * 8; i++) a.sc.krok(); assert.ok(!naObwodzie(a.tor.s) && a.tor.s > a.T.sRozjazdu && a.tor.wybor === 'zjazd');
  const b = naTorze(790, 'prosto'); while (!(naObwodzie(b.tor.s) && b.tor.s - S_OBWODU > 150000)) b.sc.krok(); assert.ok(rozkazToru(b.sc, 'przerwij').ok); for (let i = 0; i < 60 * 9; i++) b.sc.krok();
  assert.ok(b.tor.trzyma && b.tor.v === 0 && b.tor.stan === 'czeka', `stoi na łuku: ${b.tor.stan} ${b.tor.v}`); assert.equal(rozkazToru(b.sc, 'przerwij').ok, false, 'nad planetą uchwyty trzymają'); assert.ok(rozkazToru(b.sc, 'jedz').ok); for (let i = 0; i < 120; i++) b.sc.krok(); assert.ok(b.tor.v > 5000);
});

test('okręt w scenie fizyki: S tuż przed zwrotnicą nie gubi obwodu, start dokładnie na zwrotnicy też nie, a pierwszeństwo można podać przed wejściem', () => {
  for (const start of [797.6, 800]) {
    const { sc, tor, T } = naTorze(start, 'prosto'); let n = 0; if (start < 800) while (tor.s < T.sRozjazdu - 900) sc.krok(); if (start < 800) rozkazToru(sc, 'przerwij'); while (n++ < 60 * 12 && (tor.v > 0 || n < 5)) { sc.krok(); if (start === 800 && n === 40) rozkazToru(sc, 'przerwij'); }
    assert.ok(tor.trzyma && naObwodzie(tor.s) && tor.s > S_OBWODU, `start ${start}: ${tor.s}`);
  }
  const { sc, d } = naTorze(400); rozkazToru(sc, 'przerwij'); for (let i = 0; i < 60; i++) sc.krok(); assert.ok(rozkazToru(sc, 'trasa', null).ok && rozkazToru(sc, 'trasa', d).ok && rozkazToru(sc, 'gracz', { wojskowy: 0 }).ok && rozkazToru(sc, 'start').ok); assert.equal(sc.tor.priorytet, false, 'cywilny jedzie tempem ruchu');
  const wolno = sc.tor.zostalo; rozkazToru(sc, 'priorytet', true); assert.ok(sc.tor.zostalo < wolno - .5, `z pierwszeństwem ${sc.tor.zostalo} s, bez ${wolno} s`);
});

test('kierunek na platformie w mieście A: bez wyboru Palma Nova, zmiana w obie strony ze zmianą czasu, F9 wraca do Palma Nova, a pusta platforma też tam jedzie', () => {
  const { sc, tor, T } = naTorze(PRZESLO_STARTU), kier = (k) => { assert.equal(rozkazToru(sc, 'kierunek', k).wybor, k); assert.equal(zbierzTor(tor).wybor, k); return tor.zostalo; };
  assert.equal(tor.wybor, 'zjazd'); assert.ok(rozkazToru(sc, 'start').ok); const petla = kier('prosto'), miasto = kier('zjazd'); assert.ok(petla > miasto + 5, `powrót ${petla} s, Palma Nova ${miasto} s`); kier('prosto'); assert.ok(rozkazToru(sc, 'start').ok); assert.equal(tor.wybor, 'zjazd');
  // puszczenie jeszcze w kanale: pusta platforma nie zawraca obwodem przy opuszczonej iglicy
  kier('prosto'); rozkazToru(sc, 'jedz'); while (tor.v < 200) sc.krok(); rozkazToru(sc, 'przerwij'); while (tor.v > 0) sc.krok(); assert.ok(T.wKanale(tor.s) && rozkazToru(sc, 'przerwij').ok); let n = 0; while (!tor.pusta && n++ < 60 * 12) sc.krok(); assert.equal(tor.pusta?.wybor, 'zjazd');
});

test('koniec obwodu: okręt schodzi z platformy przed Bramą włączony, a pusta platforma staje na końcu szyny i tam zostaje', () => {
  const { sc } = naTorze(1e5 + 860), t = sc.tor, O = t.T.obwod, konca = t.T.koniecJazdy(t.T.sStart); assert.ok(t.T.sStart > 1e6 && konca - t.T.sStart < 8e5, `start ${konca - t.T.sStart} m przed końcem`);
  assert.ok(rozkazToru(sc, 'jedz').ok); let n = 0; while (t.trzyma && n++ < 90 * 60) sc.krok();
  assert.ok(!t.trzyma && t.pusta && Math.abs(t.pusta.s - konca) < 60, 'puszczony na końcu obwodu'); let v0 = t.pusta.v; for (let i = 0; i < 60 * 60; i++) { sc.krok(); assert.ok(t.pusta.v <= v0 + 1e-9 && v0 - t.pusta.v < 2.5, 'hamuje łagodnie'); v0 = t.pusta.v; }
  const w = {}; O.pozaPustej(t.pusta.s - konca + O.koniec, 0, w); assert.ok(t.pusta.v < 1 && t.pusta.s > konca + 2700 && t.pusta.s < konca + 2810, `stoi ${t.pusta.s - konca} m za końcem`); assert.ok(t.pusta.uchwyt === 1);
});
