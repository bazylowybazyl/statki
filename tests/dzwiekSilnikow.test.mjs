import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { zbierzKrok } from '../src/okrety-szkielet/migawka.js';
import { odtwarzaczSilnikow, PLIKI_SILNIKOW } from '../src/audio/silnikiAtlasa.js';
import { tlumienieSilnika } from '../src/audio/przestrzenSilnikow.js';
import { utworzDzwiekNapedu } from '../src/gra/naped/dzwiekNapedu.js';
import { POZA_FLOAT } from '../src/okrety-szkielet/plyty/mocowania.js';
import { createShipPower, powerDownShip, powerUpShip, stepShipPower, SHIP_POWER_TUNE } from '../src/game/shipPower.js';
import {
  createEngineIgnition, igniteEngine, shutdownEngine, stepEngineIgnition, engineIgnitionDuration, ENGINE_IGNITION_TUNE
} from '../src/game/engineIgnition.js';

test('Ścieżki silników mają po dwa kanały i zapas na przesunięcie startu każdej pętli', () => {
  const czas = {
    wlaczenie: SHIP_POWER_TUNE.startupTime, wylaczenie: SHIP_POWER_TUNE.shutdownTime,
    zaplonMain: engineIgnitionDuration(), gaszenieMain: ENGINE_IGNITION_TUNE.shutdownTime
  };
  for (const id of PLIKI_SILNIKOW) {
    const b = readFileSync(new URL(`../public/sounds/silniki/${id}.flac`, import.meta.url));
    assert.equal(b.toString('ascii', 0, 4), 'fLaC');
    const info = b.readBigUInt64BE(18);
    assert.equal(Number(info >> 41n & 7n) + 1, 2);
    assert.equal(Number(info >> 44n), 44100);
    const sekundy = Number(info & 0xfffffffffn) / 44100;
    assert.ok(sekundy > (['main', 'dopalacz', 'bok', 'gora', 'dol', 'reaktor', 'jalowy'].includes(id) ? 4 : 0.1));
    if (czas[id]) assert.ok(Math.abs(sekundy - czas[id]) < 1 / 44100, id);
  }
});

test('Migawka niesie moc sprawnych silników i zeruje stary ciąg w skoku i po zniszczeniu', () => {
  const sc = {
    gracz: {}, okrety: [], pary: [], taran: { aktywny: false, pos: [0, 0, 0], v: [0, 0] },
    sterDysz: { obrot: 1 }, lot: { ciag: 0.5, ciagGlowny: 1, naped: { rpm: 0.8 }, dopalacz: true },
    naped: { wyj: { kinematyka: false }, migawka() {} }
  };
  const ster = () => zbierzKrok(sc, 1 / 60).sterDysz;
  assert.deepEqual(ster(), { obrot: 1, glowny: 0.5, obroty: 0.8, dopalacz: true, hamowanie: 0, rewers: 0, wstecz: 0 });
  sc.naped.wyj.kinematyka = true;
  assert.equal(ster().glowny, 0);
  sc.naped.wyj.kinematyka = false;
  sc.gracz.zniszczony = true;
  assert.equal(ster().glowny, 0);
  assert.equal(ster().dopalacz, false);
});

function proba() {
  const zrodla = [];
  const parametr = () => ({ value: 1, setTargetAtTime(v) { this.value = v; }, setValueAtTime(v) { this.value = v; } });
  function connect(n) { this.cel = n; return n; }
  const audio = {
    currentTime: 0, destination: {},
    createGain: () => ({ connect, gain: parametr() }),
    createStereoPanner: () => ({ connect, pan: parametr() }),
    createBufferSource: () => ({
      connect, playbackRate: parametr(),
      start(t, od) { this.od = od; zrodla.push(this); },
      stop(t) { this.koniec = t; }
    })
  };
  const bufory = Object.fromEntries(PLIKI_SILNIKOW.map(id => [id, { id, duration: 10 }]));
  const poza = new Float32Array(POZA_FLOAT * 2);
  for (const i of [0, POZA_FLOAT]) poza[i] = poza[i + 5] = poza[i + 10] = 1;
  const widok = {
    cam: { position: { x: 0, y: 0, z: 400 }, prawo: [1, 0, 0] },
    u: { X: 0, Y: 0 }, rama: { pos: [0, 0, 0], R: [0, -1, 0, 1, 0, 0, 0, 0, 1] },
    okret: { stan: { stan: [0, 0], poza }, d: { obrys: { x0: -800, x1: 800 } } },
    silniki: { n: 1, o: [0], w: [1], x: [-800], y: [0], z: [0] }
  };
  const odtwarzacz = odtwarzaczSilnikow(audio, bufory);
  const gra = { ...odtwarzacz, klatka: (ster, dysze) => odtwarzacz.klatka(ster, dysze, widok) };
  return { gra, audio, zrodla, widok, starty: () => zrodla.map(z => z.buffer.id) };
}

function probaZasilania(wl = true) {
  const p = proba(), ok = p.widok.okret;
  ok.shipPower = createShipPower(wl);
  ok.engineIgn = createEngineIgnition(wl);
  p.widok.rdzen = { x: 0, y: -290, z: 0 };
  function krok(dt, ster = {}) {
    p.audio.currentTime += dt;
    stepShipPower(ok, dt);
    stepEngineIgnition(ok, dt);
    p.gra.klatka(ster);
  }
  return { ...p, ok, krok };
}

test('Bez sterowania słychać rdzeń i rufę w osobnych miejscach, raz na cały postój', () => {
  const { krok, widok, starty, zrodla, ok } = probaZasilania();
  krok(0);
  const [rdzen, main] = zrodla;
  assert.ok(rdzen.loop && main.loop);
  assert.ok(rdzen.cel.cel.pan.value > 0);
  assert.equal(rdzen.cel.cel.cel.gain.value, 1);
  assert.ok(main.cel.cel.cel.gain.value < 1);
  widok.cam.position.z = 19000;
  krok(1);
  assert.ok(zrodla.every(z => z.cel.cel.cel.gain.value === 0));
  widok.cam.position.z = 400;
  krok(1);
  assert.deepEqual(starty(), ['reaktor', 'jalowy']);
  ok.wnStan = { ciag: 0 };
  krok(1);
  assert.ok(main.koniec && !rdzen.koniec);
});

async function probaKontekstu() {
  const { audio, ok, widok, zrodla, starty } = probaZasilania();
  Object.assign(ok, { sz: { a: [] }, model: { P0: [] } });
  Object.assign(ok.d, { klucz: 'bellator', com: [0, 0, 0], M: { n: 0 } });
  const okno = new EventTarget();
  okno.document = new EventTarget();
  audio.state = 'suspended';
  audio.resume = async () => { audio.state = 'running'; };
  audio.decodeAudioData = async id => ({ id });
  let ile = 0;
  okno.AudioContext = function () { ile++; return audio; };
  okno.fetch = async url => ({ ok: true, arrayBuffer: () => url.split('/').pop().split('.')[0] });
  const ctx = {
    fiz: { gracz: ok, sterDysz: {} }, S: { pauza: false }, u: widok.u, okr3d: { obrazGracza: () => widok },
    przelaczniki: { dodaj: w => w.id === 'dzwiekSkoku' ? 'cisza' : w.domyslna }
  };
  const klatka = utworzDzwiekNapedu(ctx, okno);
  await new Promise(resolve => setImmediate(resolve));
  return { audio, ok, okno, ctx, klatka, widok, zrodla, starty, konteksty: () => ile };
}

test('Kontekst z blokadą autoodtwarzania czeka na pierwszy gest. Pauza, warp i utrata gracza wygaszają jałowy', async () => {
  const { audio, ok, okno, ctx, klatka, widok, zrodla, starty, konteksty } = await probaKontekstu();
  klatka({}, widok.cam);
  assert.equal(audio.state, 'suspended');
  assert.deepEqual(starty(), []);
  okno.dispatchEvent(new Event('pointerdown'));
  klatka({}, widok.cam);
  assert.deepEqual(starty(), ['reaktor', 'jalowy']);
  ctx.S.pauza = true;
  klatka({}, widok.cam);
  ctx.S.pauza = false;
  klatka({}, widok.cam);
  klatka({ tryb: 'warp' }, widok.cam);
  klatka({}, widok.cam);
  okno.document.hidden = true;
  okno.document.dispatchEvent(new Event('visibilitychange'));
  okno.document.hidden = false;
  klatka({}, widok.cam);
  ok.zniszczony = true;
  klatka({}, widok.cam);
  assert.equal(konteksty(), 1);
  assert.equal(zrodla.length, 8);
  assert.ok(zrodla.every(z => z.koniec && z.loop));
});

test('Hipercruise ręczny ma niski narastający ryk z rufy bez kopu zapłonu, hamowanie wygasza obie warstwy', async () => {
  const { audio, okno, ctx, klatka, widok, zrodla, starty } = await probaKontekstu();
  okno.dispatchEvent(new Event('keydown'));
  const hiper = { reczny3D: false, state: 'active', speed: 20000, vmax: 600000, gaz: 1 };
  const stan = { tryb: 'hiper', duch: true, hiper };
  const krok = () => { audio.currentTime++; klatka(stan, widok.cam); };
  krok();
  assert.deepEqual(starty(), []); // Hipercruise odcinka TRAVEL TO i dawny ręczny.
  hiper.reczny3D = true;
  krok();
  assert.deepEqual(starty(), ['reaktor', 'jalowy', 'main', 'dopalacz']);
  const [, jalowy, main, dodatek] = zrodla;
  assert.ok(main.loop && dodatek.loop);
  assert.equal(main.cel.cel, jalowy.cel.cel);
  assert.equal(main.cel.cel, dodatek.cel.cel);
  const ton = main.playbackRate.value, glos = main.cel.gain.value, szum = dodatek.cel.gain.value;
  hiper.speed = 300000;
  krok();
  assert.ok(ton < main.playbackRate.value && main.playbackRate.value < 0.9);
  assert.ok(main.cel.gain.value > glos && dodatek.cel.gain.value > szum);
  hiper.gaz = 0.5;
  krok();
  assert.ok(main.cel.gain.value < glos);
  assert.equal(zrodla.length, 4);
  hiper.gaz = 0;
  krok();
  assert.ok(main.koniec > audio.currentTime && dodatek.koniec > audio.currentTime);
  assert.equal(main.cel.gain.value, 0);
  hiper.gaz = 0.8;
  krok();
  assert.deepEqual(starty().slice(4), ['main', 'dopalacz']);
  ctx.S.pauza = true;
  krok();
  assert.ok(zrodla.every(z => z.koniec));
});

test('Po zgaszeniu MAIN zostaje reaktor, gorący zapłon pomija syk, W nie dubluje zapłonu', () => {
  const { krok, ok, starty, zrodla } = probaZasilania();
  krok(0);
  shutdownEngine(ok);
  krok(0.25);
  igniteEngine(ok);
  krok(0.01);
  assert.ok(zrodla[2].koniec);
  assert.equal(zrodla[3].od, ENGINE_IGNITION_TUNE.smokeTime + ok.engineIgn.t);
  krok(0.09);
  krok(0.2, { glowny: 1 });
  assert.deepEqual(starty(), ['reaktor', 'jalowy', 'gaszenieMain', 'zaplonMain', 'main']);
  shutdownEngine(ok);
  krok(0.05);
  krok(1);
  assert.ok(!zrodla[0].koniec && zrodla[1].koniec);
});

test('Przerwany zimny rozruch ucina dym przed błyskiem, pauza wznawia lampy w środku nagrania', () => {
  const { ok, krok, gra, zrodla, starty } = probaZasilania(false);
  krok(0);
  assert.deepEqual(starty(), []);
  powerUpShip(ok);
  krok(0.01);
  krok(2);
  gra.stop();
  assert.ok(zrodla.every(z => z.koniec));
  krok(0);
  assert.equal(zrodla[2].od, ok.shipPower.t);
  krok(1.5);
  igniteEngine(ok);
  krok(0.2);
  krok(0.6);
  assert.deepEqual(starty(), ['wlaczenie', 'reaktor', 'wlaczenie', 'reaktor', 'zaplonMain']);
  shutdownEngine(ok);
  krok(0.01);
  assert.ok(zrodla[4].koniec);
  powerDownShip(ok);
  krok(0.1);
  assert.equal(starty().at(-1), 'wylaczenie');
  krok(2);
  assert.ok(zrodla.every(z => z.koniec));
});

test('MAIN zmienia obroty bez ponawiania zapłonu, dopalacz dokłada warstwę, pauza wygasza obie', () => {
  const { gra, audio, zrodla, starty } = proba();
  gra.klatka({ glowny: 1 });
  const ton = zrodla[0].playbackRate.value;
  audio.currentTime = 1;
  gra.klatka({ glowny: 1, obroty: 1, dopalacz: true });
  assert.ok(zrodla[0].playbackRate.value > ton);
  assert.deepEqual(starty(), ['main', 'zaplon', 'dopalacz']);
  gra.stop();
  assert.ok(zrodla.every(z => z.koniec <= 1.06));
  audio.currentTime = 5;
  gra.klatka({ glowny: 1 });
  assert.equal(starty().at(-1), 'main');
  gra.klatka({});
  audio.currentTime += 0.1;
  gra.klatka({ glowny: 1 });
  assert.notEqual(zrodla[3].cel, zrodla[4].cel);
  assert.equal(zrodla[3].cel.gain.value, 0);
});

test('Burty mają własną panoramę, jeden głos na burtę mimo pulsowania i ciszę po oderwaniu płyt', () => {
  const { gra, zrodla, starty, widok } = proba();
  const d = { wl: true, plyta: 0, p: [0, 200, 0], d: [0, 1], ster: 0.56, grupa: 'dziobL', stan: { on: false } };
  widok.okret.stan.stan = [0, 1];
  const dysze = { okret: widok.okret, lista: [d, { ...d }, { ...d, plyta: 1, p: [0, -200, 0], d: [0, -1] }] };
  gra.klatka({}, dysze);
  d.stan.on = true;
  gra.klatka({}, dysze);
  assert.deepEqual(starty(), ['bok', 'zawor']);
  assert.ok(zrodla[0].cel.cel.pan.value < 0);
  dysze.okret.stan.stan = [1, 0];
  gra.klatka({}, dysze);
  assert.ok(zrodla[0].koniec > 0);
  assert.ok(zrodla[2].cel.cel.pan.value > 0);
});

test('Dolny wydech podnosi okręt, górny wyhamowuje wznoszenie', () => {
  const { gra, starty, zrodla, widok } = proba();
  const d = { wl: true, plyta: -1, p: [0, 0, -100], ster: 1, grupa: 'dol' };
  const dysze = { lista: [d] };
  gra.klatka({}, dysze);
  assert.equal(zrodla[0].cel.cel.cel.gain.value, 1);
  widok.cam.position.z = 1100;
  gra.klatka({}, dysze);
  assert.equal(zrodla[0].cel.cel.cel.gain.value, 0.5);
  d.grupa = 'gora';
  gra.klatka({}, dysze);
  assert.deepEqual(starty(), ['gora', 'wznos', 'dol', 'zejscie']);
  d.wl = false;
  gra.klatka({}, dysze);
  assert.ok(zrodla.every(z => z.koniec > 0));
});

test('Tłumienie zaczyna się przy dyszach, maleje z dystansem i dochodzi do zera', () => {
  assert.equal(tlumienieSilnika(0), 1);
  assert.equal(tlumienieSilnika(600), 1);
  assert.equal(tlumienieSilnika(1200), 0.5);
  assert.equal(tlumienieSilnika(4800), 0.125);
  assert.equal(tlumienieSilnika(16000), 0);
  for (let d = 0; d < 18000; d++) assert.ok(tlumienieSilnika(d + 1) <= tlumienieSilnika(d));
});

test('MAIN, zapłon i dopalacz śledzą rufę w wielkich współrzędnych bez restartu po oddaleniu', () => {
  const { gra, zrodla, widok, starty } = proba();
  const ster = { glowny: 1, dopalacz: true };
  widok.u = { X: 5000000, Y: -9000000 };
  widok.rama.pos = [350, 5700, 1000];
  const oko = widok.cam.position = { x: 5000350, y: -8995100, z: 19000 };
  gra.klatka(ster);
  const pan = zrodla[0].cel.cel, gain = pan.cel.gain;
  assert.equal(gain.value, 0);
  assert.ok(zrodla.every(z => z.cel.cel === pan));
  oko.z = 1400;
  gra.klatka(ster);
  assert.equal(gain.value, 1);
  oko.y += 1600; // taki sam zoom, teraz nad dziobem
  gra.klatka(ster);
  assert.ok(gain.value < 0.37);
  oko.x -= 600;
  gra.klatka(ster);
  assert.ok(pan.pan.value > 0);
  widok.cam.prawo = [-1, 0, 0];
  gra.klatka(ster);
  assert.ok(pan.pan.value < 0);
  assert.deepEqual(starty(), ['main', 'zaplon', 'dopalacz']);
});

test('Obrót kadłuba i przesunięcie płyty zmieniają położenie pracującej dyszy', () => {
  const { gra, zrodla, widok } = proba();
  const dysze = { lista: [{ wl: true, plyta: 0, ster: 1, p: [0, 200, 0], d: [0, 1], grupa: 'rufaL' }] };
  gra.klatka({}, dysze);
  const pan = zrodla[0].cel.cel.pan;
  assert.ok(pan.value < 0);
  widok.rama.R = [0, 1, 0, -1, 0, 0, 0, 0, 1];
  gra.klatka({}, dysze);
  assert.ok(pan.value > 0);
  widok.okret.stan.poza[7] = -200;
  gra.klatka({}, dysze);
  assert.equal(pan.value, 0);
});
