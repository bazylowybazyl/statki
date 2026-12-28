// Co czuć i słychać przy zderzeniu w ringu: wstrząs w rigu kamery, który nie przestawia celownika, wybór nagrań i pętla ocierania, szczątki rozbitego statku.
import { test } from 'node:test';
import { DLUGI } from './helpers/dlugie.mjs';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { scenaAudio } from './helpers/dzwiekWalki.mjs';
import { CAMERA_HIT, cameraHitPx, createCameraHitShake, noteCameraHit, noteCameraRub, stepCameraHitShake } from '../src/game/cameraRig.js';
import { krokKamery, promienEkranu, rzutNaEkran, utworzKamere } from '../src/gra/kamera.js';
import { Odczucia } from '../src/gra/kolizje/odczucia.js';
import { utworzDzwiekKolizji } from '../src/gra/kolizje/dzwiekKolizji.js';
import { mikserKolizji, PETLA_OTARCIA, PLIKI_KOLIZJI, ROZBITY_DUZY, ROZBITY_MALY, TARAN, UDERZENIE, ZGNIOT } from '../src/audio/kolizje3d.js';
import { rozrzucSzczatki } from '../src/gra/ruchRingu/szczatki.js';
import { TYP_RINGU, ZD_RINGU } from '../src/okrety-szkielet/ring/stan.js';
import { STYK_ODCZUCIA, ZD_STYKU, migawkaStykow, zastosujStyki, zbierzStykiOkretow } from '../src/okrety-szkielet/fizyka/zdarzeniaStyku.js';
import { saDaneOkretow, scenaAi } from './helpers/aiScena.mjs';
import { zbierzKrok } from '../src/okrety-szkielet/migawka.js';
import { TYP_RUCHU } from '../src/game/ringStocznia/ruchRingu21.js';

const ATLAS = 8e5, CUSTOS = 1e4;

test('wstrząs: rośnie z prędkością i masą, nie sumuje się, ma sufit i gaśnie do dokładnego zera', () => {
  assert.equal(cameraHitPx(3, ATLAS), 0); assert.ok(cameraHitPx(60, ATLAS) > 3 && cameraHitPx(60, ATLAS) < 8); assert.ok(cameraHitPx(500, ATLAS) > 12 && cameraHitPx(5000, ATLAS) <= CAMERA_HIT.hitPx); assert.ok(cameraHitPx(200, CUSTOS) < .6 * cameraHitPx(200, ATLAS));
  const s = createCameraHitShake(); for (let i = 0; i < 20; i++) noteCameraHit(s, 460, ATLAS);
  let maks = 0, t = 0; for (; t < 5 && (t === 0 || s.x !== 0 || s.y !== 0); t += 1 / 60) { stepCameraHitShake(s, 1 / 60); maks = Math.max(maks, Math.abs(s.x), Math.abs(s.y)); }
  assert.ok(maks > 5 && maks <= CAMERA_HIT.hitPx, String(maks)); assert.ok(t > .5 && t < 3.5, String(t)); assert.equal(s.x, 0); assert.equal(s.y, 0);
  // ciągłe otarcie drży lekko, dopóki trwa
  let naj = 0, ile = 0; for (let i = 0; i < 240; i++) { if (i % 6 === 0) noteCameraRub(s, 500); stepCameraHitShake(s, 1 / 60); naj = Math.max(naj, Math.abs(s.x), Math.abs(s.y)); if (i > 30 && s.amp > 1) ile++; }
  assert.ok(naj <= CAMERA_HIT.rubPx && ile > 200, `${naj} ${ile}`); for (let i = 0; i < 120; i++) stepCameraHitShake(s, 1 / 60); assert.equal(s.x, 0);
});

test('wstrząs rusza obrazem o najwyżej kilkanaście px, a promień kursora i celownik zostają na miejscu', () => {
  const we = { dt: 1 / 60, u: { X: 1e6, Y: -2e6 }, poza: [100, 200, -1100], v: [0, 0] }, a = utworzKamere(), b = utworzKamere(); let ruch = 0; const punkt = [1e6 + 900, -2e6 - 400, -1100];
  noteCameraHit(b.wstrzas, 460, ATLAS);
  for (let i = 0; i < 40; i++) {
    const ca = krokKamery(a, we), cb = krokKamery(b, we), p = rzutNaEkran(ca, we.u.X + 100, we.u.Y + 200, -1100), q = rzutNaEkran(cb, we.u.X + 100, we.u.Y + 200, -1100); ruch = Math.max(ruch, Math.hypot(p.x - q.x, p.y - q.y));
    const ra = promienEkranu(a, 1200, 300), rb = promienEkranu(b, 1200, 300); for (let k = 0; k < 3; k++) { assert.ok(Math.abs(ra.o[k] - rb.o[k]) < 1e-6); assert.ok(Math.abs(ra.d[k] - rb.d[k]) < 1e-12); }
    // celownik: punkt sceny z doliczonym wstrząsem (hak `walka.punktCelowania`) rysuje się tam, gdzie bez wstrząsu
    const ca2 = rzutNaEkran(ca, ...punkt), cb2 = rzutNaEkran(cb, ...punkt.map((v, k) => v + cb.wstrzas[k])); assert.ok(Math.hypot(ca2.x - cb2.x, ca2.y - cb2.y) < 1e-3);
  }
  assert.ok(ruch > 3 && ruch < 1.5 * CAMERA_HIT.hitPx, String(ruch));
  for (let i = 0; i < 300; i++) { krokKamery(a, we); krokKamery(b, we); } assert.deepEqual(a.cam.position, b.cam.position); assert.deepEqual(b.cam.wstrzas, [0, 0, 0]);
});

const okret = (id, mass) => ({ id, model: { bodies: [{ mass }] } });
const sciana = (...L) => { const Z = new Float64Array(L.length * ZD_RINGU); L.forEach((q, i) => { Z[i * ZD_RINGU + 1] = q.typ ?? TYP_RINGU.UDAR; Z[i * ZD_RINGU + 2] = q.id ?? 1; Z[i * ZD_RINGU + 12] = q.v; Z[i * ZD_RINGU + 13] = q.slizg ?? 0; }); return Z; };
const statek = (o) => ({ rodzaj: 'styk', typ: TYP_RUCHU.FRACHTOWIEC, klucz: 7, x: 0, y: 0, z: 0, cx: 0, cy: 0, cz: 0, vx: 0, vy: 200, vz: 0, dl: 508, kurs: 0, predkosc: 300, okret: 1, ...o });
function sluchacz() { const L = []; return { L, zagraj: (b, x, y, z, ton, sila) => L.push(['gra', b, sila]), szarpnij: (dv) => L.push(['kadr', dv]), ociera: (s, x, y, z, sila) => L.push(['trze', s, sila]), wez() { return L.splice(0); } }; }

test('odczucia: uderzenie brzmi raz, dalszy zgniot osobno, otarcie bez uderzeń, a obcy okręt nie rusza kadru gracza', () => {
  const s = sluchacz(), O = new Odczucia(s), g = okret(1, ATLAS), fiz = { czas: 1, gracz: g, okrety: [g, okret(2, CUSTOS)], zdarzeniaRingu: sciana({ v: 450 }) };
  O.krok(fiz); assert.deepEqual(s.wez().map((q) => q[1]), [450, TARAN]);
  // długi zgniot: taran ma rwanie blach w nagraniu, więc osobny dźwięk zgniotu dopiero po nim
  let zg = 0; for (let i = 1; i <= 15; i++) { fiz.czas = 1 + i * .1; fiz.zdarzeniaRingu = sciana({ v: 300 }); O.krok(fiz); const q = s.wez().map((r) => r[1]); assert.equal(q[0], 300); if (q[1] === ZGNIOT) zg++; } assert.equal(zg, 1);
  fiz.czas = 2.6; fiz.zdarzeniaRingu = sciana({ v: 40 }); O.krok(fiz); assert.deepEqual(s.wez().map((q) => q[1]), [40]);
  fiz.czas = 4; fiz.zdarzeniaRingu = sciana({ v: 40 }); O.krok(fiz); assert.deepEqual(s.wez().map((q) => q[1]), [40, UDERZENIE]);
  fiz.czas = 6; fiz.zdarzeniaRingu = sciana({ v: 3, slizg: 480, typ: TYP_RINGU.TARCIE }); O.krok(fiz); const t = s.wez(); assert.deepEqual(t.map((q) => q[0]), ['kadr', 'trze']); assert.ok(t[1][2] > .3 && t[1][2] < .7);
  fiz.czas = 8; fiz.zdarzeniaRingu = sciana({ id: 2, v: 200, slizg: 400 }, { typ: TYP_RINGU.POCISK, id: -1, v: 900 }); O.krok(fiz); const u = s.wez(); assert.deepEqual(u.map((q) => q[1]), [TARAN]); assert.ok(u[0][2] < 1);
  fiz.zdarzeniaRingu = null; O.krok(fiz); assert.equal(s.wez().length, 0);
});

test('odczucia: prom ledwo rusza Atlasem, frachtowiec mocniej, a okręt o wadze frachtowca czuje połowę zderzenia', () => {
  const s = sluchacz(), O = new Odczucia(s), fiz = { czas: 1, gracz: okret(1, ATLAS), okrety: [], zdarzeniaRingu: null, ruchRingu: { zdarzenia: [statek({ rodzaj: 'rozbicie', typ: TYP_RUCHU.PROM, dl: 64 })] } };
  O.krok(fiz); let L = s.wez(); assert.ok(L[0][1] < 1); assert.deepEqual(L.slice(1).map((q) => q[1]), [ROZBITY_MALY]);
  fiz.czas = 2; fiz.ruchRingu.zdarzenia = [statek({ rodzaj: 'rozbicie' })]; O.krok(fiz); L = s.wez(); assert.ok(L[0][1] > 10 && L[0][1] < 30); assert.deepEqual(L.slice(1).map((q) => q[1]), [ROZBITY_DUZY, TARAN]);
  fiz.gracz = okret(1, 5e4); fiz.czas = 9; fiz.ruchRingu.zdarzenia = [statek()]; O.krok(fiz); L = s.wez(); assert.ok(Math.abs(L[0][1] - 150) < 5);
  // platforma na szynie stoi jak ściana
  fiz.czas = 20; fiz.ruchRingu.zdarzenia = [statek({ typ: -1, klucz: -1 })]; O.krok(fiz); assert.equal(s.wez()[0][1], 300);
});

const styk = (...L) => { const Z = new Float64Array(L.length * ZD_STYKU); L.forEach((q, i) => Z.set([i + 1, q.a ?? 1, q.b ?? 2, 0, 0, 0, q.v, q.slizg ?? 0, q.mA ?? ATLAS, q.mB ?? 5e4], i * ZD_STYKU)); return Z; };
test('odczucia: taran brzmi raz na parę, długie tarcie to sama pętla, a gracz szarpie się o tyle, ile sam stracił', () => {
  const s = sluchacz(), O = new Odczucia(s), fiz = { czas: 1, gracz: okret(1, ATLAS), okrety: [], zdarzeniaRingu: null, zdarzeniaStyku: styk({ v: 400 }) };
  O.krok(fiz); let L = s.wez(); assert.deepEqual(L.map((q) => q[0]), ['kadr', 'gra']); assert.ok(Math.abs(L[0][1] - 400 * 5e4 / 8.5e5) < 1e-6); assert.equal(L[1][1], TARAN);
  // ten sam styk w odwrotnej kolejności pary, gracz jest tym lżejszym
  fiz.gracz = okret(2, 5e4); fiz.czas = 5; fiz.zdarzeniaStyku = styk({ v: 400 }); O.krok(fiz); L = s.wez(); assert.ok(Math.abs(L[0][1] - 400 * 8e5 / 8.5e5) < 1e-6);
  // dziesięć sekund tarcia z podskokami do 30 m/s: jedno uderzenie na początku, potem tylko pętla
  let gra = 0, trze = 0; for (let i = 0; i < 100; i++) { fiz.czas = 20 + i * .1; fiz.zdarzeniaStyku = styk({ v: i === 0 ? 40 : i % 7 ? 2 : 30, slizg: 200 }); O.krok(fiz); for (const q of s.wez()) { if (q[0] === 'gra') gra++; if (q[0] === 'trze') trze++; } } assert.equal(gra, 1); assert.equal(trze, 100);
  // zderzenie dwóch obcych okrętów słychać, ale kadr gracza stoi
  fiz.czas = 60; fiz.zdarzeniaStyku = styk({ a: 7, b: 9, v: 150, slizg: 300, mA: CUSTOS }); O.krok(fiz); L = s.wez(); assert.deepEqual(L.map((q) => q[0]), ['gra']); assert.equal(L[0][1], UDERZENIE);
});

test('rdzeń: para daje jeden rekord na 0,1 s, mocniejsze uderzenie od razu, okręt prowadzony milczy, a lustro nie powtarza', () => {
  const p = { A: { id: 3 }, B: { id: 4 }, styk: { odcz: new Float64Array([50, 20, 1, 2, 3, 10, 20]), zdT: -1e9, zdV: 0 } }, sc = { pary: [p], czas: 1 };
  assert.equal(zbierzStykiOkretow(sc, null), 1); const Z = migawkaStykow(sc); assert.deepEqual([...Z.slice(1)], [3, 4, 1, 2, 3, 50, 20, 10, 20]);
  sc.czas = 1.05; assert.equal(zbierzStykiOkretow(sc, null), 0); p.styk.odcz[0] = 50 * STYK_ODCZUCIA.mocniej + 1; assert.equal(zbierzStykiOkretow(sc, null), 1); sc.czas = 2; assert.equal(zbierzStykiOkretow(sc, p.B), 0);
  p.styk.odcz[0] = 1; p.styk.odcz[1] = 5; assert.equal(zbierzStykiOkretow(sc, null), 0); p.styk.odcz[1] = 90; assert.equal(zbierzStykiOkretow(sc, null), 1); p.styk.odcz[0] = -1; sc.czas = 3; assert.equal(zbierzStykiOkretow(sc, null), 0); assert.equal(migawkaStykow(sc), null);
  const l = {}; zastosujStyki(l, Z); assert.equal(l.zdarzeniaStyku.length, ZD_STYKU); zastosujStyki(l, Z); assert.equal(l.zdarzeniaStyku, null);
});

test('prawdziwy taran w fizyce: Atlas w pancernik Marsa daje w migawce jeden rekord na parę i jeden mocny huk', saDaneOkretow ? DLUGI : { skip: 'brak danych okrętów' }, async () => {
  const sc = await scenaAi('atlas', ['pancernik-mars']), g = sc.gracz, s = sluchacz(), O = new Odczucia(s), R = []; sc.kukly[0].ustawPoze(2200, 0, 0, Math.PI / 2, 0, 0, 0);
  g.ustawPoze(0, 0, 0, 0, 400, 0, 0); for (const n in sc.wejscie) sc.wejscie[n] = n === 'naprzod';
  for (let i = 0; i < 420; i++) {
    sc.krok(); const Z = zbierzKrok(sc, 1 / 60).styki; if (!Z) continue; assert.equal(Z.length, ZD_STYKU);
    R.push(Z[6]); assert.ok(Z[1] === g.id ? Z[8] > Z[9] : Z[9] > Z[8], 'masy przy swoich okrętach'); O.krok({ czas: sc.czas, gracz: g, okrety: sc.okrety, zdarzeniaStyku: Z });
  }
  const v = Math.max(...R), L = s.wez(), kadr = Math.max(...L.filter((q) => q[0] === 'kadr').map((q) => q[1])); assert.ok(v > 300 && v < 650, `${v}`); assert.ok(kadr > 5 && kadr < .3 * v, `Atlas traci mało: ${kadr}`); assert.equal(L.filter((q) => q[1] === TARAN).length, 1);
});

test('dźwięk: wszystkie nagrania są w paczce, uderzenie gra w swoim miejscu, a ocieranie to jedna pętla, która sama cichnie', async () => {
  for (const p of PLIKI_KOLIZJI) assert.ok(existsSync(new URL('../public/sounds/' + p + (p.endsWith('.mp3') ? '' : '.flac'), import.meta.url)), p);
  const { m, ctx, cam, fiz, audio, zrodla } = await scenaAudio(utworzDzwiekKolizji, PLIKI_KOLIZJI), klatka = (dt = 1 / 60) => { audio.currentTime += dt; fiz.czas += dt; m.klatka(cam); };
  assert.equal(ctx.przelaczniki.w.id, 'glosnoscKolizji'); fiz.czas = 5; for (let i = 0; i <= PLIKI_KOLIZJI.length; i++) klatka();
  m.zagraj(TARAN, 400, 0, 0, 1, 1); klatka(); assert.equal(zrodla.length, 1); assert.ok(zrodla[0].buffer.id.startsWith('taran_') && zrodla[0].wyjscie.pan.value > 0);
  for (let i = 0; i < 60; i++) { if (i % 6 === 0) m.ociera(-300, 0, 0, .6); klatka(); }
  const P = zrodla.filter((q) => q.loop); assert.equal(P.length, 1); assert.ok(PETLA_OTARCIA.includes(P[0].buffer.id)); assert.equal(P[0].koniec, undefined); assert.ok(P[0].wyjscie.pan.value < 0);
  for (let i = 0; i < 60; i++) klatka(); assert.ok(P[0].koniec > 0, 'pętla kończy się po otarciu');
  m.ociera(0, 0, 0, 1); klatka(); assert.equal(zrodla.filter((q) => q.loop).length, 2); m.reset(); assert.ok(zrodla.at(-1).koniec > 0); const n = zrodla.length; ctx.S.pauza = true; m.ociera(0, 0, 0, 1); klatka(); m.zagraj(TARAN, 0, 0, 0, 1, 1); klatka(); assert.equal(zrodla.length, n);
});

test('surowe MP3 dostają poziom swojej kategorii, pętla traci szew, a nagrania dział zostają bez zmian', () => {
  const sr = 8000, param = () => ({ value: 1, cancelScheduledValues() {}, setTargetAtTime() {}, setValueAtTime() {} }), wezel = () => ({ gain: param(), pan: param(), connect: (d) => d }), zrodla = [];
  const bufor = (n, a) => { const K = [new Float32Array(n), new Float32Array(n)]; for (let i = 200; i < n - 200; i++) K[0][i] = K[1][i] = a * Math.sin(i * .7); return { numberOfChannels: 2, length: n, sampleRate: sr, duration: n / sr, getChannelData: (i) => K[i] }; };
  const audio = { currentTime: 1, destination: {}, createWaveShaper: wezel, createGain: wezel, createStereoPanner: wezel, createBuffer: (_, n) => bufor(n, 0), createBufferSource: () => { const z = { playbackRate: param(), connect: (d) => d, start() { zrodla.push(z); }, stop() {} }; return z; } };
  const surowe = Object.fromEntries(PLIKI_KOLIZJI.map((p) => [p, bufor(6 * sr, .01)])), M = mikserKolizji(audio, surowe), cam = { position: { x: 0, y: 0, z: 0 }, prawo: [1, 0, 0] }; M.stat.wczytano = PLIKI_KOLIZJI.length;
  for (let i = 0; i < PLIKI_KOLIZJI.length; i++) M.klatka(cam); const szczyt = (b) => b.getChannelData(0).reduce((a, v) => Math.max(a, Math.abs(v)), 0);
  assert.ok(szczyt(surowe['ai/taran_1.mp3']) > .05, 'cichy plik podbity do poziomu kategorii'); assert.ok(Math.abs(szczyt(surowe['dziala/rozpad']) - .01) < 1e-4);
  M.trzyj(0, 0, 0, 1); M.klatka(cam); const P = zrodla[0].buffer, d = P.getChannelData(0); assert.ok(zrodla[0].loop && P.length < 6 * sr - 400, 'bez ciszy z kodera na końcach'); assert.ok(Math.abs(d[0] - d[P.length - 1]) < .6 * szczyt(P));
});

test('szczątki: duży statek zostawia kawałki wzdłuż kadłuba z połową swojej prędkości, mały kilka, a bez puli nic', () => {
  const L = [], pula = new Proxy({}, { get: (_, k) => (...a) => { if (k === 'begin') L.push({ n: a[1] }); else L.at(-1)[k] = a; return pula; } }), u = { X: 1000, Y: 500 };
  const ile = rozrzucSzczatki(u, statek({ kurs: 0 }), false, pula); assert.ok(ile >= 16 && ile <= 40); const x = L.map((q) => q.at[0]); assert.ok(Math.max(...x) - Math.min(...x) > 300); assert.ok(L.every((q) => q.s0[1] <= 40 && q.life[0] >= 5));
  L.length = 0; assert.ok(rozrzucSzczatki(u, statek({ typ: TYP_RUCHU.PROM, dl: 64 }), true, pula) <= 8); assert.equal(rozrzucSzczatki(u, statek(), false, null), 0);
});
