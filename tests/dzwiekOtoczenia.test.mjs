// Dźwięk otoczenia: ton przy mijaniu (Doppler z opóźnienia), głosy przelotu, echo ringu i gruntu, blacha i szkło, przełączniki.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ECHO, PREDKOSC_DZWIEKU, echoKontekstu, miejsceEcha, odpowiedzHali } from '../src/audio/echo3d.js';
import { PRZELOT, krokOpoznienia, mikserPrzelotu, udzialMijania } from '../src/audio/przelot3d.js';
import { BLACHA, BRZMIENIA_BLACH, NAGRANIA_BLACH, OBIJA, ODERWANA, OSIADA, POKLAD, SZKLO_SYPIE, SZYBA, SZYBY, mikserBlach } from '../src/audio/blachy3d.js';
import { PROBKI, potnijNagrania } from '../src/audio/nagraniaZderzen.js';
import { TARAN, UDERZENIE, ZGNIOT } from '../src/audio/kolizje3d.js';
import { BLACHY, SluchBlach } from '../src/gra/dzwiekOtoczenia/blachy.js';
import { modulDzwiekuOtoczenia as M, silnikStatku } from '../src/gra/dzwiekOtoczenia/modul.js';
import { TYP_WN, ZD_WN } from '../src/okrety-szkielet/wnetrznosci/wnetrznosci.js';

const tabela = JSON.parse(readFileSync(new URL('../public/sounds/zderzenia/nagrania.json', import.meta.url), 'utf8'));

/** Atrapa Web Audio: pamięta wartości parametrów, odcinki opóźnienia i źródła. */
function atrapa({ echo = true } = {}) {
  const zrodla = [], rampy = [], P = (v = 1) => ({ value: v, cancelScheduledValues() {}, setValueAtTime(x) { this.value = x; }, setTargetAtTime(x) { this.value = x; }, linearRampToValueAtTime(x, t) { rampy.push([t, x, this]); this.value = x; } });
  const wezel = (o = {}) => ({ cele: [], connect(d) { this.cele.push(d); return d; }, disconnect() { this.cele.length = 0; }, ...o });
  const audio = { currentTime: 0, sampleRate: 8000, state: 'running', destination: { wyjscie: true },
    createGain: () => wezel({ gain: P() }), createStereoPanner: () => wezel({ pan: P(0) }), createWaveShaper: () => wezel(), createDelay: (m) => wezel({ delayTime: P(0), maks: m }), createBiquadFilter: () => wezel({ frequency: P(350), Q: P(1) }),
    createBuffer: (k, n, sr) => { const d = Array.from({ length: k }, () => new Float32Array(n)); return { duration: n / sr, getChannelData: (i) => d[i] }; },
    createBufferSource: () => { const s = wezel({ playbackRate: P(), start(t, od) { this.od = od; zrodla.push(this); }, stop(t) { this.koniec = t; } }); return s; } };
  if (echo) audio.createConvolver = () => wezel();
  return { audio, zrodla, rampy };
}
const cam = () => ({ position: { x: 0, y: -1200, z: 1000 }, prawo: [1, 0, 0], cel: [0, 0, 0] }), ucho = () => ({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0 });

test('ton przy mijaniu: wyżej przed, niżej po, gładko także przy nierównych klatkach i skaczącym zegarze karty', () => {
  const v = 600, bok = 300; let D = null, t = -4, ostatni = null, skok = 0, przed = 0, po = 0, los = 7;
  while (t < 4) {
    los = (los * 16807) % 2147483647; const dt = .011 + .012 * (los / 2147483647), T = t + dt, x = v * T, d = Math.hypot(x, bok), vr = v * x / d;
    D ??= Math.hypot(v * t, bok) / PRZELOT.predkosc; const N = krokOpoznienia(D, d / PRZELOT.predkosc, vr, dt), ton = 1 - (N - D) / dt;
    if (ostatni !== null) skok = Math.max(skok, Math.abs(ton - ostatni)); ostatni = ton; D = N; t = T; if (t < -2) przed = ton; po = ton;
  }
  assert.ok(Math.abs(przed - (1 + v / PRZELOT.predkosc)) < .01, String(przed)); assert.ok(Math.abs(po - (1 - v / PRZELOT.predkosc)) < .01, String(po)); assert.ok(skok < .03, String(skok));
});

test('ton ma granice, opóźnienie nie wychodzi z linii, a okręt lecący równo prawie milczy', () => {
  let D = 1; for (let i = 0; i < 400; i++) { const N = krokOpoznienia(D, 0, -40000, 1 / 60); assert.ok(1 - (N - D) * 60 <= 1 + PRZELOT.zmiana + 1e-9); assert.ok(N >= 0); D = N; } assert.equal(D, 0);
  for (let i = 0; i < 900; i++) D = krokOpoznienia(D, 50, 40000, 1 / 60); assert.equal(D, PRZELOT.opoznienie);
  assert.equal(udzialMijania(0), PRZELOT.rowno); assert.equal(udzialMijania(400), 1); assert.equal(udzialMijania(30000), 0); assert.equal(PRZELOT.predkosc, PREDKOSC_DZWIEKU);
});

test('głosy przelotu: najwyżej osiem najgłośniejszych, każdy z innego miejsca nagrania; zniknięcie statku gasi głos', () => {
  const { audio, zrodla, rampy } = atrapa(), m = mikserPrzelotu(audio, { main: { duration: 10 }, dopalacz: { duration: 8 } }), c = cam(), u = ucho();
  const klatka = (ile, dt = 1 / 60) => { audio.currentTime += dt; for (let i = 0; i < ile; i++) m.zglos(i, -900 + 60 * i, 400 * (i + 1), 0, 500, 0, 0, -1, 0, 0, 1, 1, .8, c, u); m.klatka(audio.currentTime + 100, c, u); };
  klatka(20); assert.equal(m.stat.gra, PRZELOT.glosow); assert.equal(new Set(zrodla.map((s) => s.od)).size, PRZELOT.glosow);
  for (let i = 0; i < 30; i++) klatka(20); assert.equal(zrodla.length, PRZELOT.glosow, 'te same statki nie zaczynają od nowa');
  const L = new Map(); for (const [t, x, p] of rampy) { const o = L.get(p); if (o) { assert.ok(t > o[0], 'odcinki idą naprzód'); assert.ok(Math.abs(x - o[1]) / (t - o[0]) <= PRZELOT.zmiana + 1e-9); } L.set(p, [t, x]); assert.ok(x >= 0 && x <= PRZELOT.opoznienie); }
  for (let i = 0; i < 40; i++) klatka(0); assert.equal(m.stat.gra, 0); assert.ok(zrodla.every((s) => s.koniec > 0));
  for (let i = 0; i < 60; i++) klatka(2); assert.equal(m.stat.gra, 2); m.stop(); assert.equal(m.stat.gra, 0);
});

test('pełna lista źródeł oddaje miejsce najcichszego: najbliższy statek gra, choćby zgłosił się ostatni', () => {
  const { audio } = atrapa(), m = mikserPrzelotu(audio, { main: { duration: 10 } }), c = cam(), u = ucho(); audio.currentTime = 1;
  for (let i = 0; i < 300; i++) m.zglos(i, 0, 3000 + 5 * i, 0, 500, 0, 0, 0, 1, 0, 1, 1, .9, c, u); m.zglos(999, 0, 150, 0, 500, 0, 0, 0, 1, 0, 1, 1, .9, c, u); m.klatka(1, c, u); assert.equal(m.stat.kandydatow, 96); assert.ok(m.klucze().includes(999));
});

test('bliższy i głośniejszy statek zabiera głos, ale dopiero gdy poprzedni zgaśnie', () => {
  const { audio, zrodla } = atrapa(), m = mikserPrzelotu(audio, { main: { duration: 10 } }), c = cam(), u = ucho(), krok = (blisko) => { audio.currentTime += 1 / 60; for (let i = 0; i < PRZELOT.glosow; i++) m.zglos(i, 0, 5000 + 50 * i, 0, 500, 0, 0, 0, 1, 0, 1, 1, .8, c, u); if (blisko) m.zglos(99, 0, 200, 0, 500, 0, 0, 0, 1, 0, 1, 1, .9, c, u); m.klatka(audio.currentTime, c, u); };
  for (let i = 0; i < 5; i++) krok(false); assert.equal(zrodla.length, PRZELOT.glosow); krok(true); assert.equal(zrodla.length, PRZELOT.glosow); assert.equal(zrodla.filter((s) => s.koniec).length, 1); for (let i = 0; i < 8; i++) krok(true); assert.equal(zrodla.length, PRZELOT.glosow + 1);
});

test('echo: próżnia i Luna bez odbić, kanał ringu ma dwie ściany, a nisko nad planetą odbija grunt', () => {
  const out = {}, prawo = [1, 0, 0], ring = { x: 0, y: 0, r: 50000, polowa: 1540, dno: -2700, strop: 2400, krok: 1893, wKanale: 1, ciasno: 0 };
  assert.equal(miejsceEcha({ x: 0, y: 0, z: 0, prawo, ring: null, nad: NaN, powietrze: 0 }, out), null); assert.equal(miejsceEcha({ x: 0, y: 0, z: 0, prawo, ring: null, nad: 100, powietrze: 0 }, out), null);
  const k = miejsceEcha({ x: 50400, y: 0, z: -1100, prawo, ring, nad: NaN, powietrze: 0 }, out); assert.equal(k.a, 1140); assert.equal(k.b, 1940); assert.ok(k.stronaA > .5 && k.stronaB < -.5 && k.hala > .4);
  assert.equal(miejsceEcha({ x: 50400, y: 0, z: 9000, prawo, ring, nad: NaN, powietrze: 0 }, out), null, 'wysoko nad kanałem cisza');
  const g = miejsceEcha({ x: 0, y: 0, z: 0, prawo, ring: null, nad: 200, powietrze: 1 }, out); assert.equal(g.a, 200); assert.ok(g.silaA > .9 && g.hala === 0); assert.equal(miejsceEcha({ x: 0, y: 0, z: 0, prawo, ring: null, nad: 4000, powietrze: 1 }, out), null);
});

test('echo odłącza się w próżni dopiero po wybrzmieniu, a odpowiedź hali gaśnie i jest powtarzalna', () => {
  const { audio } = atrapa(), e = echoKontekstu(audio); assert.equal(e, echoKontekstu(audio)); assert.equal(echoKontekstu(atrapa({ echo: false }).audio), null); assert.equal(e.wejscie.cele.length, 0);
  e.ustaw({ a: 300, b: 900, silaA: 1, silaB: 1, stronaA: .5, stronaB: -.5, hala: 1 }); assert.equal(e.wejscie.cele.length, 1); assert.ok(e.stat.a > e.stat.b && e.stat.a <= ECHO.odbicie && e.stat.hala === ECHO.poglos);
  e.ustaw(null); assert.equal(e.wejscie.cele.length, 1); assert.equal(e.stat.hala, 0); audio.currentTime += ECHO.odlacz + 1; e.ustaw(null); assert.equal(e.wejscie.cele.length, 0);
  const a = odpowiedzHali(8000, 1), b = odpowiedzHali(8000, 1), c = odpowiedzHali(8000, 2), rms = (d, x, y) => Math.sqrt(d.subarray(x, y).reduce((s, q) => s + q * q, 0) / (y - x)); assert.deepEqual(a, b); assert.notDeepEqual(a, c); assert.ok(a.every(Number.isFinite)); assert.ok(rms(a, 0, 2400) > 12 * rms(a, 12000, 16000));
});

test('nagrania: wszystkie brzmienia są w tabeli, cięcie liczy się od kliknięcia mimo opóźnienia dekodera', () => {
  for (const b of BRZMIENIA_BLACH) assert.equal(tabela.nagrania[b.id].length, b.pliki.length, b.id); for (const id of NAGRANIA_BLACH) assert.ok(tabela.nagrania[id], id);
  assert.equal(readFileSync(new URL('../public/sounds/zderzenia/nagrania.ogg', import.meta.url)).toString('latin1', 0, 4), 'OggS'); assert.ok(readFileSync(new URL('../public/sounds/zderzenia/LICENCJA.md', import.meta.url), 'utf8').includes('CC BY 4.0'));
  for (const op of [0, 312]) { const x = new Float32Array(40000); x[4800 + op] = .9; x[20000 + op] = .5; const p = potnijNagrania(x, { znak: 4800, nagrania: { a: [[20000, 10]], b: [[39998, 50]] } }); assert.equal(p.a[0][0], .5); assert.equal(p.b[0].length, 50); }
  assert.throws(() => potnijNagrania(new Float32Array(20000), { znak: 4800, nagrania: {} })); assert.equal(PROBKI, 48000);
});

function sluch() { const L = [], P = []; const s = new SluchBlach({ zagraj: (b, x, y, z, ton, sila) => L.push({ b, x, y, z, ton, sila }), trwa: (...a) => P.push(a) }, () => .5); return { s, wez: () => L.splice(0), petle: () => P.splice(0) }; }
const okret = (o = {}) => ({ id: 1, d: { M: { rozmiar: [10, 40, 90] } }, stan: { zdarzenia: [], rozbicia: [] }, model: { bodies: [{ pos: { x: 0, y: 0, z: 0 }, vel: { x: 100, y: 0, z: 0 } }], doRamy: (x, y, z, o2) => { o2[0] = x; o2[1] = y; o2[2] = z; return o2; }, zRamy: (x, y, z, o2) => { o2[0] = x + 7; o2[1] = y; o2[2] = z; return o2; } }, ...o });

test('uderzenie dokłada blachę w sile uderzenia, taran także pokład i osiadanie po chwili gry', () => {
  const { s, wez } = sluch(); s.czas = 10; s.zderzenie(UDERZENIE, 0, 0, 0, 1, .3); assert.deepEqual(wez().map((q) => q.b), [BLACHA[0]]); s.zderzenie(ZGNIOT, 0, 0, 0, 1, .6); assert.deepEqual(wez().map((q) => q.b), [POKLAD[1]]);
  s.zderzenie(TARAN, 5, 0, 0, 1, .9, 200, 0, 0); assert.deepEqual(wez().map((q) => q.b), [BLACHA[2]]); s.krok({ czas: 10, okrety: [] }); assert.equal(wez().length, 0, 'pauza trzyma resztę');
  s.krok({ czas: 10.2, okrety: [] }); const p = wez(); assert.deepEqual(p.map((q) => q.b), [POKLAD[2]]); assert.ok(p[0].x > 40, 'późniejszy dźwięk leci z okrętem'); s.krok({ czas: 11.5, okrety: [] }); assert.deepEqual(wez().map((q) => q.b), [OSIADA]);
  s.zderzenie(TARAN, 0, 0, 0, 1, 1); wez(); s.reset(); s.krok({ czas: 20, okrety: [] }); assert.equal(wez().length, 0);
});

test('oderwane płyty: brzmienie z rozmiaru, sto naraz to najwyżej pięć dźwięków; szyby pękają i dopiero potem się sypią', () => {
  const { s, wez } = sluch(), ok = okret(); ok.stan.zdarzenia = [{ o: 0, x: 0, y: 0, z: 0 }, { o: 1, x: 0, y: 0, z: 0 }, { o: 2, x: 0, y: 0, z: 0 }]; s.krok({ czas: 1, okrety: [ok] }); assert.deepEqual(wez().map((q) => q.b), ODERWANA);
  ok.stan.zdarzenia = Array.from({ length: 100 }, () => ({ o: 1, x: 0, y: 0, z: 0 })); s.krok({ czas: 1.01, okrety: [ok] }); const w = wez(); assert.equal(w.length, BLACHY.naKrok); assert.ok(w.every((q) => q.sila <= 1)); ok.stan.zdarzenia = [];
  s.krok({ czas: 3, okrety: [ok] }); assert.deepEqual(new Set(wez().map((q) => q.b)), new Set([OBIJA[0], OBIJA[1]]));
  ok.stan.rozbicia = [{ x: 0, y: 0, z: 0 }]; s.krok({ czas: 4, okrety: [ok] }); assert.equal(wez().length, 0, 'odłamek blachy to nie szyba');
  ok.stan.rozbicia = Array.from({ length: 30 }, () => ({ szklo: true, x: 0, y: 0, z: 0 })); s.krok({ czas: 5, okrety: [ok] }); const g = wez(); assert.equal(g.filter((q) => q.b === SZYBA).length, BLACHY.naKrok); assert.equal(g.filter((q) => q.b === SZYBY).length, 1); ok.stan.rozbicia = []; s.krok({ czas: 5.6, okrety: [ok] }); assert.deepEqual(new Set(wez().map((q) => q.b)), new Set(SZKLO_SYPIE));
});

test('syk jedzie z kadłubem i cichnie, dwa najgłośniejsze naraz, a ślizg po gruncie szoruje', () => {
  const { s, petle } = sluch(), ok = okret(), Z = new Float64Array(ZD_WN * 3), oko = { x: 0, y: 0, z: 0 }; for (let i = 0; i < 3; i++) Z.set([TYP_WN.WYRWA, 1, 100 * i, 0, 0, 0, 0, 0, 30], i * ZD_WN);
  const fiz = { czas: 1, okrety: [ok], wnetrznosci: { zdKroku: Z } }; s.krok(fiz); fiz.wnetrznosci.zdKroku = null; s.klatka(fiz, oko); const a = petle(); assert.deepEqual(a.map((q) => q[0]), ['syk1', 'syk2']); assert.equal(a[0][1], 7);
  fiz.czas = 5; s.krok(fiz); s.klatka(fiz, oko); assert.ok(petle()[0][4] < .6 * a[0][4]); fiz.czas = 9; s.krok(fiz); s.klatka(fiz, oko); assert.equal(petle().length, 0); fiz.atmosfera = { naGruncie: true, v: 60 }; fiz.gracz = ok; s.krok(fiz); assert.equal(petle()[0][0], 'grunt');
});

test('mikser blach: uderzenie, pętla zaczyna i kończy, brak pliku nie psuje gry', async () => {
  const { audio, zrodla } = atrapa(), bufory = {}, okno = { fetch: async () => ({ ok: false, status: 404 }) }, ostrz = console.warn; console.warn = () => {}; const m = mikserBlach(audio, bufory, okno); await new Promise((r) => setTimeout(r, 5)); console.warn = ostrz; assert.match(m.stat.blad, /404/);
  const c = cam(); m.dodaj(SZYBA, 0, 0, 0, 1, 1, c); m.klatka(c); assert.equal(zrodla.length, 0); for (const id of NAGRANIA_BLACH) for (let i = 1; i <= 5; i++) bufory[`${id}_${i}`] = { duration: 1 };
  audio.currentTime = 1; m.dodaj(SZYBA, 0, 0, 0, 1, 1, c); m.trwa(2, 0, 0, 0, .8); m.klatka(c); assert.equal(zrodla.length, 2); assert.equal(m.stat.petle, 1); audio.currentTime = 1.1; m.klatka(c); audio.currentTime = 2; m.klatka(c); assert.ok(zrodla.find((q) => q.loop).koniec > 0); m.stop();
});

test('moduł: wpina się bez dźwięku i z dźwiękiem, oba przełączniki działają na żywo, mały statek ma wyższy ton', async () => {
  M.start({}); assert.equal(M.przelot, null); M.poKrokuFizyki({}); M.poKamerze({}, {}); assert.ok(silnikStatku(60).ton > silnikStatku(1700).ton && silnikStatku(60).g < silnikStatku(1700).g);
  const { audio, zrodla } = atrapa(), wpisy = {}, stary = [globalThis.document, globalThis.fetch]; globalThis.document = { hidden: false, addEventListener() {} }; globalThis.fetch = async (url) => ({ ok: !url.includes('zderzenia'), status: 404, arrayBuffer: async () => url }); audio.decodeAudioData = async () => ({ duration: 9 }); const ostrz = console.warn; console.warn = () => {};
  try {
    const c = cam(), obcy = okret({ id: 2, dzialajacy: true, d: { obrys: { x0: -400, x1: 400 }, M: { rozmiar: [] } } }), gracz = okret({ d: { obrys: { x0: -800, x1: 800 }, M: { rozmiar: [] } } }); obcy.model.bodies[0] = { pos: { x: 500, y: 0, z: 0 }, vel: { x: -500, y: 0, z: 0 } }; obcy.model.ramaM = { R: [1, 0, 0, 0, 1, 0, 0, 0, 1] };
    const ctx = { kontekstAudio: () => audio, u: { X: 0, Y: 0 }, S: {}, kam: { cam: c }, fiz: { czas: 1, okrety: [gracz, obcy], gracz }, przelaczniki: { dodaj(w) { wpisy[w.id] = w; return w.domyslna; } }, F: { naZmianeOkretow: [] } };
    M.start(ctx); await new Promise((r) => setTimeout(r, 5)); const klatka = () => { audio.currentTime += 1 / 60; ctx.fiz.czas += 1 / 60; M.poKrokuFizyki(ctx); M.poKamerze(ctx, { cam: c, teraz: audio.currentTime * 1000 }); };
    klatka(); klatka(); assert.equal(M.hak(ctx).stan().przelot.gra, 1, 'sam obcy okręt, nie własny'); assert.equal(zrodla.length, 1);
    ctx.S.pauza = true; klatka(); assert.ok(zrodla[0].koniec > 0); ctx.S.pauza = false; for (let i = 0; i < 40; i++) klatka(); assert.equal(M.hak(ctx).stan().przelot.gra, 1); wpisy.dzwiekPrzelotu.przyZmianie('wyl'); klatka(); assert.equal(M.hak(ctx).stan().przelot.gra, 0); wpisy.dzwiekBlach.przyZmianie('wyl'); ctx.blachy.zderzenie(TARAN, 0, 0, 0, 1, 1); klatka(); assert.equal(M.hak(ctx).stan().blachy.wl, false);
  } finally { [globalThis.document, globalThis.fetch] = stary; console.warn = ostrz; }
});
