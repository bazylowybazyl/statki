import { scenaAudio, pakiet } from './helpers/dzwiekWalki.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { MASTER_WEAPONS } from '../src/data/weapons.js';
import { DZIALA, PLIKI_DZIAL, SUPERDZIALA } from '../src/audio/brzmieniaDzial.js';
import { LIMIT_GLOSOW_DZIAL } from '../src/audio/dziala3d.js';
import { utworzDzwiekDzial } from '../src/gra/walka/dzwiekDzial.js';
import { ID_BRONI, ZD_STRZAL, ZD_ZESTRZELENIE } from '../src/okrety-szkielet/walka/walka.js';
import { RODZAJ } from '../src/okrety-szkielet/walka/bronie.js';
import { TYP_WN, ZD_WN } from '../src/okrety-szkielet/wnetrznosci/wnetrznosci.js';

const karabiny = Object.keys(MASTER_WEAPONS).filter(id =>
  !['rocket', 'torpedo', 'bomb', 'hangar'].includes(MASTER_WEAPONS[id].category));
test('Każda karta działa ma wylot i trafienie. Wszystkie nagrania to FLAC stereo', () => {
  assert.deepEqual(Object.keys(DZIALA).sort(), karabiny.slice().sort());
  assert.equal(PLIKI_DZIAL.length, new Set(PLIKI_DZIAL).size);
  const ladowania = new Map([
    [SUPERDZIALA.hexlance.laduj.id, 'hexlance_siege'], [SUPERDZIALA.gungnir.laduj.id, 'death_ray'],
    [DZIALA.mars_valkyrie.laduj.id, 'mars_valkyrie'], [DZIALA.mars_deimos.laduj.id, 'mars_deimos'],
    [DZIALA.tn_orbis.laduj.id, 'tn_orbis'], [DZIALA.mars_valkyrie4.laduj.id, 'mars_valkyrie4'], [SUPERDZIALA.superlaser.laduj.id, 'mars_superlaser']
  ]);
  for (const id of karabiny) {
    const p = DZIALA[id];
    for (const fx of [p.strzal, p.traf]) assert.ok(fx.pliki.every(f => PLIKI_DZIAL.includes(f)), id);
  }
  for (const id of ladowania.keys()) assert.ok(PLIKI_DZIAL.includes(id));
  for (const id of PLIKI_DZIAL) {
    const b = readFileSync(new URL('../public/sounds/dziala/' + id + '.flac', import.meta.url));
    assert.equal(b.toString('ascii', 0, 4), 'fLaC', id);
    assert.equal(b.readUInt32BE(18) >>> 12, 44100, id);
    assert.equal((b[20] >>> 1) & 7, 1, id);
    if (id.endsWith('Ladowanie')) {
      const k = MASTER_WEAPONS[ladowania.get(id)];
      assert.equal(b.readUInt32BE(22), Math.round(k.chargeTime * 44100), id);
    }
  }
});

const scena = () => scenaAudio(utworzDzwiekDzial, PLIKI_DZIAL);

function mars(id, x) {
  const stan = { faza: 'ladowanie', u: .18, ax: x, ay: 0, az: 0, strzal: 0, pary: 0 };
  const R = [1,0,0, 0,1,0, 0,0,1];
  return { id, deimos: { stan }, stan: { poza: [1,0,0,0, 0,1,0,0, 0,0,1,0] },
    model: { ramaM: { R }, zRamyT(p, o, q) { q.set(p); q[0] += x; } },
    walka: { n: 2, ladowanie: new Float32Array(2),
      def: [-220,220].map(a => ({ bron: 'mars_valkyrie', o: 0, gora: 1, p: [a,0,0] })) } };
}

test('Deimos i wieże Valkyrie na dwóch Marsach ładują się niezależnie. Utrata celu, usunięcie i pauza', async () => {
  const { fiz, krok, zrodla, m, ctx } = await scena();
  const a = mars(12, 0), b = mars(15, 750);
  fiz.okrety = [a, b];
  a.walka.ladowanie.fill(.3);
  krok(); fiz.okrety.reverse(); krok();
  assert.equal(zrodla.length, 4);
  const [lewa, prawa] = zrodla.filter(v => v.buffer.id === 'valkyrieLadowanie');
  assert.ok(lewa.wyjscie.pan.value < 0 && prawa.wyjscie.pan.value > 0);
  a.walka.ladowanie[0] = 0;
  b.deimos.stan.faza = '';
  krok();
  assert.ok(lewa.koniec > 0 && !prawa.koniec);
  assert.equal(m.stat.gra, 2);
  assert.equal(m.stat.licz.deimos + m.stat.licz.valkyrie, 0);
  ctx.S.pauza = true; krok();
  assert.equal(m.stat.gra, 0);
  a.deimos.stan.u = .7;
  ctx.S.pauza = false; krok();
  assert.equal(m.stat.gra, 2);
  const wznowione = zrodla.slice(4).find(v => v.buffer.id === 'deimosLadowanie');
  assert.equal(wznowione.od, .7 * wznowione.buffer.duration);
  fiz.okrety = [b]; krok();
  assert.equal(m.stat.gra, 0);
  assert.ok(wznowione.koniec > 0);
});

test('Deimos gra cztery rzeczywiste pary z ośmiu wylotów, bez dodatkowego huku ze stanu', async () => {
  const { fiz, krok, m, zrodla } = await scena();
  const ok = mars(11, 0), d = ok.deimos.stan, bron = MASTER_WEAPONS.mars_deimos;
  fiz.okrety = [ok];
  krok(); d.faza = 'strzal';
  for (let i = 0; i < bron.burstCount; i++) {
    d.strzal++; d.pary++;
    const zd = pakiet('mars_deimos', 2);
    for (let j = 0; j < 2; j++) zd.strzaly.set([ok.id,-1,NaN,NaN,i*2+j], ZD_STRZAL*j+10);
    krok(zd, bron.burstDelay); krok(zd, 0);
    assert.equal(m.stat.licz.deimos, i+1);
    krok(pakiet('mars_deimos', 0, 2), 0);
    assert.equal(m.stat.licz.przebicieDeimosa, i+1);
  }
  assert.ok(zrodla[0].koniec > 0);
  assert.equal(m.stat.licz.deimosLadowanie, 1);
});

test('Narastanie baterii we flocie zajmuje do sześciu głosów. Najbliższa gra także po przestawieniu kamery', async () => {
  const { fiz, krok, m, cam, zrodla, ctx } = await scena();
  fiz.okrety = Array.from({ length: 14 }, (_, i) => mars(i, 1000*i));
  krok(); krok();
  assert.equal(m.stat.gra, 6);
  assert.equal(zrodla.length, 6);
  cam.position.x += 13000;
  krok();
  assert.equal(m.stat.gra, 6);
  assert.equal(zrodla.length, 12);
  assert.ok(zrodla.slice(0,6).every(v => v.koniec > 0));
  ctx.przelaczniki.w.przyZmianie(0);
  assert.equal(m.stat.gra, 0);
});

test('Kula laserowa: jedno nagranie na serię impulsów, osobne ładowanie, pole tarczy bez terkotu', async () => {
  const { fiz, krok, m, zrodla } = await scena(), B = MASTER_WEAPONS.tn_orbis, p = DZIALA.tn_orbis;
  const ok = mars(21, 0);
  ok.deimos = null;
  ok.walka.def[0] = { ...ok.walka.def[0], bron: 'tn_orbis' };
  ok.walka.salwa = new Uint8Array(2);
  fiz.okrety = [ok]; fiz.czas = 0;
  ok.walka.ladowanie[0] = .4;
  krok();
  assert.equal(zrodla.length, 1);
  assert.equal(zrodla[0].buffer.id, 'orbisLadowanie');
  ok.walka.ladowanie[0] = 0;
  for (let i = 0; i < B.burstCount; i++) {
    ok.walka.salwa[0] = B.burstCount - 1 - i;
    fiz.czas += 1 / 12;
    const zd = pakiet('tn_orbis', 1, 0, 1, RODZAJ.WIAZKA);
    zd.strzaly.set([ok.id, 0], 10);
    krok(zd, 1 / 12);
  }
  assert.equal(m.stat.licz[p.strzal.id], 1);
  assert.ok(m.stat.licz.przeciazenie >= 2 && m.stat.licz.przeciazenie <= 4, `pole: ${m.stat.licz.przeciazenie}`);
});

test('Phobos, PD, Flak i Valkyrie rozróżniają wylot, trafienie i wybuch zapalnika', async () => {
  for (const id of ['mars_phobos', 'mars_pd', 'mars_flak', 'mars_valkyrie']) {
    const { m, krok } = await scena();
    const rodzaj = MASTER_WEAPONS[id].category === 'beam' ? RODZAJ.WIAZKA : RODZAJ.POCISK;
    const p = DZIALA[id];
    krok(pakiet(id, MASTER_WEAPONS[id].barrelsPerShot));
    assert.equal(m.stat.licz[p.strzal.id], 1);
    assert.equal(m.stat.licz[p.traf.id], 0);
    const traf = pakiet(id, 0, 1, 0, rodzaj);
    if (id === 'mars_flak' || id === 'mars_pd') traf.trafienia[10] = -1;
    krok(traf); krok(traf);
    assert.equal(m.stat.licz[p.traf.id], 1);
  }
});

test('Salwa 24 luf, pudło, oddzielny moment i miejsce trafienia, obrót i oddalenie kamery', async () => {
  const { krok, zrodla, cam, m } = await scena();
  const salwa = pakiet('special_yamato_cannon', 24);
  krok(salwa);
  krok(salwa);
  assert.equal(zrodla.length, 1);
  assert.equal(zrodla[0].buffer.id, 'yamato1');
  const lewy = zrodla[0].wyjscie;
  assert.ok(lewy.pan.value < -.6);
  const blisko = lewy.wyjscie.gain.value;
  assert.ok(blisko <= .92 * 1.26);
  krok(pakiet('special_yamato_cannon', 0, 14));
  assert.equal(zrodla[1].buffer.id, 'detonacja1');
  assert.ok(zrodla[1].wyjscie.pan.value > .6);
  cam.prawo[0] = -1;
  cam.position.z = 4800;
  m.klatka(cam);
  assert.ok(lewy.pan.value > 0);
  assert.ok(lewy.wyjscie.gain.value < .3 * blisko);
  cam.position.z = 16000;
  krok(pakiet('railgun_mk2'));
  assert.equal(lewy.wyjscie.gain.value, 0);
  assert.equal(zrodla.length, 2);
});

test('Osłona, utrata pola oraz zniszczenie okrętu są różnymi zdarzeniami', async () => {
  const { m, fiz, krok } = await scena();
  krok(pakiet('railgun_mk2', 0, 0, 5));
  assert.equal(m.stat.licz.pole, 1);
  assert.equal(m.stat.licz.pancerz, 0);
  const z = pakiet('special_yamato_cannon', 0, 0, 1);
  z.tarcze[14] = 0;
  krok(z);
  assert.equal(m.stat.licz.przeciazenie, 1);
  assert.equal(m.stat.licz.wygaszenie, 1);
  const W = fiz.wnetrznosci.zdKroku = new Float64Array(ZD_WN);
  W[0] = TYP_WN.RDZEN; W[1] = 11;
  krok(pakiet('pirate_ripper', 0, 1));
  assert.equal(m.stat.licz.rozpad, 1);
  assert.equal(m.stat.licz.rozerwanie, 1);
  assert.equal(fiz.wnetrznosci.zdKroku, W);
});

test('Rakiety, torpedy, bomby i zestrzelenia nie uruchamiają żadnej próbki dział', async () => {
  const { krok, zrodla, m, fiz } = await scena();
  for (const id of ID_BRONI) {
    if (karabiny.includes(id)) continue;
    const W = fiz.wnetrznosci.zdKroku = new Float64Array(ZD_WN);
    W[0] = TYP_WN.SMIERC; W[1] = 11;
    krok(pakiet(id, 1, 1, 1));
  }
  krok(pakiet('railgun_mk2', 0, 1, 1, ZD_ZESTRZELENIE));
  krok(pakiet(null, 0, 1, 1, RODZAJ.RAKIETA));
  m.testowy('rakieta', [0,0,0], [1,2,3]);
  krok();
  assert.equal(zrodla.length, 0);
  m.testowy('lekka', [0,0,0], [1,2,3]);
  krok();
  assert.equal(zrodla.length, 2);
});

test('Ładowanie urywa się po anulowaniu. Powrót z pauzy uwzględnia fazę i nie powiela strzału ani cięcia', async () => {
  const { krok, m, fiz, zrodla, ctx } = await scena();
  const s = fiz.superbronie.stan = { faza: 'ladowanie', rodzaj: 'hexlance', strzal: 0, ax: 0, ay: 0, az: 0,
    ix: 180, iy: 300, iz: 60, u: 0, kontakt: -1, belki: 0, plyty: 0 };
  krok(); krok();
  s.faza = '';
  krok();
  assert.equal(zrodla.length, 1);
  assert.ok(zrodla[0].koniec > 0);
  s.rodzaj = 'gungnir'; s.faza = 'ladowanie';
  krok();
  ctx.S.pauza = true;
  krok();
  assert.ok(zrodla[1].koniec > 0);
  ctx.S.pauza = false;
  s.u = .7;
  krok();
  assert.equal(zrodla[2].od, 2.8);
  s.faza = 'strzal'; s.strzal++; s.kontakt = 0; s.plyty = 4;
  for (let i = 0; i < 10; i++) { s.plyty++; krok(); }
  assert.equal(m.stat.licz.gungnir, 1);
  assert.equal(m.stat.licz.ciecie, 1);
  assert.equal(m.stat.licz.hexlance, 0);
});

test('Dwie strony bitwy, seria CIWS, ograniczony miks i natychmiastowe wyciszenie przez F2, pauzę, warp lub ukrycie', async () => {
  const { krok, ctx, m, doc, zrodla, glosy, fiz } = await scena();
  const dwie = pakiet('ciws_mk1', 18);
  dwie.strzaly[0] = 1400;
  krok(dwie);
  assert.equal(m.stat.licz.ciws, 2);
  assert.ok(zrodla[0].wyjscie.pan.value * zrodla[1].wyjscie.pan.value < 0);
  for (let i = 0; i < 8; i++) krok(pakiet('ciws_mk1', 18), .06);
  assert.equal(m.stat.licz.ciws, 10);
  fiz.superbronie.stan = { faza: 'ladowanie', rodzaj: 'gungnir', u: 0, ax: 0, ay: 0, az: 0 };
  for (const id of karabiny) krok(pakiet(id, 36, 16, 5), .009);
  fiz.superbronie.stan = null;
  assert.equal(glosy.length, LIMIT_GLOSOW_DZIAL);
  assert.equal(m.stat.maksimum, LIMIT_GLOSOW_DZIAL);
  const ile = zrodla.length;
  ctx.przelaczniki.w.przyZmianie(0);
  assert.equal(m.stat.gra, 0);
  krok(pakiet('railgun_mk2'));
  ctx.przelaczniki.w.przyZmianie(.55);
  ctx.S.pauza = true;
  krok(pakiet('railgun_mk2'));
  ctx.S.pauza = false;
  fiz.napedStan.tryb = 'warp';
  krok(pakiet('railgun_mk2'));
  fiz.napedStan.tryb = 'bojowy';
  assert.equal(zrodla.length, ile);
  krok(pakiet('railgun_mk2'));
  assert.equal(m.stat.gra, 1);
  doc.hidden = true; doc.zmiana();
  assert.equal(m.stat.gra, 0);
  doc.hidden = false;
  krok(pakiet('fighter_laser', 1, 1, 0, RODZAJ.WIAZKA));
  assert.equal(m.stat.gra, 2);
  m.reset();
  assert.equal(m.stat.gra, 0);
});
