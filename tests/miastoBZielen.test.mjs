// Zieleń i życie Palma Nova bez karty: dzielnica ogrodów przy dawnym mieście (granica, aleje, domy) na obu planetach, meble i palmy promenad, spis ludzi,
// pojazdy bez skoków i zderzeń, listy z oczek wobec wyboru wprost, WGSL w limitach karty, klatka bez śmieci i bez pracy na postoju, obraz z procesora.
import './helpers/bezKarty.mjs';
import { test } from 'node:test';
import { DLUGI } from './helpers/dlugie.mjs';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as T from 'three/webgpu';
import { atrapaGpu } from './helpers/atrapaGpu.mjs';
import { allocatedBytes, untilSteady } from './helpers/alokacje.mjs';
import { daneMiasta } from './helpers/miastoB.mjs';
import { planOrbity21 } from '../src/game/ringStocznia/orbita21.js';
import { odPalacu, zatokaOgrodow } from '../src/game/miastoB/granica.js';
import { utworzUkladB } from '../src/game/miastoB/uklad.js';
import { czytajWarstwe } from '../src/game/miastoB/morzeDane.js';
import { malujPrzejscie } from '../src/game/miastoB/przejscie.js';
import { OS_PROMENADY, naCiagu, wysokoscGruntu } from '../src/game/miastoB/zycie.js';
import { POLA_OSOBY, POZA, W_PORCJI, ZNACZNIK_H } from '../src/game/miastoB/tlum.js';
import { JAZDA, WAGONY, pojazd, skladMiejsca } from '../src/game/miastoB/pojazdyB.js';
import { utworzRameB } from '../src/3d/miastoB/ramaB.js';
import { daneMorza, wczytajLagune, zwolnijDaneMorza } from '../src/3d/miastoB/laguna.js';
import { wczytajZielen } from '../src/3d/miastoB/zielen.js';
import { zajeteMiejsca } from '../src/3d/miastoB/drzewaMorza.js';
import { utworzListyZycia } from '../src/3d/miastoB/zycieListy.js';
import { WARIANT_INSTANCJI } from '../src/3d/rozgrzewka.js';

globalThis.self ??= globalThis; globalThis.fetch = async (u) => { try { return new Response(readFileSync(u)); } catch { return new Response('', { status: 404 }); } };
const HALA = { dlugosc: 1, gruboscBramy: 1, odRingu: 0, polowaObrysu: 1 }, dane = daneMiasta(), uklad = (R) => { const p = planOrbity21({ x: 3e6, y: -2e6, R }, { x: 6.2e7, y: 2.6e7 }, HALA); return utworzUkladB({ orbita: p.orbita, dane: dane.dane, mapy: dane.mapy, osiedla: dane.osiedla, srodekRingu: p.srodek, poczatek: p.srodek }); };
const PLANETY = { Ziemia: 6371000, 'Planeta 21': 5675000 }, swiaty = {};
for (const [n, R] of Object.entries(PLANETY)) { zwolnijDaneMorza(); const U = uklad(R), W = utworzRameB(U); W.slonce.value.set(-.55, .36, .755); const wsp = await daneMorza(), G = wsp.D.mapy.gory.slice(); const O = await wczytajLagune({ uklad: U, W }); swiaty[n] = { U, W, O, wsp, G, P: await wsp.przejscie }; }
const { U, W, wsp, G } = swiaty['Planeta 21'], Z = wsp.zycie, M = wsp.D.mapy, wMapie = (m, x, g) => { const i = Math.round((x - m.x0) / m.krok), j = Math.round((g - m.g0) / m.krok); return i < 0 || j < 0 || i >= m.nx || j >= m.ny ? -1 : j * m.nx + i; };
const zycie = await wczytajZielen({ uklad: U, W, slonce: W.slonce });

test('granica: zieleń wchodzi w dawne ulice zatokami, brzeg nie ma rogów, a przecięty pałac stoi cały', () => {
  for (const [nazwa, { U: u }] of Object.entries(swiaty)) {
    const g = u.granica, brzeg = (t, bok) => { let x = bok < 0 ? -2400 : 39300; for (let i = 0; i < 400 && g.odleglosc(x, t) > 1; i++) x -= bok * Math.max(3, g.odleglosc(x, t) * .7); return x; };
    for (const bok of [-1, 1]) { const w = []; for (let t = 1700; t < 8500; t += 24) w.push(brzeg(t, bok)); const od = Math.max(...w) - Math.min(...w); assert.ok(od > 180 && od < 1100, `bok ${bok}: zatoki ${od | 0} m`); let ostre = 0; for (let i = 3; i + 3 < w.length; i++) if (Math.abs(w[i + 3] - 2 * w[i] + w[i - 3]) > 110) ostre++; assert.ok(ostre < w.length * .06, `bok ${bok}: ${ostre} ostrych miejsc z ${w.length}`); }
    const pal = g.zmiany.filter((q) => q.palac); let ile = 0; for (const q of pal) { if (!q.zostaje) continue; ile++; assert.ok(!g.usuwaPalac(q.x, q.t)); for (let a = -840; a <= 840; a += 60) for (let b = -460; b <= 460; b += 40) if (odPalacu(q.typ, q.obrot, a, b) < -12) assert.ok(g.odleglosc(q.x + a, q.t + b) > -12, `pałac ${q.x}: grunt miasta wchodzi w bryłę (${a}, ${b})`); }
    assert.equal(ile, nazwa === 'Ziemia' ? 2 : 0, `${nazwa}: stoi ${ile} przeciętych pałaców`);      // na Planecie 21 jedyny leży prawie cały w mieście
  }
  assert.equal(zatokaOgrodow(0, -1), 0); assert.equal(zatokaOgrodow(9000, 1), 0);
});

test('dzielnica ogrodów: aleje zaczynają się na dawnej płycie i schodzą ku lagunie, domy nie stoją na jezdni, w wodzie, w dżungli ani w sobie', () => {
  const obrys = { lisc: 25, wydma: 134, pierzeja: 74, fala: 95, posesja: 131, zp: 33 };
  for (const [n, s] of Object.entries(swiaty)) {
    const { P, U: u } = s, m = s.wsp.D.mapy; assert.ok(P.aleje.length >= 18 && P.ulice.length >= 8, `${n}: ${P.aleje.length} alej, ${P.ulice.length} ulic`); assert.ok(P.aleje.filter((a) => a.doszla).length >= 7, `${n}: do promenady doszło ${P.aleje.filter((a) => a.doszla).length}`);
    for (const a of P.aleje) { assert.ok(u.granica.odleglosc(...a.p[0]) > 60, `${n}: aleja zaczyna się ${u.granica.odleglosc(...a.p[0]) | 0} m w głębi`); for (let i = 1; i < a.p.length; i++) { const d = Math.hypot(a.p[i][0] - a.p[i - 1][0], a.p[i][1] - a.p[i - 1][1]); assert.ok(d < 16, `przerwa ${d}`); } }
    const domy = [...P.miejsca].flatMap(([id, t]) => t.map((q) => ({ id, x: q[0], g: q[1], r: Object.entries(obrys).find(([k]) => id.startsWith(k))[1] * q[4] }))); assert.ok(domy.length > 900 && domy.length < 2200, `${n}: ${domy.length} domów`); let zle = 0;
    for (const d of domy) { const k = wMapie(m, d.x, d.g); assert.ok(m.brzeg[k] * .1 > 60, `${n}: ${d.id} przy samej wodzie`); assert.ok(s.G[k] < 90, `${n}: ${d.id} w dżungli`); if (P.odUlicy(d.x, d.g) < d.r * .45) zle++; } assert.ok(zle < domy.length * .02, `${n}: ${zle} domów na jezdni`);
    domy.sort((a, b) => a.x - b.x); let wSobie = 0; for (let i = 0; i < domy.length; i++) for (let j = i + 1; j < domy.length && domy[j].x - domy[i].x < 180; j++) if (Math.hypot(domy[i].x - domy[j].x, domy[i].g - domy[j].g) < (domy[i].r + domy[j].r) * .55) wSobie++; assert.ok(wSobie < 12, `${n}: ${wSobie} par domów w sobie`);
  }
  // bez rozstawienia z dawnego miasta też powstają ulice i wille
  const D0 = { ...M, plac: new Uint8Array(M.nx * M.ny), piasek: new Uint8Array(M.nx * M.ny), gory: G }, P0 = malujPrzejscie(D0, U, []); assert.equal(P0.aleje.length, 0); assert.ok(P0.ulice.length > 6 && P0.miejsca.size > 3);
});

test('promenady: sto kilometrów ciągów, palmy co kilkanaście metrów, nic nie stoi w wodzie, w budowli ani na torze kolejki alejowej', async () => {
  const dl = Z.ciagi.reduce((s, c) => s + c.dl, 0); assert.ok(dl > 80000 && dl < 140000, `${dl | 0} m`); let n = 0; const zaj = await zajeteMiejsca(wsp.D, U), wy = {};
  // szpaler na podłodze „Wiru”: stoi na niej (grunt leży tam 4 m niżej), nie na brzegu i nie w budowli
  const wir = wsp.D.podlogi.find((q) => q.id === 'wir'), naPodlodze = (q) => { const r = Math.hypot(q[0] - wir.s[0], q[1] - wir.s[1]); if (r < 600 || r > 645) return false; let naj = 900, h = NaN; for (let i = 0; i < wir.V.length; i += 4) { const d = (wir.V[i] - q[0]) ** 2 + (wir.V[i + 1] - q[1]) ** 2; if (d < naj) { naj = d; h = wir.V[i + 2]; } } return Math.abs(h - q[2]) < 1e-3; }; let wSzpalerze = 0;
  for (const [id, t] of Z.meble) for (const q of t) { n++; assert.ok(q.slice(0, 5).every(Number.isFinite), id); const L = czytajWarstwe(M, M.brzeg, q[0], q[1]) * .1; assert.ok(L > .5, `${id} w wodzie: ${q[0] | 0}, ${q[1] | 0}, ${L} m`); if (naPodlodze(q)) { wSzpalerze++; continue; } assert.ok(Math.abs(q[2] - wysokoscGruntu(M, q[0], q[1])) < .1, `${id} nie stoi na gruncie`); } assert.ok(wSzpalerze > 80 && wSzpalerze < 260, `szpaler „Wiru”: ${wSzpalerze}`);
  assert.ok(n > 25000 && n < 60000, String(n)); let wBudowli = 0; for (const [id, t] of Z.meble) if (!/zywoplot|lawka|rabata|maszt/.test(id)) for (const q of t) if (zaj[wMapie(M, q[0], q[1])] && !naPodlodze(q)) wBudowli++; assert.ok(wBudowli < 60, `${wBudowli} mebli w obrysie budowli`);
  const blisko = Z.drzewa.filter((d) => d.blisko); assert.ok(blisko.length > 10000 && Z.drzewa.length < 26000, `${blisko.length} / ${Z.drzewa.length}`); for (const d of Z.drzewa) assert.ok(d.wys > 5 && d.wys < 20 && d.gat >= 0 && d.gat < 16);
  // środkiem promenady jedzie kolejka alejowa: na pasach 9,2–11,4 i 12,6–14,8 m nie ma niczego
  const kub = new Map(); for (const [id, t] of Z.meble) for (const q of t) { const k = `${Math.floor(q[0] / 40)},${Math.floor(q[1] / 40)}`; (kub.get(k) ?? kub.set(k, []).get(k)).push([id, q]); } let naTorze = 0, prob = 0;
  for (const c of Z.ciagi.filter((q) => !q.marina && !q.aleja)) for (let s = 30; s < c.dl - 30; s += 7) for (const b of [-1.7, 1.7]) { naCiagu(c, s, b, wy); prob++; for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const [id, q] of kub.get(`${Math.floor(wy.x / 40) + i},${Math.floor(wy.g / 40) + j}`) ?? []) if (Math.hypot(q[0] - wy.x, q[1] - wy.g) < (/truck|stragan/.test(id) ? 2.6 : 1.5)) naTorze++; } assert.ok(prob > 10000 && naTorze < prob * .004, `${naTorze} przeszkód na ${prob} miejsc toru`);
  assert.equal(OS_PROMENADY, 12);
});

test('ludzie: dziesiątki tysięcy osób na swoich miejscach, porcje bez dziur, nikt nie wisi nad wodą', () => {
  // brodzący: oczko sięga 26 m od brzegu, a osoba stoi w nim gdziekolwiek, więc do granicy dochodzi jego przekątna
  const Q = wsp.ludzie, d = Q.dane, poz = [0, 0, 0, 0, 0]; assert.ok(Q.n > 150000 && Q.n < 420000, String(Q.n)); assert.equal(d.length, Q.n * POLA_OSOBY); assert.ok(d.every(Number.isFinite)); let zle = 0, brodzi = 0;
  for (let i = 0; i < Q.n; i++) { const o = i * POLA_OSOBY, p = d[o + 4] % 8, k = wMapie(M, d[o] + U.X0, d[o + 1]); poz[p]++; assert.ok(d[o + 4] / 8 < 16 && d[o + 5] >= 0 && d[o + 5] < 1 && d[o + 7] >= 0 && d[o + 7] < 2 ** 24); if (d[o + 2] > ZNACZNIK_H / 2) continue; const L = M.brzeg[k] * .1; if (p === POZA.tanczy && L < 0) { brodzi++; assert.ok(L > -44 && d[o + 2] < 0, `w wodzie ${L}`); } else if (L < -8) zle++; }
  assert.ok(zle < Q.n * .001, `${zle} osób nad wodą`); assert.ok(brodzi > 500); for (const p of Object.values(POZA)) assert.ok(poz[p] > 2000, `poza ${p}: ${poz[p]}`);
  let razem = 0, od = 0; for (let i = 0; i < Q.porcje.length; i += 6) { assert.equal(Q.porcje[i], od); assert.ok(Q.porcje[i + 1] > 0 && Q.porcje[i + 1] <= W_PORCJI && Q.porcje[i + 5] < 260, `promień ${Q.porcje[i + 5]}`); od += Q.porcje[i + 1]; razem += Q.porcje[i + 1]; } assert.equal(razem, Q.n);
});

test('pojazdy: jadą bez skoków, na końcu trasy zawracają, a składy jednej trasy nigdy się nie stykają', () => {
  const trasy = zycie.trasy, a = new Float64Array(5), b = new Float64Array(5); assert.ok(trasy.length > 40 && trasy.some((t) => t.rodzaj === 0) && trasy.some((t) => t.rodzaj === 1)); const probki = trasy.filter((_, i) => i % 5 === 0);
  for (const T_ of probki) {
    const n = T_.ile, v = JAZDA[T_.rodzaj].v; for (const nr of [0, n >> 1]) for (let t = 0; t < 2 * T_.dl / v + 5; t += 1.7) { pojazd(T_, nr, t, 0, a); pojazd(T_, nr, t + .1, 0, b); const d = Math.hypot(b[0] - a[0], b[1] - a[1]); assert.ok(d < v * .1 * 2.6 + .02, `trasa ${T_.i}, t ${t.toFixed(1)}: krok ${d.toFixed(2)} m`); assert.ok(Math.abs(b[2] - a[2]) < .1 * v * .9, `trasa ${T_.i} w ${a[0] | 0}, ${a[1] | 0}: h ${a[2].toFixed(2)} → ${b[2].toFixed(2)}`); const sk = Math.abs(Math.atan2(Math.sin(b[3] - a[3]), Math.cos(b[3] - a[3]))); assert.ok(sk < .35, `trasa ${T_.i}: obrót ${sk}`); }
    // odległość dwóch sąsiednich miejsc, czoło jednego i ogon drugiego
    if (n > 2) for (let t = 0; t < 400; t += 37) { pojazd(T_, 1, t, 0, a); pojazd(T_, 2, t, WAGONY[3], b); assert.ok(Math.hypot(a[0] - b[0], a[1] - b[1]) > 5, `trasa ${T_.i}: składy ${Math.hypot(a[0] - b[0], a[1] - b[1]).toFixed(1)} m od siebie`); }
  }
  assert.ok(Array.from({ length: 200 }, (_, i) => skladMiejsca(0, 1, i)).some((s) => s?.length === 4));
});

test('listy z oczek dają to samo co przegląd wszystkich rzeczy', () => {
  const E = zycie.egzemplarze, modele = zycie.modele, L1 = utworzListyZycia(modele, E, { najwiecej: 20000 }), jedno = { ...E, oczka: Float64Array.from([0, E.stale, 0, 0, 0, 1e6, 1e6]) }, L2 = utworzListyZycia(modele, jedno, { najwiecej: 20000 }), p = {};
  for (const [x, g, h, f] of [[15760, 157, 50, [.82, -.55, -.15]], [22000, 100, 300, [.9, -.3, -.3]], [27400, 500, 900, [-.7, -.3, -.65]], [2500, 5900, 80, [.1, .99, -.1]]]) { U.rama(x, g, h, p); const l = Math.hypot(...f), w = { przod: f.map((v) => v / l), fov: 50, aspect: 16 / 9 }; for (const Q of [L1, L2]) Q.przebuduj({ x: p.x, y: p.y, z: p.z }, w, 1, 0); assert.equal(L1.L.egzemplarze, L2.L.egzemplarze); assert.equal(L1.L.ileListy, L2.L.ileListy); assert.ok(L1.L.brak === 0 && L1.L.trojkaty === L2.L.trojkaty); assert.deepEqual([...L1.L.lista.subarray(0, L1.L.ileListy)].sort((a, b) => a - b), [...L2.L.lista.subarray(0, L2.L.ileListy)].sort((a, b) => a - b)); }
});

// ── Karta na niby ──
const A = atrapaGpu(), renderer = new T.WebGPURenderer({ canvas: A.kanwa, device: A.device, context: A.kontekst }); await renderer.init(); renderer.highPrecision = true;
const potoki = []; for (const k of ['createRenderPipeline', 'createRenderPipelineAsync']) { const f = A.device[k]; A.device[k] = (d) => { potoki.push(d.label); return f(d); }; }
const kadr = (x, g, h, f = [.82, -.55, -.15]) => { const p = U.rama(x, g, h, {}), l = Math.hypot(...f); return [{ x: p.x, y: p.y, z: p.z, px: x, g, h }, { przod: f.map((v) => v / l), fov: 50, aspect: 16 / 9, wiersze: 1080, gotowe: true, noc: 0 }]; };

test('materiały: limity karty, nazwy, żadnej zmiennej czytanej przed przypisaniem', () => {
  assert.ok(zycie.siatki.length <= 8, String(zycie.siatki.length));
  for (const m of zycie.siatki) {
    const b = renderer.backend.createNodeBuilder(m, renderer); b.scene = new T.Scene(); b.camera = new T.PerspectiveCamera(); b.material = m.material; b.context.material = m.material; b.build(); const n = m.material.name; assert.ok(m.name.startsWith('RingStocznia:B:zielen:'), m.name);
    for (const kod of [b.vertexShader, b.fragmentShader]) {
      assert.ok(!/ring21Gi|latarnie21|mapaMiasta/.test(kod), n + ': plan miasta'); assert.ok(!/\bNaN\b|\bInfinity\b|undefined/.test(kod), n); assert.ok((kod.match(/: texture_\w+</g) || []).length <= 16, n + ': tekstury'); assert.ok((kod.match(/var<storage/g) || []).length <= 8, n + ': bufory');
      const cialo = kod.slice(kod.indexOf('// flow')), zapis = new Set(); for (const q of cialo.matchAll(/\b(nodeVar\d+)\b(\s*=[^=])?/g)) if (!zapis.has(q[1])) { zapis.add(q[1]); assert.ok(q[2], `${n}: ${q[1]} czytana przed przypisaniem`); }
    }
    const g = m.geometry; if (!g.index && Number.isFinite(g.drawRange.count)) assert.ok(g.attributes.position.count >= g.drawRange.count, `${m.name}: za mało wierzchołków`);
  }
});

test('rysunek na atrapie: po rozgrzewce żaden kadr nie tworzy pipeline’u, budżet trzyma, na postoju listy stoją, klatka bez śmieci', async () => {
  const scena = new T.Scene(), grupa = new T.Group(), kam = new T.PerspectiveCamera(50, 16 / 9, 5, 1e6); grupa.add(...zycie.siatki); scena.add(grupa); for (const m of zycie.siatki) { m.visible = true; WARIANT_INSTANCJI.apply(m); } kam.updateMatrixWorld(true); renderer.render(scena, kam); const po = potoki.length; let naj = 0, daleko = 0; assert.ok(po > 0);
  for (const [x, g, h] of [[15760, 157, 50], [16300, 120, 60], [22250, 60, 90], [27000, 300, 120], [2600, 5700, 90], [37400, 2600, 160], [9000, -2160, 1619], [20000, -2160, 1619]]) for (const f of [[.82, -.55, -.15], [-.7, -.6, -.38]]) { const [oko, w] = kadr(x, g, h, f); zycie.klatka(oko, x / 300, w); kam.position.set(oko.x, oko.y, oko.z); kam.lookAt(oko.x + f[0], oko.y + f[1], oko.z + f[2]); kam.updateMatrixWorld(true); renderer.render(scena, kam); if (h < 1000) naj = Math.max(naj, zycie.stan.trojkaty); else daleko = Math.max(daleko, zycie.stan.trojkaty); assert.equal(zycie.stan.brak, 0, `${x}: brak miejsca na liście`); }
  assert.equal(potoki.length, po, 'pipeline w biegu'); assert.deepEqual(A.zle, []); assert.ok(naj < 620000, `z bliska ${naj}`); assert.ok(daleko < 160000, `z kanału ${daleko}`);
  // postój daleko od pojazdów: ani przebudowy, ani wysyłki
  const [oko, w] = kadr(9000, -2160, 1619); zycie.klatka(oko, 10, w); const p0 = zycie.stan.przebudowy; for (let i = 0; i < 200; i++) zycie.klatka(oko, 10 + i / 30, w); assert.equal(zycie.stan.przebudowy, p0, 'na postoju nic się nie przebudowuje');
  const [o2, w2] = kadr(15760, 157, 50); let k = 0; const klatka = () => { o2.x += Math.sin(k) * .4; o2.px += Math.sin(k++) * .4; zycie.klatka(o2, k / 60, w2); }; for (let i = 0; i < 400; i++) klatka(); const bajty = await untilSteady(() => allocatedBytes(klatka, 240) / 240, (b) => b < 4500, { warm: () => { for (let i = 0; i < 300; i++) klatka(); } }); assert.ok(bajty < 4500, `${bajty | 0} B na klatkę`);      // z przebudową list co 0,7 s dla 130 pojazdów
  w2.gotowe = false; zycie.klatka(o2, 1, w2); assert.ok(zycie.siatki.every((m) => !m.visible) && zycie.stan.rysunki === 0); w2.gotowe = true;
});

test('obraz z procesora: palma ma pień i zieloną koronę, na promenadzie widać ludzi, w nocy świecą latarnie; ani jednej nieliczby', DLUGI, async () => {
  const { utworzRysownik } = await import('../scripts/miasto-b/rysownik.mjs'), { cienCialUniforms: C } = await import('../src/3d/slonce/cienCial.js'), R = await utworzRysownik(), g = new T.Group(); g.add(...zycie.siatki.filter((m) => !m.name.endsWith('drzewa')), ...swiaty['Planeta 21'].O.siatki.filter((m) => /grunt/.test(m.name)));
  C.wlaczony.value = 1; C.cialo[0].value.set(0, -5.67e6, 0, 5675000); C.zasieg[0].value.set(1e9, 2e9); C.poswiata.value.set(0, -6.02e6, 0, 5675000); const O = swiaty['Planeta 21'].O;
  const rysuj = async (oko, cel, noc) => { const p = U.rama(...oko, {}), q = U.rama(...cel, {}), cam = new T.PerspectiveCamera(50, 16 / 9, 2, 4e5), d = new T.Vector3(q.x - p.x, q.y - p.y, q.z - p.z).normalize(); cam.up.set(0, 0, 1); cam.position.set(p.x, p.y, p.z); cam.lookAt(q.x, q.y, q.z); cam.updateMatrixWorld(true); W.obrot.value.set(1, 0); W.oko.value.copy(cam.position); W.noc.value = noc; W.czas.value = 7; C.slonce.value.set(...(noc ? [0, -6e7, 0] : [-5e7, 3e7, 0]), 2e5); const o = { x: p.x, y: p.y, z: p.z, px: oko[0], g: oko[1], h: oko[2] }, w = { przod: d.toArray(), fov: 50, aspect: 16 / 9, wiersze: 1080, gotowe: true, noc }; O.klatka(o, 7, w); zycie.klatka(o, 7, w); return R.rysuj({ siatki: [], grupa: g, kamera: cam, szer: 192, wys: 108, watki: 3 }); };
  const dzien = await rysuj([15760, 157, 50], [15960, 330, 20], 0); assert.equal(dzien.stat.nieliczby, 0); let zielen = 0; for (let i = 0; i < dzien.rgb.length; i += 3) if (dzien.rgb[i + 1] > dzien.rgb[i] * 1.5 && dzien.rgb[i + 1] > dzien.rgb[i + 2] * 1.4) zielen++; assert.ok(zielen > 700, `zieleni ${zielen}`);
  const widoczne = (n) => dzien.stat.siatki.find((s) => s.nazwa.endsWith(n))?.widoczne ?? 0; assert.ok(widoczne('rzeczy') > 2000 && widoczne('ludzie, figurki') > 100, JSON.stringify(dzien.stat.siatki.map((s) => [s.nazwa, s.widoczne])));
  const noc = await rysuj([15760, 157, 50], [15960, 330, 20], 1); assert.equal(noc.stat.nieliczby, 0); let jasne = 0, suma = 0, sumaD = 0; for (let i = 0; i < noc.rgb.length; i++) { suma += noc.rgb[i]; sumaD += dzien.rgb[i]; if (noc.rgb[i] > 1) jasne++; } assert.ok(jasne > 20 && suma < sumaD * .75, `świateł ${jasne}, jasność ${suma | 0} wobec ${sumaD | 0}`); g.clear();
});

test('zwolnienie kopii: wierzchołki, ulice, spis ludzi i postacie znikają z pamięci strony, a listy dalej działają', () => {
  const przed = potoki.length, MB = zycie.zwolnij(renderer) / 1e6; assert.ok(MB > 8, `${MB.toFixed(1)} MB`); assert.equal(zycie.zwolnij(renderer), 0); const scena = new T.Scene(), g = new T.Group(), kam = new T.PerspectiveCamera(50, 16 / 9, 5, 1e6); g.add(...zycie.siatki); scena.add(g);
  for (let x = 14000; x < 19000; x += 700) { const [oko, w] = kadr(x, 200, 60); zycie.klatka(oko, x / 90, w); kam.position.set(oko.x, oko.y, oko.z); kam.lookAt(oko.x + 10, oko.y - 6, oko.z - 2); kam.updateMatrixWorld(true); renderer.render(scena, kam); } assert.equal(potoki.length, przed); assert.deepEqual(A.zle, []);
});
