import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { scenaAudio } from './helpers/dzwiekWalki.mjs';
import { PLIKI_BOMB } from '../src/audio/bomby3d.js';
import { utworzDzwiekBomb } from '../src/gra/bomby/dzwiekBomb.js';
import { DT } from '../src/okrety-szkielet/stale.js';
import { BOMBY, BOMBY_LIMIT, LOT_BOMBY, ZD_BOMBA, WYNIK_BOMBY } from '../src/okrety-szkielet/walka/bomby.js';

function lot(B, t, x = 0, vx = 0, T = 3) {
  return [x, 0, 0, vx, 0, 0, B.nr, 1, t, T];
}
function wybuch(B, t, x = 0) { return [B.nr, x, 0, 0, 1, 0, -1, t]; }
function pakiet(lot = [], zd = []) {
  return { n: lot.length / LOT_BOMBY, lot: Float64Array.from(lot), nZd: zd.length / ZD_BOMBA, zd: Float64Array.from(zd) };
}
async function scena() {
  const s = await scenaAudio(utworzDzwiekBomb, PLIKI_BOMB);
  s.fiz.bomby = {};
  s.krok = (t, L) => {
    s.audio.currentTime = s.fiz.czas = t;
    s.fiz.bomby.lustro = L;
    s.m.poKroku();
    s.m.klatka(s.cam, t);
  };
  return s;
}

test('Efekty stereo 44,1 kHz, pętle i pełne ogony wybuchów', () => {
  const minimum = { atom: 7, plazma: 5, lotAtomu: 3, lotPlazmy: 3, wyrzutAtomu: .9, wyrzutPlazmy: .9, fala: 1,
    wyrzutSupernovy: 1, lotSupernovy: 3, zapadanieGwiazdy: .7, supernova: 10, falaSupernovy: 2 };
  assert.deepEqual(PLIKI_BOMB.slice().sort(), Object.keys(minimum).sort());
  for (const id of PLIKI_BOMB) {
    const b = readFileSync(new URL('../public/sounds/bomby/' + id + '.flac', import.meta.url));
    assert.equal(b.toString('ascii', 0, 4), 'fLaC', id);
    assert.equal(b.readUInt32BE(18) >>> 12, 44100);
    assert.equal((b[20] >>> 1) & 7, 1);
    assert.ok(b.readUInt32BE(22) / 44100 >= minimum[id], id);
    if (id === 'zapadanieGwiazdy') assert.equal(b.readUInt32BE(22), Math.round(BOMBY.supernova.implozja * 44100));
  }
});

test('Zrzut tylko z potwierdzonego lotu, zapłon z płomieniem, koniec ciągu przed trafieniem', async () => {
  for (const [B, nazwa] of [[BOMBY.atom, 'Atomu'], [BOMBY.plazma, 'Plazmy']]) {
    const { m, krok, zrodla } = await scena();
    const start = pakiet(lot(B, DT));
    krok(DT, start);
    krok(.21, start);
    krok(.34, pakiet(lot(B, .34)));
    assert.deepEqual(zrodla.map(z => z.buffer.id), ['wyrzut' + nazwa]);
    krok(.54, pakiet(lot(B, .54)));
    assert.equal(m.stat.bomby, 1);
    assert.equal(m.stat.silniki, 2);
    assert.ok(zrodla.slice(1).every(z => z.loop && z.buffer.id === 'lot' + nazwa));
    krok(1.7, pakiet(lot(B, 1.7)));
    assert.equal(zrodla.length, 3);
    krok(2.97, pakiet(lot(B, 2.97)));
    assert.equal(m.stat.silniki, 0);
    assert.ok(zrodla.slice(1).every(z => z.koniec > 0));
    const zd = pakiet([], wybuch(B, 3));
    krok(3, zd); krok(3.12, zd);
    assert.equal(m.stat.licz[B.id], 1);
    assert.equal(zrodla[3].buffer.id, B.id);
    krok(7, pakiet([], wybuch(B, 7)));
    assert.equal(m.stat.licz[B.id], 2);
    assert.equal(zrodla.at(-1).playbackRate.value, 1);
  }
});

test('Fala dociera do kamery raz, według promienia fizyki i po implozji plazmy', async () => {
  for (const B of [BOMBY.atom, BOMBY.plazma]) {
    const { m, krok, cam, zrodla } = await scena();
    const d = cam.position.z = B.front.R * .58;
    const t = 10 + B.implozja + B.front.T * (d / B.front.R) ** (1/B.front.wyk);
    krok(10, pakiet([], wybuch(B, 10)));
    krok(t-.001, pakiet());
    assert.equal(m.stat.licz.fala, 0);
    krok(t+.001, pakiet());
    assert.equal(m.stat.licz.fala, 1);
    assert.equal(zrodla.at(-1).wyjscie.pan.value, 0);
    cam.position.z = 9000;
    krok(t+.15, pakiet());
    cam.position.z = 300;
    krok(t+.31, pakiet());
    assert.equal(m.stat.licz.fala, 1);
  }
});

test('Bliskie w czasie fronty dzielą cios przy kamerze, detonacje pozostają osobne', async () => {
  for (const [roznica, ile] of [[.035, 1], [.25, 2]]) {
    const { m, krok, cam } = await scena();
    const d = cam.position.z = 600;
    const kiedy = B => B.implozja + B.front.T * (d / B.front.R) ** (1 / B.front.wyk);
    const atom = 3 - kiedy(BOMBY.atom), plazma = 3 + roznica - kiedy(BOMBY.plazma);
    const zrzuty = [[atom, BOMBY.atom], [plazma, BOMBY.plazma]].sort((a,b) => a[0] - b[0]);
    for (const [t, B] of zrzuty) krok(t, pakiet([], wybuch(B, t)));
    krok(3.001, pakiet());
    krok(3.001 + roznica, pakiet());
    assert.equal(m.stat.licz.fala, ile);
    assert.equal(m.stat.licz.atom, 1);
    assert.equal(m.stat.licz.plazma, 1);
  }
});

test('Położenie, ruch i zoom zmieniają odsłuch, odległa kamera poza zasięgiem fali', async () => {
  const { cam, krok, m, zrodla } = await scena();
  krok(.5, pakiet(lot(BOMBY.atom,.5,-410,2600)));
  const src = zrodla[0];
  assert.ok(src.wyjscie.pan.value < -.7 && src.playbackRate.value > 1);
  krok(.6, pakiet(lot(BOMBY.atom,.6,-410,-2600)));
  assert.ok(src.playbackRate.value < 1);
  krok(3, pakiet([], wybuch(BOMBY.atom, 3, 380)));
  const v = zrodla.at(-1).wyjscie;
  const blisko = v.wyjscie.gain.value;
  assert.ok(v.pan.value > 0);
  cam.position.z = 6200;
  krok(3.05, pakiet());
  assert.ok(v.wyjscie.gain.value < .35 * blisko);
  krok(6, pakiet());
  assert.equal(m.stat.licz.fala, 0);
  cam.position.z = 16000;
  krok(7, pakiet(lot(BOMBY.plazma, .6), wybuch(BOMBY.atom,7)));
  assert.equal(m.stat.silniki, 0);
  assert.equal(m.stat.licz.atom, 1);
});

test('Wynik rozkazu bez lotu i odrzucony zrzut nie uruchamiają dźwięku', async () => {
  const { krok, zrodla } = await scena();
  for (const B of Object.values(BOMBY)) {
    for (const kod of Object.values(WYNIK_BOMBY)) krok(.1, { ...pakiet(), wynik: [1, kod, B.nr] });
  }
  assert.equal(zrodla.length, 0);
});

test('Supernova pod 7 leci od razu. Po zapadnięciu gwiazdy następuje wybuch i dopiero potem fala', async () => {
  const { krok, cam, m, zrodla } = await scena();
  const B = BOMBY.supernova, licz = m.stat.licz;
  const start = pakiet(lot(B, DT));
  krok(DT, start);
  krok(.1, start);
  krok(.2, pakiet(lot(B, .2)));
  assert.equal(licz.wyrzutSupernovy, 1);
  assert.equal(m.stat.silniki, 2);
  assert.ok(zrodla.filter(z => z.loop).every(z => z.buffer.id === 'lotSupernovy'));

  const t = 4, blysk = t + B.implozja;
  const zd = pakiet([], wybuch(B, t));
  cam.position.z = 5500;
  krok(t, zd);
  krok(blysk - .001, zd);
  assert.equal(m.stat.silniki, 0);
  assert.equal(licz.zapadanieGwiazdy, 1);
  assert.equal(licz.supernova, 0);
  krok(blysk, pakiet());
  assert.equal(licz.supernova, 1);
  assert.equal(zrodla.at(-1).playbackRate.value, 1);
  const front = blysk + B.front.T * (cam.position.z / B.front.R) ** (1 / B.front.wyk);
  krok(front - .001, pakiet());
  assert.equal(licz.falaSupernovy, 0);
  krok(front + .001, pakiet());
  krok(front + .4, pakiet());
  assert.equal(licz.falaSupernovy, 1);
  assert.equal(licz.supernova, 1);
  assert.equal(licz.atom + licz.plazma + licz.fala, 0);
});

test('Pauza podczas zapadania przesuwa huk do wznowienia symulacji. F2 i reset go anulują', async () => {
  for (const tryb of ['pauza', 'wyłącz', 'reset']) {
    const { krok, m, ctx, cam, audio } = await scena();
    krok(1, pakiet([], wybuch(BOMBY.supernova, 1)));
    ctx.S.pauza = true;
    m.klatka(cam, 1.3);
    audio.currentTime += 12;
    m.klatka(cam, 1.3);
    assert.equal(m.stat.gra, 0);
    if (tryb === 'reset') m.reset();
    if (tryb === 'wyłącz') {
      ctx.przelaczniki.w.przyZmianie(0);
      ctx.przelaczniki.w.przyZmianie(1);
    }
    ctx.S.pauza = false;
    m.klatka(cam, 1.7);
    assert.equal(m.stat.licz.supernova, 0);
    m.klatka(cam, 1.81);
    assert.equal(m.stat.licz.supernova, tryb === 'pauza' ? 1 : 0);
    assert.equal(m.stat.licz.zapadanieGwiazdy, 1);
  }
});

test('Po zmianie kamery Supernova nadal wybucha w punkcie zapadania. Poza zasięgiem panuje cisza', async () => {
  const { krok, cam, m, zrodla } = await scena();
  krok(1, pakiet([], wybuch(BOMBY.supernova, 1, 200)));
  cam.position.x += 500;
  krok(1.82, pakiet());
  const huk = zrodla.at(-1);
  assert.equal(huk.buffer.id, 'supernova');
  assert.ok(huk.wyjscie.pan.value < 0);
  const blisko = huk.wyjscie.wyjscie.gain.value;
  cam.position.z = 7200;
  krok(2.1, pakiet());
  assert.ok(huk.wyjscie.wyjscie.gain.value < blisko);
  cam.position.z = 16000;
  krok(3, pakiet(lot(BOMBY.supernova, .5), wybuch(BOMBY.supernova, 3)));
  krok(4, pakiet());
  assert.equal(m.stat.silniki, 0);
  assert.equal(m.stat.licz.zapadanieGwiazdy, 1);
  assert.equal(m.stat.licz.supernova, 1);
  assert.equal(m.stat.licz.falaSupernovy, 0);
});

test('Pełna pula dzieli sześć pętli. Pauza, F2, warp i reset przerywają lot i oczekiwanie na falę', async () => {
  const { krok, cam, m, ctx, fiz } = await scena();
  const A = [], rodzaje = Object.values(BOMBY);
  for (let i = 0; i < BOMBY_LIMIT.maks; i++) A.push(...lot(rodzaje[i % rodzaje.length], 1));
  krok(1, pakiet(A, wybuch(BOMBY.atom,1)));
  assert.equal(m.stat.silniki, 6);
  assert.equal(m.stat.bomby, BOMBY_LIMIT.maks);
  ctx.S.pauza = true;
  m.klatka(cam, 1);
  assert.equal(m.stat.gra + m.stat.silniki, 0);
  ctx.S.pauza = false;
  krok(1.3, pakiet(A));
  assert.equal(m.stat.licz.fala, 0);
  assert.equal(m.stat.silniki, 6);
  ctx.przelaczniki.w.przyZmianie(0);
  assert.equal(m.stat.silniki, 0);
  krok(2, pakiet([], wybuch(BOMBY.plazma,2)));
  ctx.przelaczniki.w.przyZmianie(.55);
  m.klatka(cam, 2);
  assert.equal(m.stat.licz.plazma, 0);
  fiz.napedStan.duch = true;
  krok(2.1, pakiet(A));
  assert.equal(m.stat.silniki, 0);
  fiz.napedStan.duch = false;
  krok(2.2, pakiet(A, wybuch(BOMBY.atom,2.2)));
  m.reset();
  m.klatka(cam, 2.2);
  assert.equal(m.stat.gra + m.stat.silniki, 0);
  krok(2.6, pakiet());
  assert.equal(m.stat.licz.fala, 0);
});

test('Ukrycie karty lub F2 między klatkami odwołuje jeszcze niesłyszalną falę', async () => {
  const { krok, m, doc, ctx } = await scena();
  krok(1, pakiet([], wybuch(BOMBY.atom, 1)));
  doc.hidden = true; doc.zmiana();
  doc.hidden = false; doc.zmiana();
  krok(1.75, pakiet());
  krok(3, pakiet([], wybuch(BOMBY.plazma, 3)));
  ctx.przelaczniki.w.przyZmianie(0);
  ctx.przelaczniki.w.przyZmianie(1);
  krok(3.75, pakiet());
  assert.equal(m.stat.licz.fala, 0);
});
