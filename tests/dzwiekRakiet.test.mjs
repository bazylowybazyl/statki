import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { scenaAudio, pakiet } from './helpers/dzwiekWalki.mjs';
import { MASTER_WEAPONS } from '../src/data/weapons.js';
import { DT } from '../src/okrety-szkielet/stale.js';
import { ID_BRONI, WALKA, ZD_TRAF, ZD_ZESTRZELENIE, ZD_ROZDZIAL } from '../src/okrety-szkielet/walka/walka.js';
import { RODZAJ } from '../src/okrety-szkielet/walka/bronie.js';
import { TYP_WN, ZD_WN } from '../src/okrety-szkielet/wnetrznosci/wnetrznosci.js';
import { DZWIEKI_RAKIET, PLIKI_RAKIET, SILNIKI_RAKIET } from '../src/audio/brzmieniaRakiet.js';
import { LIMIT_IMPULSOW_RAKIET } from '../src/audio/rakiety3d.js';
import { utworzDzwiekRakiet } from '../src/gra/walka/dzwiekRakiet.js';

const scena = () => scenaAudio(utworzDzwiekRakiet, PLIKI_RAKIET);
const cruise = 'missile_rack';
const karty = Object.keys(MASTER_WEAPONS).filter(id => ['rocket', 'torpedo'].includes(MASTER_WEAPONS[id].category));
function lot(W, id, n, wiek) {
  W.n = n;
  W.bron = new Int16Array(n).fill(ID_BRONI.indexOf(id));
  W.rodzaj = new Uint8Array(n).fill(RODZAJ.RAKIETA);
  W.wiek = new Float32Array(n).fill(wiek);
  W.px = new Float64Array(n); W.py = new Float64Array(n); W.pz = new Float64Array(n);
  W.vx = new Float32Array(n).fill(MASTER_WEAPONS[id].baseSpeed);
  W.vy = new Float32Array(n); W.vz = new Float32Array(n);
  return W;
}

test('Rakiety i torpedy pokrywają wszystkie karty. Pętle i efekty istnieją w stereo', () => {
  assert.deepEqual(Object.keys(DZWIEKI_RAKIET).sort(), karty.slice().sort());
  for (const id of karty) assert.ok(ID_BRONI.includes(id), id);
  assert.equal(PLIKI_RAKIET.length, new Set(PLIKI_RAKIET).size);
  for (const id of PLIKI_RAKIET) {
    const nazwa = id.includes('/') ? id : 'rakiety/' + id;
    const b = readFileSync(new URL('../public/sounds/' + nazwa + '.flac', import.meta.url));
    assert.equal(b.toString('ascii', 0, 4), 'fLaC', id);
    assert.equal(b.readUInt32BE(18) >>> 12, 44100, id);
    assert.equal((b[20] >>> 1) & 7, 1, id);
    if (SILNIKI_RAKIET.includes(id)) assert.ok(b.readUInt32BE(22) > 2 * 44100);
  }
});

test('Każda wyrzutnia ma start, zapłon we właściwym kroku, silnik i jedną detonację', async () => {
  for (const id of karty) {
    const { m, krok, fiz, zrodla } = await scena(), p = DZWIEKI_RAKIET[id];
    const W = lot(fiz.walka, id, 1, 0), licz = m.stat.licz;
    const mikro = id === 'mars_hydra_sub';
    const start = mikro ? pakiet('mars_hydra', 0, 1, 0, ZD_ROZDZIAL) : pakiet(id);
    if (mikro) start.trafienia[10] = -1;
    krok(start); krok(start);
    assert.equal(licz[p.wyrzut.id], 1, id);
    assert.equal(licz[p.ogien.id], mikro || MASTER_WEAPONS[id].mountType === 'fighter' ? 1 : 0, id);
    for (let k = 1; k < (p.zaplon + .2)/DT; k++) {
      W.wiek[0] = k*DT;
      krok(pakiet(id, 0), DT);
      if (k*DT < p.zaplon-1e-6) assert.equal(zrodla.length, 1, id);
    }
    assert.equal(licz[p.ogien.id], 1, id);
    const petle = zrodla.filter(v => v.loop);
    assert.ok(petle.length >= 1 && petle.length <= 2);
    assert.ok(petle.every(v => v.buffer.id === SILNIKI_RAKIET[p.silnik]));
    W.n = 0;
    const koniec = pakiet(id, 0, 1, 0, RODZAJ.RAKIETA);
    krok(koniec); krok(koniec);
    assert.equal(licz[p.wybuch.id], 1, id);
    assert.equal(m.stat.silniki, 0, id);
    assert.ok(petle.every(v => v.koniec > 0));
  }
});

test('Hydra rozdziela osiem nosicieli na 48 mikrorakiet. Start roju, lot, zestrzelenia i trafienia są grupowane', async () => {
  const { fiz, krok, m, zrodla } = await scena(), licz = m.stat.licz;
  const n = 8, mikro = MASTER_WEAPONS.mars_hydra.splitCount * n;
  const W = lot(fiz.walka, 'mars_hydra', n, 0);
  krok(pakiet('mars_hydra', n));
  assert.equal(licz.hydraWyrzut, 1);
  W.wiek.fill(.25); krok(pakiet(null, 0));
  assert.equal(licz.hydraZaplon, 0);
  W.wiek.fill(.25 + DT); krok(pakiet(null, 0));
  assert.equal(licz.hydraZaplon, 1);
  const rozdzial = pakiet('mars_hydra', 0, n, 0, ZD_ROZDZIAL);
  for (let o = 0; o < rozdzial.trafienia.length; o += ZD_TRAF) rozdzial.trafienia[o+10] = -1;
  lot(W, 'mars_hydra_sub', mikro, DT);
  krok(rozdzial); krok(rozdzial);
  assert.equal(licz.hydraRozdzial, 1);
  assert.equal(licz.hydraZaplonRoju, 1);
  assert.equal(licz.hydraNosiciel + licz.hydraMikro + licz.przechwycenie + licz.rozpad, 0);
  assert.equal(m.stat.rakiety, mikro);
  assert.equal(m.stat.silniki, 2);
  assert.equal(zrodla.filter(v => v.loop && v.buffer.id === 'hydraRoj').length, 2);
  assert.ok(zrodla.filter(v => v.buffer.id === 'hydraLot').every(v => v.koniec > 0));
  W.n = mikro / 2;
  krok(pakiet('mars_hydra_sub', 0, W.n, 0, ZD_ZESTRZELENIE));
  assert.equal(licz.przechwycenie, 1);
  assert.equal(licz.hydraMikro, 0);
  W.n = 0;
  krok(pakiet('mars_hydra_sub', 0, mikro/2, 0, RODZAJ.RAKIETA));
  assert.equal(licz.hydraMikro, 1);
  assert.equal(m.stat.silniki, 0);
});

test('Hydra zestrzelona albo trafiająca przed rozdziałem nie wypuszcza roju', async () => {
  const { krok, m } = await scena();
  krok(pakiet('mars_hydra', 0, 1, 0, ZD_ZESTRZELENIE));
  assert.equal(m.stat.licz.przechwycenie, 1);
  assert.equal(m.stat.licz.hydraNosiciel, 0);
  krok(pakiet('mars_hydra', 0, 1, 0, RODZAJ.RAKIETA));
  assert.equal(m.stat.licz.hydraNosiciel, 1);
  assert.equal(m.stat.licz.hydraRozdzial + m.stat.licz.hydraZaplonRoju, 0);
});

test('Cruise przechwycony przed zapłonem nie zapala dyszy, nie detonuje na celu. Zapalnik w przestrzeni detonuje', async () => {
  const { m, krok, fiz } = await scena();
  lot(fiz.walka, cruise, 1, 0);
  krok(pakiet(cruise));
  fiz.walka.n = 0;
  krok(pakiet(cruise, 0, 1, 0, ZD_ZESTRZELENIE));
  krok(pakiet(cruise, 0), 2);
  assert.equal(m.stat.licz.przechwycenie, 1);
  assert.equal(m.stat.licz.glowica, 0);
  assert.equal(m.stat.licz.zaplon, 0);
  const pustka = pakiet(cruise, 0, 1, 0, RODZAJ.RAKIETA);
  pustka.trafienia[10] = -1;
  krok(pustka);
  assert.equal(m.stat.licz.glowica, 1);
});

test('Trafienie w pole, zanik osłony i śmierć po trafieniu w kadłub. Działa i bomby są pomijane', async () => {
  const { m, krok, fiz, zrodla } = await scena();
  krok(pakiet('railgun_mk2', 1, 1, 1));
  krok(pakiet('fighter_bomb', 1, 1, 1));
  const bomba = pakiet(null, 0, 0, 1, RODZAJ.RAKIETA);
  bomba.tarcze[15] = 1;
  krok(bomba);
  assert.equal(zrodla.length, 0);
  const pole = pakiet(cruise, 0, 0, 1, RODZAJ.RAKIETA);
  krok(pole);
  assert.equal(m.stat.licz.pole, 1);
  assert.equal(m.stat.licz.wygaszenie, 0);
  assert.equal(m.stat.licz.glowica, 1);
  const zerwane = pakiet(cruise, 0, 0, 1, RODZAJ.RAKIETA);
  zerwane.tarcze[14] = 0;
  krok(zerwane);
  assert.equal(m.stat.licz.wygaszenie, 1);
  const W = fiz.wnetrznosci.zdKroku = new Float64Array(ZD_WN);
  W[0] = TYP_WN.RDZEN; W[1] = 11;
  krok(pakiet(cruise, 0, 4, 0, RODZAJ.RAKIETA));
  assert.equal(m.stat.licz.rozpad, 1);
  assert.equal(fiz.wnetrznosci.zdKroku, W);
});

test('Zmiana kierunku, strony i dystansu porusza głosem bez ponownego startu pętli', async () => {
  const { m, krok, fiz, cam, zrodla } = await scena();
  const W = lot(fiz.walka, cruise, 1, .95);
  W.px[0] = -400;
  krok(pakiet(cruise, 0));
  assert.equal(zrodla.length, 1);
  const src = zrodla[0], v = src.wyjscie, blisko = v.wyjscie.gain.value;
  assert.ok(v.pan.value < -.7 && src.playbackRate.value > 1);
  W.vx[0] *= -1;
  m.klatka(cam, 0);
  assert.ok(src.playbackRate.value < 1);
  assert.equal(zrodla.length, 1);
  cam.prawo[0] = -1;
  m.klatka(cam, 0);
  assert.ok(zrodla[1].wyjscie.pan.value > .7);
  cam.position.z = 4800;
  m.klatka(cam, 0);
  assert.ok(zrodla[1].wyjscie.wyjscie.gain.value < .3 * blisko);
  cam.position.z = 16000;
  m.klatka(cam, 0);
  assert.equal(m.stat.silniki, 0);
});

test('57 rakiet Atlasa i pełna pula dzielą głosy. Pauza, F2, warp, ukrycie i reset gaszą pętle', async () => {
  const { m, krok, ctx, doc, cam, fiz, glosy, zrodla } = await scena();
  const W = lot(fiz.walka, cruise, 57, 0);
  krok(pakiet(cruise, 57));
  assert.equal(m.stat.licz.komora, 1);
  W.wiek.fill(.3);
  krok(pakiet(cruise, 0));
  assert.equal(m.stat.licz.zaplon, 1);
  W.wiek.fill(1);
  krok(pakiet(cruise, 0));
  assert.equal(m.stat.rakiety, 57);
  assert.equal(m.stat.silniki, 2);
  const ile = zrodla.length;
  lot(W, cruise, WALKA.maksRakiet, 2);
  krok(pakiet(cruise, 0));
  assert.equal(zrodla.length, ile);
  for (let i = 0; i < W.n; i++) W.bron[i] = ID_BRONI.indexOf(karty[i % karty.length]);
  krok(pakiet(cruise, 0));
  assert.equal(m.stat.silniki, 2 * SILNIKI_RAKIET.length);
  assert.equal(glosy.length, LIMIT_IMPULSOW_RAKIET + 2 * SILNIKI_RAKIET.length);
  ctx.S.pauza = true;
  m.klatka(cam, 0);
  assert.equal(m.stat.silniki, 0);
  ctx.S.pauza = false;
  m.klatka(cam, 0);
  assert.ok(m.stat.silniki > 0);
  ctx.przelaczniki.w.przyZmianie(0);
  assert.equal(m.stat.silniki, 0);
  krok(pakiet(cruise));
  ctx.przelaczniki.w.przyZmianie(.55);
  m.klatka(cam, 0);
  assert.equal(m.stat.licz.komora, 1);
  fiz.napedStan.duch = true;
  m.klatka(cam, 0);
  assert.equal(m.stat.silniki, 0);
  fiz.napedStan.hiper = { reczny3D: true };
  m.klatka(cam, 0);
  assert.ok(m.stat.silniki > 0, 'w swobodnym locie słychać nadlatujące rakiety');
  fiz.napedStan.hiper = null;
  fiz.napedStan.duch = false;
  m.klatka(cam, 0);
  doc.hidden = true; doc.zmiana();
  assert.equal(m.stat.silniki, 0);
  doc.hidden = false;
  m.klatka(cam, 0);
  m.reset();
  assert.equal(m.stat.silniki + m.stat.gra, 0);
});
